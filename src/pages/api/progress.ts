/**
 * /src/pages/api/progress.ts
 * GET  /api/progress → Ambil progres belajar, XP, dan lencana siswa aktif
 * POST /api/progress → Tandai topik materi selesai (+10 XP sekali per topik)
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import {
  computeModulProgress,
  countMateriDibaca,
  getBadgesForSiswa,
  recordMateriSelesai,
} from '@/lib/app-store';
import { isValidSameOriginRequest } from '@/lib/session-cookie';

export const prerender = false;

const markMateriSchema = z.object({
  modulId: z.enum(['1', '2', '3', '4', '5']),
  topicId: z.string().trim().min(1).max(100),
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
  const siswa = locals.activeSiswa;
  return json(
    {
      siswa: {
        id: siswa.id,
        nama: siswa.nama,
        kelasId: siswa.kelasId,
        xpTotal: siswa.xpTotal,
        streakCount: siswa.streakCount,
      },
      progress: computeModulProgress(siswa),
      badges: getBadgesForSiswa(siswa),
      stats: {
        materiDibaca: countMateriDibaca(siswa),
        kuisDikerjakan: siswa.quizAttempts.length,
        napasDiukur: siswa.pengukuranNapas.length,
        proyekAkhirSelesai: Boolean(siswa.proyekAkhir),
      },
    },
    200
  );
};

export const POST: APIRoute = async ({ request, url, locals }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  try {
    const raw = await request.json();
    const parsed = markMateriSchema.safeParse(raw);
    if (!parsed.success) {
      return json({ error: 'Data modul atau topik materi tidak valid.' }, 400);
    }

    const result = await recordMateriSelesai(
      locals.activeSiswa.id,
      parsed.data.modulId,
      parsed.data.topicId
    );
    if (!result.success) {
      return json({ error: 'Data siswa tidak ditemukan.' }, 404);
    }

    return json(result, 200);
  } catch (err) {
    console.error('[POST /api/progress error]:', err);
    return json({ error: 'Gagal menyimpan progres materi.' }, 500);
  }
};
