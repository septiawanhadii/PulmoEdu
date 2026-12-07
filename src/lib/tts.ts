/**
 * /src/lib/tts.ts
 * Utilitas Text-to-Speech (TTS) ramah anak berbasis Web Speech API (window.speechSynthesis)
 * dengan pembersihan teks markdown/emoji/piktogram, pemecahan kalimat aman Chrome,
 * antrean berurutan, dan pengaman agar tidak ada suara tumpang tindih atau status macet.
 */

export type TtsStatus = 'idle' | 'playing' | 'paused' | 'unsupported';

export interface TtsState {
  status: TtsStatus;
  activeId: string | null;
  currentChunkIndex: number;
  totalChunks: number;
  errorMessage: string | null;
}

export interface QuizOptionLike {
  id: string;
  teks: string;
}

const DEFAULT_MAX_CHUNK_LENGTH = 175;

/**
 * Membersihkan teks dari sintaks Markdown, tag HTML, emoji, simbol piktogram,
 * serta menyesuaikan singkatan/simbol sains agar terdengar alami dalam Bahasa Indonesia.
 */
export function sanitizeTextForSpeech(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  let text = raw.replace(/\r\n/g, '\n');

  // 1. Hapus blok kode bertanda ```...``` (ambil isi teks jika pendek atau buang pagar)
  text = text.replace(/```[\s\S]*?```/g, ' ');

  // 2. Ubah gambar ![alt](url) -> alt, dan tautan [label](url) -> label
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, ' $1 ');
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

  // 3. Hapus tag HTML sederhana dan decode entitas umum
  text = text.replace(/<[^>]+>/g, ' ');
  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, ' dan ')
    .replace(/&lt;/gi, ' ')
    .replace(/&gt;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  // 4. Hapus garis horizontal markdown (---, ***, ___)
  text = text.replace(/^\s*([-*_])\1{2,}\s*$/gm, '\n');

  // 5. Pastikan judul markdown (# Judul) diakhiri jeda kalimat dan hapus tanda #
  text = text.replace(/^\s*#{1,6}\s+(.+?)\s*$/gm, (_, heading: string) => {
    const trimmed = heading.trim();
    return /[.!?]$/.test(trimmed) ? `${trimmed}\n` : `${trimmed}.\n`;
  });

  // 6. Hapus penanda blockquote & list bullet/nomor di awal baris, beri jeda akhir baris
  text = text.replace(/^\s*>\s?/gm, '');
  text = text.replace(/^\s*(?:[-*•▪◦●○🔹🔸✅❌⭐🌟📌📝🎯💡🔬🧪⏱️🫁]+|\d+[.)])\s+/gm, '');

  // 7. Hapus format inline markdown (**bold**, *italic*, __bold__, _italic_, ~~strike~~, `code`)
  text = text.replace(/\*\*(.*?)\*\*/g, '$1');
  text = text.replace(/__(.*?)__/g, '$1');
  text = text.replace(/~~(.*?)~~/g, '$1');
  text = text.replace(/`([^`]+)`/g, '$1');
  text = text.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1$2');
  text = text.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1$2');

  // 8. Sesuaikan simbol ilmiah & satuan agar terbaca alami dalam Bahasa Indonesia
  text = text
    .replace(/O₂/g, 'O2')
    .replace(/CO₂/g, 'CO2')
    .replace(/H₂O/g, 'H2O')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/₄/g, '4')
    .replace(/(\b\d+\s*[-–—]\s*\d+)\s*kali\/menit/gi, '$1 kali per menit')
    .replace(/\bkali\/menit\b/gi, 'kali per menit')
    .replace(/\bx\/menit\b/gi, 'kali per menit')
    .replace(/\bs\/d\b/gi, 'sampai dengan')
    .replace(/\s+&\s+/g, ' dan ');

  // 9. Hapus emoji, piktogram, panah, simbol dekoratif, dan karakter penggabung emoji
  text = text.replace(
    /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u200D\uFE0E\uFE0F\u20E3]/gu,
    ' '
  );
  text = text.replace(/[➔➜➝➞→←↑↓↔↕•▪▫●○◆◇★☆✓✔✕✖✗✘▶⏸⏹🔊🔇⚡]/g, ' ');

  // 10. Ganti elipsis "..." yang sering muncul di akhir batang soal menjadi jeda halus
  text = text.replace(/\.{2,}|…/g, ', ');

  // 11. Ubah jeda baris antar paragraf/poin menjadi titik bila belum ada tanda baca akhir
  const lines = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0 && /[A-Za-z0-9]/.test(line));

  const joined = lines
    .map((line) => (/[.!?]$/.test(line) ? line : `${line}.`))
    .join(' ');

  // 12. Rapikan spasi dan tanda baca ganda
  return joined
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/([.,!?;:])\1+/g, '$1')
    .replace(/,\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Memecah teks bersih menjadi potongan seukuran kalimat agar aman dari
 * pemotongan utterance panjang di Chrome/Web Speech API.
 */
export function splitIntoSpeechChunks(
  inputText: string,
  maxChunkLength: number = DEFAULT_MAX_CHUNK_LENGTH
): string[] {
  const cleaned = inputText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const limit = Math.max(40, maxChunkLength);

  // Pisahkan pada akhir kalimat (. ! ?) yang diikuti spasi atau akhir string
  const rawSentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];

  const pushLongSegment = (segment: string) => {
    if (segment.length <= limit) {
      chunks.push(segment);
      return;
    }

    // Coba pecah pada tanda baca klausa (; : ,) terlebih dahulu
    const clauses = segment
      .split(/(?<=[;:,])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    let buffer = '';
    for (const clause of clauses) {
      if (clause.length > limit) {
        if (buffer) {
          chunks.push(buffer);
          buffer = '';
        }
        // Pecah per kata bila satu klausa masih terlalu panjang
        const words = clause.split(/\s+/).filter(Boolean);
        let wordBuf = '';
        for (const word of words) {
          if (!wordBuf) {
            wordBuf = word;
          } else if (wordBuf.length + 1 + word.length <= limit) {
            wordBuf = `${wordBuf} ${word}`;
          } else {
            chunks.push(wordBuf);
            wordBuf = word;
          }
        }
        if (wordBuf) chunks.push(wordBuf);
      } else if (!buffer) {
        buffer = clause;
      } else if (buffer.length + 1 + clause.length <= limit) {
        buffer = `${buffer} ${clause}`;
      } else {
        chunks.push(buffer);
        buffer = clause;
      }
    }

    if (buffer) {
      chunks.push(buffer);
    }
  };

  for (const sentence of rawSentences) {
    pushLongSegment(sentence);
  }

  return chunks;
}

/**
 * Menyusun teks ucapan alami untuk satu soal kuis beserta seluruh pilihan jawabannya.
 */
export function formatQuizQuestionForSpeech(
  pertanyaan: string,
  pilihan: QuizOptionLike[],
  nomorSoal?: number
): string {
  const prefix = typeof nomorSoal === 'number' ? `Soal ${nomorSoal}. ` : '';
  const soalClean = sanitizeTextForSpeech(pertanyaan);
  const pilihanParts = pilihan.map((opt) => {
    const label = opt.id.trim().toUpperCase();
    const teks = sanitizeTextForSpeech(opt.teks).replace(/\.$/, '');
    return `Pilihan ${label}: ${teks}.`;
  });

  return `${prefix}${soalClean} ${pilihanParts.join(' ')}`.replace(/\s{2,}/g, ' ').trim();
}

// ── Browser Web Speech API Singleton Controller ──────────────────────────

type TtsListener = (state: TtsState) => void;

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

class SpeechQueueController {
  private state: TtsState = {
    status: 'idle',
    activeId: null,
    currentChunkIndex: 0,
    totalChunks: 0,
    errorMessage: null,
  };

  private listeners = new Set<TtsListener>();
  private chunks: string[] = [];
  private sessionToken = 0;
  private lifecycleBound = false;
  private cachedVoice: SpeechSynthesisVoice | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;

  constructor() {
    this.bindLifecycleCleanup();
  }

  private bindLifecycleCleanup(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const handleLeave = () => {
      this.stop();
    };

    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('beforeunload', handleLeave);
    document.addEventListener('astro:before-swap', handleLeave);

    if (isSpeechSynthesisSupported()) {
      const loadVoices = () => {
        this.cachedVoice = this.pickIndonesianVoice();
      };
      loadVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    }
  }

  private pickIndonesianVoice(): SpeechSynthesisVoice | null {
    if (!isSpeechSynthesisSupported()) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (voices.length === 0) return null;

    // Prioritaskan suara exact id-ID lalu prefix id
    const exactId = voices.find((v) => v.lang.toLowerCase() === 'id-id');
    if (exactId) return exactId;

    const prefixId = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
    if (prefixId) return prefixId;

    return null;
  }

  private emit(partial: Partial<TtsState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  getState(): TtsState {
    if (typeof window !== 'undefined' && !isSpeechSynthesisSupported()) {
      return {
        status: 'unsupported',
        activeId: null,
        currentChunkIndex: 0,
        totalChunks: 0,
        errorMessage: 'Browser ini belum mendukung fitur baca suara.',
      };
    }
    return this.state;
  }

  subscribe(listener: TtsListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Memulai pembacaan teks baru; selalu membatalkan ucapan yang sedang berjalan
   * agar tidak pernah tumpang tindih.
   */
  speak(activeId: string, rawText: string, options?: { alreadySanitized?: boolean; rate?: number }): boolean {
    if (!isSpeechSynthesisSupported()) {
      this.emit({
        status: 'unsupported',
        activeId: null,
        currentChunkIndex: 0,
        totalChunks: 0,
        errorMessage: 'Browser ini belum mendukung fitur baca suara.',
      });
      return false;
    }

    const cleaned = options?.alreadySanitized ? rawText.trim() : sanitizeTextForSpeech(rawText);
    const chunks = splitIntoSpeechChunks(cleaned);

    // Batalkan ucapan lama terlebih dahulu
    this.sessionToken += 1;
    const token = this.sessionToken;
    this.clearActiveUtterance();
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Abaikan jika browser melempar error saat cancel pada queue kosong
    }

    if (chunks.length === 0) {
      this.chunks = [];
      this.emit({
        status: 'idle',
        activeId: null,
        currentChunkIndex: 0,
        totalChunks: 0,
        errorMessage: 'Tidak ada teks yang dapat dibacakan.',
      });
      return false;
    }

    this.chunks = chunks;
    this.emit({
      status: 'playing',
      activeId,
      currentChunkIndex: 0,
      totalChunks: chunks.length,
      errorMessage: null,
    });

    this.speakChunkAt(0, token, activeId, options?.rate ?? 0.95);
    return true;
  }

  private speakChunkAt(index: number, token: number, activeId: string, rate: number): void {
    if (token !== this.sessionToken) return;
    if (index >= this.chunks.length) {
      this.activeUtterance = null;
      this.chunks = [];
      this.emit({
        status: 'idle',
        activeId: null,
        currentChunkIndex: 0,
        totalChunks: 0,
        errorMessage: null,
      });
      return;
    }

    if (!isSpeechSynthesisSupported()) {
      this.resetToIdle('Browser tidak mendukung fitur baca suara.');
      return;
    }

    this.emit({
      status: 'playing',
      activeId,
      currentChunkIndex: index,
      totalChunks: this.chunks.length,
      errorMessage: null,
    });

    const utterance = new window.SpeechSynthesisUtterance(this.chunks[index]);
    utterance.lang = 'id-ID';
    utterance.rate = rate;
    utterance.pitch = 1.0;

    const voice = this.cachedVoice || this.pickIndonesianVoice();
    if (voice) {
      this.cachedVoice = voice;
      utterance.voice = voice;
    }

    // Simpan referensi utterance agar tidak di-garbage-collect oleh Chrome sebelum onend
    this.activeUtterance = utterance;

    utterance.onend = () => {
      if (token !== this.sessionToken) return;
      this.speakChunkAt(index + 1, token, activeId, rate);
    };

    utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
      if (token !== this.sessionToken) return;
      const errCode = event?.error;
      // Pembatalan normal tidak perlu pesan error
      if (errCode === 'canceled' || errCode === 'interrupted') {
        this.resetToIdle(null);
        return;
      }
      this.resetToIdle('Suara tidak dapat diputar. Coba tekan Dengarkan lagi.');
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      if (token === this.sessionToken) {
        this.resetToIdle('Gagal memulai pembacaan suara.');
      }
    }
  }

  pause(): void {
    if (!isSpeechSynthesisSupported()) return;
    if (this.state.status !== 'playing') return;

    try {
      window.speechSynthesis.pause();
    } catch {
      // Tetap ubah status lokal agar kontrol responsif
    }
    this.emit({ status: 'paused' });
  }

  resume(): void {
    if (!isSpeechSynthesisSupported()) return;
    if (this.state.status !== 'paused' || !this.state.activeId) return;

    const synth = window.speechSynthesis;
    if (synth.paused) {
      try {
        synth.resume();
        this.emit({ status: 'playing' });
        return;
      } catch {
        // Lanjut ke pemulihan dari chunk aktif
      }
    }

    // Fallback aman bila browser sempat membatalkan antrean saat dijeda:
    // ulangi dari kalimat aktif tanpa macet
    const currentId = this.state.activeId;
    const resumeIndex = this.state.currentChunkIndex;
    this.sessionToken += 1;
    const token = this.sessionToken;
    try {
      synth.cancel();
    } catch {
      // Abaikan
    }
    this.speakChunkAt(resumeIndex, token, currentId, 0.95);
  }

  stop(): void {
    this.sessionToken += 1;
    this.clearActiveUtterance();
    this.chunks = [];
    if (isSpeechSynthesisSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Abaikan error cancel
      }
    }
    this.emit({
      status: isSpeechSynthesisSupported() ? 'idle' : 'unsupported',
      activeId: null,
      currentChunkIndex: 0,
      totalChunks: 0,
      errorMessage: null,
    });
  }

  stopIfActive(activeId: string): void {
    if (this.state.activeId === activeId) {
      this.stop();
    }
  }

  private clearActiveUtterance(): void {
    if (this.activeUtterance) {
      this.activeUtterance.onend = null;
      this.activeUtterance.onerror = null;
      this.activeUtterance = null;
    }
  }

  private resetToIdle(errorMessage: string | null): void {
    this.clearActiveUtterance();
    this.chunks = [];
    this.emit({
      status: 'idle',
      activeId: null,
      currentChunkIndex: 0,
      totalChunks: 0,
      errorMessage,
    });
  }
}

export const speechController = new SpeechQueueController();
