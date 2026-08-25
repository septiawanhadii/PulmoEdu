import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { pictogramPop, fadeUp } from '@/lib/animations';

interface Props {
  streakCount?: number;
  newBadgeName?: string;
}

export default function StreakBadgeToastIsland({
  streakCount = 3,
  newBadgeName,
}: Props) {
  const [showToast, setShowToast] = useState<boolean>(!!newBadgeName);

  return (
    <div className="w-full space-y-4">
      {/* Kartu Streak Utama */}
      <motion.div
        variants={fadeUp}
        initial="hidden"
        animate="visible"
        className="bg-gradient-to-r from-plm-accent/10 via-plm-warning/15 to-plm-accent/10 border border-plm-accent-muted/30 p-5 rounded-2xl flex items-center justify-between shadow-sm"
      >
        <div className="flex items-center gap-3">
          <motion.div
            variants={pictogramPop}
            initial="hidden"
            animate="visible"
            className="w-12 h-12 rounded-xl bg-plm-warning/30 text-plm-text flex items-center justify-center text-2xl shadow-inner shrink-0"
          >
            🔥
          </motion.div>
          <div>
            <h3 className="text-base font-bold font-display text-plm-text">
              {streakCount} Hari Berturut-turut!
            </h3>
            <p className="text-xs text-plm-text-muted font-sans mt-0.5">
              Pertahankan streak belajar kamu setiap hari untuk bonus XP ekstra.
            </p>
          </div>
        </div>

        <div className="hidden sm:block text-right shrink-0">
          <span className="text-xs font-mono font-bold text-plm-accent bg-plm-surface px-3 py-1.5 rounded-full border border-plm-accent/20">
            Streak Aktif ⚡
          </span>
        </div>
      </motion.div>

      {/* Toast Notifikasi Lencana Baru */}
      <AnimatePresence>
        {showToast && newBadgeName && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ duration: 0.3 }}
            className="bg-plm-surface border-2 border-plm-warning p-4 rounded-2xl shadow-lg flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">🏅</span>
              <div>
                <h4 className="text-xs font-bold uppercase text-plm-warning tracking-wide">
                  Lencana Baru Dibuka!
                </h4>
                <p className="text-sm font-bold text-plm-text">{newBadgeName}</p>
              </div>
            </div>

            <button
              onClick={() => setShowToast(false)}
              className="text-xs font-semibold text-plm-text-muted hover:text-plm-text px-2 py-1 rounded-lg hover:bg-plm-bg"
            >
              Tutup ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
