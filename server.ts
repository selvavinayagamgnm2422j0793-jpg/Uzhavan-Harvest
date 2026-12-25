import express from 'express';
import http from 'http';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '6mb' }));

// Ephemeral HMAC secret for sandbox payment signature verification when Razorpay keys are not set.
const runtimeHmacSecret = process.env.RAZORPAY_KEY_SECRET || crypto.randomBytes(32).toString('hex');
const isLiveRazorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

// Shared server-side Gemini client
const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Simple in-memory rate limiter for AI endpoints
const rateBucket = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiReady: Boolean(process.env.GEMINI_API_KEY),
    paymentMode: isLiveRazorpay ? 'razorpay' : 'sandbox_verified',
    agmarknetReady: Boolean(process.env.DATA_GOV_API_KEY),
  });
});

// In-memory cache for official AGMARKNET market price data (15 minutes)
let marketPriceCache: {
  fetchedAt: number;
  records: Array<{
    commodityName: string;
    marketName: string;
    state: string;
    district: string;
    variety: string;
    marketPrice: number;
    minPrice: number;
    maxPrice: number;
    unit: string;
    updatedDate: string;
    source: string;
  }>;
} | null = null;

app.get('/api/market-prices', async (req, res) => {
  const clientIp = req.ip || 'local';
  if (!checkRateLimit(`mkt:${clientIp}`, 20, 60_000)) {
    return res.status(429).json({ error: 'Too many market price requests. Please retry shortly.' });
  }

  const apiKey = (process.env.DATA_GOV_API_KEY || '').trim();
  const resourceId = (
    process.env.AGMARKNET_RESOURCE_ID || '9ef84268-d588-465a-a308-a864a43d0070'
  ).trim();
  const stateFilter = typeof req.query.state === 'string' ? req.query.state.trim() : '';

  if (!apiKey) {
    return res.json({
      liveAvailable: false,
      source: 'AGMARKNET (data.gov.in)',
      records: [],
      message:
        'Live AGMARKNET API key (DATA_GOV_API_KEY) is not configured on the server. Admins can enter or update verified market reference prices manually.',
    });
  }

  const cacheValid =
    marketPriceCache && Date.now() - marketPriceCache.fetchedAt < 15 * 60 * 1000 && !stateFilter;
  if (cacheValid && marketPriceCache) {
    return res.json({
      liveAvailable: true,
      source: 'AGMARKNET (data.gov.in)',
      cached: true,
      fetchedAt: new Date(marketPriceCache.fetchedAt).toISOString(),
      records: marketPriceCache.records,
    });
  }

  try {
    const url = new URL(`https://api.data.gov.in/resource/${encodeURIComponent(resourceId)}`);
    url.searchParams.set('api-key', apiKey);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', '100');
    if (stateFilter) {
      url.searchParams.set('filters[state]', stateFilter.slice(0, 60));
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const apiRes = await fetch(url.toString(), { signal: controller.signal });
    clearTimeout(timeout);

    if (!apiRes.ok) {
      return res.status(502).json({
        liveAvailable: false,
        source: 'AGMARKNET (data.gov.in)',
        records: [],
        message: 'AGMARKNET API did not return data right now. Please update market prices manually.',
      });
    }

    const payload = (await apiRes.json()) as {
      records?: Array<{
        state?: string;
        district?: string;
        market?: string;
        commodity?: string;
        variety?: string;
        arrival_date?: string;
        min_price?: string | number;
        max_price?: string | number;
        modal_price?: string | number;
      }>;
    };

    const records = (payload.records || [])
      .map((r) => {
        // AGMARKNET reports prices per Quintal (100 kg) -> convert to ₹/kg
        const modalQ = Number(r.modal_price || 0);
        const minQ = Number(r.min_price || modalQ);
        const maxQ = Number(r.max_price || modalQ);
        if (!r.commodity || !Number.isFinite(modalQ) || modalQ <= 0) return null;
        return {
          commodityName: String(r.commodity).trim().slice(0, 100),
          marketName: String(r.market || '').trim().slice(0, 100),
          state: String(r.state || '').trim().slice(0, 80),
          district: String(r.district || '').trim().slice(0, 80),
          variety: String(r.variety || '').trim().slice(0, 60),
          marketPrice: Math.round((modalQ / 100) * 100) / 100,
          minPrice: Math.round((minQ / 100) * 100) / 100,
          maxPrice: Math.round((maxQ / 100) * 100) / 100,
          unit: 'kg',
          updatedDate: String(r.arrival_date || new Date().toISOString().slice(0, 10)).slice(0, 40),
          source: 'AGMARKNET (data.gov.in)',
        };
      })
      .filter(Boolean) as NonNullable<typeof marketPriceCache>['records'];

    if (!stateFilter && records.length > 0) {
      marketPriceCache = { fetchedAt: Date.now(), records };
    }

    return res.json({
      liveAvailable: true,
      source: 'AGMARKNET (data.gov.in)',
      cached: false,
      fetchedAt: new Date().toISOString(),
      records,
    });
  } catch (err) {
    console.error('[AGMARKNET Error]', err instanceof Error ? err.message : err);
    return res.json({
      liveAvailable: false,
      source: 'AGMARKNET (data.gov.in)',
      records: [],
      message: 'Unable to reach AGMARKNET live feed. Admins can update verified market prices manually.',
    });
  }
});

const assistantSchema = z.object({
  message: z.string().min(1).max(2000),
  language: z.enum(['en', 'ta']).default('en'),
  district: z.string().max(100).optional(),
  cropContext: z.string().max(120).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000),
      })
    )
    .max(12)
    .optional(),
  imageBase64: z.string().max(5_000_000).optional(),
  imageMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
});

