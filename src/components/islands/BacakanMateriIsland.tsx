import { useEffect, useState } from 'react';
import { speechController, type TtsState } from '@/lib/tts';

interface Props {
  materiId: string;
  judul: string;
  kontenTeks: string;
  label?: string;
  compact?: boolean;
}

export default function BacakanMateriIsland({
  materiId,
  judul,
  kontenTeks,
  label = 'Dengarkan Materi',
  compact = false,
}: Props) {
  const playerId = `materi-${materiId}`;
  const [ttsState, setTtsState] = useState<TtsState>(() => speechController.getState());

  useEffect(() => {
    const unsubscribe = speechController.subscribe(setTtsState);
    return () => {
      unsubscribe();
      speechController.stopIfActive(playerId);
    };
  }, [playerId]);

  const isUnsupported = ttsState.status === 'unsupported';
  const isThisActive = ttsState.activeId === playerId;
  const isPlaying = isThisActive && ttsState.status === 'playing';
  const isPaused = isThisActive && ttsState.status === 'paused';

  const handlePlay = () => {
    const fullText = `${judul}. ${kontenTeks}`;
    speechController.speak(playerId, fullText);
  };

  const handlePauseOrResume = () => {
    if (isPlaying) {
      speechController.pause();
    } else if (isPaused) {
      speechController.resume();
    }
  };

  const handleStop = () => {
    speechController.stop();
  };

  const statusText = (() => {
    if (isUnsupported) {
      return 'Browser ini belum mendukung fitur baca suara.';
    }
    if (isPlaying) {
      return ttsState.totalChunks > 1
        ? `Sedang membacakan... (Bagian ${ttsState.currentChunkIndex + 1} dari ${ttsState.totalChunks})`
        : 'Sedang membacakan...';
    }
    if (isPaused) {
      return ttsState.totalChunks > 1
        ? `Dijeda pada bagian ${ttsState.currentChunkIndex + 1} dari ${ttsState.totalChunks}`
        : 'Pembacaan dijeda';
    }
    if (ttsState.errorMessage && !ttsState.activeId) {
      return ttsState.errorMessage;
    }
    return 'Siap dibacakan dalam Bahasa Indonesia';
  })();

  return (
    <div
      role="region"
      aria-label={label}
      className={`rounded-[28px] border transition-colors motion-reduce:transition-none ${
        isPlaying
          ? 'bg-plm-accent/10 border-plm-accent shadow-sm'
          : isPaused
          ? 'bg-plm-warning/15 border-plm-warning'
          : 'bg-plm-bg border-plm-accent-muted/30'
      } ${compact ? 'p-3.5' : 'p-4 sm:p-5'}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Status & Label */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-lg ${
              isPlaying
                ? 'bg-[rgb(var(--plm-accent-strong))] text-white animate-pulse motion-reduce:animate-none'
                : isPaused
                ? 'bg-plm-warning text-plm-text'
                : 'bg-plm-accent/15 text-[rgb(var(--plm-accent-strong))]'
            }`}
            aria-hidden="true"
          >
            {isPlaying ? '🔊' : isPaused ? '⏸️' : '🎧'}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold font-display text-plm-text">{label}</span>
              {isPlaying && (
                <span className="inline-flex items-center gap-1 text-xs font-bold bg-[rgb(var(--plm-accent-strong))] text-white px-2 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping motion-reduce:animate-none" />
                  Membacakan
                </span>
              )}
              {isPaused && (
                <span className="inline-flex items-center text-xs font-bold bg-plm-warning text-plm-text px-2 py-0.5 rounded-full">
                  Dijeda
                </span>
              )}
            </div>
            <p className="text-xs text-plm-text-muted mt-0.5" aria-live="polite">
              {statusText}
            </p>
          </div>
        </div>

        {/* Kontrol Putar / Jeda-Lanjut / Berhenti */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {!isPlaying && !isPaused ? (
            <button
              type="button"
              disabled={isUnsupported}
              onClick={handlePlay}
              aria-label={`Dengarkan ${judul}`}
              className="inline-flex items-center justify-center gap-2 bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition motion-reduce:transition-none shadow-sm active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
            >
              <span aria-hidden="true">▶</span>
              <span>Dengarkan</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handlePauseOrResume}
                aria-label={isPlaying ? 'Jeda pembacaan materi' : 'Lanjutkan pembacaan materi'}
                className="inline-flex items-center justify-center gap-1.5 bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition motion-reduce:transition-none shadow-sm active:scale-[0.98] min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
              >
                <span aria-hidden="true">{isPlaying ? '⏸' : '▶'}</span>
                <span>{isPlaying ? 'Jeda' : 'Lanjut'}</span>
              </button>
              <button
                type="button"
                onClick={handleStop}
                aria-label="Hentikan pembacaan materi"
                className="inline-flex items-center justify-center gap-1.5 bg-plm-surface hover:bg-plm-error/10 text-[rgb(var(--plm-error-strong))] font-semibold text-xs sm:text-sm px-4 py-2.5 rounded-xl border border-plm-error/40 transition motion-reduce:transition-none active:scale-[0.98] min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
              >
                <span aria-hidden="true">⏹</span>
                <span>Berhenti</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
