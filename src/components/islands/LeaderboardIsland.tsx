import { useState } from 'react';
import { motion } from 'framer-motion';
import { fadeUp } from '@/lib/animations';

interface LeaderboardEntry {
  siswaId: string;
  nama: string;
  xpTotal: number;
  streakCount: number;
  modulSelesai: number;
}

const DUMMY_DATA: LeaderboardEntry[] = [
  { siswaId: 's6', nama: 'Fitri Handayani', xpTotal: 520, streakCount: 9, modulSelesai: 4 },
  { siswaId: 's3', nama: 'Citra Lestari', xpTotal: 420, streakCount: 7, modulSelesai: 3 },
  { siswaId: 's5', nama: 'Eko Prasetyo', xpTotal: 310, streakCount: 5, modulSelesai: 2 },
  { siswaId: 's1', nama: 'Adit Pratama', xpTotal: 250, streakCount: 4, modulSelesai: 1 },
  { siswaId: 's2', nama: 'Budi Santoso', xpTotal: 180, streakCount: 2, modulSelesai: 1 },
  { siswaId: 's4', nama: 'Dian Rahayu', xpTotal: 90, streakCount: 0, modulSelesai: 0 },
];

const RANK_STYLES: Record<number, { bg: string; border: string; badge: string; medal: string }> = {
  1: { bg: 'bg-gradient-to-r from-yellow-50 to-amber-50', border: 'border-yellow-300', badge: 'bg-yellow-400 text-white', medal: '🥇' },
  2: { bg: 'bg-gradient-to-r from-gray-50 to-slate-50', border: 'border-gray-300', badge: 'bg-gray-400 text-white', medal: '🥈' },
  3: { bg: 'bg-gradient-to-r from-orange-50 to-amber-50', border: 'border-orange-300', badge: 'bg-orange-400 text-white', medal: '🥉' },
};

const XP_MAX = Math.max(...DUMMY_DATA.map((e) => e.xpTotal));

export default function LeaderboardIsland() {
  const [activeTab, setActiveTab] = useState<'xp' | 'modul' | 'streak'>('xp');

  const sorted = [...DUMMY_DATA].sort((a, b) => {
    if (activeTab === 'xp') return b.xpTotal - a.xpTotal;
    if (activeTab === 'modul') return b.modulSelesai - a.modulSelesai || b.xpTotal - a.xpTotal;
    return b.streakCount - a.streakCount || b.xpTotal - a.xpTotal;
  });

  return (
    <div className="space-y-5">
      {/* Tab Filter */}
      <div className="flex gap-2 bg-plm-surface border border-plm-accent-muted/20 p-1 rounded-xl shadow-sm w-fit">
        {([
          { key: 'xp', label: '⚡ XP', },
          { key: 'modul', label: '📚 Modul', },
          { key: 'streak', label: '🔥 Streak', },
        ] as const).map((tab) => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition min-h-[36px] ${
              activeTab === tab.key
                ? 'bg-plm-accent text-white shadow-sm'
                : 'text-plm-text-muted hover:text-plm-text'
            }`}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Podium Top 3 */}
      <div className="grid grid-cols-3 gap-3 items-end pb-2">
        {[sorted[1], sorted[0], sorted[2]].map((entry, podiumIdx) => {
          const rank = podiumIdx === 0 ? 2 : podiumIdx === 1 ? 1 : 3;
          const style = RANK_STYLES[rank];
          const heights: Record<number, string> = { 1: 'h-28', 2: 'h-20', 3: 'h-16' };
          return entry ? (
            <div key={entry.siswaId} className={`flex flex-col items-center gap-2 ${rank === 1 ? 'order-none' : ''}`}>
              <span className="text-2xl">{style.medal}</span>
              <div className="w-10 h-10 rounded-full bg-plm-accent/20 text-plm-accent font-bold text-sm flex items-center justify-center border-2 border-plm-accent/30">
                {entry.nama.charAt(0)}
              </div>
              <span className="text-[11px] font-bold text-plm-text text-center leading-tight">{entry.nama.split(' ')[0]}</span>
              <span className="text-[10px] font-mono text-plm-warning">{activeTab === 'xp' ? `${entry.xpTotal} XP` : activeTab === 'modul' ? `${entry.modulSelesai} Modul` : `${entry.streakCount} Hari`}</span>
              <div className={`w-full ${heights[rank]} ${style.bg} border-t-4 ${style.border} rounded-t-xl flex items-center justify-center`}>
                <span className={`text-sm font-bold font-mono ${style.badge} w-7 h-7 rounded-full flex items-center justify-center`}>{rank}</span>
              </div>
            </div>
          ) : null;
        })}
      </div>

      {/* Tabel Lengkap */}
      <div className="bg-plm-surface rounded-2xl border border-plm-accent-muted/20 overflow-hidden shadow-sm">
        {sorted.map((entry, idx) => {
          const rank = idx + 1;
          const style = RANK_STYLES[rank];
          const isTop3 = rank <= 3;
          const xpPct = (entry.xpTotal / XP_MAX) * 100;

          return (
            <motion.div key={entry.siswaId} variants={fadeUp} initial="hidden" animate="visible"
              transition={{ delay: idx * 0.06 }}
              className={`flex items-center gap-3 px-4 py-3.5 border-b border-plm-accent-muted/10 last:border-0 ${
                isTop3 ? style.bg : 'hover:bg-plm-bg'
              } transition`}>
              {/* Rank */}
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                isTop3 ? style.badge : 'bg-plm-bg text-plm-text-muted border border-plm-accent-muted/20'
              }`}>
                {isTop3 ? style.medal : rank}
              </div>

              {/* Avatar */}
              <div className="w-9 h-9 rounded-full bg-plm-accent/20 text-plm-accent font-bold text-sm flex items-center justify-center shrink-0">
                {entry.nama.charAt(0)}
              </div>

              {/* Nama & XP Bar */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-sm text-plm-text truncate">{entry.nama}</span>
                  <span className="text-xs font-bold font-mono text-plm-warning shrink-0">
                    {activeTab === 'xp' ? `${entry.xpTotal} XP` : activeTab === 'modul' ? `${entry.modulSelesai}/5 Modul` : `🔥 ${entry.streakCount}`}
                  </span>
                </div>
                <div className="w-full bg-plm-accent/10 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-plm-accent h-full transition-all duration-500" style={{ width: `${xpPct}%` }} />
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