app.post('/api/ai/assistant', async (req, res) => {
  const clientIp = req.ip || 'local';
  if (!checkRateLimit(`ai:${clientIp}`, 30, 60_000)) {
    return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'AI Agriculture Assistant is currently unavailable because GEMINI_API_KEY is not configured.',
    });
  }

  const parsed = assistantSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid request payload.' });
  }

  const { message, language, district, cropContext, history, imageBase64, imageMimeType } = parsed.data;

  const langInstruction =
    language === 'ta'
      ? 'Respond fluently in natural Tamil (தமிழ்), using clear everyday agricultural terms familiar to farmers in Tamil Nadu.'
      : 'Respond in clear, structured, practical English.';

  const systemInstruction = [
    'You are the Uzhavan Harvest Agriculture Advisor, an educational farming guidance assistant.',
    langInstruction,
    'Help farmers and buyers with crop cultivation practices, soil nutrition, organic compost and bio-fertilizer options, drip and flood irrigation guidance, seasonal crop planning (such as Kuruvai, Samba, Thaladi, Navarai, Kharif, Rabi), post-harvest storage, and market readiness.',
    'When asked about pests or plant diseases, explain likely visual symptoms, cultural/preventive practices, and biological controls first.',
    'Safety rule: Never state unverified chemical pesticide dosages or brand-specific chemical prescriptions as authoritative instructions. Always remind users to verify chemical treatments or severe disease diagnoses with a licensed agricultural extension officer or Krishi Vigyan Kendra (KVK).',
    'Keep answers practical, concise (3–6 short bullet points or brief paragraphs), and easy to scan.',
    district ? `User location context: ${district}.` : '',
    cropContext ? `Active crop context: ${cropContext}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  try {
    const historySteps = (history || []).map((turn) => ({
      type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: turn.content }],
    }));

    const currentContent: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [];

    if (imageBase64 && imageMimeType) {
      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z]+;base64,/, '');
      currentContent.push({
        type: 'image',
        mime_type: imageMimeType,
        data: cleanBase64,
      });
    }

    currentContent.push({ type: 'text', text: message });

    const inputPayload =
      historySteps.length > 0
        ? [
            ...historySteps,
            {
              type: 'user_input' as const,
              content: currentContent,
            },
          ]
        : imageBase64
        ? currentContent
        : message;

    const interaction = await geminiClient.interactions.create({
      model: 'gemini-helium',
      input: inputPayload,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      return res.status(502).json({ error: 'The assistant returned an empty response. Please rephrase your question.' });
    }

    return res.json({
      reply,
      language,
      disclaimer:
        language === 'ta'
          ? 'இது பொதுவான AI வேளாண் வழிகாட்டுதல் மட்டுமே. இரசாயன மருந்து அளவுகள் அல்லது கடுமையான பயிர் நோய்களுக்கு உள்ளூர் வேளாண் விரிவாக்க அலுவலர் அல்லது KVK நிபுணரை அணுகவும்.'
          : 'General AI agricultural guidance only. Always verify chemical treatments, dosages, or severe crop diseases with a licensed agricultural extension officer or local Krishi Vigyan Kendra (KVK).',
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to reach AI advisor.';
    console.error('[AI Assistant Error]', msg);
    return res.status(502).json({ error: 'Unable to generate guidance right now. Please try again shortly.' });
  }
});

const recommendSchema = z.object({
  catalog: z
    .array(
      z.object({
        id: z.string().max(128),
        title: z.string().max(120),
        categorySlug: z.string().max(64),
        location: z.string().max(120),
        organic: z.boolean(),
        pricePerUnit: z.number(),
        unit: z.string().max(30),
        rating: z.number(),
        soldCount: z.number(),
      })
    )
    .min(1)
    .max(60),
  location: z.string().max(100).optional(),
  viewedCategory: z.string().max(64).optional(),
  pastTitles: z.array(z.string().max(120)).max(10).optional(),
  searchQuery: z.string().max(160).optional(),
});

app.post('/api/ai/recommendations', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: 'Recommendation service is unavailable.' });
  }

  const parsed = recommendSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid recommendation payload.' });
  }

  const { catalog, location, viewedCategory, pastTitles, searchQuery } = parsed.data;
  const catalogIds = new Set(catalog.map((item) => item.id));

  try {
    const interaction = await geminiClient.interactions.create({
      model: 'gemini-helium',
      input: JSON.stringify({
        customerLocation: location || 'Tamil Nadu',
        preferredCategory: viewedCategory || 'all',
        recentPurchasesOrViews: pastTitles || [],
        searchIntent: searchQuery || '',
        availableProducts: catalog,
      }),
      system_instruction:
        'Select up to 3 best-matching product IDs from availableProducts for the customer. Prioritize relevance to preferredCategory, searchIntent, local freshness near customerLocation, organic quality, and popularity. Only return IDs present in availableProducts. Give a short, factual 1-sentence reason for each (no hype or fake scores).',
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  productId: { type: 'string' },
                  reason: { type: 'string' },
                },
                required: ['productId', 'reason'],
              },
            },
          },
          required: ['recommendations'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{"recommendations":[]}';
    const data = JSON.parse(raw) as { recommendations?: Array<{ productId: string; reason: string }> };
    const filtered = (data.recommendations || [])
      .filter((item) => catalogIds.has(item.productId))
      .slice(0, 3);

    return res.json({ recommendations: filtered });
  } catch (err: unknown) {
    console.error('[AI Recommendation Error]', err instanceof Error ? err.message : err);
    return res.status(502).json({ error: 'Unable to compute recommendations.' });
  }
});

const createPaymentSchema = z.object({
  amountInr: z.number().positive().max(1_000_000),
  receipt: z.string().min(3).max(60),
});

app.post('/api/payments/create-order', async (req, res) => {
  const parsed = createPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payment order request.' });
  }

  const amountPaise = Math.round(parsed.data.amountInr * 100);
  const receipt = parsed.data.receipt;

  if (isLiveRazorpay) {
    try {
      const auth = Buffer.from(
        `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
      ).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
        }),
      });
      if (!rzpRes.ok) {
        return res.status(502).json({ error: 'Payment gateway could not initialize the order.' });
      }
      const orderData = (await rzpRes.json()) as { id: string; amount: number; currency: string };
      return res.json({
        orderId: orderData.id,
        amountPaise: orderData.amount,
        currency: orderData.currency,
        mode: 'razorpay',
        keyId: process.env.RAZORPAY_KEY_ID,
      });
    } catch {
      return res.status(502).json({ error: 'Failed to reach payment gateway.' });
    }
  }

  // Sandbox signed order flow using HMAC-SHA256
  const orderId = `order_sim_${crypto.randomBytes(8).toString('hex')}`;
  const paymentId = `pay_sim_${crypto.randomBytes(8).toString('hex')}`;
  const signature = crypto
    .createHmac('sha256', runtimeHmacSecret)
    .update(`${orderId}|${paymentId}|${amountPaise}`)
    .digest('hex');

  return res.json({
    orderId,
    paymentId,
    amountPaise,
    currency: 'INR',
    mode: 'sandbox_verified',
    signatureToken: signature,
  });
});

const verifyPaymentSchema = z.object({
  orderId: z.string().min(4).max(128),
  paymentId: z.string().min(4).max(128),
  amountPaise: z.number().int().positive(),
  signature: z.string().min(16).max(256),
});

app.post('/api/payments/verify', (req, res) => {
  const parsed = verifyPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payment verification payload.' });
  }

  const { orderId, paymentId, amountPaise, signature } = parsed.data;
  const payload = isLiveRazorpay
    ? `${orderId}|${paymentId}`
    : `${orderId}|${paymentId}|${amountPaise}`;

  const expected = crypto
    .createHmac('sha256', runtimeHmacSecret)
    .update(payload)
    .digest('hex');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return res.status(400).json({ verified: false, error: 'Payment signature verification failed.' });
  }

  return res.json({
    verified: true,
    paymentRef: paymentId,
    orderId,
  });
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: !disableHmr,
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Uzhavan Harvest server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
