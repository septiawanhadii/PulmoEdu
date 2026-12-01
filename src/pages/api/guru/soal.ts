/**
 * /src/pages/api/guru/soal.ts
 * API Route — Bank Soal Guru per Kelas (khusus role 'guru')
 *
 * GET   /api/guru/soal?kelasId=...&modulId=...  → Daftar soal buatan guru untuk kelasnya
 * POST  /api/guru/soal                          → Tambah soal pilihan ganda baru untuk kelasnya
 * PATCH /api/guru/soal                          → Nonaktifkan / aktifkan kembali soal guru
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import {
  DEFAULT_KELAS_ID,
  createTeacherQuestion,
  getKelasById,
  getTeacherQuestionsByKelas,
  setTeacherQuestionActive,
  type ModulId,
  type OptionLetter,
} from '@/lib/app-store';
import { requireGuruApi, requireGuruKelasAccess } from '@/lib/auth-guard';
import { isValidKonsepId } from '@/lib/misconception-analytics';
import { isValidSameOriginRequest } from '@/lib/session-cookie';
import type { KonsepId } from '@/content/quizData';

export const prerender = false;

const modulIdSchema = z.enum(['1', '2', '3', '4', '5']);
const optionLetterSchema = z.enum(['A', 'B', 'C', 'D']);

const createQuestionSchema = z.object({
  kelasId: z.string().trim().min(1).max(100).optional(),
  modulId: modulIdSchema,
  konsepId: z.string().trim().refine((val) => isValidKonsepId(val), {
    message: 'Label konsep tidak valid.',
  }),
  pertanyaan: z
    .string()
    .trim()
    .min(8, 'Teks soal minimal 8 karakter.')
    .max(400, 'Teks soal maksimal 400 karakter.'),
  opsiA: z.string().trim().min(1, 'Pilihan A wajib diisi.').max(200),
  opsiB: z.string().trim().min(1, 'Pilihan B wajib diisi.').max(200),
  opsiC: z.string().trim().min(1, 'Pilihan C wajib diisi.').max(200),
  opsiD: z.string().trim().min(1, 'Pilihan D wajib diisi.').max(200),
  kunciJawaban: optionLetterSchema,
  penjelasan: z.string().trim().max(500).optional(),
});

const toggleActiveSchema = z.object({
  kelasId: z.string().trim().min(1, 'ID kelas wajib diisi.').max(100),
  questionId: z.string().trim().min(1, 'ID soal wajib diisi.').max(120),
  aktif: z.boolean(),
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

function normalizeCreatePayload(body: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(body.pilihan)) {
    const byLetter = new Map<string, string>();
    for (const item of body.pilihan) {
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const id = typeof obj.id === 'string' ? obj.id.toUpperCase().trim() : '';
        const teks = typeof obj.teks === 'string' ? obj.teks : '';
        if (id) byLetter.set(id, teks);
      }
    }
    return {
      ...body,
      opsiA: typeof body.opsiA === 'string' ? body.opsiA : byLetter.get('A') ?? '',
      opsiB: typeof body.opsiB === 'string' ? body.opsiB : byLetter.get('B') ?? '',
      opsiC: typeof body.opsiC === 'string' ? body.opsiC : byLetter.get('C') ?? '',
      opsiD: typeof body.opsiD === 'string' ? body.opsiD : byLetter.get('D') ?? '',
    };
  }
  return body;
}

// ── GET: Daftar soal buatan guru untuk satu kelas ──
export const GET: APIRoute = async ({ url, locals }) => {
  const baseAuth = requireGuruApi(locals);
  if (!baseAuth.ok) return baseAuth.response;

  try {
    const requestedKelasId =
      url.searchParams.get('kelasId')?.trim() || baseAuth.session.kelasId || DEFAULT_KELAS_ID;

    const scopeCheck = requireGuruKelasAccess(locals, requestedKelasId);
    if (!scopeCheck.ok) return scopeCheck.response;

    const kelas = await getKelasById(scopeCheck.kelasId);
    if (!kelas) {
      return json({ error: 'Kelas tidak ditemukan.' }, 404);
    }

    const ownerCheck = requireGuruKelasAccess(locals, kelas.id, kelas.guruId);
    if (!ownerCheck.ok) return ownerCheck.response;

    const rawModul = url.searchParams.get('modulId')?.trim();
    let modulId: ModulId | undefined;
    if (rawModul) {
      const parsedModul = modulIdSchema.safeParse(rawModul);
      if (!parsedModul.success) {
        return json({ error: 'Filter modul tidak valid (harus 1 sampai 5).' }, 400);
      }
      modulId = parsedModul.data;
    }

    const soalList = await getTeacherQuestionsByKelas(kelas.id, { modulId });
    return json({ kelas, soalList }, 200);
  } catch (err) {
    console.error('[GET /api/guru/soal error]:', err);
    return json({ error: 'Gagal memuat bank soal guru.' }, 500);
  }
};

// ── POST: Tambah soal pilihan ganda baru untuk kelas guru ──
export const POST: APIRoute = async ({ request, url, locals }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  const baseAuth = requireGuruApi(locals);
  if (!baseAuth.ok) return baseAuth.response;

  try {
    let rawBody: Record<string, unknown> = {};
    try {
      const text = await request.text();
      if (text) {
        const parsedJson = JSON.parse(text);
        if (parsedJson && typeof parsedJson === 'object') {
          rawBody = parsedJson as Record<string, unknown>;
        }
      }
    } catch {
      return json({ error: 'Format data permintaan tidak valid.' }, 400);
    }

    const normalized = normalizeCreatePayload(rawBody);
    const parsed = createQuestionSchema.safeParse(normalized);
    if (!parsed.success) {
      return json(
        { error: parsed.error.issues[0]?.message || 'Data soal belum lengkap atau tidak valid.' },
        400
      );
    }

    const targetKelasId = parsed.data.kelasId || baseAuth.session.kelasId || DEFAULT_KELAS_ID;
    const scopeCheck = requireGuruKelasAccess(locals, targetKelasId);
    if (!scopeCheck.ok) return scopeCheck.response;

    const kelas = await getKelasById(scopeCheck.kelasId);
    if (!kelas) {
      return json({ error: 'Kelas tidak ditemukan.' }, 404);
    }

    const ownerCheck = requireGuruKelasAccess(locals, kelas.id, kelas.guruId);
    if (!ownerCheck.ok) return ownerCheck.response;

    const pilihan: Array<{ id: OptionLetter; teks: string }> = [
      { id: 'A', teks: parsed.data.opsiA },
      { id: 'B', teks: parsed.data.opsiB },
      { id: 'C', teks: parsed.data.opsiC },
      { id: 'D', teks: parsed.data.opsiD },
    ];

    const question = await createTeacherQuestion({
      kelasId: kelas.id,
      guruId: ownerCheck.guruId,
      modulId: parsed.data.modulId,
      konsepId: parsed.data.konsepId as KonsepId,
      pertanyaan: parsed.data.pertanyaan,
      pilihan,
      kunciJawaban: parsed.data.kunciJawaban,
      penjelasan: parsed.data.penjelasan,
    });

    return json({ success: true, question }, 201);
  } catch (err) {
    console.error('[POST /api/guru/soal error]:', err);
    return json({ error: 'Gagal menyimpan soal guru.' }, 500);
  }
};

// ── PATCH: Nonaktifkan atau aktifkan kembali soal buatan guru ──
export const PATCH: APIRoute = async ({ request, url, locals }) => {
  if (!isValidSameOriginRequest(request, url)) {
    return json({ error: 'Permintaan tidak diizinkan dari origin ini.' }, 403);
  }

  const baseAuth = requireGuruApi(locals);
  if (!baseAuth.ok) return baseAuth.response;

  try {
    let rawBody: Record<string, unknown> = {};
    try {
      const text = await request.text();
      if (text) {
        const parsedJson = JSON.parse(text);
        if (parsedJson && typeof parsedJson === 'object') {
          rawBody = parsedJson as Record<string, unknown>;
        }
      }
    } catch {
      return json({ error: 'Format data permintaan tidak valid.' }, 400);
    }

    const parsed = toggleActiveSchema.safeParse({
      kelasId: rawBody.kelasId ?? baseAuth.session.kelasId ?? DEFAULT_KELAS_ID,
      questionId: rawBody.questionId ?? rawBody.id ?? '',
      aktif: rawBody.aktif,
    });

    if (!parsed.success) {
      return json(
        { error: parsed.error.issues[0]?.message || 'Data pembaruan status soal tidak valid.' },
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

    const result = await setTeacherQuestionActive(
      kelas.id,
      parsed.data.questionId,
      ownerCheck.guruId,
      parsed.data.aktif
    );
    if (!result.success) {
      const status = result.error?.includes('izin') ? 403 : 404;
      return json({ error: result.error || 'Gagal memperbarui status soal.' }, status);
    }

    return json({ success: true, question: result.question }, 200);
  } catch (err) {
    console.error('[PATCH /api/guru/soal error]:', err);
    return json({ error: 'Gagal memperbarui status soal guru.' }, 500);
  }
};
