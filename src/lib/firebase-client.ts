/**
 * /src/lib/firebase-client.ts
 * Firebase Client SDK Initialization (Client-only)
 * 
 * Diinisialisasi secara safe & lazy untuk mencegah crash saat Vite SSR pre-rendering.
 */
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.PUBLIC_FIREBASE_API_KEY,
  authDomain: import.meta.env.PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.PUBLIC_FIREBASE_APP_ID,
  measurementId: import.meta.env.PUBLIC_FIREBASE_MEASUREMENT_ID,
};

function getFirebaseApp(): FirebaseApp | null {
  if (!firebaseConfig.apiKey || firebaseConfig.apiKey.includes('Placeholder')) {
    return null;
  }
  try {
    return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  } catch (err) {
    console.warn('[Firebase Client App Warning]:', err);
    return null;
  }
}

export const app = getFirebaseApp();

let _authInstance: Auth | null = null;
let _dbInstance: Firestore | null = null;

export function getClientAuth(): Auth | null {
  if (_authInstance) return _authInstance;
  const currentApp = getFirebaseApp();
  if (!currentApp) return null;
  try {
    _authInstance = getAuth(currentApp);
    return _authInstance;
  } catch (err) {
    console.warn('[Firebase Auth Init Warning]:', err);
    return null;
  }
}

export function getClientDb(): Firestore | null {
  if (_dbInstance) return _dbInstance;
  const currentApp = getFirebaseApp();
  if (!currentApp) return null;
  try {
    _dbInstance = getFirestore(currentApp);
    return _dbInstance;
  } catch (err) {
    console.warn('[Firebase Firestore Init Warning]:', err);
    return null;
  }
}

// Proxy/getter ekspor teraman untuk browser & SSR
export const auth = (typeof window !== 'undefined' ? getClientAuth() : null) as Auth;
export const db = (typeof window !== 'undefined' ? getClientDb() : null) as Firestore;
export default app;
