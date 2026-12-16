import { useMemo, useState, type DragEvent } from 'react';
import {
  DO_DONT_CARDS,
  evaluateDoDontPlacements,
  placeDoDontCard,
  removeDoDontCardPlacement,
  type DoDontBucket,
  type DoDontCard,
  type DoDontPlacements,
} from '@/lib/kesehatan-do-dont';

export default function DoDontKesehatanIsland() {
  const [placements, setPlacements] = useState<DoDontPlacements>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [hoverBucket, setHoverBucket] = useState<DoDontBucket | null>(null);

  const evaluation = useMemo(
    () => evaluateDoDontPlacements(DO_DONT_CARDS, placements),
    [placements]
  );

  const unplacedCards = useMemo(
    () => DO_DONT_CARDS.filter((card) => !placements[card.id]),
    [placements]
  );

  const doCards = useMemo(
    () => DO_DONT_CARDS.filter((card) => placements[card.id] === 'do'),
    [placements]
  );

  const dontCards = useMemo(
    () => DO_DONT_CARDS.filter((card) => placements[card.id] === 'dont'),
    [placements]
  );

  const handlePlace = (cardId: string, bucket: DoDontBucket) => {
    setPlacements((prev) => placeDoDontCard(prev, cardId, bucket));
    setSelectedCardId(null);
    setDraggingId(null);
    setHoverBucket(null);
  };

  const handleRemove = (cardId: string) => {
    setPlacements((prev) => removeDoDontCardPlacement(prev, cardId));
    setSelectedCardId(null);
  };

  const handleReset = () => {
    setPlacements({});
    setDraggingId(null);
    setSelectedCardId(null);
    setHoverBucket(null);
  };

  const handleDragStart = (event: DragEvent<HTMLDivElement>, cardId: string) => {
    setDraggingId(cardId);
    setSelectedCardId(cardId);
    event.dataTransfer.setData('text/plain', cardId);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>, bucket: DoDontBucket) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (hoverBucket !== bucket) {
      setHoverBucket(bucket);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, bucket: DoDontBucket) => {
    event.preventDefault();
    const droppedId = event.dataTransfer.getData('text/plain') || draggingId;
    if (droppedId && DO_DONT_CARDS.some((c) => c.id === droppedId)) {
      handlePlace(droppedId, bucket);
    } else {
      setHoverBucket(null);
    }
  };

  const renderPlacedCard = (card: DoDontCard) => {
    const isCorrect = evaluation.perCardCorrect[card.id];
    return (
      <div
        key={card.id}
        draggable
        onDragStart={(e) => handleDragStart(e, card.id)}
        onDragEnd={() => {
          setDraggingId(null);
          setHoverBucket(null);
        }}
        className={`rounded-xl border-2 p-3 space-y-1.5 transition cursor-grab active:cursor-grabbing ${
          isCorrect
            ? 'bg-plm-success/10 border-plm-success/60'
            : 'bg-plm-error/10 border-plm-error/60'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-lg shrink-0" aria-hidden="true">
              {card.emoji}
            </span>
            <span className="text-xs sm:text-sm font-bold text-plm-text leading-snug">
              {card.teks}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleRemove(card.id)}
            aria-label={`Kembalikan kartu ${card.teks}`}
            className="text-xs font-bold text-plm-text-muted hover:text-plm-text px-2 py-0.5 rounded-lg bg-plm-surface border border-plm-accent-muted/30 shrink-0"
          >
            ✕
          </button>
        </div>

        <p
          className={`text-xs font-semibold leading-relaxed ${
            isCorrect ? 'text-plm-success' : 'text-[rgb(var(--plm-error-strong))]'
          }`}
        >
          {isCorrect
            ? `✓ Benar! ${card.penjelasan}`
            : `✗ Kurang tepat — ${card.penjelasan}`}
        </p>
      </div>
    );
  };

  const selectedCard = selectedCardId
    ? DO_DONT_CARDS.find((c) => c.id === selectedCardId) ?? null
    : null;

  return (
    <section
      aria-label="Aktivitas Sortir Boleh & Hindari Kesehatan Pernapasan"
      className="bg-plm-bg/85 border-2 border-plm-accent/25 rounded-2xl p-4 sm:p-6 space-y-5"
    >
      {/* Header Aktivitas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="w-11 h-11 rounded-xl bg-plm-accent/15 text-[rgb(var(--plm-accent-strong))] flex items-center justify-center text-2xl shrink-0"
            aria-hidden="true"
          >
            🌿
          </span>
          <div>
            <h2 className="text-lg font-bold font-display text-plm-text">
              Aktivitas Seret &amp; Lepas: Do &amp; Don&apos;t Kesehatan Paru
            </h2>
            <p className="text-xs text-plm-text-muted leading-relaxed">
              Seret setiap kartu ke kolom <strong>Lakukan</strong> atau <strong>Jangan Lakukan</strong> (atau ketuk kartu lalu pilih kolom tujuan).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono font-bold px-3 py-1.5 rounded-xl bg-plm-surface border border-plm-accent-muted/30 text-plm-text">
            Benar: <span className="text-plm-success">{evaluation.correctCount}</span> / {evaluation.totalCount}
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="bg-plm-surface hover:bg-plm-accent/10 text-plm-text text-xs font-bold px-3.5 py-2 rounded-xl border border-plm-accent-muted/35 transition min-h-[44px]"
          >
            🔄 Ulangi
          </button>
        </div>
      </div>

      {/* Ringkasan Hasil Bila Selesai */}
      {evaluation.isComplete && (
        <div
          role="status"
          className={`rounded-xl p-4 border-2 text-sm font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            evaluation.allCorrect
              ? 'bg-plm-success/15 border-plm-success text-plm-text'
              : 'bg-plm-warning/20 border-plm-warning text-plm-text'
          }`}
        >
          <span>
            {evaluation.allCorrect
              ? '🎉 Hebat! Semua 8 kebiasaan berhasil kamu sortir dengan benar!'
              : `👍 ${evaluation.correctCount} benar dan ${evaluation.wrongCount} masih perlu dipindahkan ke kolom yang tepat.`}
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white text-xs font-bold px-4 py-2 rounded-xl transition shrink-0"
          >
            Main Ulangi
          </button>
        </div>
      )}

      {/* Baki Kartu Belum Disortir */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-bold text-plm-text-muted uppercase tracking-wider">
          <span>Kartu Kebiasaan ({unplacedCards.length} tersisa)</span>
          {selectedCard && (
            <span className="text-[rgb(var(--plm-accent-strong))] normal-case">
              Kartu dipilih: &ldquo;{selectedCard.teks}&rdquo; — pilih kolom tujuan di bawah
            </span>
          )}
        </div>

        {unplacedCards.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {unplacedCards.map((card) => {
              const isSelected = selectedCardId === card.id;
              return (
                <div
                  key={card.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, card.id)}
                  onDragEnd={() => {
                    setDraggingId(null);
                    setHoverBucket(null);
                  }}
                  onClick={() =>
                    setSelectedCardId((prev) => (prev === card.id ? null : card.id))
                  }
                  className={`rounded-xl border-2 p-3 bg-plm-surface transition cursor-grab active:cursor-grabbing flex flex-col gap-2 ${
                    isSelected
                      ? 'border-[rgb(var(--plm-accent-strong))] ring-2 ring-plm-accent/25'
                      : 'border-plm-accent-muted/35 hover:border-[rgb(var(--plm-accent-strong))]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl shrink-0" aria-hidden="true">
                      {card.emoji}
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-plm-text leading-snug">
                      {card.teks}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePlace(card.id, 'do');
                      }}
                      className="flex-1 text-xs font-bold px-2.5 py-1.5 rounded-lg bg-plm-success/10 hover:bg-plm-success/20 text-plm-success border border-plm-success/30 transition min-h-[44px]"
                    >
                      ✅ Lakukan
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePlace(card.id, 'dont');
                      }}
                      className="flex-1 text-xs font-bold px-2.5 py-1.5 rounded-lg bg-plm-error/10 hover:bg-plm-error/20 text-[rgb(var(--plm-error-strong))] border border-plm-error/30 transition min-h-[44px]"
                    >
                      🚫 Jangan
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-plm-accent-muted/40 bg-plm-surface/70 p-4 text-center text-xs text-plm-text-muted">
            Semua kartu sudah ditempatkan ke kolom. Kamu masih bisa memindahkan kartu atau menekan tombol <strong>Ulangi</strong>.
          </div>
        )}
      </div>

      {/* Dua Kolom Dropzone: Lakukan & Jangan Lakukan */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Kolom Lakukan */}
        <div
          onDragOver={(e) => handleDragOver(e, 'do')}
          onDragLeave={() => setHoverBucket(null)}
          onDrop={(e) => handleDrop(e, 'do')}
          onClick={() => {
            if (selectedCardId) handlePlace(selectedCardId, 'do');
          }}
          className={`rounded-2xl border-2 p-4 min-h-[180px] space-y-3 transition ${
            hoverBucket === 'do'
              ? 'border-plm-success bg-plm-success/15'
              : selectedCardId
              ? 'border-plm-success/70 bg-plm-surface cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))]'
              : 'border-plm-success/40 bg-plm-surface'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-plm-success/20">
            <h3 className="text-sm font-bold font-display text-plm-success flex items-center gap-1.5">
              <span>✅</span> Lakukan (Kebiasaan Sehat)
            </h3>
            <span className="text-xs font-mono font-bold text-plm-success">
              {doCards.length} kartu
            </span>
          </div>

          {doCards.length > 0 ? (
            <div className="space-y-2">{doCards.map(renderPlacedCard)}</div>
          ) : (
            <p className="text-xs text-plm-text-muted text-center py-6 border border-dashed border-plm-success/30 rounded-xl">
              Seret kebiasaan sehat ke sini
            </p>
          )}
        </div>

        {/* Kolom Jangan Lakukan */}
        <div
          onDragOver={(e) => handleDragOver(e, 'dont')}
          onDragLeave={() => setHoverBucket(null)}
          onDrop={(e) => handleDrop(e, 'dont')}
          onClick={() => {
            if (selectedCardId) handlePlace(selectedCardId, 'dont');
          }}
          className={`rounded-2xl border-2 p-4 min-h-[180px] space-y-3 transition ${
            hoverBucket === 'dont'
              ? 'border-plm-error bg-plm-error/15'
              : selectedCardId
              ? 'border-plm-error/70 bg-plm-surface cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--plm-accent-strong))]'
              : 'border-plm-error/40 bg-plm-surface'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-plm-error/20">
            <h3 className="text-sm font-bold font-display text-[rgb(var(--plm-error-strong))] flex items-center gap-1.5">
              <span>🚫</span> Jangan Lakukan (Berbahaya)
            </h3>
            <span className="text-xs font-mono font-bold text-[rgb(var(--plm-error-strong))]">
              {dontCards.length} kartu
            </span>
          </div>

          {dontCards.length > 0 ? (
            <div className="space-y-2">{dontCards.map(renderPlacedCard)}</div>
          ) : (
            <p className="text-xs text-plm-text-muted text-center py-6 border border-dashed border-plm-error/30 rounded-xl">
              Seret kebiasaan berbahaya ke sini
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
