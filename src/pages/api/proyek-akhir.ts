/**
 * /src/pages/api/proyek-akhir.ts
 * POST /api/proyek-akhir → Simpan perakitan & refleksi proyek STEM Modul 5 (+150 XP sekali)
 *
 * Identitas siswa selalu diambil dari sesi terverifikasi (mengabaikan siswaId di body).
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { recordProyekAkhir } from '@/lib/app-store';
import { requireSiswaApi } from '@/lib/auth-guard';
import { isValidSameOriginRequest } from '@/lib/session-cookie';

export const prerender = false;

const proyekAkhirSchema = z.object({
  komponenTerpasang: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
  refleksi: z
    .string()
    .trim()
    .min(20, 'Refleksi minimal 20 karakter.')
    .max(2000, 'Refleksi maksimal 2000 karakter.'),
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

export const POST: APIRoute = async ({ request, url, locals }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  const auth = requireSiswaApi(locals);
  if (!auth.ok) return auth.response;

  try {
    const raw = await request.json();
    const parsed = proyekAkhirSchema.safeParse(raw);
    if (!parsed.success) {
      return json(
        { error: parsed.error.issues[0]?.message || 'Data proyek akhir tidak valid.' },
        400
      );
    }

    // Identitas siswa selalu berasal dari sesi terverifikasi, bukan dari body request.
    const result = await recordProyekAkhir(
      auth.siswaId,
      parsed.data.komponenTerpasang,
      parsed.data.refleksi
    );

    if (!result.success) {
      return json({ error: 'Data siswa tidak ditemukan.' }, 404);
    }

    return json(result, 200);
  } catch (err) {
    console.error('[POST /api/proyek-akhir error]:', err);
    return json({ error: 'Gagal menyimpan proyek akhir.' }, 500);
  }
};
