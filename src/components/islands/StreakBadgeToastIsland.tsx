import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { pictogramPop, fadeUp } from '@/lib/animations';

interface Props {
  streakCount?: number;
  newBadgeName?: string;
}

const cardClass =
  'bg-plm-surface border border-plm-accent-muted/30 rounded-[28px] p-5 sm:p-6 flex items-center gap-4 h-full';

export default function StreakBadgeToastIsland({
  streakCount = 3,
  newBadgeName,
}: Props) {
  const [showToast, setShowToast] = useState<boolean>(!!newBadgeName);
  const [showStreak, setShowStreak] = useState<boolean>(true);
  const showNewBadge = showToast && !!newBadgeName;

  return (
    <div className={`grid gap-4 mt-6 ${showStreak ? 'sm:grid-cols-2' : 'sm:grid-cols-1'}`}>
      {/* Kartu Streak (bisa ditutup seperti kartu lencana) */}
      <AnimatePresence initial={false}>
      {showStreak && (
      <motion.div
        key="kartu-streak"
        variants={fadeUp}
        initial="hidden"
        animate="visible"
        exit={{ opacity: 0, y: -12, scale: 0.97 }}
        transition={{ duration: 0.3 }}
        className={`${cardClass} relative`}
        role="status"
      >
        <motion.div
          variants={pictogramPop}
          initial="hidden"
          animate="visible"
          aria-hidden="true"
          className="w-14 h-14 rounded-[18px] bg-plm-warning/30 flex items-center justify-center text-3xl shrink-0"
        >
          🔥
        </motion.div>
        <div className="min-w-0 space-y-1.5">
          <h3 className="text-base sm:text-lg font-bold font-display text-plm-text leading-snug">
            {streakCount} Hari Berturut-turut!
          </h3>
          <p className="text-xs text-plm-text-muted font-sans leading-relaxed">
            Pertahankan streak belajar kamu setiap hari untuk bonus XP ekstra.
          </p>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-plm-accent bg-plm-accent/10 border border-plm-accent/20 px-3 py-1 rounded-full">
            {streakCount > 0 ? 'Streak Aktif ⚡' : 'Mulai streak hari ini ⚡'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowStreak(false)}
          aria-label="Tutup notifikasi streak"
          className="absolute top-3 right-3 inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full text-plm-text-muted hover:text-plm-text hover:bg-plm-bg transition cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plm-accent"
        >
          <span aria-hidden="true" className="text-base font-bold">✕</span>
        </button>
      </motion.div>
      )}
      </AnimatePresence>

      {/* Kartu Lencana: lencana baru (bisa ditutup) atau penyemangat */}
      <AnimatePresence mode="wait" initial={false}>
        {showNewBadge ? (
          <motion.div
            key="lencana-baru"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ duration: 0.3 }}
            className={`${cardClass} border-plm-warning/70 relative`}
            role="status"
          >
            <span
              aria-hidden="true"
              className="w-14 h-14 rounded-[18px] bg-plm-warning/25 flex items-center justify-center text-3xl shrink-0"
            >
              🏅
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-plm-accent">
                Lencana Baru Dibuka
              </p>
              <p className="text-base sm:text-lg font-bold font-display text-plm-text leading-snug">
                {newBadgeName}
              </p>
              <p className="text-xs text-plm-text-muted font-sans">
                Kerja bagus! Lencana ini sudah masuk Buku Lencanamu.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowToast(false)}
              aria-label="Tutup notifikasi lencana baru"
              className="absolute top-3 right-3 inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full text-plm-text-muted hover:text-plm-text hover:bg-plm-bg transition cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plm-accent"
            >
              <span aria-hidden="true" className="text-base font-bold">✕</span>
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="lencana-berikutnya"
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ duration: 0.3 }}
            className={cardClass}
          >
            <span
              aria-hidden="true"
              className="w-14 h-14 rounded-[18px] bg-plm-accent-muted/25 flex items-center justify-center text-3xl shrink-0"
            >
              🏅
            </span>
            <div className="min-w-0 space-y-1.5">
              <h3 className="text-base sm:text-lg font-bold font-display text-plm-text leading-snug">
                Lencana berikutnya menunggumu
              </h3>
              <p className="text-xs text-plm-text-muted font-sans leading-relaxed">
                Selesaikan kuis atau ukur napas untuk membuka lencana berikutnya.
              </p>
              <a
                href="/profil"
                className="inline-flex items-center min-h-[44px] text-xs font-bold text-plm-accent hover:underline underline-offset-4 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plm-accent"
              >
                Lihat Buku Lencana ➔
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
