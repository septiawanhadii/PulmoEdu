/**
 * /src/pages/api/admin/guru.ts
 * API CRUD profil guru — khusus Super Admin (role 'admin').
 *
 * GET    /api/admin/guru                 → Daftar guru + kelas diampu
 * POST   /api/admin/guru                 → Tambah guru (kode akses ditampilkan sekali)
 * PATCH  /api/admin/guru                 → Edit guru / nonaktifkan / aktifkan / reset kode
 * DELETE /api/admin/guru?guruId=...      → Hapus guru (kelasnya kembali ke guru bawaan)
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import {
  createGuruAdmin,
  deleteGuruAdmin,
  getAllGuruAdmin,
  resetGuruAccessCodeAdmin,
  updateGuruAdmin,
} from '@/lib/app-store';
import { requireAdminApi } from '@/lib/auth-guard';
import { isValidSameOriginRequest } from '@/lib/session-cookie';

export const prerender = false;

const guruInputSchema = z.object({
  nama: z.string().trim().min(2, 'Nama guru minimal 2 karakter.').max(100),
  sekolah: z.string().trim().min(2, 'Nama sekolah minimal 2 karakter.').max(120),
  kelasIds: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
});

const patchSchema = z.object({
  guruId: z.string().trim().min(1).max(100),
  aksi: z.enum(['edit', 'reset-kode']).default('edit'),
  nama: z.string().trim().min(2).max(100).optional(),
  sekolah: z.string().trim().min(2).max(120).optional(),
  kelasIds: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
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

export const GET: APIRoute = async ({ locals }) => {
  const auth = requireAdminApi(locals);
  if (!auth.ok) return auth.response;
  const guruList = await getAllGuruAdmin();
  return json({ success: true, guruList }, 200);
};

export const POST: APIRoute = async ({ request, url, locals }) => {
  const auth = requireAdminApi(locals);
  if (!auth.ok) return auth.response;
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }
  const parsed = guruInputSchema.safeParse(await bacaBody(request));
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message || 'Data guru tidak valid.' }, 400);
  }
  const { guru, kodeAkses } = await createGuruAdmin(parsed.data);
  return json(
    {
      success: true,
      guru,
      kodeAkses,
      pesan: 'Guru berhasil ditambahkan. Simpan kode akses ini — hanya ditampilkan sekali.',
    },
    201
  );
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
  const { guruId, aksi } = parsed.data;

  if (aksi === 'reset-kode') {
    const hasil = await resetGuruAccessCodeAdmin(guruId);
    if (!hasil.success) return json({ error: hasil.error }, 400);
    return json(
      {
        success: true,
        kodeAkses: hasil.kodeAkses,
        pesan: 'Kode akses guru berhasil direset. Kode lama tidak berlaku lagi.',
      },
      200
    );
  }

  const existing = (await getAllGuruAdmin()).find((g) => g.id === guruId);
  if (!existing) return json({ error: 'Guru tidak ditemukan.' }, 404);
  const guru = await updateGuruAdmin(guruId, {
    nama: parsed.data.nama ?? existing.nama,
    sekolah: parsed.data.sekolah ?? existing.sekolah,
    kelasIds: parsed.data.kelasIds ?? existing.kelasIds,
    isActive: parsed.data.isActive ?? existing.isActive,
  });
  return json({ success: true, guru }, 200);
};

export const DELETE: APIRoute = async ({ request, url, locals }) => {
  const auth = requireAdminApi(locals);
  if (!auth.ok) return auth.response;
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }
  const guruId = url.searchParams.get('guruId')?.trim() || '';
  if (!guruId) return json({ error: 'Parameter guruId wajib diisi.' }, 400);
  const hasil = await deleteGuruAdmin(guruId);
  if (!hasil.success) return json({ error: hasil.error }, 400);
  return json({ success: true, pesan: 'Guru berhasil dihapus.' }, 200);
};
