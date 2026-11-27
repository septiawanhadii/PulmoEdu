import { useState } from 'react';
import { motion } from 'framer-motion';
import { fadeUp } from '@/lib/animations';
import { submitPengukuranNapas } from '@/lib/api';
import { $xpLokal } from '@/lib/stores';

type KondisiNapas = 'istirahat' | 'setelah-aktivitas' | 'tarik-napas-dalam';
type AppState = 'manual-input' | 'result';

const NAPAS_PER_IKON = 4;

const KONDISI_OPTIONS: Array<{ value: KondisiNapas; label: string; desc: string; emoji: string }> = [
  { value: 'istirahat', label: 'Saat Istirahat', desc: 'Duduk tenang, belum melakukan aktivitas.', emoji: '😌' },
  { value: 'setelah-aktivitas', label: 'Setelah Aktivitas', desc: 'Baru selesai berolahraga atau bergerak.', emoji: '🏃' },
  { value: 'tarik-napas-dalam', label: 'Tarik Napas Dalam', desc: 'Bernapas dalam-dalam secara perlahan.', emoji: '🧘' },
];

function hitungKategori(napas: number): { label: string; emoji: string; warna: string } {
  if (napas < 12) return { label: 'Lambat (Bradipnea)', emoji: '🐢', warna: '#568366' };
  if (napas <= 20) return { label: 'Normal', emoji: '✅', warna: '#568366' };
  return { label: 'Cepat (Takipnea)', emoji: '⚡', warna: '#FB6E52' };
}

