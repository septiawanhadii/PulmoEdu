/**
 * /src/lib/stores.ts
 * Global State Management (Nanostores)
 * 
 * nanostores dipilih karena bundle ultra-kecil (~1KB) dan cocok dengan Astro Islands.
 * Tiap island dapat subscribe store tanpa perlu Provider React global.
 */
import { atom } from 'nanostores';
import type { UserSession } from '@/types';

// State Sesi Pengguna
export const $sesiPengguna = atom<UserSession | null>(null);

// State Optimistik XP Lokal (untuk feedback UI instan sebelum server konfirmasi)
export const $xpLokal = atom<number>(0);

// State Koneksi Offline (untuk banner notifikasi)
export const $koneksiOffline = atom<boolean>(false);
