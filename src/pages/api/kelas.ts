/**
 * /src/pages/api/kelas.ts
 * API Route — Manajemen Kelas Guru (Khusus role 'guru')
 *
 * Persistensi otomatis melalui app-store: Firestore (koleksi `pulmoedu_*` bila
 * Admin SDK siap) atau in-memory store (fallback otomatis).
 */

import type { APIRoute } from 'astro';
import {
  addSiswa,
  createKelas,
  deleteKelas,
  deleteSiswa,
  getAllKelas,
} from '@/lib/app-store';
import { requireGuruApi } from '@/lib/auth-guard';
import { isValidSameOriginRequest } from '@/lib/session-cookie';

export const prerender = false;

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

// ── GET: Ambil semua kelas beserta siswanya (Khusus Guru) ──
export const GET: APIRoute = async ({ locals }) => {
  const auth = requireGuruApi(locals);
  if (!auth.ok) return auth.response;

  try {
    const kelas = await getAllKelas(auth.guruId);
    return json({ kelas }, 200);
  } catch (err) {
    console.error('[GET /api/kelas error]:', err);
    return json({ error: 'Gagal mengambil data kelas dari database.' }, 500);
  }
};

// ── POST: Buat Kelas Baru ATAU Tambah Siswa (Khusus Guru) ──
export const POST: APIRoute = async ({ request, url, locals }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  const auth = requireGuruApi(locals);
  if (!auth.ok) return auth.response;

  try {
    const action = url.searchParams.get('action');

    let namaKelasParam = url.searchParams.get('namaKelas');
    let kelasIdParam = url.searchParams.get('kelasId');
    let namaParam = url.searchParams.get('nama');

    if (!namaKelasParam && !namaParam) {
      try {
        const body = (await request.json()) as Record<string, unknown>;
        if (body && typeof body === 'object') {
          if (typeof body.namaKelas === 'string') namaKelasParam = body.namaKelas;
          if (typeof body.kelasId === 'string') kelasIdParam = body.kelasId;
          if (typeof body.nama === 'string') namaParam = body.nama;
        }
      } catch {
        // ignore JSON parse error
      }
    }

    // 1. Tambah Siswa ke Kelas
    if (action === 'add-siswa') {
      if (!kelasIdParam?.trim() || !namaParam?.trim()) {
        return json({ error: 'kelasId dan nama wajib diisi.' }, 400);
      }

      const siswa = await addSiswa(kelasIdParam.trim(), namaParam.trim());
      if (!siswa) return json({ error: 'Kelas tidak ditemukan.' }, 404);
      return json({ siswa }, 201);
    }

    // 2. Buat Kelas Baru
    if (!namaKelasParam?.trim()) {
      return json({ error: 'Nama kelas wajib diisi.' }, 400);
    }

    const kelas = await createKelas(auth.guruId, namaKelasParam.trim());
    return json({ kelas }, 201);
  } catch (err: unknown) {
    console.error('[POST /api/kelas error]:', err);
    return json({ error: 'Terjadi kesalahan server saat menyimpan data.' }, 500);
  }
};

// ── DELETE: Hapus Kelas ATAU Hapus Siswa (Khusus Guru) ──
export const DELETE: APIRoute = async ({ request, url, locals }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  const auth = requireGuruApi(locals);
  if (!auth.ok) return auth.response;

  try {
    const action = url.searchParams.get('action');
    const id = url.searchParams.get('id')?.trim();

    if (!id) return json({ error: 'ID wajib diisi.' }, 400);

    // 1. Hapus Siswa
    if (action === 'del-siswa') {
      const kelasId = url.searchParams.get('kelasId')?.trim() || '';
      const ok = await deleteSiswa(kelasId, id);
      return json({ success: ok }, ok ? 200 : 404);
    }

    // 2. Hapus Kelas
    const ok = await deleteKelas(id, auth.guruId);
    return json({ success: ok }, ok ? 200 : 404);
  } catch (err) {
    console.error('[DELETE /api/kelas error]:', err);
    return json({ error: 'Gagal menghapus data dari database.' }, 500);
  }
};
