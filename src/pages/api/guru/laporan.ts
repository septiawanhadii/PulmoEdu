/**
 * /src/pages/api/guru/laporan.ts
 * GET /api/guru/laporan?kelasId=... → Unduh rekap progres kelas sebagai file CSV (khusus role 'guru')
 */
import type { APIRoute } from 'astro';
import { DEFAULT_KELAS_ID, getKelasById, getKelasSummary } from '@/lib/app-store';
import { requireGuruApi, requireGuruKelasAccess } from '@/lib/auth-guard';
import { buildKelasReportCsv, buildKelasReportFilename } from '@/lib/laporan-csv';

export const prerender = false;

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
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
      return jsonError(404, 'Kelas tidak ditemukan.');
    }

    const ownerCheck = requireGuruKelasAccess(locals, kelas.id, kelas.guruId);
    if (!ownerCheck.ok) return ownerCheck.response;

    const summary = await getKelasSummary(kelas.id);
    const csvContent = buildKelasReportCsv(summary);
    const filename = buildKelasReportFilename(summary.kelas.kodeKelas);

    return new Response(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[GET /api/guru/laporan error]:', err);
    return jsonError(500, 'Gagal menyiapkan laporan kelas.');
  }
};
