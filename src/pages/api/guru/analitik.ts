/**
 * /src/pages/api/guru/analitik.ts
 * GET /api/guru/analitik?kelasId=... -> Analitik miskonsepsi kelas (khusus Guru)
 */
import type { APIRoute } from 'astro';
import {
  DEFAULT_KELAS_ID,
  getKelasById,
  getKelasMisconceptionAnalytics,
} from '@/lib/app-store';
import { requireGuruApi, requireGuruKelasAccess } from '@/lib/auth-guard';

export const prerender = false;

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

export const GET: APIRoute = async ({ url, locals }) => {
  const auth = requireGuruApi(locals);
  if (!auth.ok) return auth.response;

  try {
    const requestedKelasId =
      url.searchParams.get('kelasId')?.trim() || auth.session.kelasId || DEFAULT_KELAS_ID;

    const scopeCheck = requireGuruKelasAccess(locals, requestedKelasId);
    if (!scopeCheck.ok) return scopeCheck.response;

    const kelas = await getKelasById(scopeCheck.kelasId);
    if (!kelas) {
      return json({ error: 'Kelas tidak ditemukan.' }, 404);
    }

    const ownerCheck = requireGuruKelasAccess(locals, kelas.id, kelas.guruId);
    if (!ownerCheck.ok) return ownerCheck.response;

    const analytics = await getKelasMisconceptionAnalytics(kelas.id);
    return json(analytics, 200);
  } catch (err) {
    console.error('[GET /api/guru/analitik error]:', err);
    return json({ error: 'Gagal memuat analitik miskonsepsi kelas.' }, 500);
  }
};
