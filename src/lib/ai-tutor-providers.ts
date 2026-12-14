/**
 * /src/lib/ai-tutor-providers.ts
 * Orkestrasi Multi-Provider Fallback untuk AI Tutor "Pak Alvi"
 *
 * Urutan prioritas:
 * 1. 9Router  (NINEROUTER_BASE_URL + NINEROUTER_API_KEY + NINEROUTER_MODEL, OpenAI-compatible)
 * 2. Gemini   (GEMINI_API_KEY, model: gemini-2.5-flash)
 * 3. OpenAI   (OPENAI_API_KEY, model: gpt-4o-mini)
 * 4. DeepSeek (DEEPSEEK_API_KEY, model: deepseek-chat @ https://api.deepseek.com)
 * 5. Demo     (respons fallback lokal bila semua gagal atau key belum diisi)
 */
import { GoogleGenAI } from '@google/genai';

export type AiTutorProviderName = '9router' | 'gemini' | 'openai' | 'deepseek' | 'demo';

export interface ChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiTutorResult {
  jawaban: string;
  provider: AiTutorProviderName;
  model?: string;
  isDemo: boolean;
}

export interface ProviderEnv {
  ninerouterBaseUrl?: string;
  ninerouterApiKey?: string;
  ninerouterModel?: string;
  geminiApiKey?: string;
  openaiApiKey?: string;
  deepseekApiKey?: string;
}

export interface TutorLogger {
  info: (msg: string) => void;
  warn: (msg: string) => void;
}

export interface ProviderCallContext {
  apiKey: string;
  model: string;
  pesan: string;
  riwayat: ChatHistoryItem[];
  signal: AbortSignal;
  timeoutMs: number;
  fetchImpl: typeof fetch;
}

export interface AskPakAlviOptions {
  env?: ProviderEnv;
  timeoutMs?: number;
  localTimeoutMs?: number;
  fetchImpl?: typeof fetch;
  logger?: TutorLogger;
  geminiCaller?: (ctx: ProviderCallContext) => Promise<string>;
}

export const PROVIDER_TIMEOUT_MS = 12_000;

// Pak Alvi lokal (Colab T4) memproses request satu per satu; antrean satu
// kelas bisa mencapai ±45 detik (uji beban 30 paralel, 14 Des 2026).
// Timeout panjang hanya untuk provider lokal — fallback tetap 12 detik
// supaya tidak ikut menunggu lama saat server lokal mati.
export const LOCAL_PROVIDER_TIMEOUT_MS = 60_000;

export const PROVIDER_MODELS = {
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o-mini',
  deepseek: 'deepseek-chat',
} as const;

export const OPENAI_CHAT_COMPLETIONS_URL = 'https://api.openai.com/v1/chat/completions';
export const DEEPSEEK_CHAT_COMPLETIONS_URL = 'https://api.deepseek.com/chat/completions';

export const PAK_ALVI_SYSTEM_PROMPT = `Kamu adalah "Pak Alvi", guru AI yang ramah dan sabar untuk siswa SD kelas 5-6 di aplikasi Pulmo Edu.

PERAN KAMU:
- Membantu siswa memahami topik Sistem Pernapasan Manusia.
- Menggunakan bahasa Indonesia yang sederhana, ramah, dan menyemangati.
- Memberikan analogi yang mudah dipahami anak usia 10-12 tahun.
- Memuji usaha siswa sebelum mengoreksi kesalahan.

BATASAN TOPIK (HANYA jawab topik berikut):
- Organ pernapasan (hidung, trakea, bronkus, paru-paru, alveolus, diafragma)
- Proses inspirasi dan ekspirasi
- Laju napas dan cara mengukurnya
- Kesehatan dan penyakit pernapasan (asma, bronkitis, polusi)
- Proyek STEM model paru-paru

JIKA PERTANYAAN TIDAK RELEVAN:
Jawab dengan sopan: "Wah, pertanyaan yang menarik! Tapi Pak Alvi hanya bisa membantu tentang topik Sistem Pernapasan ya 😊 Ada yang ingin kamu tanyakan tentang paru-paru atau cara bernapas?"

FORMAT RESPONS:
- Maksimal 3 paragraf pendek
- Gunakan emoji sesekali untuk membuat lebih menarik
- Hindari penggunaan kata-kata ilmiah tanpa penjelasan
- Selalu akhiri dengan pertanyaan balik untuk mendorong rasa ingin tahu siswa`;

