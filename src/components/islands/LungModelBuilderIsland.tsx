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

/**
 * Urutan merakit yang benar (B8 — puzzle memvalidasi urutan, tidak lagi
 * menerima urutan apa pun):
 * 1. Botol = rongga dada, wadah semua komponen.
 * 2. Sedotan Y = trakea & bronkus, jalur udara masuk.
 * 3. Balon = paru-paru, dipasang di ujung sedotan di dalam botol.
 * 4. Balon karet bawah = diafragma, menutup bagian bawah botol.
 * 5. Selotip = terakhir, menyegel semuanya agar kedap udara.
 */
const URUTAN_PASANG = ['botol', 'sedotan', 'balon', 'karet', 'selotip'] as const;

const ALASAN_URUTAN: Record<string, string> = {
  botol: 'Botolnya dulu ya — botol ini rongga dadanya, tempat semua komponen lain dipasang.',
  sedotan: 'Sedotan Y berikutnya — sedotan ini trakea dan bronkus, jalan udara masuk ke paru-paru.',
  balon: 'Balonnya sekarang — balon ini paru-parunya, dipasang di ujung sedotan di dalam botol.',
  karet: 'Balon karet bawah berikutnya — karet ini diafragmanya, menutup bagian bawah botol.',
  selotip: 'Selotip terakhir — untuk menyegel semuanya supaya kedap udara.',
};

const SIMULASI_DIBUTUHKAN = 3;

