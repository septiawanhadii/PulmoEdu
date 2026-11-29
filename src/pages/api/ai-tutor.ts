/**
 * /src/pages/api/ai-tutor.ts
 * Server API Endpoint — AI Tutor "Pak Alvi"
 *
 * Menerima POST request dengan pesan siswa, lalu meneruskan melalui
 * rantai fallback multi-provider:
 * 9Router (OpenAI-compatible) → Gemini (gemini-2.5-flash) → OpenAI (gpt-4o-mini) → DeepSeek (deepseek-chat) → Demo lokal.
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { askPakAlvi } from '@/lib/ai-tutor-providers';
import { requireAnyAuthApi } from '@/lib/auth-guard';
import { isValidSameOriginRequest } from '@/lib/session-cookie';

export const prerender = false;

const aiTutorRequestSchema = z.object({
  pesan: z
    .string()
    .trim()
    .min(1, 'Pesan tidak boleh kosong.')
    .max(1000, 'Pesan terlalu panjang (maksimal 1000 karakter).'),
  riwayat: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(2000),
      })
    )
    .max(12)
    .optional()
    .default([]),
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

  const auth = requireAnyAuthApi(locals);
  if (!auth.ok) return auth.response;

  try {
    const rawBody = await request.json();
    const parsed = aiTutorRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return json(
        { error: parsed.error.issues[0]?.message || 'Format pesan tidak valid.' },
        400
      );
    }

    const result = await askPakAlvi(parsed.data.pesan, parsed.data.riwayat);

    return json(
      {
        jawaban: result.jawaban,
        provider: result.provider,
        ...(result.isDemo ? { isDemo: true } : {}),
      },
      200
    );
  } catch (err: unknown) {
    console.error('[AI Tutor Error]:', err);
    return json({ error: 'Terjadi kesalahan pada server.' }, 500);
  }
};
