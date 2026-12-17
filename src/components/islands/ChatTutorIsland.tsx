import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { fadeUp } from '@/lib/animations';
import { speechController, type TtsState } from '@/lib/tts';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  retryQuestion?: string;
}

const SUGGESTED_QUESTIONS = [
  'Apa fungsi alveolus?',
  'Bagaimana cara diafragma bekerja?',
  'Apa penyebab asma?',
  'Berapa laju napas normal?',
  'Apa perbedaan bronkus dan bronkiolus?',
  'Kenapa kita perlu menjaga kesehatan paru-paru?',
];

const WELCOME_MESSAGE: Message = {
  id: 'welcome',
  role: 'assistant',
  content: 'Halo! Saya **Pak Alvi** 👋 Saya guru AI yang siap membantu kamu belajar tentang **Sistem Pernapasan Manusia**. Tanyakan apa saja tentang paru-paru, cara bernapas, atau organ pernapasan ya! 🫁',
  timestamp: new Date(),
};

function parseMarkdownBold(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  return escaped.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
}

export default function ChatTutorIsland() {
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [waitStage, setWaitStage] = useState<0 | 1 | 2>(0);
  const [isDemo, setIsDemo] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [ttsState, setTtsState] = useState<TtsState>(() => speechController.getState());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const waitTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const syncOnlineStatus = () => {
      if (typeof navigator !== 'undefined') {
        setIsOnline(navigator.onLine !== false);
      }
    };
    syncOnlineStatus();
    window.addEventListener('online', syncOnlineStatus);
    window.addEventListener('offline', syncOnlineStatus);

    const unsubscribe = speechController.subscribe(setTtsState);
    return () => {
      window.removeEventListener('online', syncOnlineStatus);
      window.removeEventListener('offline', syncOnlineStatus);
      unsubscribe();
      abortRef.current?.abort();
      waitTimersRef.current.forEach(clearTimeout);
      const current = speechController.getState();
      if (current.activeId?.startsWith('tutor-')) {
        speechController.stop();
      }
    };
  }, []);

  // Auto-scroll ke pesan terbaru
  useEffect(() => {
    const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    messagesEndRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [messages, isTyping]);

  const handleToggleReadMessage = (msg: Message) => {
    const speechId = `tutor-${msg.id}`;
    const isReadingThis =
      ttsState.activeId === speechId &&
      (ttsState.status === 'playing' || ttsState.status === 'paused');

    if (isReadingThis) {
      speechController.stop();
    } else {
      speechController.speak(speechId, msg.content);
    }
  };

  const waitText =
    waitStage === 2
      ? 'Masih berpikir… kadang butuh waktu agak lama, tunggu sebentar lagi ya.'
      : waitStage === 1
      ? 'Pak Alvi sedang berpikir, tunggu sebentar ya…'
      : 'Sedang mengetik...';

  const cancelWaiting = () => {
    abortRef.current?.abort();
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;

    // Jujur saat offline: jangan diam-diam memberi jawaban mode demo
    if (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setIsOnline(false);
      return;
    }

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsTyping(true);
    setWaitStage(0);
    waitTimersRef.current.forEach(clearTimeout);
    waitTimersRef.current = [
      setTimeout(() => setWaitStage(1), 8000),
      setTimeout(() => setWaitStage(2), 25000),
    ];
    const controller = new AbortController();
    abortRef.current = controller;

    // Bangun riwayat untuk konteks API (max 10 pesan terakhir)
    const riwayat = messages
      .slice(-10)
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const res = await fetch('/api/ai-tutor', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pesan: trimmed, riwayat }),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`Server Pak Alvi menjawab ${res.status}`);
      }

      const data = (await res.json()) as { jawaban?: string; isDemo?: boolean; error?: string };

      setIsDemo(Boolean(data.isDemo));

      const assistantMessage: Message = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: data.jawaban || 'Maaf, Pak Alvi sedang tidak bisa menjawab. Coba lagi ya! 😊',
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // Dibatalkan anak: kembalikan pertanyaannya ke kotak input.
        setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
        setInput(trimmed);
      } else {
        const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (offlineNow) {
          setIsOnline(false);
        }
        const errorMessage: Message = {
          id: `error-${Date.now()}`,
          role: 'assistant',
          content: offlineNow
            ? 'Kamu sedang offline. Pak Alvi tidak bisa menjawab saat offline karena membutuhkan koneksi internet ke layanan AI (9Router). Sambungkan internet dulu ya!'
            : 'Ups! Pak Alvi sedang tidak bisa menjawab sekarang. Tidak apa-apa, coba tanyakan lagi ya! 😅',
          timestamp: new Date(),
          retryQuestion: offlineNow ? undefined : trimmed,
        };
        setMessages((prev) => [...prev, errorMessage]);
      }
    } finally {
      waitTimersRef.current.forEach(clearTimeout);
      waitTimersRef.current = [];
      abortRef.current = null;
      setWaitStage(0);
      setIsTyping(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const isTtsUnsupported = ttsState.status === 'unsupported';

  return (
    <div className="flex flex-col h-[600px] max-h-[80vh] bg-plm-surface rounded-[28px] border border-plm-accent-muted/20 overflow-hidden">
      {/* Header Chat */}
      <div className="bg-[rgb(var(--plm-accent-strong))] px-5 py-4 flex items-center gap-3 shrink-0">
        <picture className="contents"><source media="(prefers-reduced-motion: reduce)" srcSet="/mascot/pak-alvi-teacher.png" /><img src="/mascot/pak-alvi-teacher.webp" alt="" width="48" height="48" loading="lazy" className="w-12 h-auto shrink-0" /></picture>
        <div>
          <h3 className="text-white font-bold text-sm font-display">Pak Alvi — AI Tutor</h3>
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isOnline ? 'bg-plm-warning animate-pulse' : 'bg-plm-error'
              }`}
            />
            <span className="text-white text-xs">
              {!isOnline
                ? 'Offline, butuh koneksi internet'
                : isTyping
                ? waitText
                : 'Online, siap membantu'}
            </span>
          </div>
        </div>
        {!isOnline ? (
          <span className="ml-auto text-xs font-bold bg-[rgb(var(--plm-error-strong))] text-white px-2.5 py-1 rounded-full">
            Offline
          </span>
        ) : (
          isDemo && (
            <span className="ml-auto text-xs font-bold bg-white text-[rgb(var(--plm-accent-strong))] px-2.5 py-1 rounded-full">
              Mode Demo
            </span>
          )
        )}
      </div>

      {/* Pemberitahuan Jujur saat Offline */}
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="bg-plm-warning/25 border-b border-plm-warning px-4 py-3 text-xs text-plm-text flex items-start gap-2.5 shrink-0"
        >
          <span aria-hidden="true" className="text-base leading-none mt-0.5">
            📡
          </span>
          <div className="space-y-0.5">
            <p className="font-bold">Pak Alvi tidak bisa menjawab saat offline</p>
            <p className="text-plm-text-muted leading-relaxed">
              AI Tutor membutuhkan koneksi internet ke layanan AI (9Router) untuk menjawab pertanyaanmu.
              Sambil menunggu koneksi kembali, kamu tetap bisa membuka{' '}
              <a href="/modul" className="underline font-semibold text-[rgb(var(--plm-accent-strong))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] rounded">
                Materi Modul
              </a>
              ,{' '}
              <a href="/simulasi-napas" className="underline font-semibold text-[rgb(var(--plm-accent-strong))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] rounded">
                Simulasi Napas
              </a>
              , atau mengerjakan kuis!
            </p>
          </div>
        </div>
      )}

      {isOnline && isDemo && (
        <div role="status" aria-live="polite" className="bg-plm-warning/25 border-b border-plm-warning px-4 py-3 text-xs text-plm-text shrink-0">
          <p className="font-bold">Mode Demo aktif</p>
          <p className="text-plm-text-muted leading-relaxed">Layanan AI Pak Alvi belum tersambung, jadi jawaban yang tampil adalah jawaban contoh. Untuk belajar tetap gunakan materi modul.</p>
        </div>
      )}

      {/* Area Pesan */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3" role="log" aria-live="polite" aria-label="Percakapan dengan Pak Alvi">
        {messages.map((msg) => {
          const speechId = `tutor-${msg.id}`;
          const isReadingThis =
            ttsState.activeId === speechId &&
            (ttsState.status === 'playing' || ttsState.status === 'paused');

          return (
            <motion.div
              key={msg.id}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className={`flex gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
            >
              {/* Avatar */}
              <div className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-sm font-bold ${
                msg.role === 'assistant'
                  ? 'bg-plm-accent/15 text-[rgb(var(--plm-accent-strong))]'
                  : 'bg-plm-warning/20 text-plm-text'
              }`}>
                {msg.role === 'assistant' ? 'PA' : 'Kamu'}
              </div>

              {/* Bubble Pesan */}
              <div className={`max-w-[82%] rounded-[28px] px-4 py-3 text-sm leading-relaxed ${
                msg.role === 'assistant'
                  ? 'bg-plm-bg border border-plm-accent-muted/20 text-plm-text rounded-tl-none'
                  : 'bg-[rgb(var(--plm-accent-strong))] text-white rounded-tr-none'
              }`}>
                <p
                  dangerouslySetInnerHTML={{ __html: parseMarkdownBold(msg.content) }}
                  className="font-sans"
                />
                <div className="flex items-center justify-between gap-2 mt-2">
                  <span suppressHydrationWarning className={`text-xs ${
                    msg.role === 'assistant' ? 'text-plm-text-muted' : 'text-white'
                  }`}>
                    {msg.timestamp.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                  </span>

                  {msg.role === 'assistant' && (
                    <button
                      type="button"
                      disabled={isTtsUnsupported}
                      onClick={() => handleToggleReadMessage(msg)}
                      aria-label={
                        isReadingThis
                          ? 'Hentikan pembacaan jawaban Pak Alvi'
                          : 'Dengarkan jawaban Pak Alvi'
                      }
                      title={
                        isTtsUnsupported
                          ? 'Browser belum mendukung fitur baca suara'
                          : isReadingThis
                          ? 'Hentikan pembacaan'
                          : 'Dengarkan jawaban ini'
                      }
                      className={`inline-flex min-h-[44px] items-center gap-1 px-3 py-1 rounded-full border text-xs font-bold transition motion-reduce:transition-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] ${
                        isReadingThis
                          ? 'bg-plm-error/10 border-[rgb(var(--plm-error-strong))] text-[rgb(var(--plm-error-strong))]'
                          : 'bg-plm-surface hover:bg-plm-accent/10 border-plm-accent-muted/35 text-[rgb(var(--plm-accent-strong))]'
                      }`}
                    >
                      <span aria-hidden="true">{isReadingThis ? '⏹' : '🔊'}</span>
                      <span>{isReadingThis ? 'Berhenti' : 'Dengarkan'}</span>
                    </button>
                  )}
                  {msg.retryQuestion && (
                    <button
                      type="button"
                      disabled={isTyping || !isOnline}
                      onClick={() => sendMessage(msg.retryQuestion!)}
                      className="inline-flex min-h-[44px] items-center gap-1 px-3 py-1 rounded-full border border-plm-accent-muted/35 bg-plm-surface hover:bg-plm-accent/10 text-xs font-bold text-[rgb(var(--plm-accent-strong))] transition motion-reduce:transition-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))]"
                    >
                      <span aria-hidden="true">↻</span>
                      <span>Coba lagi</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}

        {/* Typing Indicator */}
        {isTyping && (
          <motion.div variants={fadeUp} initial="hidden" animate="visible" className="flex gap-2 flex-row">
            <div className="w-8 h-8 rounded-full bg-plm-accent/15 text-[rgb(var(--plm-accent-strong))] flex items-center justify-center text-xs font-bold shrink-0" aria-hidden="true">PA</div>
            <div className="bg-plm-bg border border-plm-accent-muted/20 rounded-[28px] rounded-tl-none px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2" role="status" aria-live="polite" aria-label={waitText}>
              <span className="flex items-center gap-1" aria-hidden="true">
                <span className="w-2 h-2 bg-[rgb(var(--plm-accent-strong))] rounded-full animate-bounce motion-reduce:animate-none" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 bg-[rgb(var(--plm-accent-strong))] rounded-full animate-bounce motion-reduce:animate-none" style={{ animationDelay: '150ms' }} />
                <span className="w-2 h-2 bg-[rgb(var(--plm-accent-strong))] rounded-full animate-bounce motion-reduce:animate-none" style={{ animationDelay: '300ms' }} />
              </span>
              <span className="text-xs text-plm-text-muted">{waitText}</span>
              <button
                type="button"
                onClick={cancelWaiting}
                className="inline-flex min-h-[44px] items-center px-3 py-1 rounded-full border border-[rgb(var(--plm-error-strong))] bg-plm-surface hover:bg-plm-error/10 text-xs font-bold text-[rgb(var(--plm-error-strong))] transition motion-reduce:transition-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-error-strong))]"
              >
                Batalkan
              </button>
            </div>
          </motion.div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Questions */}
      {messages.length <= 2 && (
        <div className="px-4 pb-2 shrink-0">
          <p className="text-xs font-bold uppercase text-plm-text-muted tracking-wider mb-2">
            Coba tanya:
          </p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.slice(0, 3).map((q) => (
              <button
                key={q}
                type="button"
                disabled={!isOnline || isTyping}
                onClick={() => sendMessage(q)}
                className="text-xs font-semibold text-[rgb(var(--plm-accent-strong))] bg-plm-accent/10 hover:bg-plm-accent/20 border border-plm-accent/30 px-4 py-2 rounded-full transition motion-reduce:transition-none min-h-[44px] disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))]"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input Area */}
      <div className="border-t border-plm-accent-muted/20 p-3 shrink-0">
        <div className="flex gap-2 items-center">
          <label htmlFor="tutor-input" className="sr-only">Pertanyaan untuk Pak Alvi</label>
          <input
            id="tutor-input"
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isOnline
                ? 'Tanyakan sesuatu tentang pernapasan...'
                : 'Butuh koneksi internet untuk bertanya ke Pak Alvi...'
            }
            disabled={!isOnline || isTyping}
            className="flex-1 border border-plm-accent-muted/30 rounded-full px-4 py-2.5 text-sm text-plm-text bg-plm-bg focus:outline-none focus:ring-2 focus:ring-[rgb(var(--plm-accent-strong))] transition motion-reduce:transition-none disabled:opacity-60 min-h-[44px]"
          />
          <button
            type="button"
            onClick={() => sendMessage(input)}
            disabled={!isOnline || !input.trim() || isTyping}
            aria-label="Kirim pertanyaan ke Pak Alvi"
            className="w-11 h-11 min-w-[44px] min-h-[44px] bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white rounded-full flex items-center justify-center transition motion-reduce:transition-none shrink-0 disabled:opacity-50 active:scale-95 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
              <path d="M3.105 2.288a.75.75 0 0 0-.826.95l1.703 5.882H13.5a.75.75 0 0 1 0 1.5H3.982l-1.703 5.882a.75.75 0 0 0 .826.95 28.896 28.896 0 0 0 15.293-7.154.75.75 0 0 0 0-1.115A28.897 28.897 0 0 0 3.105 2.288Z" />
            </svg>
          </button>
        </div>
        <p className="text-xs text-plm-text-muted text-center mt-1.5">
          {isOnline
            ? isDemo ? 'Mode Demo: jawaban contoh karena layanan AI belum tersambung, bukan jawaban AI langsung.' : 'Pak Alvi hanya menjawab topik Sistem Pernapasan Manusia.'
            : 'Mode Offline: AI Tutor aktif kembali begitu perangkat online.'}
        </p>
      </div>
    </div>
  );
}
