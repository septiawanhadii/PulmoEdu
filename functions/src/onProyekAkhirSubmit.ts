/**
 * /functions/src/onProyekAkhirSubmit.ts
 * Firebase Cloud Function — Proyek STEM Paru-Paru Virtual
 *
 * Menyimpan laporan proyek akhir ke Firestore dan memberikan
 * lencana "Ilmuwan Paru Muda" kepada siswa yang berhasil.
 */

export interface ProyekAkhirSubmitRequest {
  siswaId: string;
  komponenTerpasang: string[];
  refleksi: string;
  jumlahSimulasi: number;
}

export interface ProyekAkhirSubmitResponse {
  docId: string;
  xpGained: number;
  badgeUnlocked: string;
  completedAt: string;
}

const BADGE_PROYEK_AKHIR = 'ilmuwan-paru-muda';
const XP_PROYEK_AKHIR = 150;
const TOTAL_KOMPONEN = 5;

/**
 * Memproses laporan proyek akhir dan menyiapkan payload Firestore.
 */
export function processProyekAkhir(req: ProyekAkhirSubmitRequest): ProyekAkhirSubmitResponse {
  const allComponentsMounted = req.komponenTerpasang.length >= TOTAL_KOMPONEN;
  const validReflection = req.refleksi.trim().length >= 20;

  // Hanya berikan XP penuh jika semua komponen terpasang dan refleksi valid
  const xpGained = allComponentsMounted && validReflection ? XP_PROYEK_AKHIR : Math.round(XP_PROYEK_AKHIR * 0.5);

  return {
    docId: `proyek-${req.siswaId}-${Date.now()}`,
    xpGained,
    badgeUnlocked: BADGE_PROYEK_AKHIR,
    completedAt: new Date().toISOString(),
  };
}
