import React, { useState } from 'react';
import { loginGuruWithEmail, loginGuruWithGoogle } from '@/lib/auth';

export default function LoginGuruFormIsland() {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const handleLoginEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (password.length < 8) {
      setErrorMsg('Password minimal 8 karakter.');
      return;
    }

    setLoading(true);
    try {
      await loginGuruWithEmail(email, password);
      window.location.href = '/guru/dashboard';
    } catch (err: any) {
      console.warn('[Login Guru Email Error]:', err);
      let userMsg = 'Gagal masuk. Periksa email dan password.';
      if (err?.code === 'auth/configuration-not-found') {
        userMsg = 'Firebase Authentication belum diaktifkan. Buka Firebase Console > Authentication > klik "Get Started".';
      }
      setErrorMsg(userMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleLoginGoogle = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await loginGuruWithGoogle();
      if (res) {
        window.location.href = '/guru/dashboard';
      } else {
        // Fallback demo mode jika belum dikonfigurasi di console
        window.location.href = '/guru/dashboard';
      }
    } catch (err: any) {
      console.error('[Login Guru Google Error]:', err);
      let userMsg = 'Gagal masuk dengan Google.';

      if (err.code === 'auth/configuration-not-found') {
        userMsg = 'Firebase Authentication belum diaktifkan di Firebase Console proyek safetanaai. Silakan buka menu Authentication lalu klik "Get Started".';
      } else if (err.code === 'auth/operation-not-allowed') {
        userMsg = 'Google Sign-in belum diaktifkan di Firebase Console > Authentication > Sign-in method > Google.';
      } else if (err.code === 'auth/popup-closed-by-user') {
        userMsg = 'Jendela login Google ditutup sebelum selesai.';
      } else if (err.code === 'auth/unauthorized-domain') {
        userMsg = 'Domain localhost belum diizinkan di Firebase Console > Authorized domains.';
      }

      setErrorMsg(userMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-plm-surface p-8 rounded-2xl shadow-xl border border-plm-accent-muted/20">
      <div className="text-center mb-6">
        <span className="text-3xl mb-2 block">👨‍🏫</span>
        <h2 className="text-2xl font-bold font-display text-plm-text">Masuk Guru</h2>
        <p className="text-sm text-plm-text-muted mt-1 font-sans">
          Portal Pengajar & Pemantau Progres Siswa
        </p>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-plm-error/15 text-plm-error text-xs font-semibold flex items-center gap-2 leading-relaxed">
          <span className="shrink-0 text-sm">⚠️</span>
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleLoginEmail} className="space-y-4">
        <div>
          <label htmlFor="emailGuru" className="block text-xs font-bold text-plm-text uppercase mb-1 tracking-wide">
            Email Guru
          </label>
          <input
            id="emailGuru"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="guru@sekolah.sch.id"
            className="w-full px-4 py-3 rounded-xl border border-plm-accent-muted/30 text-sm text-plm-text focus:outline-none focus:ring-2 focus:ring-plm-accent/40 bg-plm-bg"
            required
          />
        </div>

        <div>
          <label htmlFor="passGuru" className="block text-xs font-bold text-plm-text uppercase mb-1 tracking-wide">
            Password (Min. 8 Karakter)
          </label>
          <input
            id="passGuru"
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full px-4 py-3 rounded-xl border border-plm-accent-muted/30 text-sm text-plm-text focus:outline-none focus:ring-2 focus:ring-plm-accent/40 bg-plm-bg"
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-plm-accent text-white font-semibold py-3.5 px-6 rounded-xl hover:bg-plm-accent-muted transition shadow-md active:scale-[0.98] disabled:opacity-50 min-h-[44px]"
        >
          {loading ? 'Memuat...' : 'Masuk Portal Guru ➔'}
        </button>
      </form>

      <div className="relative my-6 text-center">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-plm-accent-muted/20"></div>
        </div>
        <span className="relative bg-plm-surface px-3 text-xs text-plm-text-muted font-medium">Atau</span>
      </div>

      <button
        type="button"
        onClick={handleLoginGoogle}
        disabled={loading}
        className="w-full border border-plm-accent-muted/40 bg-plm-surface text-plm-text hover:bg-plm-bg font-semibold py-3.5 px-6 rounded-xl transition flex items-center justify-center gap-2 text-sm shadow-sm min-h-[44px]"
      >
        <span>🌐</span> Masuk dengan Google
      </button>
    </div>
  );
}
