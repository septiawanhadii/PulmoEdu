/**
 * /src/pages/api/leaderboard.ts
 * GET /api/leaderboard?kelasId=... → Peringkat XP siswa dari app-store terpadu
 */
import type { APIRoute } from 'astro';
import { getLeaderboard } from '@/lib/app-store';

export const prerender = false;

export const GET: APIRoute = async ({ url, locals }) => {
  const kelasId = url.searchParams.get('kelasId')?.trim() || locals.activeSiswa.kelasId;
  const entries = await getLeaderboard(kelasId);

  return new Response(
    JSON.stringify({
      entries,
      activeSiswaId: locals.activeSiswa.id,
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
