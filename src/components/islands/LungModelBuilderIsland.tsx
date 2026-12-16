import { useState } from 'react';
import { motion } from 'framer-motion';
import { fadeUp, scaleIn } from '@/lib/animations';
import { submitProyekAkhir } from '@/lib/api';
import { $xpLokal } from '@/lib/stores';

type AppState = 'intro' | 'building' | 'simulation' | 'reflection' | 'done';

interface Komponen {
  id: string;
  nama: string;
  emoji: string;
  fungsi: string;
  warna: string;
  terpasang: boolean;
}

const KOMPONEN_LIST: Komponen[] = [
  {
    id: 'botol',
    nama: 'Botol Plastik',
    emoji: '🍶',
    fungsi: 'Melambangkan Rongga Dada (Thorax)',
    warna: 'border-blue-300 bg-blue-50',
    terpasang: false,
  },
  {
    id: 'balon',
    nama: 'Balon',
    emoji: '🎈',
    fungsi: 'Melambangkan Paru-paru',
    warna: 'border-pink-300 bg-pink-50',
    terpasang: false,
  },
  {
    id: 'sedotan',
    nama: 'Sedotan Y',
    emoji: '🧋',
    fungsi: 'Melambangkan Trakea & Bronkus',
    warna: 'border-yellow-300 bg-yellow-50',
    terpasang: false,
  },
  {
    id: 'karet',
    nama: 'Balon Karet Bawah',
    emoji: '⚫',
    fungsi: 'Melambangkan Diafragma',
    warna: 'border-gray-300 bg-gray-50',
    terpasang: false,
  },
  {
    id: 'selotip',
    nama: 'Selotip/Lem',
    emoji: '🩹',
    fungsi: 'Menyatukan komponen agar kedap udara',
    warna: 'border-orange-300 bg-orange-50',
    terpasang: false,
  },
];