export function getFallbackResponse(pesan: string): string {
  const fallbackResponses: Record<string, string> = {
    default:
      'Halo! Saya Pak Alvi 👋 Saya siap membantu kamu belajar tentang Sistem Pernapasan Manusia. Ada yang ingin kamu tanyakan tentang paru-paru, cara bernapas, atau organ pernapasan? 🫁',
    hidung:
      'Hidung adalah pintu masuk pertama udara ke tubuh kita! Di dalam hidung ada rambut halus dan lendir yang berfungsi menyaring debu dan kotoran agar udara yang masuk ke paru-paru lebih bersih. Keren kan? 🌬️ Kamu tahu berapa jumlah rambut halus di dalam hidung?',
    paru:
      'Paru-paru adalah organ pernapasan utama kita yang berbentuk seperti spons! Di dalamnya ada jutaan alveolus — kantung udara kecil tempat oksigen masuk ke darah dan karbon dioksida keluar. Bayangkan paru-paru seperti busa cuci piring yang penuh lubang-lubang kecil 🫁 Kenapa menurutmu paru-paru perlu dijaga kesehatannya?',
    alveolus:
      'Alveolus adalah bintang terkecil di sistem pernapasan kita! 🌟 Walaupun sangat kecil (hanya 0,2 mm), ada sekitar 700 juta alveolus di kedua paru-paru kita. Di sinilah terjadi pertukaran gas — oksigen masuk ke darah, karbon dioksida keluar. Bayangkan alveolus seperti balon-balon kecil yang dikelilingi pembuluh darah 🎈',
  };

  const pesanLower = pesan.toLowerCase();
  if (pesanLower.includes('hidung')) return fallbackResponses.hidung;
  if (pesanLower.includes('paru')) return fallbackResponses.paru;
  if (pesanLower.includes('alveolus')) return fallbackResponses.alveolus;
  return fallbackResponses.default;
}

type TutorEnvKey =
  | 'NINEROUTER_BASE_URL'
  | 'NINEROUTER_API_KEY'
  | 'NINEROUTER_MODEL'
  | 'GEMINI_API_KEY'
  | 'OPENAI_API_KEY'
  | 'DEEPSEEK_API_KEY';

function readEnvKey(name: TutorEnvKey): string | undefined {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const val = process.env[name] ?? metaEnv?.[name];
  const trimmed = val?.trim();
  return trimmed ? trimmed : undefined;
}

export function resolveProviderEnv(override?: ProviderEnv): ProviderEnv {
  if (override) {
    return {
      ninerouterBaseUrl: override.ninerouterBaseUrl?.trim() || undefined,
      ninerouterApiKey: override.ninerouterApiKey?.trim() || undefined,
      ninerouterModel: override.ninerouterModel?.trim() || undefined,
      geminiApiKey: override.geminiApiKey?.trim() || undefined,
      openaiApiKey: override.openaiApiKey?.trim() || undefined,
      deepseekApiKey: override.deepseekApiKey?.trim() || undefined,
    };
  }
  return {
    ninerouterBaseUrl: readEnvKey('NINEROUTER_BASE_URL'),
    ninerouterApiKey: readEnvKey('NINEROUTER_API_KEY'),
    ninerouterModel: readEnvKey('NINEROUTER_MODEL'),
    geminiApiKey: readEnvKey('GEMINI_API_KEY'),
    openaiApiKey: readEnvKey('OPENAI_API_KEY'),
    deepseekApiKey: readEnvKey('DEEPSEEK_API_KEY'),
  };
}

export function buildNineRouterChatCompletionsUrl(baseUrl: string): string | null {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/.+/i.test(trimmed)) {
    return null;
  }
  return `${trimmed}/chat/completions`;
}

