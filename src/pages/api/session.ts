/**
 * /src/pages/api/session.ts
 * Astro API Route (Server-side)
 * 
 * Memvalidasi Kode Kelas & Nama Siswa via Firebase Admin SDK
 * Meng-generate Firebase Custom Token untuk login siswa tanpa password/email.
 */
import type { APIRoute } from 'astro';
import { adminAuth, adminDb } from '@/lib/firebase-admin';

// Demo Mock Data Siswa per Kelas untuk Development Mode
const DEMO_KELAS: Record<string, { namaKelas: string; kelasId: string; siswaList: Array<{ id: string; nama: string }> }> = {
  KLS123: {
    namaKelas: 'Kelas 5A — SD Merdeka',
    kelasId: 'kls-5a-merdeka',
    siswaList: [
      { id: 'siswa-01', nama: 'Adit Pratama' },
      { id: 'siswa-02', nama: 'Budi Santoso' },
      { id: 'siswa-03', nama: 'Citra Lestari' },
      { id: 'siswa-04', nama: 'Doni Wijaya' },
      { id: 'siswa-05', nama: 'Eka Putri' },
    ],
  },
};

/**
 * GET: Ambil daftar siswa berdasarkan kode kelas
 */
export const GET: APIRoute = async ({ url }) => {
  const kodeKelas = url.searchParams.get('kodeKelas')?.toUpperCase().trim();

  if (!kodeKelas || kodeKelas.length !== 6) {
    return new Response(
      JSON.stringify({ error: 'Kode kelas harus 6 karakter alfanumerik.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    // 1. Cek di Firestore jika terhubung (adminDb tersedia)
    if (adminDb) {
      const kelasSnapshot = await adminDb
        .collection('kelas')
        .where('kodeKelas', '==', kodeKelas)
        .limit(1)
        .get();

      if (!kelasSnapshot.empty) {
        const kelasDoc = kelasSnapshot.docs[0];
        const kelasData = kelasDoc.data();
        const siswaSnapshot = await adminDb
          .collection('siswa')
          .where('kelasId', '==', kelasDoc.id)
          .get();

        const siswaList = siswaSnapshot.docs.map((doc) => ({
          id: doc.id,
          nama: doc.data().nama,
        }));

        return new Response(
          JSON.stringify({
            kelasId: kelasDoc.id,
            namaKelas: kelasData.namaKelas,
            siswaList,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // 2. Fallback Demo Data jika di mode development/demo
    if (DEMO_KELAS[kodeKelas]) {
      const demoData = DEMO_KELAS[kodeKelas];
      return new Response(
        JSON.stringify({
          kelasId: demoData.kelasId,
          namaKelas: demoData.namaKelas,
          siswaList: demoData.siswaList,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: 'Kode kelas tidak ditemukan.' }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: unknown) {
    console.error('[API /api/session GET Error]:', err);
    return new Response(
      JSON.stringify({ error: 'Gagal mengambil data kelas.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

/**
 * POST: Buat Custom Token untuk siswa terpilih
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const { kodeKelas, siswaId, siswaNama } = body;

    if (!kodeKelas || !siswaId) {
      return new Response(
        JSON.stringify({ error: 'Kode kelas dan siswa wajib diisi.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    let customToken = 'demo-custom-token-123';
    let finalSiswaUid = siswaId;

    // Generate Firebase Custom Token jika service account tersedia
    if (adminAuth) {
      finalSiswaUid = `siswa_${siswaId}`;
      customToken = await adminAuth.createCustomToken(finalSiswaUid, {
        role: 'siswa',
        kelasId: kodeKelas,
        nama: siswaNama,
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        customToken,
        siswa: {
          uid: finalSiswaUid,
          nama: siswaNama || 'Siswa',
          kelasId: kodeKelas,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: unknown) {
    console.error('[API /api/session POST Error]:', err);
    return new Response(
      JSON.stringify({ error: 'Gagal membuat sesi login siswa.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
