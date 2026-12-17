import { useEffect, useRef, useState } from 'react';
import ChatTutorIsland from '@/components/islands/ChatTutorIsland';
import { speechController } from '@/lib/tts';

export const FLOATING_TUTOR_DIALOG_ID = 'pak-alvi-floating-drawer';

export default function FloatingTutorDrawerIsland() {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [hasOpened, setHasOpened] = useState<boolean>(false);
  // Penjaga tunggal: bila island ini sampai terpasang dua kali dalam satu
  // halaman (mis. layout bersarang), hanya instance pertama yang tampil —
  // tidak boleh ada dua tombol melayang "Tanya Pak Alvi".
  const [isDuplicate, setIsDuplicate] = useState<boolean>(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const all = document.querySelectorAll('[data-pak-alvi-fab]');
    if (all.length > 1 && all[0] !== rootRef.current) {
      setIsDuplicate(true);
    }
  }, []);

  const fabRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const openDrawer = () => {
    setHasOpened(true);
    setIsOpen(true);
  };

  const closeDrawer = () => {
    setIsOpen(false);
    const currentTts = speechController.getState();
    if (currentTts.activeId?.startsWith('tutor-')) {
      speechController.stop();
    }
    window.requestAnimationFrame(() => {
      fabRef.current?.focus();
    });
  };

  useEffect(() => {
    if (!isOpen) return;

    const focusTimer = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDrawer();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);

        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (isDuplicate) return null;

  return (
    <>
      {/* Tombol Aksi Mengambang (FAB) di sudut kanan bawah */}
      <div
        ref={rootRef}
        data-pak-alvi-fab="true"
        className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-40 print:hidden"
      >
        <button
          ref={fabRef}
          type="button"
          onClick={openDrawer}
          aria-expanded={isOpen}
          aria-controls={FLOATING_TUTOR_DIALOG_ID}
          aria-label="Tanya Pak Alvi, buka panel chat AI Tutor"
          className="inline-flex items-center gap-2.5 bg-[rgb(var(--plm-accent-strong))] hover:opacity-90 text-white font-bold font-display text-xs sm:text-sm px-4 py-3 rounded-full shadow-lg border-2 border-white/80 transition motion-reduce:transition-none hover:scale-[1.03] motion-reduce:hover:scale-100 active:scale-[0.98] motion-reduce:active:scale-100 min-h-[48px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))] focus-visible:ring-offset-2"
        >
          <picture className="contents"><source media="(prefers-reduced-motion: reduce)" srcSet="/mascot/pak-alvi-teacher.png" /><img src="/mascot/pak-alvi-teacher.webp" alt="" width="32" height="32" loading="lazy" className="w-8 h-auto" /></picture>
          <span>Tanya Pak Alvi</span>
        </button>
      </div>

      {/* Overlay & Drawer Chat (menggunakan kembali ChatTutorIsland tanpa duplikasi backend) */}
      {hasOpened && (
        <div
          id={FLOATING_TUTOR_DIALOG_ID}
          className={
            isOpen
              ? 'fixed inset-0 z-50 bg-plm-text/45 backdrop-blur-[2px] flex items-end sm:items-end sm:justify-end p-0 sm:p-6 print:hidden'
              : 'hidden'
          }
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeDrawer();
            }
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pak-alvi-drawer-title"
            className="w-full sm:max-w-md bg-plm-bg rounded-t-[28px] sm:rounded-[28px] shadow-2xl border border-plm-accent-muted/30 overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Bar Kontrol Drawer */}
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-plm-surface border-b border-plm-accent-muted/20 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span aria-hidden="true" className="text-base">
                  💬
                </span>
                <h2
                  id="pak-alvi-drawer-title"
                  className="text-xs sm:text-sm font-bold font-display text-plm-text truncate"
                >
                  Tanya Pak Alvi
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href="/tutor"
                  className="inline-flex min-h-[44px] items-center text-xs font-semibold text-[rgb(var(--plm-accent-strong))] hover:underline px-3 py-1 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))]"
                >
                  Halaman Penuh
                </a>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Tutup panel chat Pak Alvi"
                  className="inline-flex items-center justify-center gap-1 bg-plm-bg hover:bg-plm-error/10 text-plm-text hover:text-[rgb(var(--plm-error-strong))] border border-plm-accent-muted/35 text-xs font-bold px-3 py-1.5 rounded-full transition motion-reduce:transition-none min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--plm-accent-strong))]"
                >
                  <span aria-hidden="true">✕</span>
                  <span>Tutup</span>
                </button>
              </div>
            </div>

            {/* Komponen ChatTutorIsland yang sama persis dengan /tutor */}
            <div className="p-2 sm:p-3 overflow-hidden">
              <ChatTutorIsland />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
