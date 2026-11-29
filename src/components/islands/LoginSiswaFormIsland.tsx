import React, { useState } from 'react';
import { loginSiswaWithCustomToken } from '@/lib/auth';

export default function LoginSiswaFormIsland() {
  const [step, setStep] = useState<1 | 2>(1);
  const [kodeKelas, setKodeKelas] = useState<string>('');
  const [namaKelas, setNamaKelas] = useState<string>('');
  const [kodeAkses, setKodeAkses] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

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
    <div className="w-full max-w-md bg-plm-surface p-8 rounded-2xl shadow-xl border border-plm-accent-muted/20">
      {/* Header */}
      <div className="text-center mb-6">
        <span className="text-3xl mb-2 block">🎓</span>
        <h2 className="text-2xl font-bold font-display text-plm-text">Masuk Siswa</h2>
        <p className="text-sm text-plm-text-muted mt-1">
          {step === 1 ? 'Masukkan Kode Kelas dari Gurumu' : `Masuk ke ${namaKelas}`}
        </p>
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-plm-error/15 text-plm-error text-xs font-semibold flex items-center gap-2">
          <span>⚠️</span> {errorMsg}
        </div>
      )}

      {/* Step Indicator */}
      <div className="flex items-center gap-2 mb-6">
        {[1, 2].map((s) => (
          <div key={s} className="flex-1 flex items-center gap-2">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition ${
              step >= s ? 'bg-plm-accent text-white' : 'bg-plm-bg border border-plm-accent-muted/30 text-plm-text-muted'
            }`}>
              {s}
            </div>
            <span className={`text-[11px] font-semibold ${step >= s ? 'text-plm-text' : 'text-plm-text-muted'}`}>
              {s === 1 ? 'Kode Kelas' : 'Kode Siswa'}
            </span>
            {s < 2 && <div className={`flex-1 h-0.5 rounded-full ${step > s ? 'bg-plm-accent' : 'bg-plm-accent-muted/20'}`} />}
          </div>
        ))}
      </div>

      {/* STEP 1: Kode Kelas */}
      {step === 1 && (
        <form onSubmit={handleCekKodeKelas} className="space-y-4">
          <div>
            <label htmlFor="kodeKelas" className="block text-xs font-bold text-plm-text uppercase mb-2 tracking-wide">
              Kode Kelas
            </label>
            <input
              id="kodeKelas"
              type="text"
              maxLength={8}
              value={kodeKelas}
              onChange={(e) => setKodeKelas(e.target.value.toUpperCase())}
              placeholder="Contoh: KLS123"
              className="w-full px-4 py-3.5 rounded-xl border border-plm-accent-muted/30 font-mono text-center text-xl font-bold uppercase tracking-widest text-plm-text focus:outline-none focus:ring-2 focus:ring-plm-accent/40 bg-plm-bg"
              required
            />
            <p className="text-[11px] text-plm-text-muted mt-2 text-center">
              *Demo: gunakan kode <code className="bg-plm-bg px-1.5 py-0.5 rounded font-bold text-plm-accent">KLS123</code>
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || kodeKelas.trim().length < 4}
            className="w-full bg-plm-accent text-white font-semibold py-3.5 px-6 rounded-xl hover:bg-plm-accent-muted transition shadow-md disabled:opacity-50 disabled:pointer-events-none min-h-[44px]"
          >
            {loading ? '🔄 Memeriksa...' : 'Lanjut ➔'}
          </button>
        </form>
      )}

      {/* STEP 2: Kode Akses Siswa */}
      {step === 2 && (
        <form onSubmit={handleLoginSiswa} className="space-y-4">
          <div className="bg-plm-accent/10 border border-plm-accent/20 rounded-xl px-4 py-3 text-center">
            <span className="text-[11px] font-semibold text-plm-text-muted block">Kelas ditemukan:</span>
            <span className="text-sm font-bold text-plm-accent">{namaKelas}</span>
          </div>

          <div>
            <label htmlFor="kodeAkses" className="block text-xs font-bold text-plm-text uppercase mb-2 tracking-wide">
              Kode Siswa
            </label>
            <input
              id="kodeAkses"
              type="text"
              maxLength={8}
              value={kodeAkses}
              onChange={(e) => { setKodeAkses(e.target.value.toUpperCase()); setErrorMsg(''); }}
              placeholder="Dari gurumu, contoh: A1B2"
              autoFocus
              className="w-full px-4 py-3.5 rounded-xl border border-plm-accent-muted/30 font-mono text-center text-2xl font-bold uppercase tracking-[0.3em] text-plm-text focus:outline-none focus:ring-2 focus:ring-plm-accent/40 bg-plm-bg"
              required
            />
            <p className="text-[11px] text-plm-text-muted mt-2 text-center leading-snug">
              Kode siswa diberikan oleh gurumu saat pendaftaran.<br />
              *Demo: <code className="bg-plm-bg px-1.5 py-0.5 rounded font-bold text-plm-accent">A1B2</code> untuk Adit, <code className="bg-plm-bg px-1.5 py-0.5 rounded font-bold text-plm-accent">C3D4</code> untuk Budi
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setStep(1); setErrorMsg(''); setKodeAkses(''); }}
              className="px-4 py-3.5 rounded-xl border border-plm-accent-muted/30 text-xs font-semibold text-plm-text-muted hover:bg-plm-bg min-h-[44px] transition"
            >
              ← Ganti Kelas
            </button>
            <button
              type="submit"
              disabled={loading || kodeAkses.trim().length < 2}
              className="flex-1 bg-plm-accent text-white font-semibold py-3.5 px-6 rounded-xl hover:bg-plm-accent-muted transition shadow-md disabled:opacity-50 disabled:pointer-events-none min-h-[44px]"
            >
              {loading ? '🔄 Memuat...' : 'Masuk Sekarang 🚀'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
