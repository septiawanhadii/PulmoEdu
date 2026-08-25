/**
 * /src/lib/firebase-admin.ts
 * Firebase Admin SDK Initialization (SERVER-ONLY)
 * 
 * HANYA digunakan di Astro API Routes (/src/pages/api/*.ts) & Vercel Server Functions.
 * JANGAN PERNAH diimpor di komponen React Island atau client bundle!
 */
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

if (!getApps().length) {
  const serviceAccountKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (serviceAccountKey) {
    const serviceAccount = JSON.parse(serviceAccountKey);
    initializeApp({
      credential: cert(serviceAccount),
    });
  } else {
    initializeApp();
  }
}

export const adminAuth = getAuth();
export const adminDb = getFirestore();
