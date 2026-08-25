import React, { useState } from 'react';
import { loginSiswaWithCustomToken } from '@/lib/auth';

interface SiswaItem {
  id: string;
  nama: string;
}

export default function LoginSiswaFormIsland() {
  const [step, setStep] = useState<1 | 2>(1);
  const [kodeKelas, setKodeKelas] = useState<string>('');
  const [namaKelas, setNamaKelas] = useState<string>('');
  const [siswaList, setSiswaList] = useState<SiswaItem[]>([]);
  const [selectedSiswaId, setSelectedSiswaId] = useState<string>('');
  
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Step 1: Cek Kode Kelas ke /api/session
  const handleCekKodeKelas = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const formattedCode = kodeKelas.trim().toUpperCase();
    if (formattedCode.length !== 6) {
      setErrorMsg('Kode kelas harus terdiri dari 6 karakter.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/session?kodeKelas=${formattedCode}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Kode kelas tidak ditemukan.');
      }

      setNamaKelas(data.namaKelas || 'Kelas Terdeteksi');
      setSiswaList(data.siswaList || []);
      setStep(2);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan. Coba lagi.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Submit Login Siswa Terpilih
  const handleLoginSiswa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedSiswaId) {
      setErrorMsg('Silakan pilih nama kamu dari daftar.');
      return;
    }

    const selectedSiswa = siswaList.find((s) => s.id === selectedSiswaId);
    if (!selectedSiswa) return;

    setLoading(true);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kodeKelas: kodeKelas.trim().toUpperCase(),
          siswaId: selectedSiswa.id,
          siswaNama: selectedSiswa.nama,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal masuk.');
      }

      // Login ke client Firebase Auth & Simpan Sesi
      if (data.customToken) {
        try {
          await loginSiswaWithCustomToken(data.customToken, data.siswa);
        } catch {
          // Fallback lokal jika di mode mock tanpa service account
          console.warn('[Demo Mode] Menggunakan sesi lokal.');
        }
      }

      // Redirect ke Dashboard Siswa
      window.location.href = '/dashboard';
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat sesi.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-plm-surface p-8 rounded-2xl shadow-xl border border-plm-accent-muted/20">
      {/* Header Info */}
      <div className="text-center mb-6">
        <span className="text-3xl mb-2 block">🎓</span>
        <h2 className="text-2xl font-bold font-display text-plm-text">Masuk Siswa</h2>
        <p className="text-sm text-plm-text-muted mt-1 font-sans">
          {step === 1
            ? 'Masukkan Kode Kelas dari Gurumu'
            : `Pilih Nama Kamu di ${namaKelas}`}
        </p>
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-plm-error/15 text-plm-error text-xs font-semibold flex items-center gap-2">
          <span>⚠️</span> {errorMsg}
        </div>
      )}

      {/* STEP 1: Input Kode Kelas */}
      {step === 1 && (
        <form onSubmit={handleCekKodeKelas} className="space-y-4">
          <div>
            <label htmlFor="kodeKelas" className="block text-xs font-bold text-plm-text uppercase mb-2 tracking-wide">
              Kode Kelas (6 Karakter)
            </label>
            <input
              id="kodeKelas"
              type="text"
              maxLength={6}
              value={kodeKelas}
              onChange={(e) => setKodeKelas(e.target.value.toUpperCase())}
              placeholder="Contoh: KLS123"
              className="w-full px-4 py-3 rounded-xl border border-plm-accent-muted/30 font-mono text-center text-xl font-bold uppercase tracking-widest text-plm-text focus:outline-none focus:ring-2 focus:ring-plm-accent/40 bg-plm-bg"
              required
            />
            <p className="text-[11px] text-plm-text-muted mt-2 text-center">
              *Tips Demo: Gunakan kode <code className="bg-plm-bg px-1.5 py-0.5 rounded font-bold text-plm-accent">KLS123</code>
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || kodeKelas.trim().length !== 6}
            className="w-full bg-plm-accent text-white font-semibold py-3.5 px-6 rounded-xl hover:bg-plm-accent-muted transition shadow-md active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none min-h-[44px]"
          >
            {loading ? 'Memeriksa...' : 'Lanjut Pilih Nama ➔'}
          </button>
        </form>
      )}

      {/* STEP 2: Pilih Nama Siswa */}
      {step === 2 && (
        <form onSubmit={handleLoginSiswa} className="space-y-4">
          <div>
            <label htmlFor="namaSiswa" className="block text-xs font-bold text-plm-text uppercase mb-2 tracking-wide">
              Pilih Nama Kamu
            </label>
            <select
              id="namaSiswa"
              value={selectedSiswaId}
              onChange={(e) => setSelectedSiswaId(e.target.value)}
              className="w-full px-4 py-3.5 rounded-xl border border-plm-accent-muted/30 text-sm font-semibold text-plm-text focus:outline-none focus:ring-2 focus:ring-plm-accent/40 bg-plm-bg"
              required
            >
              <option value="">-- Pilih Nama Kamu --</option>
              {siswaList.map((siswa) => (
                <option key={siswa.id} value={siswa.id}>
                  {siswa.nama}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => { setStep(1); setErrorMsg(''); }}
              className="px-4 py-3.5 rounded-xl border border-plm-accent-muted/30 text-xs font-semibold text-plm-text-muted hover:bg-plm-bg min-h-[44px]"
            >
              ← Kembali
            </button>

            <button
              type="submit"
              disabled={loading || !selectedSiswaId}
              className="flex-1 bg-plm-accent text-white font-semibold py-3.5 px-6 rounded-xl hover:bg-plm-accent-muted transition shadow-md active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none min-h-[44px]"
            >
              {loading ? 'Memuat...' : 'Masuk Sekarang 🚀'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
