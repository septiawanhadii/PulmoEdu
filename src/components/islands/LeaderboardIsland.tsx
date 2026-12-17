import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fadeUp } from '@/lib/animations';
import { getLeaderboardEntries, type LeaderboardEntryItem } from '@/lib/api';

interface Props {
  initialEntries?: LeaderboardEntryItem[];
  activeSiswaId?: string;
  kelasId?: string;
}

const RANK_STYLES: Record<number, { bg: string; border: string; badge: string; medal: string }> = {
  1: {
    bg: 'bg-gradient-to-r from-yellow-50 to-amber-50',
    border: 'border-yellow-300',
    badge: 'bg-yellow-400 text-plm-text',
    medal: '🥇',
  },
  2: {
    bg: 'bg-gradient-to-r from-gray-50 to-slate-50',
    border: 'border-gray-300',
    badge: 'bg-gray-500 text-white',
    medal: '🥈',
  },
  3: {
    bg: 'bg-gradient-to-r from-orange-50 to-amber-50',
    border: 'border-orange-300',
    badge: 'bg-orange-700 text-white',
    medal: '🥉',
  },
};

// Privasi anak: teman sekelas tampil nama depan + inisial nama belakang.
// Nama sendiri tetap utuh agar baris "Kamu" mudah dikenali.
function displayName(entry: LeaderboardEntryItem, isCurrentUser: boolean): string {
  if (isCurrentUser) return entry.nama;
  const parts = entry.nama.trim().split(/\s+/);
  if (parts.length < 2) return parts[0] ?? entry.nama;
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

export default function LeaderboardIsland({
  initialEntries = [],
  activeSiswaId: initialActiveId,
  kelasId,
}: Props) {
  const [entries, setEntries] = useState<LeaderboardEntryItem[]>(initialEntries);
  const [activeSiswaId, setActiveSiswaId] = useState<string | undefined>(initialActiveId);
  const [activeTab, setActiveTab] = useState<'xp' | 'modul' | 'streak'>('xp');
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadEntries = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await getLeaderboardEntries(kelasId);
      setEntries(res.entries);
      setActiveSiswaId(res.activeSiswaId);
      setRefreshFailed(false);
    } catch (err) {
      console.warn('[Leaderboard refresh warning]:', err);
      setRefreshFailed(true);
    } finally {
      setRefreshing(false);
    }
  }, [kelasId]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const sorted = [...entries].sort((a, b) => {
    if (activeTab === 'xp') return b.xpTotal - a.xpTotal || b.modulSelesai - a.modulSelesai;
    if (activeTab === 'modul') return b.modulSelesai - a.modulSelesai || b.xpTotal - a.xpTotal;
    return b.streakCount - a.streakCount || b.xpTotal - a.xpTotal;
  });


  const staleBanner = refreshFailed && (
    <div
      role="status"
      aria-live="polite"
      className="bg-plm-warning/25 border border-plm-warning rounded-[28px] px-4 py-3 flex flex-wrap items-center gap-3"
    >
      <p className="text-xs text-plm-text flex-1 min-w-[180px]">
        <span className="font-bold">Data peringkat mungkin belum terbaru.</span>{' '}
        <span className="text-plm-text-muted">Koneksi sedang terganggu, jadi yang tampil bisa jadi data sebelumnya.</span>
      </p>
      <button
        type="button"
        onClick={loadEntries}
        disabled={refreshing}
        className="inline-flex min-h-[44px] items-center gap-1 px-4 py-2 rounded-full bg-[rgb(var(--plm-accent-strong))] text-white text-xs font-bold transition motion-reduce:transition-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
      >
        <span aria-hidden="true">↻</span>
        <span>{refreshing ? 'Memuat…' : 'Coba lagi'}</span>
      </button>
    </div>
  );

  if (sorted.length === 0) {
    return (
      <div className="space-y-4">
        {staleBanner}
        <div className="bg-plm-surface rounded-[28px] border border-plm-accent-muted/20 p-10 text-center space-y-2">
          <span className="text-4xl block">🏆</span>
          <p className="text-sm font-bold text-plm-text">Belum ada data peringkat di kelas ini.</p>
          <p className="text-xs text-plm-text-muted">Selesaikan modul dan kuis untuk mengumpulkan XP, namamu akan muncul di sini.</p>
          <a
            href="/modul"
            className="inline-flex min-h-[44px] items-center px-5 py-2 rounded-full bg-[rgb(var(--plm-accent-strong))] text-white text-xs font-bold transition motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
          >
            Mulai belajar
          </a>
        </div>
      </div>
    );
  }

  // Privasi anak: tampilkan top-10; bila peringkatmu di luar itu,
  // tampilkan juga barismu beserta tetangga peringkat (satu di atas, satu di bawah).
  const currentIdx = sorted.findIndex((e) => e.siswaId === activeSiswaId);
  const visibleIdx = new Set<number>();
  sorted.slice(0, 10).forEach((_, i) => visibleIdx.add(i));
  if (currentIdx >= 10) {
    [currentIdx - 1, currentIdx, currentIdx + 1].forEach((i) => {
      if (i >= 0 && i < sorted.length) visibleIdx.add(i);
    });
  }
  const visible = sorted
    .map((entry, idx) => ({ entry, idx }))
    .filter(({ idx }) => visibleIdx.has(idx));

  return (
    <div className="space-y-5">
      {staleBanner}
      {/* Tab Filter */}
      <div role="tablist" aria-label="Urutkan leaderboard" className="flex gap-2 bg-plm-surface border border-plm-accent-muted/20 p-1 rounded-full w-fit">
        {(
          [
            { key: 'xp', label: '⚡ XP' },
            { key: 'modul', label: '📚 Modul' },
            { key: 'streak', label: '🔥 Streak' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-4 py-2 rounded-full text-xs font-bold transition motion-reduce:transition-none min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] ${
              activeTab === tab.key
                ? 'bg-[rgb(var(--plm-accent-strong))] text-white'
                : 'text-plm-text-muted hover:text-plm-text'
            }`}
          >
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
            <div
              key={entry.siswaId}
              className={`flex flex-col items-center gap-2 ${rank === 1 ? 'order-none' : ''}`}
            >
              <span className="text-2xl">{style.medal}</span>
              <div className="w-10 h-10 rounded-full bg-plm-accent/15 text-[rgb(var(--plm-accent-strong))] font-bold text-sm flex items-center justify-center border-2 border-plm-accent/30">
                {entry.nama.charAt(0)}
              </div>
              <span className="text-xs font-bold text-plm-text text-center leading-tight">
                {entry.nama.split(' ')[0]}
                {entry.siswaId === activeSiswaId ? ' (Kamu)' : ''}
              </span>
              <span className="text-xs font-mono font-bold text-plm-text">
                {activeTab === 'xp'
                  ? `${entry.xpTotal} XP`
                  : activeTab === 'modul'
                  ? `${entry.modulSelesai} Modul`
                  : `${entry.streakCount} Hari`}
              </span>
              <div
                className={`w-full ${heights[rank]} ${style.bg} border-t-4 ${style.border} rounded-t-xl flex items-center justify-center`}
              >
                <span
                  className={`text-sm font-bold font-mono ${style.badge} w-7 h-7 rounded-full flex items-center justify-center`}
                >
                  {rank}
                </span>
              </div>
            </div>
          ) : (
            <div key={`empty-${rank}`} />
          );
        })}
      </div>

      {/* Tabel Peringkat (top-10 + baris Kamu beserta tetangga peringkat) */}
      <div className="bg-plm-surface rounded-[28px] border border-plm-accent-muted/20 overflow-hidden shadow-sm">
        {visible.map(({ entry, idx }, visPos) => {
          const showGap = visPos > 0 && idx > visible[visPos - 1].idx + 1;
          const rank = idx + 1;
          const style = RANK_STYLES[rank];
          const isTop3 = rank <= 3;
          const isCurrentUser = entry.siswaId === activeSiswaId;
          const tabValue = activeTab === 'xp' ? entry.xpTotal : activeTab === 'modul' ? entry.modulSelesai : entry.streakCount;
          const tabMax = Math.max(1, ...entries.map((e) => activeTab === 'xp' ? e.xpTotal : activeTab === 'modul' ? e.modulSelesai : e.streakCount));
          const xpPct = Math.min(100, (tabValue / tabMax) * 100);

          return (
            <div key={entry.siswaId}>
              {showGap && (
                <div aria-hidden="true" className="px-4 py-2 text-center text-xs font-bold tracking-widest text-plm-text-muted border-b border-plm-accent-muted/10">
                  • • •
                </div>
              )}
            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              transition={{ delay: visPos * 0.05 }}
              role="listitem"
              aria-label={`Peringkat ${rank}: ${displayName(entry, isCurrentUser)}, ${entry.xpTotal} XP`}
              className={`flex items-center gap-3 px-4 py-3.5 border-b border-plm-accent-muted/10 last:border-0 transition motion-reduce:transition-none ${
                isCurrentUser
                  ? 'bg-plm-accent/10 ring-1 ring-inset ring-plm-accent/30'
                  : isTop3
                  ? style.bg
                  : 'hover:bg-plm-bg'
              }`}
            >
              {/* Rank */}
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                  isTop3
                    ? style.badge
                    : 'bg-plm-bg text-plm-text-muted border border-plm-accent-muted/20'
                }`}
              >
                {isTop3 ? style.medal : rank}
              </div>

              {/* Avatar */}
              <div className="w-9 h-9 rounded-full bg-plm-accent/15 text-[rgb(var(--plm-accent-strong))] font-bold text-sm flex items-center justify-center shrink-0">
                {entry.nama.charAt(0)}
              </div>

              {/* Nama & XP Bar */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-sm text-plm-text truncate flex items-center gap-1.5">
                    <span className="truncate">{displayName(entry, isCurrentUser)}</span>
                    {isCurrentUser && (
                      <span className="text-xs font-bold bg-[rgb(var(--plm-accent-strong))] text-white px-2 py-0.5 rounded-full shrink-0">
                        Kamu
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-bold font-mono text-plm-text shrink-0">
                    {activeTab === 'xp'
                      ? `${entry.xpTotal} XP`
                      : activeTab === 'modul'
                      ? `${entry.modulSelesai}/5 Modul`
                      : `🔥 ${entry.streakCount}`}
                  </span>
                </div>
                <div className="w-full bg-plm-accent/10 h-1.5 rounded-full overflow-hidden" role="progressbar" aria-valuenow={Math.round(xpPct)} aria-valuemin={0} aria-valuemax={100} aria-label={`Kemajuan relatif ${displayName(entry, isCurrentUser)}`}>
                  <div
                    className="bg-[rgb(var(--plm-accent-strong))] h-full transition-all duration-500 motion-reduce:transition-none"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>
            </motion.div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
