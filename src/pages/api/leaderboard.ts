/**
 * /src/pages/api/leaderboard.ts
 * GET /api/leaderboard?kelasId=... → Peringkat XP siswa dari app-store terpadu
 * Mensyaratkan sesi terautentikasi (siswa maupun guru).
 */
import type { APIRoute } from 'astro';
import { DEFAULT_KELAS_ID, getLeaderboard } from '@/lib/app-store';
import { requireAnyAuthApi } from '@/lib/auth-guard';

export const prerender = false;

export const GET: APIRoute = async ({ url, locals }) => {
  const auth = requireAnyAuthApi(locals);
  if (!auth.ok) return auth.response;

  const kelasId =
    url.searchParams.get('kelasId')?.trim() ||
    auth.session.kelasId ||
    DEFAULT_KELAS_ID;
  const entries = await getLeaderboard(kelasId);
  const activeSiswaId =
    auth.session.role === 'siswa' ? auth.session.siswaId || auth.session.uid : '';

  return new Response(
    JSON.stringify({
      entries,
      activeSiswaId,
      kelasId,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    }
  );
};
