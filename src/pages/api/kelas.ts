/**
 * /src/pages/api/kelas.ts
 * API Route — Manajemen Kelas Guru (Khusus role 'guru')
 *
 * GET  /api/kelas                                      → Daftar kelas & siswa milik guru
 * POST /api/kelas                                      → Buat kelas baru
 * POST /api/kelas?action=add-siswa                     → Tambah siswa baru (kode login 4 karakter unik)
 * POST /api/kelas?action=deactivate-siswa              → Nonaktifkan siswa (data tetap tersimpan)
 * POST /api/kelas?action=reset-siswa                   → Reset progres satu siswa saja
 * DELETE /api/kelas?id=...                             → Hapus kelas milik guru
 */

import type { APIRoute } from 'astro';
import { z } from 'zod';
import {
  addSiswa,
  createKelas,
  deactivateSiswa,
  deleteKelas,
  getAllKelas,
  getKelasById,
  resetSiswaProgress,
} from '@/lib/app-store';
import {
  getAllowedKelasIdsForSession,
  requireGuruApi,
  requireGuruKelasAccess,
} from '@/lib/auth-guard';
import {
  buildSessionSetCookieHeader,
  isValidSameOriginRequest,
} from '@/lib/session-cookie';
import type { UserSession } from '@/types';

export const prerender = false;

const addSiswaSchema = z.object({
  kelasId: z.string().trim().min(1, 'ID kelas wajib diisi.').max(100),
  nama: z.string().trim().min(2, 'Nama siswa minimal 2 karakter.').max(80, 'Nama siswa maksimal 80 karakter.'),
});

const manageSiswaSchema = z.object({
  kelasId: z.string().trim().min(1, 'ID kelas wajib diisi.').max(100),
  siswaId: z.string().trim().min(1, 'ID siswa wajib diisi.').max(100),
});

