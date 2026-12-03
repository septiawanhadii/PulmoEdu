import { useMemo, useState } from 'react';
import type { FlashcardItem } from '@/lib/materi-flashcards';

interface Props {
  cards: FlashcardItem[];
  modulJudul: string;
  currentTopicId: string;
}

export default function FlashcardMateriIsland({
  cards,
  modulJudul,
  currentTopicId,
}: Props) {
  const [scopeMode, setScopeMode] = useState<'modul' | 'topik'>('modul');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [knownIds, setKnownIds] = useState<string[]>([]);

  const topicCards = useMemo(
    () => cards.filter((c) => c.topicId === currentTopicId),
    [cards, currentTopicId]
  );

  const hasMultipleTopics = cards.length > topicCards.length && topicCards.length > 0;
  const displayedCards =
    scopeMode === 'topik' && topicCards.length > 0 ? topicCards : cards;

  if (displayedCards.length === 0) {
    return null;
  }

  const safeIndex = Math.min(activeIndex, displayedCards.length - 1);
  const currentCard = displayedCards[safeIndex];
  const isKnown = knownIds.includes(currentCard.id);
  const knownCount = displayedCards.filter((c) => knownIds.includes(c.id)).length;

  const handleChangeScope = (nextScope: 'modul' | 'topik') => {
    setScopeMode(nextScope);
    setActiveIndex(0);
    setIsFlipped(false);
  };

  const handlePrev = () => {
    setIsFlipped(false);
    setActiveIndex((prev) =>
      prev <= 0 ? displayedCards.length - 1 : prev - 1
    );
  };

  const handleNext = () => {
    setIsFlipped(false);
    setActiveIndex((prev) =>
      prev >= displayedCards.length - 1 ? 0 : prev + 1
    );
  };

  const handleToggleKnown = () => {
    setKnownIds((prev) =>
      prev.includes(currentCard.id)
        ? prev.filter((id) => id !== currentCard.id)
        : [...prev, currentCard.id]
    );
  };

  const handleReset = () => {
    setActiveIndex(0);
    setIsFlipped(false);
    setKnownIds([]);
  };

  return (
    <section
      aria-label={`Mode Flashcard ${modulJudul}`}
      className="bg-plm-bg/80 border border-plm-accent-muted/35 rounded-2xl p-4 sm:p-6 space-y-4"
    >
      {/* Header Flashcard */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className="w-10 h-10 rounded-xl bg-plm-accent/15 text-plm-accent flex items-center justify-center text-xl shrink-0"
            aria-hidden="true"
          >
            🃏
          </span>
          <div>
            <h2 className="text-base font-bold font-display text-plm-text">
              Mode Flashcard Poin Kunci
            </h2>
            <p className="text-xs text-plm-text-muted">
              Ketuk kartu untuk membalik antara konsep dan penjelasan materi.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasMultipleTopics && (
            <div
              className="inline-flex rounded-xl bg-plm-surface border border-plm-accent-muted/30 p-0.5 text-xs"
              role="group"
              aria-label="Filter sumber flashcard"
            >
              <button
                type="button"
                onClick={() => handleChangeScope('modul')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                  scopeMode === 'modul'
                    ? 'bg-plm-accent text-white'
                    : 'text-plm-text-muted hover:text-plm-text'
                }`}
              >
                Semua Modul ({cards.length})
              </button>
              <button
                type="button"
                onClick={() => handleChangeScope('topik')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                  scopeMode === 'topik'
                    ? 'bg-plm-accent text-white'
                    : 'text-plm-text-muted hover:text-plm-text'
                }`}
              >
                Topik Ini ({topicCards.length})
              </button>
            </div>
          )}

          <span className="text-xs font-mono font-bold text-plm-accent bg-plm-surface border border-plm-accent-muted/30 px-3 py-1.5 rounded-xl">
            Kartu {safeIndex + 1} / {displayedCards.length}
          </span>
        </div>
      </div>

      {/* Progress Hafal Lokal */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-semibold text-plm-text-muted">
          <span>Topik: {currentCard.topicTitle}</span>
          <span>
            Sudah dipahami: <strong className="text-plm-success font-mono">{knownCount}/{displayedCards.length}</strong>
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-plm-surface border border-plm-accent-muted/20 overflow-hidden">
          <div
            className="h-full bg-plm-success transition-all duration-300"
            style={{
              width: `${Math.round((knownCount / displayedCards.length) * 100)}%`,
            }}
          />
        </div>
      </div>

      {/* Kartu Utama yang Dapat Dibalik */}
      <button
        type="button"
        onClick={() => setIsFlipped((prev) => !prev)}
        aria-pressed={isFlipped}
        aria-label={
          isFlipped
            ? `Sisi belakang: ${currentCard.back}. Ketuk untuk kembali ke sisi depan.`
            : `Sisi depan: ${currentCard.front}. Ketuk untuk melihat penjelasan.`
        }
        className={`w-full text-left rounded-2xl border-2 p-6 sm:p-8 min-h-[190px] flex flex-col justify-between gap-4 transition-all shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-plm-accent ${
          isFlipped
            ? 'bg-plm-accent/10 border-plm-accent'
            : 'bg-plm-surface border-plm-accent-muted/40 hover:border-plm-accent'
        }`}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <span
            className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg ${
              isFlipped
                ? 'bg-plm-accent text-white'
                : 'bg-plm-accent/15 text-plm-accent'
            }`}
          >
            {isFlipped ? '💡 Penjelasan Materi' : '📌 Konsep Utama'}
          </span>
          {isKnown && (
            <span className="text-[11px] font-bold text-plm-success bg-plm-success/15 px-2.5 py-1 rounded-lg">
              ✓ Sudah Paham
            </span>
          )}
        </div>

        <div className="py-2 text-center">
          {isFlipped ? (
            <p className="text-sm sm:text-base font-medium text-plm-text leading-relaxed">
              {currentCard.back}
            </p>
          ) : (
            <p className="text-lg sm:text-2xl font-bold font-display text-plm-text leading-snug">
              {currentCard.front}
            </p>
          )}
        </div>

        <div className="flex items-center justify-center text-xs font-semibold text-plm-text-muted">
          <span>{isFlipped ? '🔄 Ketuk kartu untuk melihat konsep' : '👆 Ketuk kartu untuk membalik'}</span>
        </div>
      </button>

      {/* Kontrol Navigasi & Tandai Paham */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            className="bg-plm-surface hover:bg-plm-accent/10 border border-plm-accent-muted/35 text-plm-text text-xs font-bold px-3.5 py-2.5 rounded-xl transition min-h-[44px]"
          >
            ⬅️ Sebelumnya
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="bg-plm-surface hover:bg-plm-accent/10 border border-plm-accent-muted/35 text-plm-text text-xs font-bold px-3.5 py-2.5 rounded-xl transition min-h-[44px]"
          >
            Berikutnya ➡️
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleKnown}
            className={`text-xs font-bold px-4 py-2.5 rounded-xl transition min-h-[44px] border ${
              isKnown
                ? 'bg-plm-success text-white border-plm-success'
                : 'bg-plm-surface hover:bg-plm-success/10 text-plm-success border-plm-success/40'
            }`}
          >
            {isKnown ? '✓ Sudah Paham' : '👍 Tandai Paham'}
          </button>

          {knownIds.length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="bg-plm-surface hover:bg-plm-bg text-plm-text-muted text-xs font-semibold px-3 py-2.5 rounded-xl border border-plm-accent-muted/30 transition min-h-[44px]"
            >
              🔄 Ulangi
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
