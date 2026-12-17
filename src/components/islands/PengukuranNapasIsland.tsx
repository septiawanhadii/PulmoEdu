import { useState } from 'react';
import { motion } from 'framer-motion';
import { fadeUp } from '@/lib/animations';
import { submitPengukuranNapas } from '@/lib/api';
import { $xpLokal } from '@/lib/stores';
import StopwatchNapas, { type StopwatchResult } from './StopwatchNapas';

type KondisiNapas = 'istirahat' | 'setelah-aktivitas' | 'tarik-napas-dalam';
type AppState = 'manual-input' | 'result';

const NAPAS_PER_IKON = 4;

const KONDISI_OPTIONS: Array<{ value: KondisiNapas; label: string; desc: string; emoji: string }> = [
  { value: 'istirahat', label: 'Saat Istirahat', desc: 'Duduk tenang, belum melakukan aktivitas.', emoji: '😌' },
  { value: 'setelah-aktivitas', label: 'Setelah Aktivitas', desc: 'Baru selesai berolahraga atau bergerak.', emoji: '🏃' },
  { value: 'tarik-napas-dalam', label: 'Tarik Napas Dalam', desc: 'Bernapas dalam-dalam secara perlahan.', emoji: '🧘' },
];

// Rentang selaras materi Modul 3: normal saat istirahat 12–20 kali/menit.
function hitungKategori(napas: number): { label: string; penjelasan: string; emoji: string; warna: string } {
  if (napas < 12) {
    return {
      label: 'Napas Pelan',
      penjelasan:
        'Napasmu lebih pelan dari biasanya (normal saat istirahat 12–20 kali/menit). Ini wajar saat tarik napas dalam. Dokter menyebut napas sangat pelan "bradipnea".',
      emoji: '🐢',
      warna: '#568366',
    };
  }
  if (napas <= 20) {
    return {
      label: 'Napas Normal',
      penjelasan: 'Hebat! Napasmu berada di rentang normal saat istirahat, yaitu 12–20 kali/menit.',
      emoji: '✅',
      warna: '#568366',
    };
  }
  return {
    label: 'Napas Cepat',
    penjelasan:
      'Napasmu lebih cepat dari rentang istirahat (12–20 kali/menit). Ini wajar setelah berlari atau berolahraga. Dokter menyebut napas sangat cepat "takipnea".',
    emoji: '⚡',
    warna: '#FB6E52',
  };
}

// Angka di luar rentang ini sangat jarang untuk anak — minta cek ulang dulu,
// tapi tetap boleh disimpan kalau memang hasil hitungan sebenarnya.
const BATAS_PELAN_EKSTREM = 8;
const BATAS_CEPAT_EKSTREM = 40;

function perluCekUlang(napas: number): boolean {
  return napas < BATAS_PELAN_EKSTREM || napas > BATAS_CEPAT_EKSTREM;
}

