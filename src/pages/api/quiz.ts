/**
 * /src/pages/api/quiz.ts
 * POST /api/quiz → Nilai kuis di server terhadap QUIZ_DATA, simpan riwayat, dan tambahkan selisih XP terbaik
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { recordQuizAttempt } from '@/lib/app-store';
import { isValidSameOriginRequest } from '@/lib/session-cookie';

export const prerender = false;

const quizSubmitSchema = z.object({
  modulId: z.enum(['1', '2', '3', '4', '5']),
  kuisId: z.string().trim().min(1).max(60),
  jawaban: z
    .array(
      z.object({
        soalId: z.string().trim().min(1).max(60),
        jawabanDipilih: z.string().trim().min(1).max(10),
      })
    )
    .min(1)
    .max(50),
  durasiDetik: z.number().min(0).max(7200).optional(),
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

  try {
    const raw = await request.json();
    const parsed = quizSubmitSchema.safeParse(raw);
    if (!parsed.success) {
      return json({ error: 'Format jawaban kuis tidak valid.' }, 400);
    }

    const result = await recordQuizAttempt(
      locals.activeSiswa.id,
      parsed.data.modulId,
      parsed.data.kuisId,
      parsed.data.jawaban,
      parsed.data.durasiDetik ?? 60
    );

    if (!result.success) {
      return json({ error: 'Modul kuis atau data siswa tidak ditemukan.' }, 404);
    }

    return json(result, 200);
  } catch (err) {
    console.error('[POST /api/quiz error]:', err);
    return json({ error: 'Gagal menyimpan hasil kuis.' }, 500);
  }
};