const createKelasSchema = z.object({
  namaKelas: z.string().trim().min(2, 'Nama kelas minimal 2 karakter.').max(80, 'Nama kelas maksimal 80 karakter.'),
  sekolah: z.string().trim().min(2, 'Nama sekolah minimal 2 karakter.').max(100, 'Nama sekolah maksimal 100 karakter.').optional(),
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

// ── GET: Ambil semua kelas beserta siswanya (dibatasi ruang lingkup kelas guru) ──
export const GET: APIRoute = async ({ locals }) => {
  const auth = requireGuruApi(locals);
  if (!auth.ok) return auth.response;

  try {
    const allowedKelasIds = getAllowedKelasIdsForSession(auth.session);
    const kelas = await getAllKelas(auth.guruId, allowedKelasIds);
    return json({ kelas }, 200);
  } catch (err) {
    console.error('[GET /api/kelas error]:', err);
    return json({ error: 'Gagal mengambil data kelas dari database.' }, 500);
  }
};

// ── POST: Buat Kelas Baru / Tambah Siswa / Nonaktifkan Siswa / Reset Progres Siswa ──
export const POST: APIRoute = async ({ request, url, locals }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  const auth = requireGuruApi(locals);
  if (!auth.ok) return auth.response;

  try {
    let body: Record<string, unknown> = {};
    try {
      const text = await request.text();
      if (text) {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object') {
          body = parsed as Record<string, unknown>;
        }
      }
    } catch {
      // Abaikan parse error jika payload dikirim via query params
    }

    const action =
      url.searchParams.get('action') ||
      (typeof body.action === 'string' ? body.action : null);

    const namaKelasParam =
      url.searchParams.get('namaKelas') ??
      (typeof body.namaKelas === 'string' ? body.namaKelas : '');
    const sekolahParam =
      url.searchParams.get('sekolah') ??
      (typeof body.sekolah === 'string' ? body.sekolah : '');
    const kelasIdParam =
      url.searchParams.get('kelasId') ??
      (typeof body.kelasId === 'string' ? body.kelasId : '');
    const namaParam =
      url.searchParams.get('nama') ??
      (typeof body.nama === 'string' ? body.nama : '');
    const siswaIdParam =
      url.searchParams.get('siswaId') ??
      url.searchParams.get('id') ??
      (typeof body.siswaId === 'string' ? body.siswaId : '');

    // 1. Tambah Siswa Baru ke Kelas (menghasilkan kode login 4 karakter unik)
    if (action === 'add-siswa') {
      const parsed = addSiswaSchema.safeParse({
        kelasId: kelasIdParam,
        nama: namaParam,
      });
      if (!parsed.success) {
        return json(
          { error: parsed.error.issues[0]?.message || 'kelasId dan nama siswa wajib diisi.' },
          400
        );
      }

      const scopeCheck = requireGuruKelasAccess(locals, parsed.data.kelasId);
      if (!scopeCheck.ok) return scopeCheck.response;

      const kelas = await getKelasById(scopeCheck.kelasId);
      if (!kelas) {
        return json({ error: 'Kelas tidak ditemukan.' }, 404);
      }
      const ownerCheck = requireGuruKelasAccess(locals, kelas.id, kelas.guruId);
      if (!ownerCheck.ok) return ownerCheck.response;

      const siswa = await addSiswa(kelas.id, parsed.data.nama);
      if (!siswa) {
        return json({ error: 'Gagal menambahkan siswa ke kelas.' }, 500);
      }
      return json(
        {
          success: true,
          siswa,
          kodeKelas: kelas.kodeKelas,
          namaKelas: kelas.namaKelas,
        },
        201
      );
    }

    // 2. Nonaktifkan Siswa (tidak bisa login lagi, data historis tetap tersimpan)
    if (action === 'deactivate-siswa') {
      const parsed = manageSiswaSchema.safeParse({
        kelasId: kelasIdParam,
        siswaId: siswaIdParam,
      });
      if (!parsed.success) {
        return json(
          { error: parsed.error.issues[0]?.message || 'kelasId dan siswaId wajib diisi.' },
          400
        );
      }

      const scopeCheck = requireGuruKelasAccess(locals, parsed.data.kelasId);
      if (!scopeCheck.ok) return scopeCheck.response;

      const result = await deactivateSiswa(
        scopeCheck.kelasId,
        parsed.data.siswaId,
        auth.guruId
      );
      if (!result.success) {
        const status = result.error?.includes('izin') ? 403 : 404;
        return json({ error: result.error || 'Gagal menonaktifkan siswa.' }, status);
      }

      return json({ success: true, siswa: result.siswa }, 200);
    }

    // 3. Reset Progres Satu Siswa (bersihkan XP, modul, kuis, pengukuran & lencana siswa itu saja)
    if (action === 'reset-siswa') {
      const parsed = manageSiswaSchema.safeParse({
        kelasId: kelasIdParam,
        siswaId: siswaIdParam,
      });
      if (!parsed.success) {
        return json(
          { error: parsed.error.issues[0]?.message || 'kelasId dan siswaId wajib diisi.' },
          400
        );
      }

      const scopeCheck = requireGuruKelasAccess(locals, parsed.data.kelasId);
      if (!scopeCheck.ok) return scopeCheck.response;

      const result = await resetSiswaProgress(
        scopeCheck.kelasId,
        parsed.data.siswaId,
        auth.guruId
      );
      if (!result.success) {
        const status = result.error?.includes('izin') ? 403 : 404;
        return json({ error: result.error || 'Gagal mereset progres siswa.' }, status);
      }

      return json({ success: true, siswa: result.siswa }, 200);
    }

    // 4. Buat Kelas Baru di bawah sekolah guru + perbarui cookie sesi agar kelasId baru langsung dapat diakses
    const parsedKelas = createKelasSchema.safeParse({
      namaKelas: namaKelasParam,
      sekolah: sekolahParam.trim() || undefined,
    });
    if (!parsedKelas.success) {
      return json(
        { error: parsedKelas.error.issues[0]?.message || 'Nama kelas wajib diisi.' },
        400
      );
    }

    const resolvedSekolah = parsedKelas.data.sekolah || auth.session.sekolah;
    const kelas = await createKelas(
      auth.guruId,
      parsedKelas.data.namaKelas,
      resolvedSekolah,
      auth.session.nama
    );

    const updatedKelasIds = Array.from(
      new Set([...getAllowedKelasIdsForSession(auth.session), kelas.id])
    );
    const updatedSession: UserSession = {
      ...auth.session,
      kelasId: auth.session.kelasId || kelas.id,
      kelasIds: updatedKelasIds,
      sekolah: kelas.sekolah || auth.session.sekolah,
    };

    return json({ kelas }, 201, {
      'Set-Cookie': buildSessionSetCookieHeader(updatedSession, request, url),
    });
  } catch (err: unknown) {
    console.error('[POST /api/kelas error]:', err);
    return json({ error: 'Terjadi kesalahan server saat menyimpan data.' }, 500);
  }
};

// ── DELETE: Hapus Kelas Milik Guru ──
export const DELETE: APIRoute = async ({ request, url, locals }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  const auth = requireGuruApi(locals);
  if (!auth.ok) return auth.response;

  try {
    const action = url.searchParams.get('action');
    if (action === 'del-siswa') {
      return json(
        { error: 'Penghapusan siswa permanen tidak diaktifkan. Gunakan fitur nonaktifkan siswa.' },
        405
      );
    }

    const id = url.searchParams.get('id')?.trim();
    if (!id) return json({ error: 'ID kelas wajib diisi.' }, 400);

    const scopeCheck = requireGuruKelasAccess(locals, id);
    if (!scopeCheck.ok) return scopeCheck.response;

    const ok = await deleteKelas(scopeCheck.kelasId, auth.guruId);
    if (!ok) {
      return json({ success: false, error: 'Kelas tidak ditemukan.' }, 404);
    }

    const remainingIds = getAllowedKelasIdsForSession(auth.session).filter(
      (kId) => kId !== scopeCheck.kelasId
    );
    const updatedSession: UserSession = {
      ...auth.session,
      kelasId: remainingIds[0] || auth.session.kelasId,
      kelasIds: remainingIds,
    };

    return json({ success: true }, 200, {
      'Set-Cookie': buildSessionSetCookieHeader(updatedSession, request, url),
    });
  } catch (err) {
    console.error('[DELETE /api/kelas error]:', err);
    return json({ error: 'Gagal menghapus data dari database.' }, 500);
  }
};
