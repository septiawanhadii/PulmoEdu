import { useEffect, useState } from 'react';
import {
  clearLastSyncNotice,
  flushOfflineQueue,
  getOfflineQueueSnapshot,
  subscribeOfflineQueue,
  type OfflineQueueSnapshot,
} from '@/lib/offline-queue';
import {
  PWA_CACHE_VERSION,
  PWA_SW_URL,
  buildStudentOfflineUrls,
} from '@/lib/pwa-cache';

interface Props {
  isStudentLoggedIn?: boolean;
}

const WARM_SESSION_KEY = `pulmoedu_sw_warmed_${PWA_CACHE_VERSION}`;

export default function PWAStatusBarIsland({ isStudentLoggedIn = false }: Props) {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [snapshot, setSnapshot] = useState<OfflineQueueSnapshot>(() => ({
    pendingCount: 0,
    isFlushing: false,
    lastSyncedCount: 0,
    lastSyncedAt: null,
    authRequired: false,
  }));

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const currentOnline = navigator.onLine !== false;
    setIsOnline(currentOnline);
    setSnapshot(getOfflineQueueSnapshot());

    // 1. Daftarkan Service Worker dan hangatkan cache halaman siswa setelah login
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register(PWA_SW_URL, { scope: '/' })
        .then(async (registration) => {
          if (!isStudentLoggedIn || navigator.onLine === false) return;
          try {
            if (window.sessionStorage.getItem(WARM_SESSION_KEY) === '1') return;
            const readyReg = await navigator.serviceWorker.ready;
            const worker = readyReg.active || registration.active;
            if (worker) {
              worker.postMessage({
                type: 'WARM_STUDENT_CACHE',
                urls: buildStudentOfflineUrls(),
              });
              window.sessionStorage.setItem(WARM_SESSION_KEY, '1');
            }
          } catch {
            // Abaikan jika sessionStorage atau postMessage tidak tersedia
          }
        })
        .catch(() => {
          // Abaikan bila lingkungan tidak mendukung SW
        });
    }

    // 2. Berlangganan perubahan status antrean offline
    const unsubscribe = subscribeOfflineQueue(setSnapshot);

    // 3. Sinkronkan otomatis saat perangkat online atau saat kembali terhubung
    const triggerSync = () => {
      if (navigator.onLine !== false && getOfflineQueueSnapshot().pendingCount > 0) {
        void flushOfflineQueue();
      }
    };

    const handleOnline = () => {
      setIsOnline(true);
      triggerSync();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (currentOnline) {
      triggerSync();
    }

    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isStudentLoggedIn]);

  // Hilangkan otomatis notifikasi "tersinkron" setelah beberapa detik
  useEffect(() => {
    if (snapshot.lastSyncedCount <= 0 || snapshot.pendingCount > 0) return;
    const timer = window.setTimeout(() => {
      clearLastSyncNotice();
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [snapshot.lastSyncedCount, snapshot.lastSyncedAt, snapshot.pendingCount]);

  // Jangan tampilkan banner apa pun jika online & tidak ada antrean/notifikasi
  const shouldRender =
    !isOnline ||
    snapshot.isFlushing ||
    snapshot.pendingCount > 0 ||
    snapshot.lastSyncedCount > 0;

  if (!shouldRender) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full border-b text-xs font-sans"
    >
      {/* 1. Indikator Mode Offline */}
      {!isOnline && (
        <div className="bg-plm-warning/25 border-plm-warning/60 text-plm-text">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="text-sm">📡</span>
              <span>
                <strong>Mode Offline</strong> — Kamu tetap bisa membaca materi, mengerjakan kuis,
                dan mencoba Simulasi Napas.
              </span>
            </div>
            {snapshot.pendingCount > 0 && (
              <span className="inline-flex items-center gap-1 bg-plm-surface/90 border border-plm-warning text-plm-text font-bold px-2.5 py-1 rounded-lg">
                💾 Tersimpan di perangkat, akan terkirim saat online ({snapshot.pendingCount})
              </span>
            )}
          </div>
        </div>
      )}

      {/* 2. Sedang Menyinkronkan Antrean */}
      {isOnline && snapshot.isFlushing && (
        <div className="bg-plm-accent/15 border-plm-accent/30 text-plm-text">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2 font-semibold">
            <span aria-hidden="true" className="animate-spin inline-block">🔄</span>
            <span>Koneksi kembali! Mengirim {snapshot.pendingCount} aktivitas yang tersimpan...</span>
          </div>
        </div>
      )}

      {/* 3. Masih Ada Antrean Tertunda saat Online (butuh login ulang / coba lagi) */}
      {isOnline && !snapshot.isFlushing && snapshot.pendingCount > 0 && (
        <div className="bg-plm-warning/20 border-plm-warning/50 text-plm-text">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span aria-hidden="true">{snapshot.authRequired ? '🔐' : '💾'}</span>
              <span>
                {snapshot.authRequired
                  ? `Sesi masukmu berakhir. Masuk kembali agar ${snapshot.pendingCount} aktivitas yang tersimpan di perangkat bisa dikirim.`
                  : `Tersimpan di perangkat, akan terkirim saat online (${snapshot.pendingCount} aktivitas menunggu).`}
              </span>
            </div>
            {snapshot.authRequired ? (
              <a
                href="/login-siswa"
                className="bg-plm-accent hover:bg-plm-accent-muted text-white font-bold px-3 py-1 rounded-lg transition"
              >
                Masuk Kembali
              </a>
            ) : (
              <button
                type="button"
                onClick={() => void flushOfflineQueue()}
                className="bg-plm-accent hover:bg-plm-accent-muted text-white font-bold px-3 py-1 rounded-lg transition cursor-pointer"
              >
                Kirim Sekarang
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4. Konfirmasi Sinkronisasi Selesai */}
      {isOnline && !snapshot.isFlushing && snapshot.pendingCount === 0 && snapshot.lastSyncedCount > 0 && (
        <div className="bg-plm-success/15 border-plm-success/40 text-plm-text">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <span aria-hidden="true">✅</span>
              <span>
                Tersinkron! {snapshot.lastSyncedCount} aktivitas yang tersimpan di perangkat sudah terkirim ke server.
              </span>
            </div>
            <button
              type="button"
              onClick={clearLastSyncNotice}
              className="text-plm-text-muted hover:text-plm-text font-bold px-2 py-0.5 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
