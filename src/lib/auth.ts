/**
 * /src/lib/auth.ts
 * Helper sesi autentikasi siswa dan guru
 */
import type { UserSession } from '@/types';
import { $sesiPengguna } from './stores';

/**
 * Menyimpan sesi pengguna ke store Nanostores.
 */
export function setSession(session: UserSession): void {
  $sesiPengguna.set(session);
}

/**
 * Mengosongkan sesi pengguna (logout).
 */
export function clearSession(): void {
  $sesiPengguna.set(null);
}
