/**
 * /src/lib/accessibility-prefs.ts
 * Pengaturan tampilan ramah anak (ukuran teks normal/besar & mode kontras tinggi)
 * dengan persistensi client-side (localStorage) per siswa.
 */

export type FontSizePref = 'normal' | 'besar';

export interface AccessibilityPrefs {
  fontSize: FontSizePref;
  highContrast: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_A11Y_PREFS: AccessibilityPrefs = {
  fontSize: 'normal',
  highContrast: false,
};

const STORAGE_KEY_PREFIX = 'pulmoedu_a11y_prefs_';

export function getA11yStorageKey(siswaId?: string | null): string {
  const cleanId = (siswaId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return `${STORAGE_KEY_PREFIX}${cleanId || 'default'}`;
}

export function normalizeA11yPrefs(input: unknown): AccessibilityPrefs {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_A11Y_PREFS };
  }
  const obj = input as Record<string, unknown>;
  return {
    fontSize: obj.fontSize === 'besar' ? 'besar' : 'normal',
    highContrast: obj.highContrast === true,
  };
}

export function loadA11yPrefs(
  storage: StorageLike | null | undefined,
  siswaId?: string | null
): AccessibilityPrefs {
  if (!storage) return { ...DEFAULT_A11Y_PREFS };
  try {
    const raw = storage.getItem(getA11yStorageKey(siswaId));
    if (!raw) return { ...DEFAULT_A11Y_PREFS };
    return normalizeA11yPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_A11Y_PREFS };
  }
}

export function saveA11yPrefs(
  storage: StorageLike | null | undefined,
  prefs: AccessibilityPrefs,
  siswaId?: string | null
): AccessibilityPrefs {
  const normalized = normalizeA11yPrefs(prefs);
  if (!storage) return normalized;
  try {
    storage.setItem(getA11yStorageKey(siswaId), JSON.stringify(normalized));
  } catch {
    // Abaikan jika penyimpanan browser penuh atau dalam mode privat terbatas
  }
  return normalized;
}

export function applyA11yPrefsToElement(
  prefs: AccessibilityPrefs,
  root: HTMLElement | null | undefined
): void {
  if (!root) return;
  const normalized = normalizeA11yPrefs(prefs);
  root.setAttribute('data-font-size', normalized.fontSize);
  root.setAttribute('data-contrast', normalized.highContrast ? 'tinggi' : 'normal');
}

export function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
