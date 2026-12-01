import { useEffect, useState } from 'react';
import { PWA_SW_URL } from '@/lib/pwa-cache';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

interface Props {
  compact?: boolean;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaMatch = window.matchMedia?.('(display-mode: standalone)')?.matches;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return Boolean(mediaMatch || iosStandalone);
}

function isIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isWebKit = /WebKit/.test(ua);
  const isOtherIosBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  return isIos && isWebKit && !isOtherIosBrowser;
}

export default function PWAInstallButtonIsland({ compact = false }: Props) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [showIosOption, setShowIosOption] = useState<boolean>(false);
  const [iosModalOpen, setIosModalOpen] = useState<boolean>(false);
  const [installing, setInstalling] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Pastikan Service Worker juga terdaftar di halaman publik agar kriteria install PWA terpenuhi
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register(PWA_SW_URL, { scope: '/' }).catch(() => {
        // Abaikan jika browser memblokir pendaftaran SW
      });
    }

    if (isStandaloneMode()) {
      setIsInstalled(true);
      return;
    }

    if (isIosSafari()) {
      setShowIosOption(true);
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setShowIosOption(false);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIosOption(false);
      setIosModalOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (isInstalled || (!deferredPrompt && !showIosOption)) {
    return null;
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
        }
      } catch {
        // Abaikan jika prompt dibatalkan
      } finally {
        setDeferredPrompt(null);
        setInstalling(false);
      }
      return;
    }

    if (showIosOption) {
      setIosModalOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        disabled={installing}
        aria-label="Pasang aplikasi PulmoEdu di perangkat"
        className={
          compact
            ? 'inline-flex items-center gap-1.5 text-xs font-bold text-plm-accent bg-plm-accent/10 hover:bg-plm-accent/20 border border-plm-accent/30 px-2.5 py-1.5 rounded-lg transition cursor-pointer shrink-0 disabled:opacity-60'
            : 'inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-plm-accent bg-plm-surface hover:bg-plm-accent/10 border-2 border-plm-accent/35 px-4 py-2.5 rounded-xl transition shadow-sm cursor-pointer disabled:opacity-60'
        }
      >
        <span aria-hidden="true">📲</span>
        <span>{installing ? 'Memasang...' : compact ? 'Pasang' : 'Pasang Aplikasi'}</span>
      </button>

      {iosModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-plm-surface border border-plm-accent-muted/30 rounded-2xl shadow-2xl max-w-sm w-full p-6 space-y-4 text-left">
            <div className="flex items-start justify-between gap-3">
              <h3 id="ios-install-title" className="text-base font-bold font-display text-plm-text">
                📲 Pasang PulmoEdu di iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setIosModalOpen(false)}
                aria-label="Tutup panduan pasang aplikasi"
                className="text-plm-text-muted hover:text-plm-text font-bold text-sm px-2 py-0.5 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <ol className="text-xs text-plm-text-muted space-y-2 list-decimal list-inside leading-relaxed">
              <li>
                Ketuk tombol <strong className="text-plm-text">Bagikan (Share)</strong> di bilah bawah Safari.
              </li>
              <li>
                Geser ke bawah lalu pilih{' '}
                <strong className="text-plm-text">&ldquo;Tambahkan ke Layar Utama&rdquo;</strong>.
              </li>
              <li>
                Ketuk <strong className="text-plm-text">Tambah</strong> agar PulmoEdu bisa dibuka seperti aplikasi dan digunakan saat offline.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setIosModalOpen(false)}
              className="w-full bg-plm-accent hover:bg-plm-accent-muted text-white font-bold text-xs py-2.5 rounded-xl transition cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}
