import React, { useState } from 'react';

export default function LoginGuruFormIsland() {
  const [kodeAksesGuru, setKodeAksesGuru] = useState<string>('');
  const [showCode, setShowCode] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const handleLoginGuru = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmed = kodeAksesGuru.trim();
    if (!trimmed) {
      setErrorMsg('Kode akses guru wajib diisi.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'guru',
          kodeAksesGuru: trimmed,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };

      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'Kode akses guru tidak valid. Silakan coba lagi.');
        return;
      }

      window.location.href = '/guru/dashboard';
    } catch {
      setErrorMsg('Terjadi gangguan jaringan. Periksa koneksi lalu coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-plm-surface p-8 rounded-2xl shadow-xl border border-plm-accent-muted/20">
      <div className="text-center mb-6">
        <span className="text-4xl mb-2 block">🧑‍🏫</span>
        <h1 className="text-2xl font-bold font-display text-plm-text">Masuk sebagai Guru</h1>
        <p className="text-sm text-plm-text-muted mt-1 font-sans">
          Portal Pengajar untuk memantau progres belajar &amp; mengelola kelas
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 p-3 rounded-xl bg-plm-error/15 text-plm-error text-xs font-semibold flex items-center gap-2 leading-relaxed"
        >
          <span className="shrink-0 text-sm">⚠️</span>
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleLoginGuru} className="space-y-4">
        <div>
          <label
            htmlFor="kodeAksesGuru"
            className="block text-xs font-bold text-plm-text uppercase mb-1.5 tracking-wide"
          >
            Kode Akses Guru
          </label>
          <div className="relative">
            <input
              id="kodeAksesGuru"
              name="kodeAksesGuru"
              type={showCode ? 'text' : 'password'}
              autoComplete="current-password"
              value={kodeAksesGuru}
              onChange={(e) => {
                setKodeAksesGuru(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Masukkan kode akses guru..."
              className="w-full px-4 py-3 pr-20 rounded-xl border border-plm-accent-muted/30 text-sm text-plm-text focus:outline-none focus:ring-2 focus:ring-plm-accent/40 bg-plm-bg"
              required
            />
            <button
              type="button"
              onClick={() => setShowCode((prev) => !prev)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-plm-text-muted hover:text-plm-accent px-2.5 py-1.5 rounded-lg transition"
            >
              {showCode ? 'Sembunyikan' : 'Lihat'}
            </button>
          </div>
          <p className="text-[11px] text-plm-text-muted mt-2 leading-relaxed">
            Masukkan kode akses guru yang terdaftar di server untuk membuka Portal Guru.
          </p>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-plm-accent text-white font-semibold py-3.5 px-6 rounded-xl hover:bg-plm-accent-muted transition shadow-md active:scale-[0.98] disabled:opacity-50 min-h-[44px]"
        >
          {loading ? 'Memverifikasi...' : 'Masuk sebagai Guru ➔'}
        </button>
      </form>
    </div>
  );
}
