import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { fadeUp } from '@/lib/animations';
import { speechController, type TtsState } from '@/lib/tts';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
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
  const [isDemo, setIsDemo] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [ttsState, setTtsState] = useState<TtsState>(() => speechController.getState());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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
      const current = speechController.getState();
      if (current.activeId?.startsWith('tutor-')) {
        speechController.stop();
      }
    };
  }, []);

  // Auto-scroll ke pesan terbaru
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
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
      });

      const data = (await res.json()) as { jawaban?: string; isDemo?: boolean; error?: string };

      setIsDemo(Boolean(data.isDemo));

      const assistantMessage: Message = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: data.jawaban || 'Maaf, Pak Alvi sedang tidak bisa menjawab. Coba lagi ya! 😊',
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch {
      const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (offlineNow) {
        setIsOnline(false);
      }
      const errorMessage: Message = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: offlineNow
          ? 'Kamu sedang offline. Pak Alvi tidak bisa menjawab saat offline karena membutuhkan koneksi internet ke layanan AI (9Router). Sambungkan internet dulu ya!'
          : 'Ups! Koneksi ke layanan AI Pak Alvi sedang terganggu. Pastikan internet terhubung lalu coba tanyakan lagi ya! 😅',
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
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
    <div className="flex flex-col h-[600px] max-h-[80vh] bg-plm-surface rounded-2xl shadow-xl border border-plm-accent-muted/20 overflow-hidden">
      {/* Header Chat */}
      <div className="bg-plm-accent px-5 py-4 flex items-center gap-3 shrink-0">
        <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-xl shrink-0">
          🧑‍🏫
        </div>
        <div>
          <h3 className="text-white font-bold text-sm font-display">Pak Alvi — AI Tutor</h3>
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isOnline ? 'bg-plm-warning animate-pulse' : 'bg-plm-error'
              }`}
            />
            <span className="text-white/80 text-[11px]">
              {!isOnline
                ? 'Offline • Butuh koneksi internet'
                : isTyping
                ? 'Sedang mengetik...'
                : 'Online • Siap membantu'}
            </span>
          </div>
        </div>
        {!isOnline ? (
          <span className="ml-auto text-[10px] font-bold bg-plm-error/90 text-white px-2.5 py-1 rounded-full">
            Offline
          </span>
        ) : (
          isDemo && (
            <span className="ml-auto text-[10px] font-bold bg-white/20 text-white px-2 py-1 rounded-full">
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
              <a href="/modul" className="underline font-semibold text-plm-accent">
                Materi Modul
              </a>
              ,{' '}
              <a href="/simulasi-napas" className="underline font-semibold text-plm-accent">
                Simulasi Napas
              </a>
              , atau mengerjakan kuis!
            </p>
          </div>
        </div>
      )}

      {/* Area Pesan */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 scroll-smooth">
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
                  ? 'bg-plm-accent/20 text-plm-accent'
                  : 'bg-plm-warning/20 text-plm-text'
              }`}>
                {msg.role === 'assistant' ? '🧑‍🏫' : '🧒'}
              </div>

              {/* Bubble Pesan */}
              <div className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                msg.role === 'assistant'
                  ? 'bg-plm-bg border border-plm-accent-muted/20 text-plm-text rounded-tl-none'
                  : 'bg-plm-accent text-white rounded-tr-none'
              }`}>
                <p
                  dangerouslySetInnerHTML={{ __html: parseMarkdownBold(msg.content) }}
                  className="font-sans"
                />
                <div className="flex items-center justify-between gap-2 mt-2">
                  <span suppressHydrationWarning className={`text-[10px] ${
                    msg.role === 'assistant' ? 'text-plm-text-muted' : 'text-white/60'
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
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        isReadingThis
                          ? 'bg-plm-error/10 border-plm-error text-plm-error'
                          : 'bg-plm-surface hover:bg-plm-accent/10 border-plm-accent-muted/35 text-plm-accent'
                      }`}
                    >
                      <span aria-hidden="true">{isReadingThis ? '⏹' : '🔊'}</span>
                      <span>{isReadingThis ? 'Berhenti' : 'Dengarkan'}</span>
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
            <div className="w-8 h-8 rounded-full bg-plm-accent/20 flex items-center justify-center text-sm shrink-0">
              🧑‍🏫
            </div>
            <div className="bg-plm-bg border border-plm-accent-muted/20 rounded-2xl rounded-tl-none px-4 py-3 flex items-center gap-1">
              <span className="w-2 h-2 bg-plm-accent rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-2 h-2 bg-plm-accent rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-2 h-2 bg-plm-accent rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </motion.div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested Questions */}
      {messages.length <= 2 && (
        <div className="px-4 pb-2 shrink-0">
          <p className="text-[10px] font-bold uppercase text-plm-text-muted tracking-wider mb-2">
            Coba tanya:
          </p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.slice(0, 3).map((q) => (
              <button
                key={q}
                type="button"
                disabled={!isOnline || isTyping}
                onClick={() => sendMessage(q)}
                className="text-xs font-semibold text-plm-accent bg-plm-accent/10 hover:bg-plm-accent/20 border border-plm-accent/20 px-3 py-1.5 rounded-full transition min-h-[32px] disabled:opacity-45 disabled:cursor-not-allowed"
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
          <input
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
            className="flex-1 border border-plm-accent-muted/30 rounded-xl px-4 py-2.5 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-plm-accent transition disabled:opacity-60 min-h-[44px]"
          />
          <button
            type="button"
            onClick={() => sendMessage(input)}
            disabled={!isOnline || !input.trim() || isTyping}
            aria-label="Kirim pertanyaan ke Pak Alvi"
            className="w-11 h-11 bg-plm-accent hover:bg-plm-accent-muted text-white rounded-xl flex items-center justify-center transition shrink-0 disabled:opacity-50 active:scale-95"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
              <path d="M3.105 2.288a.75.75 0 0 0-.826.95l1.703 5.882H13.5a.75.75 0 0 1 0 1.5H3.982l-1.703 5.882a.75.75 0 0 0 .826.95 28.896 28.896 0 0 0 15.293-7.154.75.75 0 0 0 0-1.115A28.897 28.897 0 0 0 3.105 2.288Z" />
            </svg>
          </button>
        </div>
        <p className="text-[10px] text-plm-text-muted text-center mt-1.5">
          {isOnline
            ? 'Pak Alvi hanya menjawab topik Sistem Pernapasan Manusia 🫁'
            : 'Mode Offline: AI Tutor akan aktif kembali otomatis begitu perangkat online 📡'}
        </p>
      </div>
    </div>
  );
}
