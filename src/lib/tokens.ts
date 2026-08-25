/**
 * /src/lib/tokens.ts
 * Design System Tokens — Pulmo Edu
 * 
 * SATU-SATUNYA SUMBER KEBENARAN untuk warna dan skala tipografi.
 * Menggunakan kombinasi palet kustom:
 * - #19455E (Navy / Teks Utama)
 * - #568366 (Sage Green / Accent Utama)
 * - #FB6E52 (Coral / Error & Peringatan Penting)
 * - #ffce55 (Soft Yellow / Warning & Highlight Gamifikasi)
 * - #92c3a5 (Mint Muted / Accent Muted)
 * - #f3f6eb (Light Cream / Latar Belakang Utama)
 */

export const colors = {
  // Base palette
  'plm-bg':           '#f3f6eb',  // Latar belakang utama (light cream / soft off-white)
  'plm-surface':      '#FFFFFF',  // Kartu, modal, sheet
  'plm-accent':       '#568366',  // CTA utama (sage green — identik napas & kesehatan)
  'plm-accent-muted': '#92c3a5',  // Accent sekunder / mint pastel (hover/active state)
  'plm-text':         '#19455E',  // Teks utama (navy / deep blue, kontras tinggi)
  'plm-text-muted':   '#416377',  // Teks sekunder / caption (navy muted)

  // Semantic (dipetakan dari base)
  'bg-primary':   '#f3f6eb',
  'bg-surface':   '#FFFFFF',
  'text-primary': '#19455E',
  'text-muted':   '#416377',
  'accent':       '#568366',
  'accent-muted': '#92c3a5',

  // Status & Gamifikasi
  'success': '#568366', // Jawaban benar, modul selesai (sage green)
  'warning': '#ffce55', // Peringatan / lencana / XP highlight (soft yellow)
  'error':   '#FB6E52', // Jawaban salah, error form (coral)
  'info':    '#19455E', // Tips/hint, notifikasi netral (navy)
} as const;

export type ColorToken = keyof typeof colors;

export const fontScale = {
  xs:   { size: 'clamp(0.75rem, 0.7rem + 0.2vw, 0.8rem)',   lineHeight: 1.4, tracking: '0em' },
  sm:   { size: 'clamp(0.875rem, 0.8rem + 0.3vw, 0.95rem)', lineHeight: 1.5, tracking: '0em' },
  base: { size: 'clamp(1rem, 0.95rem + 0.3vw, 1.05rem)',    lineHeight: 1.6, tracking: '0em' },
  lg:   { size: 'clamp(1.125rem, 1rem + 0.5vw, 1.25rem)',   lineHeight: 1.5, tracking: '-0.01em' },
  xl:   { size: 'clamp(1.5rem, 1.3rem + 0.8vw, 1.75rem)',   lineHeight: 1.3, tracking: '-0.01em' },
  '2xl':{ size: 'clamp(1.875rem, 1.6rem + 1.2vw, 2.25rem)', lineHeight: 1.2, tracking: '-0.02em' },
  '4xl':{ size: 'clamp(2.5rem, 2rem + 2vw, 3.25rem)',       lineHeight: 1.1, tracking: '-0.02em' },
} as const;

export type FontScaleKey = keyof typeof fontScale;
