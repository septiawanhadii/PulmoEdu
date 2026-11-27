/**
 * /src/lib/auth.ts
 * Helper Sesi Autentikasi Firebase Auth (Client-side)
 */
import {
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  type UserCredential,
} from 'firebase/auth';
import { getClientAuth } from './firebase-client';
import { $sesiPengguna } from './stores';
import type { UserSession } from '@/types';

/**
 * Login Siswa menggunakan Custom Token dari server-side /api/session.ts
 */
export async function loginSiswaWithCustomToken(customToken: string, siswaInfo: { uid: string; nama: string; kelasId: string }): Promise<UserCredential | null> {
  const authInstance = getClientAuth();
  let userCredential: UserCredential | null = null;

  if (authInstance) {
    userCredential = await signInWithCustomToken(authInstance, customToken);
  }
  
  const session: UserSession = {
    uid: siswaInfo.uid,
    nama: siswaInfo.nama,
    role: 'siswa',
    kelasId: siswaInfo.kelasId,
    isLoggedIn: true,
  };

  $sesiPengguna.set(session);
  return userCredential;
}

/**
 * Login Guru menggunakan Email dan Password
 */
export async function loginGuruWithEmail(email: string, pass: string): Promise<UserCredential | null> {
  const authInstance = getClientAuth();
  let userCredential: UserCredential | null = null;

  if (authInstance) {
    userCredential = await signInWithEmailAndPassword(authInstance, email, pass);
    const user = userCredential.user;
    $sesiPengguna.set({
      uid: user.uid,
      nama: user.displayName || email.split('@')[0],
      role: 'guru',
      isLoggedIn: true,
    });
  } else {
    // Fallback demo local session jika client auth belum aktif
    $sesiPengguna.set({
      uid: 'guru-demo-id',
      nama: email.split('@')[0],
      role: 'guru',
      isLoggedIn: true,
    });
  }

  return userCredential;
}

/**
 * Login Guru menggunakan Google Auth Provider
 */
export async function loginGuruWithGoogle(): Promise<UserCredential> {
  const authInstance = getClientAuth();

  if (!authInstance) {
    throw new Error('Firebase Auth Client belum siap. Pastikan konfigurasi PUBLIC_FIREBASE_API_KEY di .env sudah benar.');
  }

  const provider = new GoogleAuthProvider();
  const userCredential = await signInWithPopup(authInstance, provider);
  const user = userCredential.user;

  $sesiPengguna.set({
    uid: user.uid,
    nama: user.displayName || user.email || 'Guru',
    role: 'guru',
    isLoggedIn: true,
  });

  return userCredential;
}

/**
 * Logout pengguna dari Firebase Auth & bersihkan store sesi
 */
export async function logoutUser(): Promise<void> {
  const authInstance = getClientAuth();
  if (authInstance) {
    await signOut(authInstance);
  }
  try {
    await fetch('/api/session', { method: 'DELETE', credentials: 'same-origin' });
  } catch {
    // Abaikan jika offline
  }
  $sesiPengguna.set(null);
}
