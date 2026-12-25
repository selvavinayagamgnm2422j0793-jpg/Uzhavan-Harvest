import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Send, Trash2 } from 'lucide-react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { makeSafeId, saveAiMessagePair } from '../services/firestoreService';
import type { AiMessage, AiSession } from '../types';

interface AiAdvisorViewProps {
  currentUserId?: string;
  userDistrict?: string;
}

interface LocalTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  disclaimer?: string;
}

const PROMPTS_EN = [
  'Best organic crops for Kuruvai season in Thanjavur?',
  'How do I prevent yellow leaf curl in heirloom tomatoes naturally?',
  'Drip irrigation schedule for turmeric in Erode district',
  'Natural compost options to improve red soil fertility',
];

const PROMPTS_TA = [
  'தஞ்சாவூரில் குறுவை பருவத்திற்கு சிறந்த இயற்கை பயிர்கள் எவை?',
  'தக்காளி இலை சுருட்டு நோயை இயற்கை முறையில் தடுப்பது எப்படி?',
  'ஈரோடு மஞ்சள் சாகுபடிக்கு சொட்டு நீர் பாசன வழிகாட்டுதல்',
  'செம்மண்ணின் வளத்தை உயர்த்த இயற்கை உர வழிகள்',
];

export const AiAdvisorView: React.FC<AiAdvisorViewProps> = ({
  currentUserId,
  userDistrict,
}) => {
  const [language, setLanguage] = useState<'en' | 'ta'>('en');
  const [sessionId, setSessionId] = useState(() => makeSafeId('ais'));
  const [sessions, setSessions] = useState<AiSession[]>([]);
  const [messages, setMessages] = useState<LocalTurn[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<'image/jpeg' | 'image/png' | 'image/webp' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!currentUserId) {
      setSessions([]);
      return;
    }
    const q = query(
      collection(db, 'aiSessions'),
      where('ownerId', '==', currentUserId),
      orderBy('updatedAt', 'desc'),
      limit(12)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setSessions(snap.docs.map((d) => d.data() as AiSession)),
      () => setSessions([])
    );
    return unsub;
  }, [currentUserId]);

  const loadSession = (sess: AiSession) => {
    setSessionId(sess.id);
    setLanguage(sess.language);
    setError('');
    const q = query(
      collection(db, 'aiSessions', sess.id, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(
          snap.docs.map((d) => {
            const m = d.data() as AiMessage;
            return { id: m.id, role: m.role, content: m.content };
          })
        );
        unsub();
      },
      () => unsub()
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPEG, PNG, or WebP crop photo.');
      return;
    }
    if (file.size > 3_500_000) {
      setError('Please choose an image smaller than 3.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageBase64(typeof reader.result === 'string' ? reader.result : null);
      setImageMimeType(file.type as 'image/jpeg' | 'image/png' | 'image/webp');
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || loading) return;

    setError('');
    setInput('');
    const userTurn: LocalTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: imageBase64 ? `${text}\n[Crop photo attached]` : text,
    };
    setMessages((prev) => [...prev, userTurn]);
    setLoading(true);

    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          language,
          district: userDistrict || 'Tamil Nadu',
          history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageMimeType || undefined,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        disclaimer?: string;
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Unable to generate agricultural guidance right now.');
      }

      const botTurn: LocalTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        disclaimer: data.disclaimer,
      };
      setMessages((prev) => [...prev, botTurn]);
      setImageBase64(null);
      setImageMimeType(null);

      if (currentUserId) {
        await saveAiMessagePair({
          ownerId: currentUserId,
          sessionId,
          language,
          userMessage: text,
          assistantReply: data.reply,
        }).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI advisor.');
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = language === 'ta' ? PROMPTS_TA : PROMPTS_EN;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E3E6DF] pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#18221B] tracking-tight">
            {language === 'ta' ? 'AI வேளாண் ஆலோசகர்' : 'AI Agriculture Advisor'}
          </h1>
          <p className="text-sm text-[#56635A] leading-relaxed">
            {language === 'ta'
              ? 'பயிர் சாகுபடி, மண் வளம், நீர் பாசனம், இயற்கை உரம் மற்றும் பூச்சி மேலாண்மை குறித்து தமிழிலும் ஆங்கிலத்திலும் உடனடி வழிகாட்டுதல்.'
              : 'Ask about crop planning, soil health, organic fertilizers, irrigation, or upload a crop photo for educational symptom analysis in English or Tamil.'}
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-[#F1F3EE] rounded-lg shrink-0 self-start">
          <button
            onClick={() => setLanguage('en')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              language === 'en' ? 'bg-white text-[#18221B] shadow-sm' : 'text-[#56635A] hover:text-[#18221B]'
            }`}
          >
            English
          </button>
          <button
            onClick={() => setLanguage('ta')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              language === 'ta' ? 'bg-white text-[#18221B] shadow-sm' : 'text-[#56635A] hover:text-[#18221B]'
            }`}
          >
            தமிழ்
          </button>
        </div>
      </div>

      <p className="text-xs text-[#56635A] bg-[#F1F3EE] border border-[#E3E6DF] rounded-lg px-4 py-2.5 leading-relaxed">
        {language === 'ta'
          ? 'முக்கிய குறிப்பு: இங்கு வழங்கப்படும் AI வழிகாட்டுதல் பொதுவான வேளாண் கல்விக்கானது மட்டுமே. இரசாயன பூச்சிக்கொல்லி அளவுகள் அல்லது கடுமையான பயிர் நோய்களுக்கு உள்ளூர் வேளாண் அலுவலர் அல்லது KVK நிபுணரை அணுகவும்.'
          : 'Guidance notice: Responses provide general educational agricultural information only and do not substitute for professional agronomy advice. Verify any chemical pesticide dosage or severe plant disease diagnosis with a licensed agricultural extension officer or Krishi Vigyan Kendra (KVK).'}
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        <aside className="lg:col-span-1 bg-white border border-[#E3E6DF] rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#18221B]">Saved Sessions</h2>
            <button
              onClick={() => {
                setSessionId(makeSafeId('ais'));
                setMessages([]);
                setError('');
              }}
              className="text-xs font-medium text-[#1E5631] hover:underline cursor-pointer"
            >
              New chat
            </button>
          </div>

          {!currentUserId ? (
            <p className="text-xs text-[#56635A] leading-relaxed">
              Sign in from the Dashboard tab to keep your bilingual advisory history across sessions.
            </p>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-[#56635A]">No saved conversations yet.</p>
          ) : (
            <div className="space-y-1.5">
              {sessions.map((sess) => (
                <button
                  key={sess.id}
                  onClick={() => loadSession(sess)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors truncate cursor-pointer ${
                    sess.id === sessionId
                      ? 'bg-[#EAF2EC] text-[#1E5631] font-medium'
                      : 'text-[#56635A] hover:bg-[#F1F3EE]'
                  }`}
                >
                  {sess.title}
                </button>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-[#E3E6DF] space-y-2">
            <h3 className="text-xs font-semibold text-[#18221B]">
              {language === 'ta' ? 'மாதிரி கேள்விகள்' : 'Suggested Topics'}
            </h3>
            <div className="space-y-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => void handleSend(prompt)}
                  className="w-full text-left text-xs text-[#56635A] hover:text-[#18221B] py-1.5 px-2.5 rounded-lg bg-[#F8F8F5] hover:bg-[#F1F3EE] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <section className="lg:col-span-3 bg-white border border-[#E3E6DF] rounded-xl flex flex-col min-h-[540px]">
          <div className="flex-1 p-5 sm:p-6 space-y-4 overflow-y-auto max-h-[540px]">
            {messages.length === 0 ? (
              <div className="py-16 text-center max-w-md mx-auto space-y-2">
                <h3 className="font-display text-xl font-semibold text-[#18221B]">
                  {language === 'ta' ? 'உங்கள் பயிர் கேள்வியை கேளுங்கள்' : 'How can I help on the farm today?'}
                </h3>
                <p className="text-sm text-[#56635A]">
                  {language === 'ta'
                    ? 'பயிர் பெயர், மண் வகை அல்லது இலை புகைப்படத்தை இணைத்து தொடங்கவும்.'
                    : 'Enter a crop question, district climate context, or attach a clear photo of a leaf or soil condition.'}
                </p>
              </div>
            ) : (
              messages.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      turn.role === 'user'
                        ? 'bg-[#1E5631] text-white'
                        : 'bg-[#F8F8F5] border border-[#E3E6DF] text-[#18221B]'
                    }`}
                  >
                    {turn.content}
                    {turn.disclaimer && (
                      <p className="mt-2.5 pt-2 border-t border-[#E3E6DF] text-[11px] text-[#56635A]">
                        {turn.disclaimer}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-[#F8F8F5] border border-[#E3E6DF] rounded-xl px-4 py-3 text-sm text-[#56635A]">
                  {language === 'ta' ? 'வழிகாட்டுதல் தயாராகிறது...' : 'Preparing agricultural guidance...'}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-[#E3E6DF] p-4 space-y-2.5">
            {error && (
              <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            {imageBase64 && (
              <div className="flex items-center justify-between bg-[#F1F3EE] rounded-lg px-3 py-2 text-xs text-[#18221B]">
                <span>Crop image attached for visual analysis</span>
                <button
                  type="button"
                  onClick={() => {
                    setImageBase64(null);
                    setImageMimeType(null);
                  }}
                  className="text-[#B42318] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Attach crop photo"
                className="p-2.5 border border-[#E3E6DF] rounded-lg text-[#56635A] hover:text-[#18221B] hover:bg-[#F1F3EE] cursor-pointer shrink-0"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={
                  language === 'ta'
                    ? 'பயிர், உரம் அல்லது நீர் பாசனம் பற்றி கேளுங்கள்...'
                    : 'Ask about crops, soil, organic fertilizers, or irrigation...'
                }
                className="flex-1 px-3.5 py-2.5 text-sm border border-[#E3E6DF] rounded-lg bg-white text-[#18221B]"
              />
              <button
                type="button"
                disabled={loading || !input.trim()}
                onClick={() => void handleSend()}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1E5631] text-white text-sm font-medium rounded-lg hover:bg-[#164225] transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{language === 'ta' ? 'அனுப்பு' : 'Ask'}</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
