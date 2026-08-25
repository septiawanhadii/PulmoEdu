/**
 * /src/lib/api.ts — SATU-SATUNYA SUMBER UNTUK SEMUA PANGGILAN DATA.
 * 
 * ATURAN MUTLAK:
 * Komponen React Island TIDAK BOLEH memanggil `getDoc`, `getDocs`, atau `setDoc` Firestore
 * secara langsung. Selalu gunakan fungsi helper terabstraksi di file ini.
 */

import type {
  ModulProgress,
  QuizAttemptPayload,
  PengukuranNapasPayload,
  LeaderboardEntry,
  Badge,
} from '@/types';

/**
 * Mengambil progres belajar siswa per modul.
 */
export async function getSiswaProgress(siswaId: string): Promise<ModulProgress[]> {
  // Stub implementation — dihubungkan ke Firestore on-snapshot / query di Fase 5
  return [
    { id: '1', siswaId, modulId: '1', status: 'berlangsung', skorRataRata: 80 },
    { id: '2', siswaId, modulId: '2', status: 'belum' },
    { id: '3', siswaId, modulId: '3', status: 'belum' },
    { id: '4', siswaId, modulId: '4', status: 'belum' },
    { id: '5', siswaId, modulId: '5', status: 'belum' },
  ];
}

/**
 * Mengirim hasil pengerjaan kuis ke server / Cloud Function onQuizSubmit.
 */
export async function submitQuizAttempt(payload: QuizAttemptPayload): Promise<{ success: boolean; xpGained: number }> {
  console.log('[API] submitQuizAttempt:', payload);
  return { success: true, xpGained: 100 };
}

/**
 * Menyimpan hasil pengukuran napas (kamera/manual) ke Firestore.
 * PENTING: Hanya angka jumlahNapasPerMenit yang dikirim, frame video TIDAK PERNAH dikirim.
 */
export async function submitPengukuranNapas(payload: PengukuranNapasPayload): Promise<{ success: boolean; docId: string }> {
  console.log('[API] submitPengukuranNapas:', payload);
  return { success: true, docId: 'dummy-doc-id' };
}

/**
 * Mengambil data peringkat terpaginasi (cursor-based pagination).
 */
export async function getLeaderboardPage(kelasId: string, cursor?: unknown): Promise<{ entries: LeaderboardEntry[]; nextCursor?: unknown }> {
  console.log('[API] getLeaderboardPage:', { kelasId, cursor });
  return { entries: [] };
}

/**
 * Mengambil daftar lencana yang diperoleh siswa.
 */
export async function getSiswaBadges(siswaId: string): Promise<Badge[]> {
  console.log('[API] getSiswaBadges:', siswaId);
  return [];
}

/**
 * Mengambil ringkasan data kelas untuk Dashboard Guru (via Cloud Function).
 */
export async function getKelasSummary(kelasId: string): Promise<unknown> {
  console.log('[API] getKelasSummary:', kelasId);
  return {};
}