export default function LungModelBuilderIsland() {
  const [appState, setAppState] = useState<AppState>('intro');
  const [komponen, setKomponen] = useState<Komponen[]>(KOMPONEN_LIST);
  const [urutanTerpasang, setUrutanTerpasang] = useState<string[]>([]);
  const [umpanBalikRakit, setUmpanBalikRakit] = useState<string>('');
  const [komponenSalahId, setKomponenSalahId] = useState<string>('');
  const [pulling, setPulling] = useState<boolean>(false);
  const [simulationCount, setSimulationCount] = useState<number>(0);
  const [refleksi, setRefleksi] = useState<string>('');
  const [refleksiError, setRefleksiError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [savedOffline, setSavedOffline] = useState<boolean>(false);
  const [xpGained, setXpGained] = useState<number>(0);

  const terpasangCount = komponen.filter((k) => k.terpasang).length;
  const semuaTerpasang = terpasangCount === komponen.length;
  const komponenBerikutnyaId = URUTAN_PASANG[urutanTerpasang.length];
  const persenRakit = Math.min(
    100,
    Math.max(0, Math.round((terpasangCount / komponen.length) * 100)),
  );

  const handlePasang = (id: string) => {
    if (id !== komponenBerikutnyaId) {
      // Urutan salah: jangan dipasang, beri petunjuk bahasa anak.
      const berikutnya = komponen.find((k) => k.id === komponenBerikutnyaId);
      setKomponenSalahId(id);
      setUmpanBalikRakit(
        berikutnya
          ? `Belum urut nih! ${ALASAN_URUTAN[berikutnya.id]} Coba pasang ${berikutnya.nama} dulu ya.`
          : 'Belum urut nih! Coba komponen yang lain dulu ya.',
      );
      return;
    }
    setKomponenSalahId('');
    setUmpanBalikRakit('');
    setUrutanTerpasang((prev) => [...prev, id]);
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
        // Chip XP di header ikut berubah saat itu juga (LayoutSiswa).
        window.dispatchEvent(
          new CustomEvent('pulmoedu:xp-updated', {
            detail: { xpTotal: res.xpTotal },
          }),
        );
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
        className="max-w-2xl mx-auto bg-plm-surface p-8 rounded-[28px] shadow-xl border border-plm-accent-muted/20 space-y-6 text-center"
      >
        <span className="text-7xl block">🔬</span>
        <div>
          <h2 className="text-2xl font-bold font-display text-plm-text">Proyek STEM: Paru-Paru Virtual</h2>
          <p className="text-sm text-plm-text-muted mt-2 leading-relaxed max-w-lg mx-auto">
            Ini <strong>langkah terakhir sebelum sertifikatmu</strong>! Rakit
            model paru-paru virtual dari botol, balon, dan sedotan{' '}
            <strong>secara berurutan</strong>, simulasikan tarikan napasnya{' '}
            <strong>3 kali</strong>, lalu tulis refleksimu.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center text-xs text-plm-text-muted">
          <div className="bg-plm-bg rounded-xl p-3 space-y-1">
            <span className="text-2xl block">🔧</span>
            <span className="font-semibold">Rakit Berurutan</span>
          </div>
          <div className="bg-plm-bg rounded-xl p-3 space-y-1">
            <span className="text-2xl block">💨</span>
            <span className="font-semibold">Simulasi 3 Kali</span>
          </div>
          <div className="bg-plm-bg rounded-xl p-3 space-y-1">
            <span className="text-2xl block">✍️</span>
            <span className="font-semibold">Tulis Refleksi</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAppState('building')}
          className="bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-3.5 px-10 rounded-full transition motion-reduce:transition-none shadow-md min-h-[44px]"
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
        <div className="bg-plm-surface p-4 rounded-[20px] border border-plm-accent-muted/20 shadow-sm space-y-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-plm-text">
              🔧 Komponen Terpasang: <span className="text-[rgb(var(--plm-accent-strong))] font-mono">{terpasangCount}</span> / {komponen.length}
            </span>
            <span className="text-xs font-mono font-bold text-plm-text-muted">{persenRakit}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Progres merakit model paru-paru"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={persenRakit}
            aria-valuetext={`${terpasangCount} dari ${komponen.length} komponen terpasang`}
            className="w-full bg-plm-accent/15 h-2.5 rounded-full overflow-hidden"
          >
            <div
              className="bg-[rgb(var(--plm-accent-strong))] h-full transition-all duration-500 motion-reduce:transition-none"
              style={{ width: `${persenRakit}%` }}
            />
          </div>
          <p className="text-xs sm:text-sm text-plm-text-muted leading-relaxed">
            Pasang komponennya <strong className="text-plm-text">satu per satu secara berurutan</strong> ya,
            seperti merakit paru-paru sungguhan. Kalau urutannya belum tepat,
            Pak Alvi akan memberi petunjuk.
          </p>
        </div>

        {/* Umpan balik urutan rakit (bahasa anak, dibacakan pembaca layar) */}
        <div aria-live="polite">
          {umpanBalikRakit && (
            <p className="text-sm font-semibold text-plm-text bg-plm-warning/20 border border-plm-warning/60 rounded-[20px] px-4 py-3 leading-relaxed">
              <span aria-hidden="true">💡</span> {umpanBalikRakit}
            </p>
          )}
        </div>

        {/* Visual Model Paru-Paru */}
        <div className="bg-plm-surface border border-plm-accent-muted/20 rounded-[28px] p-6 text-center space-y-3 shadow-sm">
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
          {komponen.map((k) => {
            const langkahKe = urutanTerpasang.indexOf(k.id) + 1;
            const baruSalah = komponenSalahId === k.id && !k.terpasang;
            return (
            <div
              key={k.id}
              className={`flex items-center gap-4 p-4 rounded-[20px] border transition motion-reduce:transition-none ${
                k.terpasang
                  ? 'border-plm-success bg-plm-success/10 opacity-70'
                  : baruSalah
                    ? 'border-[rgb(var(--plm-error-strong))] bg-plm-error/10 border-2'
                    : `${k.warna} border-2`
              }`}
            >
              <span className="text-3xl shrink-0" aria-hidden="true">{k.emoji}</span>
              <div className="flex-1 min-w-0">
                <span className="font-bold text-sm text-plm-text block">{k.nama}</span>
                <span className="text-xs text-plm-text-muted">{k.fungsi}</span>
                {baruSalah && (
                  <span className="text-xs font-semibold text-[rgb(var(--plm-error-strong))] block mt-1">
                    Belum gilirannya — lihat petunjuk di atas ya.
                  </span>
                )}
              </div>
              {k.terpasang ? (
                <span className="text-xs font-bold text-plm-text bg-plm-success/20 px-3 py-1.5 rounded-full shrink-0">
                  ✓ Langkah {langkahKe}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handlePasang(k.id)}
                  aria-label={`Pasang ${k.nama}`}
                  className="bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white text-xs font-bold px-4 py-2 rounded-full transition motion-reduce:transition-none min-h-[44px] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
                >
                  Pasang
                </button>
              )}
            </div>
            );
          })}
        </div>

        {/* Tombol lanjut selalu terlihat; nonaktif + alasan sampai lengkap */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setAppState('simulation')}
            disabled={!semuaTerpasang}
            aria-describedby={!semuaTerpasang ? 'alasan-lanjut-simulasi' : undefined}
            className="w-full bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold py-4 px-6 rounded-full transition motion-reduce:transition-none shadow-md min-h-[48px] disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
          >
            {semuaTerpasang
              ? '🎉 Semua Terpasang! Lanjut Simulasi'
              : 'Lanjut Simulasi'}
          </button>
          {!semuaTerpasang && (
            <p id="alasan-lanjut-simulasi" className="text-xs sm:text-sm text-plm-text-muted text-center">
              Pasang dulu semua komponennya ya — baru {terpasangCount} dari{' '}
              {komponen.length} yang terpasang.
            </p>
          )}
        </div>
      </motion.div>
    );
  }

  // ── SIMULATION ──
  if (appState === 'simulation') {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="max-w-2xl mx-auto space-y-6">
        <div className="bg-plm-surface p-8 rounded-[28px] shadow-xl border border-plm-accent-muted/20 space-y-6 text-center">
          <h2 className="text-2xl font-bold font-display text-plm-text">Simulasi Kerja Paru-Paru</h2>
          <p className="text-sm text-plm-text-muted leading-relaxed">
            Klik tombol <strong>"Tarik Napas"</strong> sebanyak{' '}
            <strong>{SIMULASI_DIBUTUHKAN} kali</strong> untuk melihat diafragma
            bergerak dan udara masuk ke balon (paru-paru). Setelah{' '}
            {SIMULASI_DIBUTUHKAN} kali, tombol menulis refleksi akan terbuka.
          </p>

          {/* Indikator hitungan simulasi */}
          <div
            className="flex items-center justify-center gap-2"
            role="progressbar"
            aria-label="Hitungan simulasi tarik napas"
            aria-valuemin={0}
            aria-valuemax={SIMULASI_DIBUTUHKAN}
            aria-valuenow={Math.min(simulationCount, SIMULASI_DIBUTUHKAN)}
            aria-valuetext={`${Math.min(simulationCount, SIMULASI_DIBUTUHKAN)} dari ${SIMULASI_DIBUTUHKAN} kali tarik napas`}
          >
            {Array.from({ length: SIMULASI_DIBUTUHKAN }, (_, i) => (
              <span
                key={i}
                aria-hidden="true"
                className={`w-11 h-11 rounded-full flex items-center justify-center font-display font-bold text-sm border-2 transition motion-reduce:transition-none ${
                  simulationCount > i
                    ? 'bg-[rgb(var(--plm-accent-strong))] border-[rgb(var(--plm-accent-strong))] text-white'
                    : 'bg-plm-bg border-plm-accent-muted/50 text-plm-text-muted'
                }`}
              >
                {simulationCount > i ? '✓' : i + 1}
              </span>
            ))}
            <span className="text-sm font-bold text-plm-text ml-1" aria-hidden="true">
              {Math.min(simulationCount, SIMULASI_DIBUTUHKAN)}/{SIMULASI_DIBUTUHKAN} kali
            </span>
          </div>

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
              className="bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold py-3.5 px-8 rounded-full transition motion-reduce:transition-none shadow-md min-h-[44px] disabled:opacity-60"
            >
              {pulling ? '💨 Menghirup...' : '⬇️ Tarik Napas'}
            </button>
          </div>

          <p aria-live="polite" className="text-xs sm:text-sm text-plm-text-muted font-semibold">
            {simulationCount >= SIMULASI_DIBUTUHKAN
              ? `✅ Hebat! Kamu sudah menarik napas ${simulationCount} kali. Sekarang tulis refleksimu ya.`
              : simulationCount > 0
                ? `Bagus! Baru ${simulationCount} dari ${SIMULASI_DIBUTUHKAN} kali — tarik napas ${SIMULASI_DIBUTUHKAN - simulationCount} kali lagi ya.`
                : `Ayo mulai — tarik napas ${SIMULASI_DIBUTUHKAN} kali ya.`}
          </p>

          {/* Tombol lanjut selalu terlihat; nonaktif + alasan sampai 3 kali */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setAppState('reflection')}
              disabled={simulationCount < SIMULASI_DIBUTUHKAN}
              aria-describedby={
                simulationCount < SIMULASI_DIBUTUHKAN
                  ? 'alasan-lanjut-refleksi'
                  : undefined
              }
              className="w-full bg-plm-warning hover:bg-yellow-400 text-plm-text font-bold py-3.5 px-6 rounded-full transition motion-reduce:transition-none shadow-md min-h-[48px] disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
            >
              ✍️ Lanjut: Tulis Refleksiku
            </button>
            {simulationCount < SIMULASI_DIBUTUHKAN && (
              <p id="alasan-lanjut-refleksi" className="text-xs sm:text-sm text-plm-text-muted">
                Tombol ini terbuka setelah kamu menarik napas{' '}
                {SIMULASI_DIBUTUHKAN} kali — sekarang baru {simulationCount}{' '}
                dari {SIMULASI_DIBUTUHKAN} kali.
              </p>
            )}
          </div>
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
        className="max-w-xl mx-auto bg-plm-surface p-8 rounded-[28px] shadow-xl border border-plm-accent-muted/20 space-y-5"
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
          className="w-full bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold py-3.5 px-6 rounded-full transition motion-reduce:transition-none shadow-md min-h-[44px] disabled:opacity-60"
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
        className="max-w-xl mx-auto bg-plm-surface p-10 rounded-[28px] shadow-xl border border-plm-warning text-center space-y-6"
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

        {/* Langkah terakhir selesai → CTA utama ke sertifikat */}
        <div className="space-y-3">
          {savedOffline ? (
            <>
              <p className="text-xs sm:text-sm text-plm-text-muted leading-relaxed">
                Begitu internetmu kembali dan proyek ini terkirim, sertifikatmu
                akan terbuka bila semua modul sudah selesai.
              </p>
              <a
                href="/dashboard"
                className="flex w-full min-h-[48px] items-center justify-center rounded-full bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold py-3.5 px-6 transition motion-reduce:transition-none shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
              >
                🏠 Ke Dashboard
              </a>
            </>
          ) : (
            <>
              <p className="text-xs sm:text-sm text-plm-text-muted leading-relaxed">
                Proyek Akhir STEM adalah langkah terakhir — bila semua modulmu
                sudah selesai, sertifikatmu sekarang terbuka!
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <a
                  href="/sertifikat"
                  className="flex flex-1 min-h-[48px] items-center justify-center gap-2 rounded-full bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold py-3.5 px-6 transition motion-reduce:transition-none shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
                >
                  <span aria-hidden="true">🏆</span> Lihat Sertifikatku
                </a>
                <a
                  href="/dashboard"
                  className="flex flex-1 min-h-[48px] items-center justify-center rounded-full bg-plm-accent/10 hover:bg-plm-accent/20 text-[rgb(var(--plm-accent-strong))] font-bold py-3.5 px-6 transition motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
                >
                  🏠 Ke Dashboard
                </a>
              </div>
            </>
          )}
        </div>
      </motion.div>
    );
  }

  return null;
}
