import type { MarketPriceRecord } from '../types';

export interface PriceComparison {
  marketPrice: number;
  sellingPrice: number;
  diff: number; // positive => customer saves, negative => above market price
  percentDiff: number;
  status: 'saving' | 'above' | 'equal';
  source: string;
  updatedDate: string;
  marketName?: string;
}

function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function convertPriceForUnit(
  pricePerRefUnit: number,
  refUnit: string,
  targetUnit: string
): number | null {
  const from = normalizeToken(refUnit);
  const to = normalizeToken(targetUnit);
  if (!from || !to) return null;
  if (from === to) return pricePerRefUnit;

  // Weight conversions
  const isFromKg = from === 'kg' || from === 'kilogram' || from === 'kgs';
  const isToKg = to === 'kg' || to === 'kilogram' || to === 'kgs';
  const isFromGram = from === 'gram' || from === 'g' || from === 'gm' || from === 'grams';
  const isToGram = to === 'gram' || to === 'g' || to === 'gm' || to === 'grams';
  const isFromQuintal = from === 'quintal' || from === 'qtl';
  const isToQuintal = to === 'quintal' || to === 'qtl';

  if (isFromKg && isToGram) return Math.round((pricePerRefUnit / 1000) * 100) / 100;
  if (isFromGram && isToKg) return Math.round(pricePerRefUnit * 1000 * 100) / 100;
  if (isFromQuintal && isToKg) return Math.round((pricePerRefUnit / 100) * 100) / 100;
  if (isFromKg && isToQuintal) return Math.round(pricePerRefUnit * 100 * 100) / 100;

  // Volume conversions
  const isFromLitre = from === 'litre' || from === 'liter' || from === 'l' || from === 'ltr';
  const isToLitre = to === 'litre' || to === 'liter' || to === 'l' || to === 'ltr';
  if (isFromLitre && isToLitre) return pricePerRefUnit;

  return null;
}

/**
 * Resolves a verified market reference price from Firestore/AGMARKNET records
 * or an explicit embedded field on the product. NEVER fabricates fake prices.
 */
export function resolveMarketPriceForItem(params: {
  title: string;
  subcategory?: string;
  categorySlug?: string;
  unit: string;
  marketPrices: MarketPriceRecord[];
  embeddedPrice?: number;
  embeddedSource?: string;
  embeddedUpdatedAt?: string;
}): {
  marketPrice: number;
  source: string;
  updatedDate: string;
  marketName?: string;
} | null {
  const {
    title,
    subcategory,
    categorySlug,
    unit,
    marketPrices,
    embeddedPrice,
    embeddedSource,
    embeddedUpdatedAt,
  } = params;

  const normTitle = normalizeToken(title);
  const normSub = normalizeToken(subcategory || '');

  // 1. Prefer live/admin-maintained Firestore marketPrices records
  if (marketPrices.length > 0) {
    let bestRecord: MarketPriceRecord | null = null;
    let bestScore = 0;

    for (const rec of marketPrices) {
      if (!rec || typeof rec.marketPrice !== 'number' || rec.marketPrice <= 0) continue;
      const converted = convertPriceForUnit(rec.marketPrice, rec.unit, unit);
      if (converted === null || converted <= 0) continue;

      const normComm = normalizeToken(rec.commodityName);
      if (!normComm) continue;

      let score = 0;
      if (normSub && normComm === normSub) {
        score = 100;
      } else if (normTitle === normComm) {
        score = 95;
      } else if (normTitle.includes(normComm) && normComm.length >= 3) {
        score = 70 + Math.min(20, normComm.length);
      } else if (normSub && normSub.includes(normComm) && normComm.length >= 3) {
        score = 65;
      } else if (normComm.includes(normSub) && normSub.length >= 4) {
        score = 50;
      }

      if (score > 0 && categorySlug && rec.categorySlug && rec.categorySlug === categorySlug) {
        score += 5;
      }

      if (score > bestScore) {
        bestScore = score;
        bestRecord = rec;
      }
    }

    if (bestRecord && bestScore >= 50) {
      const converted = convertPriceForUnit(bestRecord.marketPrice, bestRecord.unit, unit);
      if (converted !== null && converted > 0) {
        return {
          marketPrice: Math.round(converted * 100) / 100,
          source: bestRecord.source || 'Admin Verified Mandi Price',
          updatedDate: bestRecord.updatedDate || '',
          marketName: bestRecord.marketName || bestRecord.district || bestRecord.state,
        };
      }
    }
  }

  // 2. Fallback to an explicit verified reference price saved on the product itself
  if (typeof embeddedPrice === 'number' && embeddedPrice > 0) {
    return {
      marketPrice: Math.round(embeddedPrice * 100) / 100,
      source: embeddedSource || 'Verified Reference Price',
      updatedDate: embeddedUpdatedAt || '',
    };
  }

  return null;
}

export function computePriceComparison(
  sellingPrice: number,
  resolved: {
    marketPrice: number;
    source: string;
    updatedDate: string;
    marketName?: string;
  } | null
): PriceComparison | null {
  if (!resolved || resolved.marketPrice <= 0) return null;
  const diff = Math.round((resolved.marketPrice - sellingPrice) * 100) / 100;
  const percentDiff = Math.round((Math.abs(diff) / resolved.marketPrice) * 100);
  const status = diff > 0.01 ? 'saving' : diff < -0.01 ? 'above' : 'equal';
  return {
    marketPrice: resolved.marketPrice,
    sellingPrice,
    diff,
    percentDiff,
    status,
    source: resolved.source,
    updatedDate: resolved.updatedDate,
    marketName: resolved.marketName,
  };
}

export function formatMarketDate(dateStr?: string): string {
  if (!dateStr) return 'Updated manually';
  const parsed = Date.parse(dateStr);
  if (Number.isNaN(parsed)) return dateStr;
  return new Date(parsed).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
