/**
 * /src/pages/api/admin/monitoring.ts
 * API monitoring + Naive Bayes — khusus Super Admin (role 'admin'), read-only.
 *
 * GET /api/admin/monitoring              → Ringkasan global, distribusi prediksi
 *                                          per kelas, daftar murid berisiko, ringkasan model NB
 * GET /api/admin/monitoring?siswaId=...  → Detail monitoring satu murid
 */
import type { APIRoute } from 'astro';
import { countModulSelesai } from '@/lib/app-store';
import { bangunDetailMonitoring, muatDataAdminLengkap } from '@/lib/admin-monitoring';
import { requireAdminApi } from '@/lib/auth-guard';
import { LABEL_KESESIAPAN_TEKS } from '@/lib/naive-bayes';

export const prerender = false;

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const GET: APIRoute = async ({ url, locals }) => {
  const auth = requireAdminApi(locals);
  if (!auth.ok) return auth.response;

  const data = await muatDataAdminLengkap();
  const siswaId = url.searchParams.get('siswaId')?.trim() || '';
  if (siswaId) {
    const detail = bangunDetailMonitoring(data, siswaId);
    if (!detail) return json({ error: 'Murid tidak ditemukan.' }, 404);
    return json({ success: true, detail }, 200);
  }

  const kelasById = new Map(data.kelasList.map((k) => [k.id, k]));
  const distribusiPerKelas = data.kelasList.map((kelas) => {
    const siswaKelas = data.siswaList.filter((s) => s.kelasId === kelas.id);
    let siap = 0;
    let perlu = 0;
    for (const siswa of siswaKelas) {
      const prediksi = data.prediksiBySiswaId.get(siswa.id);
      if (prediksi?.hasil.label === 'siap-lanjut') siap += 1;
      else perlu += 1;
    }
    return {
      kelasId: kelas.id,
      namaKelas: kelas.namaKelas,
      sekolah: kelas.sekolah,
      guruNama: kelas.guruNama,
      totalSiswa: siswaKelas.length,
      siapLanjut: siap,
      perluPendampingan: perlu,
    };
  });

  const muridBerisiko = data.siswaList
    .map((siswa) => {
      const prediksi = data.prediksiBySiswaId.get(siswa.id);
      return { siswa, prediksi };
    })
    .filter(
      ({ prediksi }) =>
        prediksi &&
        (prediksi.hasil.label === 'perlu-pendampingan' || prediksi.hasil.keyakinan < 0.65)
    )
    .sort(
      (a, b) =>
        (a.prediksi?.hasil.probabilitas['siap-lanjut'] ?? 0) -
        (b.prediksi?.hasil.probabilitas['siap-lanjut'] ?? 0)
    )
    .map(({ siswa, prediksi }) => ({
      siswaId: siswa.id,
      nama: siswa.nama,
      kelasId: siswa.kelasId,
      namaKelas: kelasById.get(siswa.kelasId)?.namaKelas ?? siswa.kelasId,
      sekolah: kelasById.get(siswa.kelasId)?.sekolah ?? '',
      status: siswa.status,
      modulSelesai: countModulSelesai(siswa),
      xpTotal: siswa.xpTotal,
      lastActiveAt: siswa.lastActiveAt,
      prediksi: prediksi
        ? {
            label: prediksi.hasil.label,
            labelTeks: prediksi.hasil.labelTeks,
            keyakinan: prediksi.hasil.keyakinan,
            probabilitasSiap: prediksi.hasil.probabilitas['siap-lanjut'],
            kontribusiTeratas: prediksi.hasil.kontribusiTeratas,
          }
        : null,
    }));

  return json(
    {
      success: true,
      ringkasan: {
        totalKelas: data.kelasList.length,
        totalSiswa: data.siswaList.length,
        siswaAktif: data.siswaList.filter((s) => s.isActive && s.status === 'aktif').length,
        siswaNonaktif: data.siswaList.filter((s) => !s.isActive).length,
        totalJawabanKuis: data.jawabanList.length,
        totalPengukuran: data.siswaList.reduce(
          (sum, s) => sum + s.pengukuranNapas.length,
          0
        ),
      },
      distribusiPerKelas,
      muridBerisiko,
      model: {
        mode: data.model.mode,
        jumlahDataLatih: data.model.jumlahDataLatih,
        distribusiLabel: data.model.distribusiLabel,
        konsistensiLeaveOneOut: data.model.konsistensiLeaveOneOut,
        fitur: data.model.fitur,
        kelas: data.model.kelas.map((k) => ({
          label: k.label,
          labelTeks: LABEL_KESESIAPAN_TEKS[k.label],
          jumlahSampel: k.jumlahSampel,
          prior: k.prior,
          mean: k.mean,
          varians: k.varians,
        })),
      },
    },
    200
  );
};