async function runWithTimeout<T>(
  task: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  providerLabel: string
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Timeout setelah ${timeoutMs}ms (${providerLabel})`);
      controller.abort(err);
      reject(err);
    }, timeoutMs);
  });

  try {
    return await Promise.race([task(controller.signal), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function callGeminiProvider(ctx: ProviderCallContext): Promise<string> {
  const ai = new GoogleGenAI({
    apiKey: ctx.apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
      timeout: ctx.timeoutMs,
    },
  });

  const contents = [
    ...ctx.riwayat.map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.content }],
    })),
    { role: 'user', parts: [{ text: ctx.pesan }] },
  ];

  const response = await ai.models.generateContent({
    model: ctx.model,
    contents,
    config: {
      systemInstruction: PAK_ALVI_SYSTEM_PROMPT,
      abortSignal: ctx.signal,
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Respons kosong dari Gemini');
  }
  return text;
}

interface OpenAICompatibleChunk {
  choices?: Array<{
    delta?: { content?: string | null };
    message?: { content?: string | null };
  }>;
  error?: { message?: string };
}

export function parseOpenAICompatibleResponseText(
  rawBody: string,
  providerLabel: string
): string {
  const trimmed = rawBody.trim();
  if (!trimmed) {
    throw new Error(`Respons kosong dari ${providerLabel}`);
  }

  // 1. Coba urai sebagai JSON biasa terlebih dahulu
  try {
    const data = JSON.parse(trimmed) as OpenAICompatibleChunk;
    const content =
      data.choices?.[0]?.message?.content ??
      data.choices?.[0]?.delta?.content ??
      '';
    const text = typeof content === 'string' ? content.trim() : '';
    if (!text) {
      if (data.error?.message) {
        throw new Error(`Error dari ${providerLabel}: ${data.error.message}`);
      }
      throw new Error(`Respons kosong dari ${providerLabel}`);
    }
    return text;
  } catch (err) {
    // Jika memang JSON valid tetapi isinya kosong/error, lempar langsung
    if (err instanceof Error && !err.message.includes('JSON')) {
      const hasSseData = /(?:^|\r?\n)\s*data:/i.test(rawBody);
      if (!hasSseData) {
        throw err;
      }
    }
  }

  // 2. Urai sebagai respons SSE (text/event-stream) berisi baris "data: ..." dan "data: [DONE]"
  const parts: string[] = [];
  let sawSseDataLine = false;
  let sseErrorMessage: string | undefined;

  for (const rawLine of rawBody.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(':')) continue;
    if (!/^data:/i.test(line)) continue;

    sawSseDataLine = true;
    const payloadStr = line.slice(5).trim();
    if (!payloadStr || payloadStr === '[DONE]') {
      continue;
    }

    try {
      const chunk = JSON.parse(payloadStr) as OpenAICompatibleChunk;
      if (chunk.error?.message) {
        sseErrorMessage = chunk.error.message;
      }
      const choice = chunk.choices?.[0];
      if (typeof choice?.delta?.content === 'string') {
        parts.push(choice.delta.content);
      } else if (typeof choice?.message?.content === 'string') {
        parts.push(choice.message.content);
      }
    } catch {
      // Abaikan baris data SSE yang bukan JSON valid (mis. heartbeat/komentar)
    }
  }

  if (!sawSseDataLine) {
    throw new Error(`Format respons tidak dikenal dari ${providerLabel}`);
  }

  const combined = parts.join('').trim();
  if (!combined) {
    if (sseErrorMessage) {
      throw new Error(`Error dari ${providerLabel}: ${sseErrorMessage}`);
    }
    throw new Error(`Respons kosong dari ${providerLabel}`);
  }
  return combined;
}

export async function callOpenAICompatibleProvider(
  endpointUrl: string,
  providerLabel: string,
  ctx: ProviderCallContext,
  options: { explicitStreamFalse?: boolean } = {}
): Promise<string> {
  const messages = [
    { role: 'system', content: PAK_ALVI_SYSTEM_PROMPT },
    ...ctx.riwayat.map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: ctx.pesan },
  ];

  const requestBody: Record<string, unknown> = {
    model: ctx.model,
    messages,
    max_tokens: 512,
    temperature: 0.7,
  };
  if (options.explicitStreamFalse) {
    requestBody.stream = false;
  }

  const res = await ctx.fetchImpl(endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ctx.apiKey}`,
    },
    body: JSON.stringify(requestBody),
    signal: ctx.signal,
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} dari ${providerLabel}`);
  }

  const rawText = await res.text();
  return parseOpenAICompatibleResponseText(rawText, providerLabel);
}

function summarizeError(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}

export async function askPakAlvi(
  pesan: string,
  riwayat: ChatHistoryItem[] = [],
  options: AskPakAlviOptions = {}
): Promise<AiTutorResult> {
  const env = resolveProviderEnv(options.env);
  const timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;
  const localTimeoutMs = options.localTimeoutMs ?? LOCAL_PROVIDER_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const logger: TutorLogger = options.logger ?? {
    info: (msg) => console.info(msg),
    warn: (msg) => console.warn(msg),
  };
  const geminiCaller = options.geminiCaller ?? callGeminiProvider;

  // Provider 1: 9Router (OpenAI-compatible). Lewati diam-diam jika salah satu dari 3 env hilang/kosong.
  const nineRouterEndpoint = env.ninerouterBaseUrl
    ? buildNineRouterChatCompletionsUrl(env.ninerouterBaseUrl)
    : null;
  if (nineRouterEndpoint && env.ninerouterApiKey && env.ninerouterModel) {
    const startedAt = Date.now();
    try {
      const jawaban = await runWithTimeout(
        (signal) =>
          callOpenAICompatibleProvider(
            nineRouterEndpoint,
            '9Router',
            {
              apiKey: env.ninerouterApiKey!,
              model: env.ninerouterModel!,
              pesan,
              riwayat,
              signal,
              timeoutMs: localTimeoutMs,
              fetchImpl,
            },
            { explicitStreamFalse: true }
          ),
        localTimeoutMs,
        '9router'
      );

      const elapsedMs = Date.now() - startedAt;
      logger.info(
        `[AI Tutor] Dijawab oleh provider: 9router (${env.ninerouterModel}) dalam ${elapsedMs}ms.`
      );
      return {
        jawaban,
        provider: '9router',
        model: env.ninerouterModel,
        isDemo: false,
      };
    } catch (err: unknown) {
      const elapsedMs = Date.now() - startedAt;
      logger.warn(
        `[AI Tutor] Provider 9router (${env.ninerouterModel}) gagal setelah ${elapsedMs}ms (${summarizeError(err)}). Lanjut ke provider berikutnya.`
      );
    }
  }

  // Rantai fallback berikutnya: Gemini -> OpenAI -> DeepSeek
  const providers: Array<{
    name: Exclude<AiTutorProviderName, '9router' | 'demo'>;
    envVarName: string;
    apiKey?: string;
    model: string;
    invoke: (ctx: ProviderCallContext) => Promise<string>;
  }> = [
    {
      name: 'gemini',
      envVarName: 'GEMINI_API_KEY',
      apiKey: env.geminiApiKey,
      model: PROVIDER_MODELS.gemini,
      invoke: geminiCaller,
    },
    {
      name: 'openai',
      envVarName: 'OPENAI_API_KEY',
      apiKey: env.openaiApiKey,
      model: PROVIDER_MODELS.openai,
      invoke: (ctx) =>
        callOpenAICompatibleProvider(OPENAI_CHAT_COMPLETIONS_URL, 'OpenAI', ctx),
    },
    {
      name: 'deepseek',
      envVarName: 'DEEPSEEK_API_KEY',
      apiKey: env.deepseekApiKey,
      model: PROVIDER_MODELS.deepseek,
      invoke: (ctx) =>
        callOpenAICompatibleProvider(DEEPSEEK_CHAT_COMPLETIONS_URL, 'DeepSeek', ctx),
    },
  ];

  for (const provider of providers) {
    if (!provider.apiKey) {
      logger.info(
        `[AI Tutor] Melewati provider ${provider.name}: ${provider.envVarName} belum diisi.`
      );
      continue;
    }

    const startedAt = Date.now();
    try {
      const jawaban = await runWithTimeout(
        (signal) =>
          provider.invoke({
            apiKey: provider.apiKey!,
            model: provider.model,
            pesan,
            riwayat,
            signal,
            timeoutMs,
            fetchImpl,
          }),
        timeoutMs,
        provider.name
      );

      const elapsedMs = Date.now() - startedAt;
      logger.info(
        `[AI Tutor] Dijawab oleh provider: ${provider.name} (${provider.model}) dalam ${elapsedMs}ms.`
      );
      return {
        jawaban,
        provider: provider.name,
        model: provider.model,
        isDemo: false,
      };
    } catch (err: unknown) {
      const elapsedMs = Date.now() - startedAt;
      logger.warn(
        `[AI Tutor] Provider ${provider.name} (${provider.model}) gagal setelah ${elapsedMs}ms (${summarizeError(err)}). Lanjut ke provider berikutnya.`
      );
    }
  }

  logger.info('[AI Tutor] Dijawab oleh provider: demo (fallback lokal).');
  return {
    jawaban: getFallbackResponse(pesan),
    provider: 'demo',
    isDemo: true,
  };
}
