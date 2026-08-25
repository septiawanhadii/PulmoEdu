/**
 * /functions/src/onPengukuranSubmit.ts
 * Firebase Cloud Function — Pengukuran Napas
 *
 * Menyimpan hasil pengukuran napas ke Firestore dan
 * mengkategorikan hasil (Bradipnea / Normal / Takipnea).
 */

export type KategoriNapas = 'Bradipnea' | 'Normal' | 'Takipnea';

export interface PengukuranSubmitRequest {
  siswaId: string;
  kelasId: string;
  kondisi: 'istirahat' | 'setelah-aktivitas' | 'tarik-napas-dalam';
  jumlahNapasPerMenit: number;
  metodeInput: 'kamera' | 'manual';
}

export interface PengukuranSubmitResponse {
  docId: string;
  kategori: KategoriNapas;
  jumlahIkon: number;
  badgeUnlocked?: string;
}

const NAPAS_PER_IKON = 4;

/**
 * Mengkategorikan laju napas berdasarkan standar klinis anak.
 */
export function kategorikanNapas(jumlahNapasPerMenit: number): KategoriNapas {
  if (jumlahNapasPerMenit < 12) return 'Bradipnea';
  if (jumlahNapasPerMenit <= 20) return 'Normal';
  return 'Takipnea';
}

/**
 * Memproses hasil pengukuran napas dan menyiapkan payload Firestore.
 */
export function processPengukuranResult(req: PengukuranSubmitRequest): PengukuranSubmitResponse {
  const kategori = kategorikanNapas(req.jumlahNapasPerMenit);
  const jumlahIkon = Math.max(1, Math.round(req.jumlahNapasPerMenit / NAPAS_PER_IKON));

  // Lencana khusus jika siswa menggunakan fitur kamera
  let badgeUnlocked: string | undefined;
  if (req.metodeInput === 'kamera') {
    badgeUnlocked = 'master-piktogram';
  }

  return {
    docId: `pengukuran-${Date.now()}`,
    kategori,
    jumlahIkon,
    badgeUnlocked,
  };
}
