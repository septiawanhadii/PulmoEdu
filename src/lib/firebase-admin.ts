/**
 * /src/lib/firebase-admin.ts
 * Firebase Admin SDK Initialization (SERVER-ONLY)
 *
 * HANYA digunakan di Astro API Routes (/src/pages/api/*.ts) & Vercel Server Functions.
 * JANGAN PERNAH diimpor di komponen React Island atau client bundle!
 *
 * Jika FIREBASE_SERVICE_ACCOUNT_KEY tidak ada (mode development/demo),
 * adminAuth dan adminDb akan bernilai null — API Route menggunakan fallback demo-store.
 */
import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

let _app: App | null = null;
let _auth: Auth | null = null;
let _db: Firestore | null = null;

const serviceAccountKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

if (serviceAccountKey) {
  try {
    if (!getApps().length) {
      let rawKey = serviceAccountKey.trim();
      // Handle base64 string jika dikirim sebagai base64 di env
      if (!rawKey.startsWith('{') && !rawKey.startsWith('"')) {
        try {
          rawKey = Buffer.from(rawKey, 'base64').toString('utf-8');
        } catch {
          // ignore error if not base64
        }
      }

      const serviceAccount = JSON.parse(rawKey) as Record<string, string>;
      if (serviceAccount.private_key) {
        serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
      }

      _app = initializeApp({ credential: cert(serviceAccount as Parameters<typeof cert>[0]) });
    } else {
      _app = getApps()[0]!;
    }
    _auth = getAuth(_app);
    _db = getFirestore(_app);
  } catch (err) {
    console.error('[Firebase Admin SDK Initialization Error]:', err);
  }
}

export const adminAuth: Auth | null = _auth;
export const adminDb: Firestore | null = _db;
export const isAdminReady: boolean = !!_db;
