/**
 * /src/pages/api/session.ts
 * Astro API Route (Server-side)
 *
 * GET    /api/session?kodeKelas=XXX → Cek apakah kode kelas valid, kembalikan namaKelas
 * GET    /api/session               → Kembalikan sesi & siswa aktif saat ini
 * POST   /api/session               → Login siswa dengan kodeKelas + kodeAkses (set HttpOnly cookie)
 * DELETE /api/session               → Logout siswa (hapus cookie sesi)
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { getKelasByKode, findSiswaByKodeAkses } from '@/lib/app-store';
import {
  buildClearSessionCookieHeader,
  buildSessionSetCookieHeader,
  isValidSameOriginRequest,
} from '@/lib/session-cookie';
import type { UserSession } from '@/types';

export const prerender = false;

const loginSchema = z.object({
  kodeKelas: z.string().trim().min(4, 'Kode kelas minimal 4 karakter.').max(20),
  kodeAkses: z.string().trim().min(2, 'Kode siswa minimal 2 karakter.').max(20),
});

function json(data: unknown, status: number, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

/**
 * GET: Verifikasi kode kelas atau kembalikan sesi siswa aktif
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const rawKode = url.searchParams.get('kodeKelas');

  if (rawKode === null) {
    const activeSiswa = locals.activeSiswa;
    return json(
      {
        session: locals.session,
        siswa: {
          uid: activeSiswa.id,
          nama: activeSiswa.nama,
          kelasId: activeSiswa.kelasId,
          xpTotal: activeSiswa.xpTotal,
        },
      },
      200
    );
  }

  const kodeKelas = rawKode.toUpperCase().trim();
  if (!kodeKelas || kodeKelas.length < 4 || kodeKelas.length > 20) {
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

    // 2. Fallback ke app-store
    const kelas = getKelasByKode(kodeKelas);
    if (!kelas) return json({ error: 'Kode kelas tidak ditemukan.' }, 404);

    return json({ namaKelas: kelas.namaKelas, kelasId: kelas.id }, 200);
  } catch (err) {
    console.error('[GET /api/session error]:', err);
    return json({ error: 'Gagal memeriksa kode kelas.' }, 500);
  }
};

/**
 * POST: Login siswa dengan kodeKelas + kodeAkses dan set cookie sesi bertanda tangan
 */
export const POST: APIRoute = async ({ request, url }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  try {
    let body: { kodeKelas?: string; kodeAkses?: string } = {};

    const kodeKelasParam = url.searchParams.get('kodeKelas') ?? undefined;
    const kodeAksesParam = url.searchParams.get('kodeAkses') ?? undefined;

    try {
      const text = await request.text();
      if (text) {
        body = JSON.parse(text);
      }
    } catch {
      // Abaikan parse error jika payload dikirim via query params
    }

    const parsed = loginSchema.safeParse({
      kodeKelas: body.kodeKelas ?? kodeKelasParam ?? '',
      kodeAkses: body.kodeAkses ?? kodeAksesParam ?? '',
    });

    if (!parsed.success) {
      return json(
        { error: parsed.error.issues[0]?.message || 'Kode kelas dan kode siswa wajib diisi.' },
        400
      );
    }

    const kodeKelasUp = parsed.data.kodeKelas.toUpperCase();
    const kodeAksesUp = parsed.data.kodeAkses.toUpperCase();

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

        const sessionPayload: UserSession = {
          uid: siswaDoc.id,
          nama: String(siswaData.nama || 'Siswa'),
          role: 'siswa',
          kelasId: kelasDoc.id,
          isLoggedIn: true,
        };

        return json(
          {
            success: true,
            customToken,
            siswa: {
              uid: siswaDoc.id,
              nama: sessionPayload.nama,
              kelasId: kelasDoc.id,
            },
          },
          200,
          { 'Set-Cookie': buildSessionSetCookieHeader(sessionPayload, request, url) }
        );
      }
    }

    // 2. Fallback ke app-store terpadu
    const result = findSiswaByKodeAkses(kodeKelasUp, kodeAksesUp);
    if (!result) {
      return json({ error: 'Kode kelas atau kode siswa salah.' }, 404);
    }

    const { siswa, kelas } = result;
    const sessionPayload: UserSession = {
      uid: siswa.id,
      nama: siswa.nama,
      role: 'siswa',
      kelasId: kelas.id,
      isLoggedIn: true,
    };

    return json(
      {
        success: true,
        customToken: `demo-token-${siswa.id}`,
        siswa: {
          uid: siswa.id,
          nama: siswa.nama,
          kelasId: kelas.id,
          xpTotal: siswa.xpTotal,
        },
      },
      200,
      { 'Set-Cookie': buildSessionSetCookieHeader(sessionPayload, request, url) }
    );
  } catch (err) {
    console.error('[POST /api/session error]:', err);
    return json({ error: 'Gagal membuat sesi login siswa.' }, 500);
  }
};

/**
 * DELETE: Menghapus cookie sesi aktif (logout)
 */
export const DELETE: APIRoute = async ({ request, url }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  return json({ success: true }, 200, {
    'Set-Cookie': buildClearSessionCookieHeader(request, url),
  });
};