export default function PengukuranNapasIsland() {
  const [appState, setAppState] = useState<AppState>('manual-input');
  const [kondisi, setKondisi] = useState<KondisiNapas>('istirahat');
  const [hasilNapas, setHasilNapas] = useState<number | null>(null);
  const [manualInput, setManualInput] = useState<string>('');
  const [prefilledFromStopwatch, setPrefilledFromStopwatch] = useState<boolean>(false);
  const [stopwatchKey, setStopwatchKey] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [savedOffline, setSavedOffline] = useState<boolean>(false);
  const [xpGained, setXpGained] = useState<number>(0);
  // Angka ekstrem yang menunggu konfirmasi "yakin?" sebelum lanjut ke hasil.
  const [angkaPerluKonfirmasi, setAngkaPerluKonfirmasi] = useState<number | null>(null);

  const tampilkanHasil = (nilai: number) => {
    setAngkaPerluKonfirmasi(null);
    setErrorMsg('');
    setHasilNapas(nilai);
    setAppState('result');
  };

  const lanjutKeHasil = (nilai: number) => {
    if (isNaN(nilai) || nilai < 1 || nilai > 100) {
      setErrorMsg('Masukkan angka napas yang valid (1–100).');
      return;
    }
    if (perluCekUlang(nilai)) {
      setErrorMsg('');
      setAngkaPerluKonfirmasi(nilai);
      return;
    }
    tampilkanHasil(nilai);
  };

  // "Ukur lagi" dari peringatan kewajaran: kosongkan angka lama supaya
  // tidak tertukar dengan hasil pengukuran berikutnya.
  const handleUkurLagiDariPeringatan = () => {
    setAngkaPerluKonfirmasi(null);
    setManualInput('');
    setPrefilledFromStopwatch(false);
    setStopwatchKey((k) => k + 1);
    setErrorMsg('');
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(manualInput, 10);
    lanjutKeHasil(n);
  };

  const handleStopwatchFinish = (result: StopwatchResult) => {
    if (result.lajuPerMenit !== null) {
      setManualInput(String(result.lajuPerMenit));
      setPrefilledFromStopwatch(true);
      setErrorMsg('');
    }
  };

  const handleConfirmStopwatchRate = (rate: number) => {
    setManualInput(String(rate));
    setPrefilledFromStopwatch(true);
    lanjutKeHasil(rate);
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
      if (res.queuedOffline) {
        setSavedOffline(true);
        setXpGained(0);
      } else {
        setSavedOffline(false);
        $xpLokal.set(res.xpTotal);
        window.dispatchEvent(new CustomEvent('pulmoedu:xp-updated', { detail: { xpTotal: res.xpTotal } }));
        setXpGained(res.xpGained);
      }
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
    setPrefilledFromStopwatch(false);
    setStopwatchKey((k) => k + 1);
    setErrorMsg('');
    setSubmitted(false);
    setSavedOffline(false);
    setSubmitting(false);
    setXpGained(0);
    setAngkaPerluKonfirmasi(null);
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
            <h2 className="text-3xl font-bold font-mono text-[rgb(var(--plm-accent-strong))]">
              {hasilNapas} <span className="text-base font-sans text-plm-text-muted">kali/menit</span>
            </h2>
            <p className="text-sm font-bold text-plm-text mt-1">{kat.label}</p>
            <p className="text-xs text-plm-text-muted leading-relaxed mt-1 max-w-md mx-auto">{kat.penjelasan}</p>
            {kondisiAktif && (
              <p className="text-xs text-plm-text-muted mt-1">
                Kondisi: {kondisiAktif.emoji} {kondisiAktif.label}
              </p>
            )}
          </div>

          {/* Piktogram Visual */}
          <div className="bg-plm-bg rounded-xl p-4 space-y-2">
            <span className="text-xs font-bold uppercase text-plm-text-muted tracking-wider block">
              Piktogram Napas Kamu
            </span>
            <div
              className="flex flex-wrap gap-2 justify-center"
              role="img"
              aria-label={`Piktogram ${jumlahIkon} ikon paru-paru, mewakili sekitar ${hasilNapas} kali napas per menit`}
            >
              {Array.from({ length: jumlahIkon }).map((_, i) => (
                <span key={i} className="text-3xl" aria-hidden="true">🫁</span>
              ))}
            </div>
            <span className="text-xs text-plm-text-muted leading-relaxed block">
              Skala piktogram: setiap 1 ikon 🫁 mewakili {NAPAS_PER_IKON} kali napas per menit.
              Napasmu {hasilNapas} kali/menit ÷ {NAPAS_PER_IKON} ≈ {jumlahIkon} ikon (dibulatkan).
            </span>
          </div>

          {submitted ? (
            savedOffline ? (
              <div className="bg-plm-warning/20 border border-plm-warning text-plm-text text-sm font-semibold p-3 rounded-xl space-y-1">
                <p>💾 Tersimpan di perangkat, akan terkirim saat online.</p>
                <p className="text-xs text-plm-text-muted font-normal">
                  Hasil pengukuran ini otomatis masuk ke Buku Piktogram &amp; menghitung XP begitu koneksi kembali.
                </p>
              </div>
            ) : (
              <div className="bg-plm-success/15 border border-plm-success text-plm-text text-sm font-semibold p-3 rounded-xl space-y-1">
                <p>✅ Data berhasil disimpan ke Buku Piktogram-mu!</p>
                {xpGained > 0 ? (
                  <p className="text-xs font-mono text-[rgb(var(--plm-accent-strong))]">+{xpGained} XP ditambahkan!</p>
                ) : (
                  <p className="text-xs text-plm-text-muted">
                    Tercatat di riwayat (bonus XP untuk kondisi ini sudah pernah kamu raih).
                  </p>
                )}
              </div>
            )
          ) : (
            <>
            <p className="text-xs text-plm-text-muted leading-relaxed">
              Bonus XP pengukuran hanya diberikan sekali untuk tiap kondisi — yang terpenting
              angkanya jujur dari hasil hitunganmu, bukan besar atau kecilnya.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => handleSave(hasilNapas)}
                disabled={submitting}
                className="flex-1 bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-3.5 px-6 rounded-xl transition motion-reduce:transition-none shadow-md min-h-[44px] disabled:opacity-60"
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
            </>
          )}

          {submitted && (
            <div className="flex gap-3">
              <a href="/buku-piktogram" className="flex-1">
                <button
                  type="button"
                  className="w-full bg-plm-accent/10 hover:bg-plm-accent/20 text-[rgb(var(--plm-accent-strong))] font-semibold py-3 rounded-xl transition min-h-[44px]"
                >
                  📖 Lihat Buku Piktogram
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

          {errorMsg && <p className="text-xs text-[rgb(var(--plm-error-strong))]">{errorMsg}</p>}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={fadeUp}
      initial="hidden"
      animate="visible"
      className="max-w-xl mx-auto bg-plm-surface p-6 sm:p-8 rounded-2xl shadow-md border border-plm-accent-muted/20 space-y-6"
    >
      <div className="space-y-1">
        <h2 className="text-xl font-bold font-display text-plm-text">✏️ Input Laju Napas Manual</h2>
        <p className="text-sm text-plm-text-muted leading-relaxed">
          Gunakan stopwatch di bawah untuk membantu menghitung napasmu, atau langsung ketik hasil
          hitungan manualmu dalam 1 menit.
        </p>
      </div>

      {/* Pilihan Kondisi Napas */}
      <div className="space-y-2">
        <span className="text-xs font-bold text-plm-text-muted uppercase block">Pilih Kondisi Napas</span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {KONDISI_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setKondisi(opt.value)}
              aria-pressed={kondisi === opt.value}
              className={`p-3.5 rounded-xl border text-left space-y-1 transition min-h-[60px] hover:border-[rgb(var(--plm-accent-strong))] ${
                kondisi === opt.value
                  ? 'border-2 border-[rgb(var(--plm-accent-strong))] bg-plm-accent/10'
                  : 'border-plm-accent-muted/30 bg-plm-bg'
              }`}
            >
              <span className="text-2xl block">{opt.emoji}</span>
              <span className="font-bold text-xs text-plm-text block">{opt.label}</span>
              <span className="text-xs text-plm-text-muted leading-snug block">{opt.desc}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Stopwatch Bantu Hitung (Tambahan Opsional) */}
      <StopwatchNapas
        key={stopwatchKey}
        onFinish={handleStopwatchFinish}
        onConfirmRate={handleConfirmStopwatchRate}
        onResetStopwatch={() => {
          // Reset/Ukur Ulang stopwatch juga mengosongkan angka lama di kolom
          // manual, supaya hasil lama tidak ikut tersimpan tanpa sengaja.
          setPrefilledFromStopwatch(false);
          setManualInput('');
          setAngkaPerluKonfirmasi(null);
          setErrorMsg('');
        }}
      />

      {/* Peringatan kewajaran angka ekstrem — cek ulang, bukan larangan */}
      {angkaPerluKonfirmasi !== null && (
        <div
          role="alert"
          className="bg-plm-warning/20 border border-plm-warning rounded-xl p-4 space-y-3 text-left"
        >
          <p className="text-sm font-bold text-plm-text">
            🤔 Hmm, {angkaPerluKonfirmasi} kali/menit itu{' '}
            {angkaPerluKonfirmasi < BATAS_PELAN_EKSTREM ? 'sangat pelan' : 'sangat cepat'}.
          </p>
          <p className="text-xs text-plm-text-muted leading-relaxed">
            Napas anak saat istirahat biasanya 12–20 kali/menit. Yakin hitunganmu sudah benar?
            Coba ukur lagi pelan-pelan selama 1 menit penuh. Kalau memang segitu hasil
            hitunganmu, kamu tetap boleh menyimpannya.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleUkurLagiDariPeringatan}
              className="flex-1 bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-3 px-4 rounded-xl text-sm transition motion-reduce:transition-none min-h-[44px]"
            >
              🔁 Ukur Lagi
            </button>
            <button
              type="button"
              onClick={() => tampilkanHasil(angkaPerluKonfirmasi)}
              className="flex-1 bg-plm-surface border border-plm-accent-muted/40 text-plm-text font-semibold py-3 px-4 rounded-xl text-sm transition min-h-[44px]"
            >
              Ya, Angkanya Benar
            </button>
          </div>
        </div>
      )}

      {/* Form Input Manual (Tetap Berfungsi Penuh) */}
      <form onSubmit={handleManualSubmit} className="space-y-4 pt-2 border-t border-plm-accent-muted/20">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label htmlFor="jumlah-napas" className="text-xs font-bold text-plm-text-muted uppercase block">
              Jumlah Napas / Menit
            </label>
            {prefilledFromStopwatch && (
              <span className="text-xs font-semibold text-[rgb(var(--plm-accent-strong))] bg-plm-accent/10 px-2 py-0.5 rounded-full">
                ✨ Terisi dari stopwatch (bisa diubah)
              </span>
            )}
          </div>
          <input
            id="jumlah-napas"
            type="number"
            min={1}
            max={100}
            value={manualInput}
            onChange={(e) => {
              setManualInput(e.target.value);
              setPrefilledFromStopwatch(false);
              setAngkaPerluKonfirmasi(null);
              setErrorMsg('');
            }}
            placeholder="Contoh: 16"
            className="w-full border border-plm-accent-muted/30 rounded-xl px-4 py-3 text-sm text-plm-text bg-plm-bg focus:outline-none focus:border-[rgb(var(--plm-accent-strong))]"
          />
          {errorMsg && <p className="text-xs text-[rgb(var(--plm-error-strong))]">{errorMsg}</p>}
        </div>

        <button
          type="submit"
          className="w-full bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-semibold py-3.5 rounded-xl transition motion-reduce:transition-none shadow-md min-h-[44px]"
        >
          Lihat Hasil &amp; Piktogram
        </button>
      </form>
    </motion.div>
  );
}
