/**
 * /src/pages/api/kelas.ts
 * API Route — Manajemen Kelas Guru
 *
 * GET  /api/kelas              → Ambil semua kelas milik guru aktif
 * POST /api/kelas              → Buat kelas baru
 * DELETE /api/kelas?id=xxx     → Hapus kelas
 *
 * POST /api/kelas?action=add-siswa    → Tambah siswa ke kelas
 * DELETE /api/kelas?action=del-siswa  → Hapus siswa dari kelas
 */

import type { APIRoute } from 'astro';
import {
  getAllKelas,
  createKelas,
  deleteKelas,
  addSiswa,
  deleteSiswa,
} from '@/lib/demo-store';

// Demo guru ID — di production diambil dari session/cookie
const DEMO_GURU_ID = 'guru-demo';

// ── GET ──
export const GET: APIRoute = async () => {
  const kelas = getAllKelas(DEMO_GURU_ID);
  return new Response(JSON.stringify({ kelas }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

// ── POST ──
export const POST: APIRoute = async ({ request, url }) => {
  try {
    const action = url.searchParams.get('action');
    const body = await request.json() as Record<string, string>;

    // Tambah Siswa ke Kelas
    if (action === 'add-siswa') {
      const { kelasId, nama } = body;
      if (!kelasId || !nama?.trim()) {
        return json({ error: 'kelasId dan nama wajib diisi.' }, 400);
      }
      const siswa = addSiswa(kelasId, nama);
      if (!siswa) return json({ error: 'Kelas tidak ditemukan.' }, 404);
      return json({ siswa }, 201);
    }

    // Buat Kelas Baru
    const { namaKelas } = body;
    if (!namaKelas?.trim()) {
      return json({ error: 'Nama kelas wajib diisi.' }, 400);
    }
    const kelas = createKelas(DEMO_GURU_ID, namaKelas);
    return json({ kelas }, 201);
  } catch {
    return json({ error: 'Request tidak valid.' }, 400);
  }
};

// ── DELETE ──
export const DELETE: APIRoute = async ({ url }) => {
  const action = url.searchParams.get('action');
  const id = url.searchParams.get('id');

  if (!id) return json({ error: 'ID wajib diisi.' }, 400);

  // Hapus Siswa
  if (action === 'del-siswa') {
    const kelasId = url.searchParams.get('kelasId');
    if (!kelasId) return json({ error: 'kelasId wajib diisi.' }, 400);
    const ok = deleteSiswa(kelasId, id);
    return json({ success: ok }, ok ? 200 : 404);
  }

  // Hapus Kelas
  const ok = deleteKelas(id, DEMO_GURU_ID);
  return json({ success: ok }, ok ? 200 : 404);
};

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
