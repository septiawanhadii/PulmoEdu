/**
 * /src/lib/api.ts — Client-side API Wrapper (Terhubung ke Astro Server API Routes)
 */
import type {
  ModulProgress,
  QuizAttemptPayload,
  PengukuranNapasPayload,
  ProyekAkhirPayload,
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

export interface LeaderboardEntryItem {
  siswaId: string;
  nama: string;
  kelasId: string;
  xpTotal: number;
  streakCount: number;
  modulSelesai: number;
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
    deskripsi: 'Aktivitas mengukur laju napas secara manual & membuat piktogram.',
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

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (${res.status}).`);
  }
  return data;
}

/**
 * Mengambil daftar 5 modul resmi kurikulum.
 */
export async function getModulList(): Promise<ModulInfo[]> {
  return OFFICIAL_MODULES;
}

/**
 * Mengambil progres belajar siswa aktif dari /api/progress.
 */
export async function getSiswaProgress(): Promise<{
  progress: ModulProgress[];
  badges: Badge[];
  xpTotal: number;
}> {
  const res = await requestJson<{
    siswa: { xpTotal: number };
    progress: ModulProgress[];
    badges: Badge[];
  }>('/api/progress');
  return {
    progress: res.progress,
    badges: res.badges,
    xpTotal: res.siswa.xpTotal,
  };
}

/**
 * Menandai materi topik tertentu telah selesai dibaca oleh siswa aktif.
 */
export async function markMateriSelesai(
  modulId: string,
  topicId: string
): Promise<{
  success: boolean;
  xpGained: number;
  xpTotal: number;
  alreadyCompleted: boolean;
}> {
  return requestJson('/api/progress', {
    method: 'POST',
    body: JSON.stringify({ modulId, topicId }),
  });
}

/**
 * Mengirim hasil pengerjaan kuis ke server (/api/quiz) untuk penilaian & kalkulasi XP.
 */
export async function submitQuizAttempt(payload: QuizAttemptPayload): Promise<{
  success: boolean;
  skor: number;
  totalBenar: number;
  totalSoal: number;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
}> {
  return requestJson('/api/quiz', {
    method: 'POST',
    body: JSON.stringify({
      modulId: payload.modulId,
      kuisId: payload.kuisId,
      jawaban: payload.jawaban.map((j) => ({
        soalId: j.soalId,
        jawabanDipilih: j.jawabanDipilih,
      })),
      durasiDetik: payload.durasiDetik,
    }),
  });
}

/**
 * Menyimpan hasil pengukuran napas manual ke server (/api/pengukuran).
 */
export async function submitPengukuranNapas(payload: PengukuranNapasPayload): Promise<{
  success: boolean;
  docId: string;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
}> {
  return requestJson('/api/pengukuran', {
    method: 'POST',
    body: JSON.stringify({
      kondisi: payload.kondisi,
      jumlahNapasPerMenit: payload.jumlahNapasPerMenit,
      metodeInput: 'manual',
    }),
  });
}

/**
 * Menyimpan hasil proyek akhir STEM Modul 5 (/api/proyek-akhir).
 */
export async function submitProyekAkhir(payload: ProyekAkhirPayload): Promise<{
  success: boolean;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
}> {
  return requestJson('/api/proyek-akhir', {
    method: 'POST',
    body: JSON.stringify({
      komponenTerpasang: payload.komponenTerpasang,
      refleksi: payload.refleksi,
    }),
  });
}

/**
 * Mengambil data peringkat kelas dari /api/leaderboard.
 */
export async function getLeaderboardEntries(kelasId?: string): Promise<{
  entries: LeaderboardEntryItem[];
  activeSiswaId: string;
  kelasId: string;
}> {
  const qs = kelasId ? `?kelasId=${encodeURIComponent(kelasId)}` : '';
  return requestJson(`/api/leaderboard${qs}`);
}
