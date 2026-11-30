import { useEffect, useState } from 'react';
import {
  DEFAULT_A11Y_PREFS,
  applyA11yPrefsToElement,
  getBrowserStorage,
  loadA11yPrefs,
  saveA11yPrefs,
  type AccessibilityPrefs,
} from '@/lib/accessibility-prefs';

interface Props {
  siswaId?: string;
}

export default function AksesibilitasToolbarIsland({ siswaId }: Props) {
  const [prefs, setPrefs] = useState<AccessibilityPrefs>(DEFAULT_A11Y_PREFS);

  useEffect(() => {
    const loaded = loadA11yPrefs(getBrowserStorage(), siswaId);
    setPrefs(loaded);
    applyA11yPrefsToElement(loaded, document.documentElement);
  }, [siswaId]);

  const updatePrefs = (next: AccessibilityPrefs) => {
    const saved = saveA11yPrefs(getBrowserStorage(), next, siswaId);
    setPrefs(saved);
    applyA11yPrefsToElement(saved, document.documentElement);
  };

  const toggleFontSize = () => {
    updatePrefs({
      ...prefs,
      fontSize: prefs.fontSize === 'besar' ? 'normal' : 'besar',
    });
  };

  const toggleHighContrast = () => {
    updatePrefs({
      ...prefs,
      highContrast: !prefs.highContrast,
    });
  };

  const isLarge = prefs.fontSize === 'besar';
  const isHighContrast = prefs.highContrast;

  return (
    <div
      role="group"
      aria-label="Pengaturan tampilan ramah anak"
      className="flex items-center gap-1.5"
    >
      <button
        type="button"
        onClick={toggleFontSize}
        aria-pressed={isLarge}
        aria-label={isLarge ? 'Ubah ukuran teks ke normal' : 'Perbesar ukuran teks'}
        title={isLarge ? 'Ukuran Teks: Besar (klik untuk normal)' : 'Ukuran Teks: Normal (klik untuk besar)'}
        className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition min-h-[36px] cursor-pointer ${
          isLarge
            ? 'bg-plm-accent text-white border-plm-accent shadow-sm'
            : 'bg-plm-surface text-plm-text border-plm-accent-muted/35 hover:border-plm-accent'
        }`}
      >
        <span aria-hidden="true" className="font-display">
          {isLarge ? 'A−' : 'A+'}
        </span>
        <span className="hidden md:inline">
          {isLarge ? 'Teks Besar' : 'Ukuran Teks'}
        </span>
      </button>

      <button
        type="button"
        onClick={toggleHighContrast}
        aria-pressed={isHighContrast}
        aria-label={isHighContrast ? 'Nonaktifkan mode kontras tinggi' : 'Aktifkan mode kontras tinggi'}
        title={isHighContrast ? 'Mode Kontras Tinggi aktif' : 'Aktifkan Mode Kontras Tinggi'}
        className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition min-h-[36px] cursor-pointer ${
          isHighContrast
            ? 'bg-plm-accent text-white border-plm-accent shadow-sm'
            : 'bg-plm-surface text-plm-text border-plm-accent-muted/35 hover:border-plm-accent'
        }`}
      >
        <span aria-hidden="true">◐</span>
        <span className="hidden md:inline">Kontras</span>
      </button>
    </div>
  );
}
