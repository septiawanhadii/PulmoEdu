/**
 * /src/pages/api/admin/siswa.ts
 * API CRUD murid lintas kelas/sekolah — khusus Super Admin (role 'admin').
 *
 * GET    /api/admin/siswa?kelasId=&q=    → Daftar murid (filter kelas + pencarian)
 * POST   /api/admin/siswa                → Tambah murid ke kelas
 * PATCH  /api/admin/siswa                → Edit / pindah kelas / aktif-nonaktif / reset progres
 * DELETE /api/admin/siswa?siswaId=...    → Hapus murid beserta riwayatnya
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import {
  addSiswa,
  countModulSelesai,
  deleteSiswa,
  getAllKelasAdmin,
  getAllSiswaAdmin,
  getSiswaById,
  resetSiswaProgress,
  setSiswaActiveAdmin,
  updateSiswaAdmin,
} from '@/lib/app-store';
import { requireAdminApi } from '@/lib/auth-guard';
import { isValidSameOriginRequest } from '@/lib/session-cookie';

export const prerender = false;

const createSchema = z.object({
  nama: z.string().trim().min(2, 'Nama murid minimal 2 karakter.').max(100),
  kelasId: z.string().trim().min(1, 'Kelas wajib dipilih.').max(100),
});

const patchSchema = z.object({
  siswaId: z.string().trim().min(1).max(100),
  aksi: z.enum(['edit', 'reset-progres', 'set-aktif']).default('edit'),
  nama: z.string().trim().min(2).max(100).optional(),
  kelasId: z.string().trim().min(1).max(100).optional(),
  kodeAkses: z
    .string()
    .trim()
    .min(2, 'Kode siswa minimal 2 karakter.')
    .max(20)
    .optional(),
  isActive: z.boolean().optional(),
});

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function bacaBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export const GET: APIRoute = async ({ url, locals }) => {
  const auth = requireAdminApi(locals);
  if (!auth.ok) return auth.response;
  const kelasId = url.searchParams.get('kelasId')?.trim() || '';
  const q = (url.searchParams.get('q')?.trim() || '').toLowerCase();
  const [siswaList, kelasList] = await Promise.all([
    getAllSiswaAdmin(),
    getAllKelasAdmin(),
  ]);
  const kelasById = new Map(kelasList.map((k) => [k.id, k]));
  const rows = siswaList
    .filter((s) => !kelasId || s.kelasId === kelasId)
    .filter(
      (s) =>
        !q ||
        s.nama.toLowerCase().includes(q) ||
        s.kodeAkses.toLowerCase().includes(q) ||
        (kelasById.get(s.kelasId)?.namaKelas || '').toLowerCase().includes(q)
    )
    .map((s) => ({
      id: s.id,
      nama: s.nama,
      kodeAkses: s.kodeAkses,
      kelasId: s.kelasId,
      namaKelas: kelasById.get(s.kelasId)?.namaKelas ?? s.kelasId,
      sekolah: kelasById.get(s.kelasId)?.sekolah ?? '',
      status: s.status,
      isActive: s.isActive,
      xpTotal: s.xpTotal,
      streakCount: s.streakCount,
      modulSelesai: countModulSelesai(s),
      lastActiveAt: s.lastActiveAt,
    }));
  return json({ success: true, siswaList: rows, total: rows.length }, 200);
};

export const POST: APIRoute = async ({ request, url, locals }) => {
  const auth = requireAdminApi(locals);
  if (!auth.ok) return auth.response;
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }
  const parsed = createSchema.safeParse(await bacaBody(request));
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message || 'Data murid tidak valid.' }, 400);
  }
  const siswa = await addSiswa(parsed.data.kelasId, parsed.data.nama);
  if (!siswa) return json({ error: 'Kelas tidak ditemukan.' }, 404);
  return json({ success: true, siswa }, 201);
};

export const PATCH: APIRoute = async ({ request, url, locals }) => {
  const auth = requireAdminApi(locals);
  if (!auth.ok) return auth.response;
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }
  const parsed = patchSchema.safeParse(await bacaBody(request));
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message || 'Data tidak valid.' }, 400);
  }
  const { siswaId, aksi } = parsed.data;
  const existing = await getSiswaById(siswaId);
  if (!existing) return json({ error: 'Murid tidak ditemukan.' }, 404);

  if (aksi === 'reset-progres') {
    const kelas = (await getAllKelasAdmin()).find((k) => k.id === existing.kelasId);
    if (!kelas) return json({ error: 'Kelas murid tidak ditemukan.' }, 404);
    const hasil = await resetSiswaProgress(kelas.id, siswaId, kelas.guruId);
    if (!hasil.success) return json({ error: hasil.error }, 400);
    return json({ success: true, siswa: hasil.siswa }, 200);
  }

  if (aksi === 'set-aktif') {
    if (typeof parsed.data.isActive !== 'boolean') {
      return json({ error: 'Status aktif wajib diisi.' }, 400);
    }
    const hasil = await setSiswaActiveAdmin(siswaId, parsed.data.isActive);
    if (!hasil.success) return json({ error: hasil.error }, 400);
    return json({ success: true }, 200);
  }

  const hasil = await updateSiswaAdmin(siswaId, {
    nama: parsed.data.nama ?? existing.nama,
    kelasId: parsed.data.kelasId ?? existing.kelasId,
    kodeAkses: parsed.data.kodeAkses ?? existing.kodeAkses,
    isActive: parsed.data.isActive ?? existing.isActive,
  });
  if (!hasil.success) return json({ error: hasil.error }, 400);
  return json(
    {
      success: true,
      siswa: hasil.siswa
        ? {
            id: hasil.siswa.id,
            nama: hasil.siswa.nama,
            kodeAkses: hasil.siswa.kodeAkses,
            kelasId: hasil.siswa.kelasId,
            status: hasil.siswa.status,
            isActive: hasil.siswa.isActive,
          }
        : null,
    },
    200
  );
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const auth = requireAdminApi(locals);
  if (!auth.ok) return auth.response;
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }
  const siswaId = url.searchParams.get('siswaId')?.trim() || '';
  if (!siswaId) return json({ error: 'Parameter siswaId wajib diisi.' }, 400);
  const existing = await getSiswaById(siswaId);
  if (!existing) return json({ error: 'Murid tidak ditemukan.' }, 404);
  const ok = await deleteSiswa(existing.kelasId, siswaId);
  if (!ok) return json({ error: 'Gagal menghapus murid.' }, 400);
  return json({ success: true, pesan: 'Murid berhasil dihapus.' }, 200);
};
