/**
 * /src/lib/api.ts — SATU-SATUNYA SUMBER UNTUK SEMUA PANGGILAN DATA.
 */

import type {
  ModulProgress,
  QuizAttemptPayload,
  PengukuranNapasPayload,
  LeaderboardEntry,
  Badge,
} from '@/types';

export interface ModulInfo {
  id: '1' | '2' | '3' | '4' | '5';
  judul: string;
  deskripsi: string;
  icon: string;
  jumlahMateri: number;
  adaKuis: boolean;
  isSpecialModule?: boolean;
}

export const OFFICIAL_MODULES: ModulInfo[] = [
  {
    id: '1',
    judul: 'Organ Pernapasan Manusia',
    deskripsi: 'Mengenal bagian hidung, tenggorokan, trakea, bronkus, dan alveolus.',
    icon: '🫁',
    jumlahMateri: 3,
    adaKuis: true,
  },
  {
    id: '2',
    judul: 'Proses Inspirasi & Ekspirasi',
    deskripsi: 'Memahami cara otot dada dan diafragma bekerja saat bernapas.',
    icon: '💨',
    jumlahMateri: 2,
    adaKuis: true,
  },
  {
    id: '3',
    judul: 'Laju Napas & Piktogram',
    deskripsi: 'Aktivitas mengukur laju napas menggunakan kamera (MediaPipe) & piktogram.',
    icon: '⏱️',
    jumlahMateri: 2,
    adaKuis: true,
    isSpecialModule: true,
  },
  {
    id: '4',
    judul: 'Menjaga Kesehatan Pernapasan',
    deskripsi: 'Cara dan kebiasaan baik merawat paru-paru serta menghindari polusi.',
    icon: '🌿',
    jumlahMateri: 2,
    adaKuis: true,
  },
  {
    id: '5',
    judul: 'Proyek STEM Paru-Paru Virtual',
    deskripsi: 'Merakit simulasi model paru-paru virtual dan refleksi kinerja.',
    icon: '🔬',
    jumlahMateri: 1,
    adaKuis: true,
    isSpecialModule: true,
  },
];

/**
 * Mengambil daftar 5 modul resmi kurikulum.
 */
export async function getModulList(): Promise<ModulInfo[]> {
  return OFFICIAL_MODULES;
}

/**
 * Mengambil progres belajar siswa per modul.
 */
export async function getSiswaProgress(siswaId: string): Promise<ModulProgress[]> {
  console.log('[API] getSiswaProgress:', siswaId);
  return [
    { id: '1', siswaId, modulId: '1', status: 'berlangsung', skorRataRata: 80 },
    { id: '2', siswaId, modulId: '2', status: 'belum' },
    { id: '3', siswaId, modulId: '3', status: 'belum' },
    { id: '4', siswaId, modulId: '4', status: 'belum' },
    { id: '5', siswaId, modulId: '5', status: 'belum' },
  ];
}

/**
 * Menandai materi topik tertentu telah selesai dibaca oleh siswa.
 */
export async function markMateriSelesai(siswaId: string, modulId: string, topicId: string): Promise<{ success: boolean }> {
  console.log('[API] markMateriSelesai:', { siswaId, modulId, topicId });
  return { success: true };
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
  return [
    { id: 'b1', kode: 'ahli-alveolus', nama: 'Ahli Alveolus', deskripsi: 'Menyelesaikan Modul 1 dengan nilai sempurna.', iconUrl: '🫁', kriteria: 'Skor 100 Modul 1' },
    { id: 'b2', kode: 'master-piktogram', nama: 'Master Piktogram', deskripsi: 'Berhasil mengukur laju napas dengan kamera.', iconUrl: '⏱️', kriteria: 'Pengukuran Napas Modul 3' },
    { id: 'b3', kode: 'penjaga-paru-sehat', nama: 'Penjaga Paru Sehat', deskripsi: 'Belajar kebiasaan menjaga kesehatan organ.', iconUrl: '🌿', kriteria: 'Selesai Modul 4' },
  ];
}

/**
 * Mengambil ringkasan data kelas untuk Dashboard Guru (via Cloud Function).
 */
export async function getKelasSummary(kelasId: string): Promise<unknown> {
  console.log('[API] getKelasSummary:', kelasId);
  return {};
}
