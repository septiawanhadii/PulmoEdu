/**
 * /src/pages/api/pengukuran.ts
 * GET  /api/pengukuran → Ambil riwayat pengukuran laju napas siswa aktif
 * POST /api/pengukuran → Simpan pengukuran napas manual (+30 XP sekali per kondisi)
 *
 * Identitas siswa selalu diambil dari sesi terverifikasi (mengabaikan siswaId di body).
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { recordPengukuranNapas } from '@/lib/app-store';
import { requireSiswaApi } from '@/lib/auth-guard';
import { isValidSameOriginRequest } from '@/lib/session-cookie';

export const prerender = false;

const pengukuranSchema = z.object({
  kondisi: z.enum(['istirahat', 'setelah-aktivitas', 'tarik-napas-dalam']),
  jumlahNapasPerMenit: z.number().int().min(1, 'Jumlah napas minimal 1.').max(100, 'Jumlah napas maksimal 100.'),
  metodeInput: z.literal('manual').optional(),
});

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

export const GET: APIRoute = async ({ locals }) => {
  const auth = requireSiswaApi(locals);
  if (!auth.ok) return auth.response;

  return json({ riwayat: auth.siswa.pengukuranNapas }, 200);
};

export const POST: APIRoute = async ({ request, url, locals }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  const auth = requireSiswaApi(locals);
  if (!auth.ok) return auth.response;

  try {
    const raw = await request.json();
    const parsed = pengukuranSchema.safeParse(raw);
    if (!parsed.success) {
      return json(
        { error: parsed.error.issues[0]?.message || 'Data pengukuran napas tidak valid.' },
        400
      );
    }

    // Identitas siswa selalu berasal dari sesi terverifikasi, bukan dari body request.
    const result = await recordPengukuranNapas(
      auth.siswaId,
      parsed.data.kondisi,
      parsed.data.jumlahNapasPerMenit
    );

    if (!result.success) {
      return json({ error: 'Data siswa tidak ditemukan.' }, 404);
    }

    return json(result, 200);
  } catch (err) {
    console.error('[POST /api/pengukuran error]:', err);
    return json({ error: 'Gagal menyimpan pengukuran laju napas.' }, 500);
  }
};