export default function PengukuranNapasIsland() {
  const [appState, setAppState] = useState<AppState>('manual-input');
  const [kondisi, setKondisi] = useState<KondisiNapas>('istirahat');
  const [hasilNapas, setHasilNapas] = useState<number | null>(null);
  const [manualInput, setManualInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [xpGained, setXpGained] = useState<number>(0);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(manualInput, 10);
    if (isNaN(n) || n < 1 || n > 100) {
      setErrorMsg('Masukkan angka napas yang valid (1–100).');
      return;
    }
    setErrorMsg('');
    setHasilNapas(n);
    setAppState('result');
  };

  const handleSave = async (napas: number) => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await submitPengukuranNapas({
        kondisi,
        jumlahNapasPerMenit: napas,
        metodeInput: 'manual',
      });
      $xpLokal.set(res.xpTotal);
      setXpGained(res.xpGained);
      setSubmitted(true);
    } catch (err) {
      console.error('[Submit Pengukuran Error]:', err);
      setErrorMsg('Gagal menyimpan data. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setAppState('manual-input');
    setHasilNapas(null);
    setManualInput('');
    setErrorMsg('');
    setSubmitted(false);
    setSubmitting(false);
    setXpGained(0);
  };

  if (appState === 'result' && hasilNapas !== null) {
    const kat = hitungKategori(hasilNapas);
    const jumlahIkon = Math.max(1, Math.round(hasilNapas / NAPAS_PER_IKON));
    const kondisiAktif = KONDISI_OPTIONS.find((opt) => opt.value === kondisi);

    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="max-w-xl mx-auto space-y-5">
        <div className="bg-plm-surface p-8 rounded-2xl shadow-xl border border-plm-accent-muted/20 space-y-5 text-center">
          <span className="text-5xl block">{kat.emoji}</span>
          <div>
            <h2 className="text-3xl font-bold font-mono text-plm-accent">
              {hasilNapas} <span className="text-base font-sans text-plm-text-muted">kali/menit</span>
            </h2>
            <p className="text-sm font-bold text-plm-text mt-1">{kat.label}</p>
            {kondisiAktif && (
              <p className="text-xs text-plm-text-muted mt-1">
                Kondisi: {kondisiAktif.emoji} {kondisiAktif.label}
              </p>
            )}
          </div>

          {/* Piktogram Visual */}
          <div className="bg-plm-bg rounded-xl p-4 space-y-2">
            <span className="text-[11px] font-bold uppercase text-plm-text-muted tracking-wider block">
              Piktogram Napas Kamu
            </span>
            <div className="flex flex-wrap gap-2 justify-center">
              {Array.from({ length: jumlahIkon }).map((_, i) => (
                <span key={i} className="text-3xl">🫁</span>
              ))}
            </div>
            <span className="text-[10px] text-plm-text-muted">1 ikon = {NAPAS_PER_IKON} kali napas</span>
          </div>

          {submitted ? (
            <div className="bg-plm-success/15 border border-plm-success text-plm-text text-sm font-semibold p-3 rounded-xl space-y-1">
              <p>✅ Data berhasil disimpan ke Buku Piktogram-mu!</p>
              {xpGained > 0 ? (
                <p className="text-xs font-mono text-plm-accent">+{xpGained} XP ditambahkan!</p>
              ) : (
                <p className="text-xs text-plm-text-muted">
                  Tercatat di riwayat (bonus XP untuk kondisi ini sudah pernah kamu raih).
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => handleSave(hasilNapas)}
                disabled={submitting}
                className="flex-1 bg-plm-accent hover:bg-plm-accent-muted text-white font-semibold py-3.5 px-6 rounded-xl transition shadow-md min-h-[44px] disabled:opacity-60"
              >
                {submitting ? '🔄 Menyimpan...' : '💾 Simpan ke Buku Piktogram'}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-5 bg-plm-bg border border-plm-accent-muted/30 text-plm-text-muted rounded-xl hover:text-plm-text transition min-h-[44px]"
              >
                Ulangi
              </button>
            </div>
          )}

          {submitted && (
            <div className="flex gap-3">
              <a href="/buku-piktogram" className="flex-1">
                <button
                  type="button"
                  className="w-full bg-plm-accent/10 hover:bg-plm-accent/20 text-plm-accent font-semibold py-3 rounded-xl transition min-h-[44px]"
                >
                  📖 Lihat Buku Piktogram ➔
                </button>
              </a>
              <button
                type="button"
                onClick={handleReset}
                className="px-5 bg-plm-bg border border-plm-accent-muted/30 text-plm-text-muted rounded-xl hover:text-plm-text transition min-h-[44px]"
              >
                Ukur Lagi
              </button>
            </div>
          )}

          {errorMsg && <p className="text-xs text-plm-error">{errorMsg}</p>}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.form
      onSubmit={handleManualSubmit}
      variants={fadeUp}
      initial="hidden"
      animate="visible"
      className="max-w-xl mx-auto bg-plm-surface p-6 sm:p-8 rounded-2xl shadow-md border border-plm-accent-muted/20 space-y-5"
    >
      <div className="space-y-1">
        <h2 className="text-xl font-bold font-display text-plm-text">✏️ Input Laju Napas Manual</h2>
        <p className="text-sm text-plm-text-muted leading-relaxed">
          Hitung berapa kali kamu bernapas dalam 1 menit menggunakan jam atau stopwatch, lalu masukkan hasilnya di bawah ini.
        </p>
      </div>

      <div className="space-y-2">
        <span className="text-xs font-bold text-plm-text-muted uppercase block">Pilih Kondisi Napas</span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {KONDISI_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setKondisi(opt.value)}
              aria-pressed={kondisi === opt.value}
              className={`p-3.5 rounded-xl border text-left space-y-1 transition min-h-[60px] hover:border-plm-accent ${
                kondisi === opt.value
                  ? 'border-2 border-plm-accent bg-plm-accent/10'
                  : 'border-plm-accent-muted/30 bg-plm-bg'
              }`}
            >
              <span className="text-2xl block">{opt.emoji}</span>
              <span className="font-bold text-xs text-plm-text block">{opt.label}</span>
              <span className="text-[11px] text-plm-text-muted leading-snug block">{opt.desc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="jumlah-napas" className="text-xs font-bold text-plm-text-muted uppercase block">
          Jumlah Napas / Menit
        </label>
        <input
          id="jumlah-napas"
          type="number"
          min={1}
          max={100}
          value={manualInput}
          onChange={(e) => {
            setManualInput(e.target.value);
            setErrorMsg('');
          }}
          placeholder="Contoh: 16"
          className="w-full border border-plm-accent-muted/30 rounded-xl px-4 py-3 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-plm-accent"
        />
        {errorMsg && <p className="text-xs text-plm-error">{errorMsg}</p>}
      </div>

      <button
        type="submit"
        className="w-full bg-plm-accent hover:bg-plm-accent-muted text-white font-semibold py-3.5 rounded-xl transition shadow-md min-h-[44px]"
      >
        Lihat Hasil &amp; Piktogram ➔
      </button>
    </motion.form>
  );
}