export default function LungModelBuilderIsland() {
  const [appState, setAppState] = useState<AppState>('intro');
  const [komponen, setKomponen] = useState<Komponen[]>(KOMPONEN_LIST);
  const [pulling, setPulling] = useState<boolean>(false);
  const [simulationCount, setSimulationCount] = useState<number>(0);
  const [refleksi, setRefleksi] = useState<string>('');
  const [refleksiError, setRefleksiError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [savedOffline, setSavedOffline] = useState<boolean>(false);
  const [xpGained, setXpGained] = useState<number>(0);

  const terpasangCount = komponen.filter((k) => k.terpasang).length;
  const semuaTerpasang = terpasangCount === komponen.length;

  const handlePasang = (id: string) => {
    setKomponen((prev) =>
      prev.map((k) => (k.id === id ? { ...k, terpasang: true } : k))
    );
  };

  const handleSimulasi = () => {
    setPulling(true);
    setTimeout(() => {
      setPulling(false);
      setSimulationCount((c) => c + 1);
    }, 1200);
  };

  const handleSubmitRefleksi = async () => {
    if (refleksi.trim().length < 20) {
      setRefleksiError('Tuliskan refleksimu minimal 20 karakter ya!');
      return;
    }
    setSubmitting(true);
    setRefleksiError('');
    try {
      const res = await submitProyekAkhir({
        komponenTerpasang: komponen.filter((k) => k.terpasang).map((k) => k.id),
        refleksi: refleksi.trim(),
      });
      if (res.queuedOffline) {
        setSavedOffline(true);
        setXpGained(0);
      } else {
        setSavedOffline(false);
        $xpLokal.set(res.xpTotal);
        setXpGained(res.xpGained);
      }
      setAppState('done');
    } catch (err) {
      console.error('[Submit Proyek Akhir Error]:', err);
      setRefleksiError(err instanceof Error ? err.message : 'Gagal menyimpan. Coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── INTRO ──
  if (appState === 'intro') {
    return (
      <motion.div
        variants={fadeUp}
        initial="hidden"
        animate="visible"
        className="max-w-2xl mx-auto bg-plm-surface p-8 rounded-2xl shadow-xl border border-plm-accent-muted/20 space-y-6 text-center"
      >
        <span className="text-7xl block">🔬</span>
        <div>
          <h2 className="text-2xl font-bold font-display text-plm-text">Proyek STEM: Paru-Paru Virtual</h2>
          <p className="text-sm text-plm-text-muted mt-2 leading-relaxed max-w-lg mx-auto">
            Kali ini kamu akan <strong>merakit model paru-paru virtual</strong> dari komponen-komponen seperti botol, balon, dan sedotan. Setelah selesai, simulasikan cara kerjanya!
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center text-xs text-plm-text-muted">
          <div className="bg-plm-bg rounded-xl p-3 space-y-1">
            <span className="text-2xl block">🔧</span>
            <span className="font-semibold">Pasang Komponen</span>
          </div>
          <div className="bg-plm-bg rounded-xl p-3 space-y-1">
            <span className="text-2xl block">💨</span>
            <span className="font-semibold">Simulasikan Napas</span>
          </div>
          <div className="bg-plm-bg rounded-xl p-3 space-y-1">
            <span className="text-2xl block">✍️</span>
            <span className="font-semibold">Tulis Refleksi</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAppState('building')}
          className="bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-3.5 px-10 rounded-xl transition motion-reduce:transition-none shadow-md min-h-[44px]"
        >
          Mulai Merakit 🔨
        </button>
      </motion.div>
    );
  }

  // ── BUILDING ──
  if (appState === 'building') {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="max-w-2xl mx-auto space-y-5">
        {/* Header Progress */}
        <div className="bg-plm-surface p-4 rounded-xl border border-plm-accent-muted/20 shadow-sm flex items-center justify-between">
          <span className="text-sm font-bold text-plm-text">
            🔧 Komponen Terpasang: <span className="text-[rgb(var(--plm-accent-strong))] font-mono">{terpasangCount}</span> / {komponen.length}
          </span>
          <div className="w-1/2 bg-plm-accent/15 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-[rgb(var(--plm-accent-strong))] h-full transition-all duration-500"
              style={{ width: `${(terpasangCount / komponen.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Visual Model Paru-Paru */}
        <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-2xl p-6 text-center space-y-3 shadow-sm">
          <h3 className="text-sm font-bold text-plm-text-muted uppercase tracking-wide">Model Paru-Paru Virtual</h3>
          <div className="flex items-center justify-center min-h-[160px]">
            <div className="relative w-40 h-40 flex items-center justify-center">
              <motion.div
                animate={{ opacity: komponen[0].terpasang ? 1 : 0.2 }}
                className="absolute inset-0 border-4 border-dashed border-blue-300 rounded-2xl flex items-center justify-center text-5xl"
              >
                {komponen[0].terpasang ? '🍶' : ''}
              </motion.div>
              {komponen[1].terpasang && (
                <motion.div
                  variants={scaleIn}
                  initial="hidden"
                  animate="visible"
                  className={`text-5xl z-10 transition-transform duration-700 ${pulling ? 'scale-125' : 'scale-100'}`}
                >
                  🎈
                </motion.div>
              )}
              {komponen[2].terpasang && (
                <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-2xl">🧋</div>
              )}
              {komponen[3].terpasang && (
                <motion.div
                  animate={{ y: pulling ? 8 : 0 }}
                  transition={{ duration: 0.6 }}
                  className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-2xl"
                >
                  ⚫
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* Daftar Komponen untuk Dipasang */}
        <div className="space-y-3">
          {komponen.map((k) => (
            <div
              key={k.id}
              className={`flex items-center gap-4 p-4 rounded-xl border transition ${
                k.terpasang ? 'border-plm-success bg-plm-success/10 opacity-60' : `${k.warna} border-2`
              }`}
            >
              <span className="text-3xl shrink-0">{k.emoji}</span>
              <div className="flex-1">
                <span className="font-bold text-sm text-plm-text block">{k.nama}</span>
                <span className="text-xs text-plm-text-muted">{k.fungsi}</span>
              </div>
              {k.terpasang ? (
                <span className="text-xs font-bold text-plm-success bg-plm-success/20 px-3 py-1 rounded-full">
                  ✓ Terpasang
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handlePasang(k.id)}
                  className="bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white text-xs font-bold px-4 py-2 rounded-lg transition min-h-[44px] shrink-0"
                >
                  Pasang
                </button>
              )}
            </div>
          ))}
        </div>

        {semuaTerpasang && (
          <motion.div variants={fadeUp} initial="hidden" animate="visible">
            <button
              type="button"
              onClick={() => setAppState('simulation')}
              className="w-full bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold py-4 rounded-xl transition motion-reduce:transition-none shadow-md"
            >
              🎉 Semua Terpasang! Lanjut Simulasi
            </button>
          </motion.div>
        )}
      </motion.div>
    );
  }

  // ── SIMULATION ──
  if (appState === 'simulation') {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="max-w-2xl mx-auto space-y-6">
        <div className="bg-plm-surface p-8 rounded-2xl shadow-xl border border-plm-accent-muted/20 space-y-6 text-center">
          <h2 className="text-2xl font-bold font-display text-plm-text">Simulasi Kerja Paru-Paru</h2>
          <p className="text-sm text-plm-text-muted">
            Klik tombol <strong>"Tarik Napas"</strong> untuk mensimulasikan diafragma berkontraksi dan udara masuk ke balon (paru-paru).
          </p>

          <div className="flex items-center justify-center min-h-[200px] relative">
            <div className="relative w-44 h-44 flex items-center justify-center">
              <div className="absolute inset-0 border-4 border-dashed border-blue-300 rounded-2xl" />
              <motion.div
                animate={{ scale: pulling ? 1.35 : 1 }}
                transition={{ duration: 0.6, ease: 'easeInOut' }}
                className="text-7xl z-10"
              >
                🎈
              </motion.div>
              <div className="absolute -top-8 left-1/2 -translate-x-1/2 text-2xl">🧋</div>
              <motion.div
                animate={{ y: pulling ? 10 : 0 }}
                transition={{ duration: 0.6 }}
                className="absolute -bottom-8 left-1/2 -translate-x-1/2 text-2xl"
              >
                ⚫
              </motion.div>
            </div>
          </div>

          <p className="text-xs text-plm-text-muted font-mono">
            {pulling
              ? '💨 Inspirasi: Diafragma mendatar, udara masuk...'
              : simulationCount > 0
              ? '😮‍💨 Ekspirasi: Diafragma naik, udara keluar.'
              : 'Tekan tombol untuk memulai simulasi'}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={handleSimulasi}
              disabled={pulling}
              className="bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold py-3.5 px-8 rounded-xl transition motion-reduce:transition-none shadow-md min-h-[44px] disabled:opacity-60"
            >
              {pulling ? '💨 Menghirup...' : '⬇️ Tarik Napas'}
            </button>
          </div>

          {simulationCount > 0 && (
            <p className="text-xs text-plm-success font-semibold">
              ✅ Simulasi napas: {simulationCount} kali
            </p>
          )}

          {simulationCount >= 3 && (
            <motion.button
              type="button"
              variants={scaleIn}
              initial="hidden"
              animate="visible"
              onClick={() => setAppState('reflection')}
              className="w-full bg-plm-warning hover:bg-yellow-400 text-plm-text font-bold py-3.5 rounded-xl transition motion-reduce:transition-none shadow-md min-h-[44px]"
            >
              ✍️ Selesai! Tulis Refleksiku
            </motion.button>
          )}
        </div>
      </motion.div>
    );
  }

  // ── REFLECTION ──
  if (appState === 'reflection') {
    return (
      <motion.div
        variants={fadeUp}
        initial="hidden"
        animate="visible"
        className="max-w-xl mx-auto bg-plm-surface p-8 rounded-2xl shadow-xl border border-plm-accent-muted/20 space-y-5"
      >
        <div>
          <span className="text-4xl block mb-2">✍️</span>
          <h2 className="text-2xl font-bold font-display text-plm-text">Refleksiku</h2>
          <p className="text-sm text-plm-text-muted mt-1 leading-relaxed">
            Ceritakan apa yang kamu pelajari dari proyek merakit model paru-paru ini!
          </p>
        </div>
        <div className="space-y-3">
          <label className="text-xs font-bold uppercase text-plm-text-muted tracking-wide block">
            Apa yang kamu pelajari hari ini? 🤔
          </label>
          <textarea
            value={refleksi}
            onChange={(e) => {
              setRefleksi(e.target.value);
              setRefleksiError('');
            }}
            rows={5}
            placeholder="Contoh: Saya jadi mengerti bahwa diafragma bekerja seperti karet di bawah botol..."
            className="w-full border border-plm-accent-muted/30 rounded-xl px-4 py-3 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-[rgb(var(--plm-accent-strong))] resize-none leading-relaxed"
          />
          {refleksiError && <p className="text-xs text-[rgb(var(--plm-error-strong))]">{refleksiError}</p>}
          <p className="text-xs text-plm-text-muted">{refleksi.length} karakter (minimal 20)</p>
        </div>
        <button
          type="button"
          onClick={handleSubmitRefleksi}
          disabled={submitting}
          className="w-full bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold py-3.5 rounded-xl transition motion-reduce:transition-none shadow-md min-h-[44px] disabled:opacity-60"
        >
          {submitting ? '🔄 Menyimpan...' : '🚀 Selesaikan Proyek STEM'}
        </button>
      </motion.div>
    );
  }

  // ── DONE ──
  if (appState === 'done') {
    return (
      <motion.div
        variants={fadeUp}
        initial="hidden"
        animate="visible"
        className="max-w-xl mx-auto bg-plm-surface p-10 rounded-2xl shadow-xl border border-plm-warning text-center space-y-6"
      >
        <span className="text-7xl block">🏆</span>
        <div>
          <h2 className="text-3xl font-bold font-display text-plm-text">Proyek STEM Selesai!</h2>
          <p className="text-sm text-plm-text-muted mt-2 leading-relaxed max-w-sm mx-auto">
            Kamu berhasil merakit virtual model paru-paru dan memahami cara kerja sistem pernapasan manusia. Luar biasa!
          </p>
        </div>

        {/* Badge & XP Reward */}
        <div className="bg-plm-warning/20 border-2 border-plm-warning rounded-2xl p-5 space-y-2 inline-block mx-auto">
          <span className="text-4xl block">{savedOffline ? '💾' : '🔬'}</span>
          <span className="text-sm font-bold font-display text-plm-text block">
            {savedOffline ? 'Tersimpan di perangkat, akan terkirim saat online' : 'Ilmuwan Paru Muda'}
          </span>
          <span className="text-xs text-plm-text-muted block">
            {savedOffline
              ? 'Refleksi proyekmu aman tersimpan. XP & lencana akan otomatis dikirim saat internet kembali.'
              : xpGained > 0
              ? `+${xpGained} XP & Lencana baru diperoleh!`
              : 'Refleksi proyek berhasil diperbarui!'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <a href="/modul/5/kuis" className="flex-1">
            <button
              type="button"
              className="w-full bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold py-3.5 rounded-xl transition motion-reduce:transition-none shadow-md min-h-[44px]"
            >
              📝 Lanjut ke Kuis Modul 5
            </button>
          </a>
          <a href="/dashboard" className="flex-1">
            <button
              type="button"
              className="w-full bg-plm-accent/10 hover:bg-plm-accent/20 text-[rgb(var(--plm-accent-strong))] font-bold py-3.5 rounded-xl transition min-h-[44px]"
            >
              🏠 Ke Dashboard
            </button>
          </a>
        </div>
      </motion.div>
    );
  }

  return null;
}
