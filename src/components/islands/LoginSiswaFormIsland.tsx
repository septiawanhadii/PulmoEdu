import React, { useEffect, useState } from 'react';
import { loginSiswaWithCustomToken } from '@/lib/auth';

export default function LoginSiswaFormIsland() {
  const [step, setStep] = useState<1 | 2>(1);
  const [kodeKelas, setKodeKelas] = useState<string>('');
  const [namaKelas, setNamaKelas] = useState<string>('');
  const [kodeAkses, setKodeAkses] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Gelembung ucapan maskot ada di halaman login-siswa.astro (di luar island
  // ini); sesuaikan teksnya dengan langkah yang sedang aktif. Kalau elemennya
  // tidak ada, lewati saja — form tetap berfungsi penuh.
  useEffect(() => {
    const bubbleText = document.querySelector('.speech-bubble p');
    if (!bubbleText) return;
    bubbleText.textContent =
      step === 1
        ? 'Hmm… kode kelasmu apa ya? 🤔 Yuk masuk, kita belajar bareng!'
        : 'Kelasnya ketemu! 🎉 Sekarang masukkan kode siswamu ya.';
  }, [step]);

  // Step 1: Verifikasi Kode Kelas
  const handleCekKodeKelas = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const formattedCode = kodeKelas.trim().toUpperCase();
    if (formattedCode.length < 4) {
      setErrorMsg('Kode kelas minimal 4 karakter.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/session?kodeKelas=${encodeURIComponent(formattedCode)}`, {
        credentials: 'same-origin',
      });
      const text = await res.text();

      let data: { namaKelas?: string; error?: string } = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error(`Respon server tidak valid (${res.status}).`);
        }
      }

      if (!res.ok) throw new Error(data.error || `Kode kelas tidak ditemukan (${res.status}).`);

      setNamaKelas(data.namaKelas || 'Kelas Terdeteksi');
      setStep(2);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Login dengan Kode Akses Siswa
  const handleLoginSiswa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const kodeAksesUp = kodeAkses.trim().toUpperCase();
    if (kodeAksesUp.length < 2) {
      setErrorMsg('Masukkan kode siswa yang diberikan gurumu.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kodeKelas: kodeKelas.trim().toUpperCase(),
          kodeAkses: kodeAksesUp,
        }),
      });

      const text = await res.text();
      let data: {
        success?: boolean;
        customToken?: string;
        siswa?: { uid: string; nama: string; kelasId: string };
        error?: string;
      } = {};

      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error(`Respon server tidak valid (${res.status}).`);
        }
      }

      if (!res.ok || !data.success || !data.siswa?.uid) {
        throw new Error(data.error || `Kode siswa salah (${res.status}).`);
      }

      // Login ke Firebase Auth & simpan sesi lokal
      if (data.customToken) {
        try {
          await loginSiswaWithCustomToken(data.customToken, data.siswa);
        } catch {
          console.warn('[Demo Mode] Menggunakan sesi lokal.');
        }
      }

      window.location.href = '/dashboard';
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full bg-plm-surface p-6 sm:p-8 rounded-[28px] border border-plm-accent-muted/35">
      {/* Header */}
      <div className="text-center mb-6">
        <h1 className="text-2xl font-bold font-display text-plm-text">Masuk Siswa</h1>
        <p className="text-sm text-plm-text-muted mt-1">
          {step === 1 ? 'Masukkan Kode Kelas dari Gurumu' : `Masuk ke ${namaKelas}`}
        </p>
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div role="alert" id="login-siswa-error" className="mb-4 p-3 rounded-2xl bg-plm-error/15 text-[rgb(var(--plm-error-strong))] text-xs font-semibold flex items-center gap-2">
          <span aria-hidden="true">⚠️</span> {errorMsg}
        </div>
      )}

      {/* Step Indicator ala Stitch: lingkaran nomor + garis putus-putus */}
      <div className="flex items-start justify-center mb-7" aria-label={`Langkah ${step} dari 2`}>
        {[1, 2].map((s) => (
          <div key={s} className="flex items-start">
            <div className="flex w-24 flex-col items-center gap-1.5 text-center">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 transition ${
                step >= s ? 'bg-[rgb(var(--plm-accent-strong))] text-white' : 'bg-plm-bg border border-plm-accent-muted/40 text-plm-text-muted'
              }`} aria-current={step === s ? 'step' : undefined}>
                {step > s ? '✓' : s}
              </div>
              <span className={`text-xs font-semibold ${step >= s ? 'text-plm-text' : 'text-plm-text-muted'}`}>
                {s === 1 ? 'Kode Kelas' : 'Kode Siswa'}
              </span>
            </div>
            {s < 2 && <div aria-hidden="true" className={`mt-5 w-10 sm:w-16 border-t-[3px] border-dashed rounded-full ${step > s ? 'border-plm-accent' : 'border-plm-accent-muted/40'}`} />}
          </div>
        ))}
      </div>

      {/* STEP 1: Kode Kelas */}
      {step === 1 && (
        <form onSubmit={handleCekKodeKelas} className="space-y-4">
          <div>
            <label htmlFor="kodeKelas" className="block text-xs font-bold text-plm-text uppercase mb-2 tracking-[0.14em] text-center">
              Kode Kelas
            </label>
            <input
              id="kodeKelas"
              type="text"
              maxLength={8}
              value={kodeKelas}
              onChange={(e) => setKodeKelas(e.target.value.toUpperCase())}
              placeholder="Ketik kode kelas dari gurumu"
              autoCapitalize="characters"
              autoComplete="off"
              aria-invalid={errorMsg ? true : undefined}
              aria-describedby={errorMsg ? 'login-siswa-error' : undefined}
              className="w-full px-5 py-4 rounded-full border border-plm-accent-muted/40 font-mono text-center text-xl font-bold uppercase tracking-widest text-plm-text placeholder:text-base placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-plm-text-muted focus:outline-none focus:ring-2 focus:ring-plm-accent/50 bg-plm-bg min-h-[56px]"
              required
            />
            <p className="text-[13px] text-plm-text-muted mt-3 text-center">
              Kode contoh untuk mencoba:{' '}
              <code className="inline-block bg-plm-accent-muted/30 px-2.5 py-1 rounded-full font-mono font-bold text-[rgb(var(--plm-accent-strong))]">KLS123</code>
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || kodeKelas.trim().length < 4}
            className="w-full bg-[rgb(var(--plm-accent-strong))] text-white font-semibold py-3.5 px-6 rounded-full hover:opacity-90 hover:-translate-y-0.5 active:scale-[0.98] transition shadow-md disabled:opacity-50 disabled:pointer-events-none min-h-[52px] focus:outline-none focus:ring-2 focus:ring-plm-accent/60 focus:ring-offset-2"
          >
            {loading ? 'Memeriksa...' : 'Lanjut'}
          </button>
        </form>
      )}

      {/* STEP 2: Kode Akses Siswa */}
      {step === 2 && (
        <form onSubmit={handleLoginSiswa} className="space-y-4">
          <div className="bg-plm-accent/10 border border-plm-accent/25 rounded-full px-4 py-2.5 text-center">
            <span className="text-xs font-semibold text-plm-text-muted">Kelas ditemukan: </span>
            <span className="text-sm font-bold text-[rgb(var(--plm-accent-strong))]">{namaKelas}</span>
          </div>

          <div>
            <label htmlFor="kodeAkses" className="block text-xs font-bold text-plm-text uppercase mb-2 tracking-[0.14em] text-center">
              Kode Siswa
            </label>
            <input
              id="kodeAkses"
              type="text"
              maxLength={8}
              value={kodeAkses}
              onChange={(e) => { setKodeAkses(e.target.value.toUpperCase()); setErrorMsg(''); }}
              placeholder="Ketik kode siswamu di sini"
              autoCapitalize="characters"
              autoComplete="off"
              aria-invalid={errorMsg ? true : undefined}
              aria-describedby={errorMsg ? 'login-siswa-error' : undefined}
              autoFocus
              className="w-full px-5 py-4 rounded-full border border-plm-accent-muted/40 font-mono text-center text-2xl font-bold uppercase tracking-[0.3em] text-plm-text placeholder:text-base placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-plm-text-muted focus:outline-none focus:ring-2 focus:ring-plm-accent/50 bg-plm-bg min-h-[56px]"
              required
            />
            <p className="text-[13px] text-plm-text-muted mt-3 text-center leading-relaxed">
              Kode siswa diberikan oleh gurumu saat pendaftaran.<br />
              Kode contoh untuk mencoba:{' '}
              <code className="inline-block bg-plm-accent-muted/30 px-2.5 py-1 rounded-full font-mono font-bold text-[rgb(var(--plm-accent-strong))]">A1B2</code>{' '}
              untuk Adit,{' '}
              <code className="inline-block bg-plm-accent-muted/30 px-2.5 py-1 rounded-full font-mono font-bold text-[rgb(var(--plm-accent-strong))]">C3D4</code>{' '}
              untuk Budi
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setStep(1); setErrorMsg(''); setKodeAkses(''); }}
              className="px-4 py-3.5 rounded-full border-[1.5px] border-plm-accent/45 bg-plm-surface text-xs font-semibold text-[rgb(var(--plm-accent-strong))] hover:bg-plm-accent/10 min-h-[52px] transition focus:outline-none focus:ring-2 focus:ring-plm-accent/60 focus:ring-offset-2"
            >
              ← Ganti Kelas
            </button>
            <button
              type="submit"
              disabled={loading || kodeAkses.trim().length < 2}
              className="flex-1 bg-[rgb(var(--plm-accent-strong))] text-white font-semibold py-3.5 px-6 rounded-full hover:opacity-90 hover:-translate-y-0.5 active:scale-[0.98] transition shadow-md disabled:opacity-50 disabled:pointer-events-none min-h-[52px] focus:outline-none focus:ring-2 focus:ring-plm-accent/60 focus:ring-offset-2"
            >
              {loading ? 'Memuat...' : 'Masuk Sekarang'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
