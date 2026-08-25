import { useState, useRef, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import { fadeUp } from '@/lib/animations';
import { submitPengukuranNapas } from '@/lib/api';

type KondisiNapas = 'istirahat' | 'setelah-aktivitas' | 'tarik-napas-dalam';
type AppState = 'idle' | 'select-kondisi' | 'requesting-camera' | 'countdown' | 'measuring' | 'result' | 'manual-input' | 'error';

const DURASI_PENGUKURAN_DETIK = 30;
const NAPAS_PER_IKON = 4;

function hitung_kategori(napas: number): { label: string; emoji: string; warna: string } {
  if (napas < 12) return { label: 'Lambat (Bradipnea)', emoji: '🐢', warna: '#568366' };
  if (napas <= 20) return { label: 'Normal', emoji: '✅', warna: '#568366' };
  return { label: 'Cepat (Takipnea)', emoji: '⚡', warna: '#FB6E52' };
}

export default function CameraCaptureIsland() {
  const [appState, setAppState] = useState<AppState>('idle');
  const [kondisi, setKondisi] = useState<KondisiNapas>('istirahat');
  const [countdown, setCountdown] = useState<number>(3);
  const [sisa, setSisa] = useState<number>(DURASI_PENGUKURAN_DETIK);
  const [hasilNapas, setHasilNapas] = useState<number | null>(null);
  const [manualInput, setManualInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const shoulderYHistory = useRef<number[]>([]);
  const breathCountRef = useRef<number>(0);
  const lastPeakRef = useRef<'up' | 'down' | null>(null);
  const measureIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Cleanup stream on unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (measureIntervalRef.current) clearInterval(measureIntervalRef.current);
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, []);

  // ── Algoritma deteksi napas sederhana (tanpa MediaPipe) ──
  // Menggunakan analisis sinyal moving average pada ImageData Grayscale dari area bahu
  const detectBreath = useCallback(() => {
    if (!videoRef.current) return;
    const video = videoRef.current;

    // Buat canvas sementara untuk membaca pixel area bahu (1/4 lebar, tinggi 0.2-0.5)
    const canvas = document.createElement('canvas');
    const W = 80;
    const H = 40;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, video.videoWidth * 0.25, video.videoHeight * 0.2, video.videoWidth * 0.5, video.videoHeight * 0.3, 0, 0, W, H);
    const data = ctx.getImageData(0, 0, W, H).data;

    // Hitung average luminance sebagai proxy gerakan bahu
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    const avg = sum / (W * H);
    shoulderYHistory.current.push(avg);

    // Jaga buffer 20 frame terakhir
    if (shoulderYHistory.current.length > 20) {
      shoulderYHistory.current.shift();
    }

    // Hitung moving average
    const n = shoulderYHistory.current.length;
    if (n < 6) return;
    const recent = shoulderYHistory.current.slice(-6).reduce((a, b) => a + b, 0) / 6;
    const older = shoulderYHistory.current.slice(-12, -6).reduce((a, b) => a + b, 0) / 6;
    const diff = recent - older;
    const THRESHOLD = 0.4;

    if (diff > THRESHOLD && lastPeakRef.current !== 'up') {
      lastPeakRef.current = 'up';
    } else if (diff < -THRESHOLD && lastPeakRef.current === 'up') {
      // Transisi dari puncak ke lembah = 1 siklus napas
      breathCountRef.current += 1;
      lastPeakRef.current = 'down';
    }
  }, []);

  // ── Request Kamera ──
  const requestCamera = useCallback(async () => {
    setAppState('requesting-camera');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      // Mulai Countdown 3 detik
      setAppState('countdown');
      setCountdown(3);
      let c = 3;
      const cTimer = setInterval(() => {
        c -= 1;
        setCountdown(c);
        if (c <= 0) {
          clearInterval(cTimer);
          startMeasuring();
        }
      }, 1000);
    } catch {
      setAppState('manual-input');
    }
  }, []);

  // ── Mulai Pengukuran ──
  const startMeasuring = useCallback(() => {
    breathCountRef.current = 0;
    lastPeakRef.current = null;
    shoulderYHistory.current = [];
    setSisa(DURASI_PENGUKURAN_DETIK);
    setAppState('measuring');

    let elapsed = 0;

    // Interval sampling gerakan bahu ~10 FPS
    measureIntervalRef.current = setInterval(detectBreath, 100);

    // Timer countdown
    timerIntervalRef.current = setInterval(() => {
      elapsed += 1;
      setSisa(DURASI_PENGUKURAN_DETIK - elapsed);
      if (elapsed >= DURASI_PENGUKURAN_DETIK) {
        clearInterval(measureIntervalRef.current!);
        clearInterval(timerIntervalRef.current!);

        // Hitung napas per menit dari 30 detik → kalikan 2
        const napas30 = breathCountRef.current;
        const napasPerMenit = Math.max(1, Math.round(napas30 * 2));

        // Hentikan kamera
        streamRef.current?.getTracks().forEach((t) => t.stop());

        setHasilNapas(napasPerMenit);
        setAppState('result');
      }
    }, 1000);
  }, [detectBreath]);

  // ── Submit Hasil ──
  const handleSubmit = async (napas: number) => {
    setSubmitting(true);
    try {
      await submitPengukuranNapas({
        siswaId: 'siswa-demo',
        kelasId: 'kelas-demo',
        kondisi,
        jumlahNapasPerMenit: napas,
        metodeInput: appState === 'manual-input' ? 'manual' : 'kamera',
      });
      setSubmitted(true);
    } catch (err) {
      console.error('[Submit Pengukuran Error]:', err);
      setErrorMsg('Gagal menyimpan data. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSubmit = () => {
    const n = parseInt(manualInput, 10);
    if (isNaN(n) || n < 1 || n > 100) {
      setErrorMsg('Masukkan angka napas yang valid (1–100).');
      return;
    }
    setHasilNapas(n);
    setAppState('result');
  };

  const handleReset = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (measureIntervalRef.current) clearInterval(measureIntervalRef.current);
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    setAppState('idle');
    setHasilNapas(null);
    setManualInput('');
    setErrorMsg('');
    setSubmitted(false);
    setSubmitting(false);
    breathCountRef.current = 0;
  };

  // ─────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────

  // Layar IDLE
  if (appState === 'idle') {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="max-w-2xl mx-auto space-y-6">
        <div className="bg-plm-surface rounded-2xl p-8 shadow-md border border-plm-accent-muted/20 text-center space-y-4">
          <span className="text-6xl block">📷</span>
          <h2 className="text-2xl font-bold font-display text-plm-text">Ukur Laju Napasku</h2>
          <p className="text-sm text-plm-text-muted max-w-md mx-auto leading-relaxed">
            Izinkan akses kamera dan duduk tegak. Sistem akan menghitung napas kamu selama <strong>30 detik</strong> menggunakan gerakan bahu yang terdeteksi.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <button onClick={() => setAppState('select-kondisi')}
              className="bg-plm-accent hover:bg-plm-accent-muted text-white font-semibold py-3.5 px-8 rounded-xl transition shadow-md min-h-[44px]">
              📸 Mulai dengan Kamera
            </button>
            <button onClick={() => setAppState('manual-input')}
              className="bg-plm-accent/10 hover:bg-plm-accent/20 text-plm-accent font-semibold py-3.5 px-6 rounded-xl transition min-h-[44px]">
              ✏️ Masukkan Manual
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  // Layar PILIH KONDISI
  if (appState === 'select-kondisi') {
    const options: Array<{ value: KondisiNapas; label: string; desc: string; emoji: string }> = [
      { value: 'istirahat', label: 'Saat Istirahat', desc: 'Duduk tenang, belum melakukan aktivitas.', emoji: '😌' },
      { value: 'setelah-aktivitas', label: 'Setelah Aktivitas', desc: 'Baru selesai berolahraga atau bergerak.', emoji: '🏃' },
      { value: 'tarik-napas-dalam', label: 'Tarik Napas Dalam', desc: 'Bernapas dalam-dalam secara perlahan.', emoji: '🧘' },
    ];
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="max-w-2xl mx-auto space-y-5">
        <h2 className="text-xl font-bold font-display text-plm-text">Kondisi Napas Saat Ini</h2>
        <p className="text-sm text-plm-text-muted">Pilih kondisi yang sesuai sebelum memulai pengukuran.</p>
        <div className="space-y-3">
          {options.map((opt) => (
            <button key={opt.value} onClick={() => { setKondisi(opt.value); requestCamera(); }}
              className={`w-full p-4 rounded-xl border text-left flex items-center gap-4 transition min-h-[60px] hover:border-plm-accent hover:bg-plm-accent/5 ${
                kondisi === opt.value ? 'border-2 border-plm-accent bg-plm-accent/10' : 'border-plm-accent-muted/30 bg-plm-surface'
              }`}>
              <span className="text-3xl shrink-0">{opt.emoji}</span>
              <div>
                <span className="font-bold text-sm text-plm-text block">{opt.label}</span>
                <span className="text-xs text-plm-text-muted">{opt.desc}</span>
              </div>
            </button>
          ))}
        </div>
        <button onClick={() => setAppState('idle')} className="text-xs text-plm-text-muted hover:text-plm-text">
          ← Kembali
        </button>
      </motion.div>
    );
  }

  // Layar REQUESTING CAMERA
  if (appState === 'requesting-camera') {
    return (
      <div className="max-w-2xl mx-auto flex items-center justify-center min-h-[300px]">
        <div className="text-center space-y-3">
          <span className="text-5xl animate-pulse block">📷</span>
          <p className="text-sm font-semibold text-plm-text-muted">Menunggu izin kamera...</p>
        </div>
      </div>
    );
  }

  // Layar COUNTDOWN
  if (appState === 'countdown') {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="relative bg-black rounded-2xl overflow-hidden aspect-video">
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <motion.span
              key={countdown}
              initial={{ scale: 1.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="text-8xl font-bold text-white font-mono"
            >
              {countdown}
            </motion.span>
          </div>
          <div className="absolute top-3 left-3 bg-black/60 text-white text-xs font-semibold px-3 py-1 rounded-full">
            Bersiap...
          </div>
        </div>
        <p className="text-center text-sm text-plm-text-muted">Duduk tegak dan hadapkan bahu ke kamera</p>
      </div>
    );
  }

  // Layar MEASURING
  if (appState === 'measuring') {
    const persen = ((DURASI_PENGUKURAN_DETIK - sisa) / DURASI_PENGUKURAN_DETIK) * 100;
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="relative bg-black rounded-2xl overflow-hidden aspect-video">
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
          <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
            <div className="w-full bg-white/20 h-2 rounded-full mb-1 overflow-hidden">
              <div className="bg-plm-warning h-full transition-all duration-1000" style={{ width: `${persen}%` }} />
            </div>
            <span className="text-white text-xs font-semibold">⏱️ Sisa: {sisa} detik | 🫁 Napas: {breathCountRef.current}</span>
          </div>
          <div className="absolute top-3 left-3 bg-plm-error/90 text-white text-xs font-bold px-3 py-1 rounded-full animate-pulse">
            🔴 MEREKAM
          </div>
        </div>
        <p className="text-center text-xs text-plm-text-muted">Bernapas normal, jangan bergerak berlebihan</p>
      </div>
    );
  }

  // Layar MANUAL INPUT
  if (appState === 'manual-input') {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="max-w-md mx-auto bg-plm-surface p-8 rounded-2xl shadow-md border border-plm-accent-muted/20 space-y-5">
        <h2 className="text-xl font-bold font-display text-plm-text">✏️ Masukkan Laju Napas Manual</h2>
        <p className="text-sm text-plm-text-muted leading-relaxed">
          Hitung berapa kali kamu bernapas dalam 1 menit menggunakan stopwatch, lalu masukkan angkanya.
        </p>
        <div className="space-y-2">
          <label className="text-xs font-bold text-plm-text-muted uppercase">Kondisi</label>
          <select value={kondisi} onChange={(e) => setKondisi(e.target.value as KondisiNapas)}
            className="w-full border border-plm-accent-muted/30 rounded-xl px-4 py-3 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-plm-accent">
            <option value="istirahat">Saat Istirahat</option>
            <option value="setelah-aktivitas">Setelah Aktivitas</option>
            <option value="tarik-napas-dalam">Tarik Napas Dalam</option>
          </select>
        </div>
        <div className="space-y-2">
          <label className="text-xs font-bold text-plm-text-muted uppercase">Jumlah Napas / Menit</label>
          <input type="number" min={1} max={100} value={manualInput}
            onChange={(e) => { setManualInput(e.target.value); setErrorMsg(''); }}
            placeholder="Contoh: 16"
            className="w-full border border-plm-accent-muted/30 rounded-xl px-4 py-3 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-plm-accent"
          />
          {errorMsg && <p className="text-xs text-plm-error">{errorMsg}</p>}
        </div>
        <div className="flex gap-3">
          <button onClick={handleManualSubmit}
            className="flex-1 bg-plm-accent hover:bg-plm-accent-muted text-white font-semibold py-3.5 rounded-xl transition shadow-md min-h-[44px]">
            Simpan Hasil ➔
          </button>
          <button onClick={() => setAppState('idle')}
            className="px-4 bg-plm-bg border border-plm-accent-muted/30 text-plm-text-muted rounded-xl hover:text-plm-text transition min-h-[44px]">
            ← Batal
          </button>
        </div>
      </motion.div>
    );
  }

  // Layar RESULT
  if (appState === 'result' && hasilNapas !== null) {
    const kat = hitung_kategori(hasilNapas);
    const jumlahIkon = Math.max(1, Math.round(hasilNapas / NAPAS_PER_IKON));

    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="max-w-xl mx-auto space-y-5">
        <div className="bg-plm-surface p-8 rounded-2xl shadow-xl border border-plm-accent-muted/20 space-y-5 text-center">
          <span className="text-5xl block">{kat.emoji}</span>
          <div>
            <h2 className="text-3xl font-bold font-mono text-plm-accent">{hasilNapas} <span className="text-base font-sans text-plm-text-muted">kali/menit</span></h2>
            <p className="text-sm font-bold text-plm-text mt-1">{kat.label}</p>
          </div>

          {/* Piktogram Visual */}
          <div className="bg-plm-bg rounded-xl p-4 space-y-2">
            <span className="text-[11px] font-bold uppercase text-plm-text-muted tracking-wider block">Piktogram Napas Kamu</span>
            <div className="flex flex-wrap gap-2 justify-center">
              {Array.from({ length: jumlahIkon }).map((_, i) => (
                <span key={i} className="text-3xl">🫁</span>
              ))}
            </div>
            <span className="text-[10px] text-plm-text-muted">1 ikon = {NAPAS_PER_IKON} kali napas</span>
          </div>

          {submitted ? (
            <div className="bg-plm-success/15 border border-plm-success text-plm-text text-sm font-semibold p-3 rounded-xl">
              ✅ Data berhasil disimpan ke Buku Piktogram-mu!
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-3">
              <button onClick={() => handleSubmit(hasilNapas)} disabled={submitting}
                className="flex-1 bg-plm-accent hover:bg-plm-accent-muted text-white font-semibold py-3.5 px-6 rounded-xl transition shadow-md min-h-[44px] disabled:opacity-60">
                {submitting ? '🔄 Menyimpan...' : '💾 Simpan ke Buku Piktogram'}
              </button>
              <button onClick={handleReset}
                className="px-5 bg-plm-bg border border-plm-accent-muted/30 text-plm-text-muted rounded-xl hover:text-plm-text transition min-h-[44px]">
                Ulangi
              </button>
            </div>
          )}
          {submitted && (
            <div className="flex gap-3">
              <a href="/buku-piktogram" className="flex-1">
                <button className="w-full bg-plm-accent/10 hover:bg-plm-accent/20 text-plm-accent font-semibold py-3 rounded-xl transition min-h-[44px]">
                  📖 Lihat Buku Piktogram ➔
                </button>
              </a>
              <button onClick={handleReset} className="px-5 bg-plm-bg border border-plm-accent-muted/30 text-plm-text-muted rounded-xl hover:text-plm-text transition min-h-[44px]">
                Ukur Lagi
              </button>
            </div>
          )}
          {errorMsg && <p className="text-xs text-plm-error">{errorMsg}</p>}
        </div>
      </motion.div>
    );
  }

  return null;
}
