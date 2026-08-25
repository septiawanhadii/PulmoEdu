/**
 * /src/pages/api/kelas.ts
 * API Route — Manajemen Kelas Guru
 *
 * Persistensi otomatis: Firestore Database (jika FIREBASE_SERVICE_ACCOUNT_KEY ada di environment)
 * atau In-Memory demo-store (fallback saat mode demo tanpa service account).
 */

import type { APIRoute } from 'astro';
import { adminDb } from '@/lib/firebase-admin';
import {
  getAllKelas as getDemoKelas,
  createKelas as createDemoKelas,
  deleteKelas as deleteDemoKelas,
  addSiswa as addDemoSiswa,
  deleteSiswa as deleteDemoSiswa,
  type KelasDemo,
} from '@/lib/demo-store';

export const prerender = false;

const corsHeaders = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export const OPTIONS: APIRoute = async () => {
  return new Response(null, { status: 204, headers: corsHeaders });
};

const DEMO_GURU_ID = 'guru-demo';

function genCode(length: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

// ── GET: Ambil semua kelas beserta siswanya ──
export const GET: APIRoute = async () => {
  try {
    if (adminDb) {
      const kelasSnap = await adminDb
        .collection('kelas')
        .where('guruId', '==', DEMO_GURU_ID)
        .get();

      const kelasList: KelasDemo[] = [];

      for (const doc of kelasSnap.docs) {
        const data = doc.data();
        const siswaSnap = await adminDb
          .collection('siswa')
          .where('kelasId', '==', doc.id)
          .get();

        const siswaList = siswaSnap.docs.map((sDoc) => ({
          id: sDoc.id,
          nama: sDoc.data().nama as string,
          kodeAkses: sDoc.data().kodeAkses as string,
        }));

        kelasList.push({
          id: doc.id,
          namaKelas: data.namaKelas as string,
          kodeKelas: data.kodeKelas as string,
          guruId: data.guruId as string,
          siswaList,
        });
      }

      return json({ kelas: kelasList }, 200);
    }

    // Fallback ke demo-store
    const kelas = getDemoKelas(DEMO_GURU_ID);
    return json({ kelas }, 200);
  } catch (err) {
    console.error('[GET /api/kelas error]:', err);
    return json({ error: 'Gagal mengambil data kelas dari database.' }, 500);
  }
};

// ── POST: Buat Kelas Baru ATAU Tambah Siswa ──
export const POST: APIRoute = async ({ request, url }) => {
  try {
    const action = url.searchParams.get('action');

    let namaKelasParam = url.searchParams.get('namaKelas');
    let kelasIdParam = url.searchParams.get('kelasId');
    let namaParam = url.searchParams.get('nama');

    if (!namaKelasParam && !namaParam) {
      try {
        const body = await request.json() as Record<string, string>;
        if (body) {
          namaKelasParam = body.namaKelas || namaKelasParam;
          kelasIdParam = body.kelasId || kelasIdParam;
          namaParam = body.nama || namaParam;
        }
      } catch {
        // ignore JSON parse error
      }
    }

    // 1. Tambah Siswa ke Kelas
    if (action === 'add-siswa') {
      if (!kelasIdParam || !namaParam?.trim()) {
        return json({ error: 'kelasId dan nama wajib diisi.' }, 400);
      }

      if (adminDb) {
        const kodeAkses = genCode(4);
        const newSiswaRef = await adminDb.collection('siswa').add({
          nama: namaParam.trim(),
          kodeAkses,
          kelasId: kelasIdParam,
          createdAt: new Date().toISOString(),
        });

        return json({
          siswa: {
            id: newSiswaRef.id,
            nama: namaParam.trim(),
            kodeAkses,
          },
        }, 201);
      }

      const siswa = addDemoSiswa(kelasIdParam, namaParam);
      if (!siswa) return json({ error: 'Kelas tidak ditemukan.' }, 404);
      return json({ siswa }, 201);
    }

    // 2. Buat Kelas Baru
    if (!namaKelasParam?.trim()) {
      return json({ error: 'Nama kelas wajib diisi.' }, 400);
    }

    if (adminDb) {
      const kodeKelas = genCode(6);
      const newKelasRef = await adminDb.collection('kelas').add({
        namaKelas: namaKelasParam.trim(),
        kodeKelas,
        guruId: DEMO_GURU_ID,
        createdAt: new Date().toISOString(),
      });

      return json({
        kelas: {
          id: newKelasRef.id,
          namaKelas: namaKelasParam.trim(),
          kodeKelas,
          guruId: DEMO_GURU_ID,
          siswaList: [],
        },
      }, 201);
    }

    const kelas = createDemoKelas(DEMO_GURU_ID, namaKelasParam);
    return json({ kelas }, 201);
  } catch (err: unknown) {
    console.error('[POST /api/kelas error]:', err);
    return json({ error: 'Terjadi kesalahan server saat menyimpan data.' }, 500);
  }
};

// ── DELETE: Hapus Kelas ATAU Hapus Siswa ──
export const DELETE: APIRoute = async ({ url }) => {
  try {
    const action = url.searchParams.get('action');
    const id = url.searchParams.get('id');

    if (!id) return json({ error: 'ID wajib diisi.' }, 400);

    // 1. Hapus Siswa
    if (action === 'del-siswa') {
      if (adminDb) {
        await adminDb.collection('siswa').doc(id).delete();
        return json({ success: true }, 200);
      }
      const kelasId = url.searchParams.get('kelasId');
      if (!kelasId) return json({ error: 'kelasId wajib diisi.' }, 400);
      const ok = deleteDemoSiswa(kelasId, id);
      return json({ success: ok }, ok ? 200 : 404);
    }

    // 2. Hapus Kelas
    if (adminDb) {
      await adminDb.collection('kelas').doc(id).delete();
      const siswaSnap = await adminDb
        .collection('siswa')
        .where('kelasId', '==', id)
        .get();
      const batch = adminDb.batch();
      siswaSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      return json({ success: true }, 200);
    }

    const ok = deleteDemoKelas(id, DEMO_GURU_ID);
    return json({ success: ok }, ok ? 200 : 404);
  } catch (err) {
    console.error('[DELETE /api/kelas error]:', err);
    return json({ error: 'Gagal menghapus data dari database.' }, 500);
  }
};

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders,
  });
}
