/**
 * /src/pages/api/session.ts
 * Astro API Route (Server-side)
 *
 * GET  /api/session?kodeKelas=XXX        → Cek apakah kode kelas valid, kembalikan namaKelas
 * POST /api/session                      → Login siswa dengan kodeKelas + kodeAkses
 */
import type { APIRoute } from 'astro';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { getKelasByKode, findSiswaByKodeAkses } from '@/lib/demo-store';

export const prerender = false;

const corsHeaders = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export const OPTIONS: APIRoute = async () => {
  return new Response(null, { status: 204, headers: corsHeaders });
};

/**
 * GET: Verifikasi kode kelas → kembalikan namaKelas
 */
export const GET: APIRoute = async ({ url }) => {
  const kodeKelas = url.searchParams.get('kodeKelas')?.toUpperCase().trim();

  if (!kodeKelas || kodeKelas.length < 4) {
    return json({ error: 'Kode kelas tidak valid.' }, 400);
  }

  try {
    // 1. Cek di Firestore jika tersedia
    if (adminDb) {
      const snap = await adminDb
        .collection('kelas')
        .where('kodeKelas', '==', kodeKelas)
        .limit(1)
        .get();

      if (!snap.empty) {
        const data = snap.docs[0].data();
        return json({ namaKelas: data.namaKelas, kelasId: snap.docs[0].id }, 200);
      }
    }

    // 2. Fallback ke demo-store
    const kelas = getKelasByKode(kodeKelas);
    if (!kelas) return json({ error: 'Kode kelas tidak ditemukan.' }, 404);

    return json({ namaKelas: kelas.namaKelas, kelasId: kelas.id }, 200);
  } catch (err) {
    console.error('[GET /api/session error]:', err);
    return json({ error: 'Gagal memeriksa kode kelas.' }, 500);
  }
};

/**
 * POST: Login siswa dengan kodeKelas + kodeAkses
 */
export const POST: APIRoute = async ({ request, url }) => {
  try {
    let body: { kodeKelas?: string; kodeAkses?: string } = {};

    let kodeKelasParam = url.searchParams.get('kodeKelas');
    let kodeAksesParam = url.searchParams.get('kodeAkses');

    try {
      const text = await request.text();
      if (text) {
        const parsed = JSON.parse(text);
        body = parsed;
      }
    } catch {
      // ignore json parse error
    }

    const kodeKelas = body.kodeKelas || kodeKelasParam;
    const kodeAkses = body.kodeAkses || kodeAksesParam;

    if (!kodeKelas || !kodeAkses) {
      return json({ error: 'Kode kelas dan kode siswa wajib diisi.' }, 400);
    }

    const kodeKelasUp = kodeKelas.toUpperCase().trim();
    const kodeAksesUp = kodeAkses.toUpperCase().trim();

    // 1. Cek di Firestore jika tersedia
    if (adminDb) {
      const kelasSnap = await adminDb
        .collection('kelas')
        .where('kodeKelas', '==', kodeKelasUp)
        .limit(1)
        .get();

      if (!kelasSnap.empty) {
        const kelasDoc = kelasSnap.docs[0];
        const siswaSnap = await adminDb
          .collection('siswa')
          .where('kelasId', '==', kelasDoc.id)
          .where('kodeAkses', '==', kodeAksesUp)
          .limit(1)
          .get();

        if (siswaSnap.empty) {
          return json({ error: 'Kode siswa tidak ditemukan di kelas ini.' }, 404);
        }

        const siswaDoc = siswaSnap.docs[0];
        const siswaData = siswaDoc.data();

        let customToken = 'demo-token';
        if (adminAuth) {
          customToken = await adminAuth.createCustomToken(`siswa_${siswaDoc.id}`, {
            role: 'siswa',
            kelasId: kelasDoc.id,
            nama: siswaData.nama,
          });
        }

        return json({
          success: true,
          customToken,
          siswa: { uid: `siswa_${siswaDoc.id}`, nama: siswaData.nama, kelasId: kelasDoc.id },
        }, 200);
      }
    }

    // 2. Fallback ke demo-store
    const result = findSiswaByKodeAkses(kodeKelasUp, kodeAksesUp);
    if (!result) {
      return json({ error: 'Kode kelas atau kode siswa salah.' }, 404);
    }

    const { siswa, kelas } = result;

    return json({
      success: true,
      customToken: `demo-token-${siswa.id}`,
      siswa: {
        uid: siswa.id,
        nama: siswa.nama,
        kelasId: kelas.id,
      },
    }, 200);
  } catch (err) {
    console.error('[POST /api/session error]:', err);
    return json({ error: 'Gagal membuat sesi login siswa.' }, 500);
  }
};

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders,
  });
}
