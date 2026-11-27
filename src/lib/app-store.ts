/**
 * /src/lib/app-store.ts
 * Single Source of Truth (Server-side Repository) — Pulmo Edu
 *
 * Menyatukan seluruh data kelas, siswa, progres materi, kuis, pengukuran napas,
 * proyek akhir STEM, lencana, dan leaderboard dalam satu store terpadu.
 *
 * Menggunakan globalThis agar tetap konsisten lintas API Route & halaman Astro SSR
 * dalam satu proses server, dan siap diganti/diduplikasi ke Firestore (adminDb).
 */
import { QUIZ_DATA } from '@/content/quizData';
import type {
  Badge,
  ModulProgress,
  PengukuranNapas,
  QuizAttempt,
  UserSession,
} from '@/types';

export type ModulId = '1' | '2' | '3' | '4' | '5';

export interface ProyekAkhirRecord {
  komponenTerpasang: string[];
  refleksi: string;
  submittedAt: string;
}

export interface SiswaRecord {
  id: string;
  nama: string;
  kodeAkses: string;
  kelasId: string;
  xpTotal: number;
  streakCount: number;
  lastActiveAt: string | null;
  status: 'aktif' | 'belum-login';
  completedTopics: Record<string, string[]>; // modulId -> list of topicId
  quizAttempts: QuizAttempt[];
  quizBestXpByModul: Record<string, number>; // idempotensi XP kuis per modul
  pengukuranNapas: PengukuranNapas[];
  pengukuranRewardedKondisi: string[]; // idempotensi XP pengukuran per kondisi
  proyekAkhir: ProyekAkhirRecord | null;
  proyekAkhirRewarded: boolean;
  badgeIds: string[];
}

export interface KelasRecord {
  id: string;
  namaKelas: string;
  kodeKelas: string;
  guruId: string;
  guruNama: string;
  siswaIds: string[];
}

export interface SiswaDemo {
  id: string;
  nama: string;
  kodeAkses: string;
}

export interface KelasDemo {
  id: string;
  namaKelas: string;
  kodeKelas: string;
  guruId: string;
  siswaList: SiswaDemo[];
}

export interface LeaderboardItem {
  siswaId: string;
  nama: string;
  kelasId: string;
  xpTotal: number;
  streakCount: number;
  modulSelesai: number;
}

export interface KelasSummary {
  kelas: KelasRecord;
  totalSiswa: number;
  siswaAktif: number;
  rataModulSelesai: string;
  rataXP: number;
  siswaRows: Array<{
    id: string;
    nama: string;
    kodeAkses: string;
    xpTotal: number;
    modulSelesai: number;
    streak: number;
    status: 'aktif' | 'belum-login';
    pengukuranTerakhir: number | null;
  }>;
  modulCompletionCounts: Record<ModulId, number>;
}

export const BADGE_CATALOG: Record<string, Badge> = {
  'ahli-alveolus': {
    id: 'b1',
    kode: 'ahli-alveolus',
    nama: 'Ahli Alveolus',
    deskripsi: 'Menyelesaikan Kuis Modul 1 dengan skor minimal 80.',
    iconUrl: '🫁',
    kriteria: 'Kuis Modul 1 ≥ 80',
  },
  'master-piktogram': {
    id: 'b2',
    kode: 'master-piktogram',
    nama: 'Master Piktogram',
    deskripsi: 'Berhasil mencatat pengukuran laju napas dan membuat piktogram.',
    iconUrl: '⏱️',
    kriteria: 'Pengukuran Napas Modul 3',
  },
  'penjaga-paru-sehat': {
    id: 'b3',
    kode: 'penjaga-paru-sehat',
    nama: 'Penjaga Paru Sehat',
    deskripsi: 'Menyelesaikan evaluasi Modul 4 tentang kesehatan paru-paru.',
    iconUrl: '🌿',
    kriteria: 'Selesai Modul 4',
  },
  'ilmuwan-paru-muda': {
    id: 'b4',
    kode: 'ilmuwan-paru-muda',
    nama: 'Ilmuwan Paru Muda',
    deskripsi: 'Berhasil merakit model paru-paru virtual dan menulis refleksi STEM.',
    iconUrl: '🔬',
    kriteria: 'Proyek Akhir Modul 5',
  },
};

export const DEFAULT_KELAS_ID = 'kls-5a-merdeka';
export const DEFAULT_SISWA_ID = 'siswa-01';
export const DEFAULT_GURU_ID = 'guru-demo';

export const XP_RULES = {
  MATERI_SELESAI: 10,
  KUIS_PER_BENAR: 20,
  KUIS_BONUS_SEMPURNA: 20,
  PENGUKURAN_NAPAS: 30,
  PROYEK_AKHIR: 150,
} as const;

interface AppStoreState {
  kelasMap: Map<string, KelasRecord>;
  siswaMap: Map<string, SiswaRecord>;
}

function genCode(length: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function createInitialState(): AppStoreState {
  const now = Date.now();
  const kelasMap = new Map<string, KelasRecord>([
    [
      DEFAULT_KELAS_ID,
      {
        id: DEFAULT_KELAS_ID,
        namaKelas: 'Kelas 5A — SD Merdeka',
        kodeKelas: 'KLS123',
        guruId: DEFAULT_GURU_ID,
        guruNama: 'Ibu Sari',
        siswaIds: ['siswa-01', 'siswa-02', 'siswa-03', 'siswa-04', 'siswa-05'],
      },
    ],
  ]);

  const siswaList: SiswaRecord[] = [
    {
      id: 'siswa-01',
      nama: 'Adit Pratama',
      kodeAkses: 'A1B2',
      kelasId: DEFAULT_KELAS_ID,
      xpTotal: 250,
      streakCount: 4,
      lastActiveAt: new Date(now - 1000 * 60 * 30).toISOString(),
      status: 'aktif',
      completedTopics: {
        '1': ['organ-pernapasan'],
      },
      quizAttempts: [
        {
          id: 'qa-seed-1',
          createdAt: new Date(now - 1000 * 60 * 60 * 5).toISOString(),
          siswaId: 'siswa-01',
          modulId: '1',
          kuisId: 'kuis-1',
          jawaban: [],
          skor: 100,
          durasiDetik: 45,
        },
      ],
      quizBestXpByModul: { '1': 120 },
      pengukuranNapas: [
        {
          id: 'r1',
          createdAt: new Date(now - 1000 * 60 * 30).toISOString(),
          siswaId: 'siswa-01',
          kelasId: DEFAULT_KELAS_ID,
          kondisi: 'istirahat',
          jumlahNapasPerMenit: 16,
          metodeInput: 'manual',
        },
        {
          id: 'r2',
          createdAt: new Date(now - 1000 * 60 * 60 * 24).toISOString(),
          siswaId: 'siswa-01',
          kelasId: DEFAULT_KELAS_ID,
          kondisi: 'setelah-aktivitas',
          jumlahNapasPerMenit: 24,
          metodeInput: 'manual',
        },
      ],
      pengukuranRewardedKondisi: ['istirahat', 'setelah-aktivitas'],
      proyekAkhir: null,
      proyekAkhirRewarded: false,
      badgeIds: ['ahli-alveolus', 'master-piktogram'],
    },
    {
      id: 'siswa-02',
      nama: 'Budi Santoso',
      kodeAkses: 'C3D4',
      kelasId: DEFAULT_KELAS_ID,
      xpTotal: 120,
      streakCount: 2,
      lastActiveAt: new Date(now - 1000 * 60 * 60 * 3).toISOString(),
      status: 'aktif',
      completedTopics: {},
      quizAttempts: [],
      quizBestXpByModul: {},
      pengukuranNapas: [],
      pengukuranRewardedKondisi: [],
      proyekAkhir: null,
      proyekAkhirRewarded: false,
      badgeIds: [],
    },
    {
      id: 'siswa-03',
      nama: 'Citra Lestari',
      kodeAkses: 'E5F6',
      kelasId: DEFAULT_KELAS_ID,
      xpTotal: 420,
      streakCount: 7,
      lastActiveAt: new Date(now - 1000 * 60 * 45).toISOString(),
      status: 'aktif',
      completedTopics: {
        '1': ['organ-pernapasan'],
        '2': ['proses-inspirasi-ekspirasi'],
        '3': ['napas-dan-aktivitas'],
      },
      quizAttempts: [
        { id: 'qa-c1', createdAt: new Date(now - 1000 * 60 * 60 * 72).toISOString(), siswaId: 'siswa-03', modulId: '1', kuisId: 'kuis-1', jawaban: [], skor: 100, durasiDetik: 40 },
        { id: 'qa-c2', createdAt: new Date(now - 1000 * 60 * 60 * 48).toISOString(), siswaId: 'siswa-03', modulId: '2', kuisId: 'kuis-2', jawaban: [], skor: 80, durasiDetik: 55 },
        { id: 'qa-c3', createdAt: new Date(now - 1000 * 60 * 60 * 24).toISOString(), siswaId: 'siswa-03', modulId: '3', kuisId: 'kuis-3', jawaban: [], skor: 100, durasiDetik: 50 },
      ],
      quizBestXpByModul: { '1': 120, '2': 80, '3': 120 },
      pengukuranNapas: [
        {
          id: 'rc1',
          createdAt: new Date(now - 1000 * 60 * 60 * 12).toISOString(),
          siswaId: 'siswa-03',
          kelasId: DEFAULT_KELAS_ID,
          kondisi: 'istirahat',
          jumlahNapasPerMenit: 14,
          metodeInput: 'manual',
        },
      ],
      pengukuranRewardedKondisi: ['istirahat'],
      proyekAkhir: null,
      proyekAkhirRewarded: false,
      badgeIds: ['ahli-alveolus', 'master-piktogram'],
    },
    {
      id: 'siswa-04',
      nama: 'Doni Wijaya',
      kodeAkses: 'G7H8',
      kelasId: DEFAULT_KELAS_ID,
      xpTotal: 90,
      streakCount: 0,
      lastActiveAt: null,
      status: 'belum-login',
      completedTopics: {},
      quizAttempts: [],
      quizBestXpByModul: {},
      pengukuranNapas: [],
      pengukuranRewardedKondisi: [],
      proyekAkhir: null,
      proyekAkhirRewarded: false,
      badgeIds: [],
    },
    {
      id: 'siswa-05',
      nama: 'Eka Putri',
      kodeAkses: 'J9K1',
      kelasId: DEFAULT_KELAS_ID,
      xpTotal: 520,
      streakCount: 9,
      lastActiveAt: new Date(now - 1000 * 60 * 15).toISOString(),
      status: 'aktif',
      completedTopics: {
        '1': ['organ-pernapasan'],
        '2': ['proses-inspirasi-ekspirasi'],
        '3': ['napas-dan-aktivitas'],
        '4': ['kesehatan-pernapasan'],
      },
      quizAttempts: [
        { id: 'qa-e1', createdAt: new Date(now - 1000 * 60 * 60 * 96).toISOString(), siswaId: 'siswa-05', modulId: '1', kuisId: 'kuis-1', jawaban: [], skor: 100, durasiDetik: 35 },
        { id: 'qa-e2', createdAt: new Date(now - 1000 * 60 * 60 * 72).toISOString(), siswaId: 'siswa-05', modulId: '2', kuisId: 'kuis-2', jawaban: [], skor: 100, durasiDetik: 38 },
        { id: 'qa-e3', createdAt: new Date(now - 1000 * 60 * 60 * 48).toISOString(), siswaId: 'siswa-05', modulId: '3', kuisId: 'kuis-3', jawaban: [], skor: 80, durasiDetik: 42 },
        { id: 'qa-e4', createdAt: new Date(now - 1000 * 60 * 60 * 10).toISOString(), siswaId: 'siswa-05', modulId: '4', kuisId: 'kuis-4', jawaban: [], skor: 100, durasiDetik: 40 },
      ],
      quizBestXpByModul: { '1': 120, '2': 120, '3': 80, '4': 120 },
      pengukuranNapas: [
        {
          id: 're1',
          createdAt: new Date(now - 1000 * 60 * 60 * 8).toISOString(),
          siswaId: 'siswa-05',
          kelasId: DEFAULT_KELAS_ID,
          kondisi: 'istirahat',
          jumlahNapasPerMenit: 15,
          metodeInput: 'manual',
        },
      ],
      pengukuranRewardedKondisi: ['istirahat'],
      proyekAkhir: null,
      proyekAkhirRewarded: false,
      badgeIds: ['ahli-alveolus', 'master-piktogram', 'penjaga-paru-sehat'],
    },
  ];

  const siswaMap = new Map<string, SiswaRecord>(siswaList.map((s) => [s.id, s]));
  return { kelasMap, siswaMap };
}

const globalForStore = globalThis as unknown as { __pulmoEduAppStore?: AppStoreState };

function getStore(): AppStoreState {
  if (!globalForStore.__pulmoEduAppStore) {
    globalForStore.__pulmoEduAppStore = createInitialState();
  }
  return globalForStore.__pulmoEduAppStore;
}

/** Hanya untuk unit test — me-reset store ke kondisi seed awal. */
export function resetAppStoreForTests(): void {
  globalForStore.__pulmoEduAppStore = createInitialState();
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPER KALKULASI PROGRES & BADGES
// ─────────────────────────────────────────────────────────────────────────────

const ALL_MODUL_IDS: ModulId[] = ['1', '2', '3', '4', '5'];

export function computeModulProgress(siswa: SiswaRecord): ModulProgress[] {
  return ALL_MODUL_IDS.map((modulId) => {
    const attemptsForModul = siswa.quizAttempts.filter((a) => a.modulId === modulId);
    const topicsCompleted = siswa.completedTopics[modulId] || [];
    const hasQuiz = attemptsForModul.length > 0;
    const isModul5Done = modulId === '5' && Boolean(siswa.proyekAkhir);
    const bestScore = hasQuiz
      ? Math.max(...attemptsForModul.map((a) => a.skor))
      : undefined;

    let status: 'belum' | 'berlangsung' | 'selesai' = 'belum';
    if (hasQuiz || isModul5Done) {
      status = 'selesai';
    } else if (topicsCompleted.length > 0) {
      status = 'berlangsung';
    } else if (modulId === '1') {
      status = 'berlangsung';
    }

    return {
      id: `${siswa.id}-m${modulId}`,
      siswaId: siswa.id,
      modulId,
      status,
      skorRataRata: bestScore,
    };
  });
}

export function countModulSelesai(siswa: SiswaRecord): number {
  return computeModulProgress(siswa).filter((p) => p.status === 'selesai').length;
}

export function countMateriDibaca(siswa: SiswaRecord): number {
  return Object.values(siswa.completedTopics).reduce((sum, list) => sum + list.length, 0);
}

export function getBadgesForSiswa(siswa: SiswaRecord): Badge[] {
  return siswa.badgeIds
    .map((kode) => BADGE_CATALOG[kode])
    .filter((b): b is Badge => Boolean(b));
}

function unlockBadge(siswa: SiswaRecord, kode: string): string | undefined {
  if (!BADGE_CATALOG[kode]) return undefined;
  if (!siswa.badgeIds.includes(kode)) {
    siswa.badgeIds.push(kode);
    return kode;
  }
  return undefined;
}

function touchActivity(siswa: SiswaRecord): void {
  siswa.lastActiveAt = new Date().toISOString();
  siswa.status = 'aktif';
  if (siswa.streakCount === 0) {
    siswa.streakCount = 1;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// QUERIES (KELAS, SISWA, LEADERBOARD, GURU SUMMARY)
// ─────────────────────────────────────────────────────────────────────────────

export function getSiswaById(siswaId: string): SiswaRecord | null {
  return getStore().siswaMap.get(siswaId) ?? null;
}

export function resolveActiveSiswa(session: UserSession | null | undefined): SiswaRecord {
  const store = getStore();
  if (session?.role === 'siswa') {
    const found = store.siswaMap.get(session.uid);
    if (found) return found;
  }
  return store.siswaMap.get(DEFAULT_SISWA_ID) || [...store.siswaMap.values()][0]!;
}

export function getKelasById(kelasId: string): KelasRecord | null {
  return getStore().kelasMap.get(kelasId) ?? null;
}

export function getKelasByKode(kodeKelas: string): KelasDemo | undefined {
  const store = getStore();
  const kelas = [...store.kelasMap.values()].find(
    (k) => k.kodeKelas === kodeKelas.toUpperCase().trim()
  );
  if (!kelas) return undefined;
  return toKelasDemo(kelas);
}

function toKelasDemo(kelas: KelasRecord): KelasDemo {
  const store = getStore();
  const siswaList: SiswaDemo[] = kelas.siswaIds
    .map((id) => store.siswaMap.get(id))
    .filter((s): s is SiswaRecord => Boolean(s))
    .map((s) => ({ id: s.id, nama: s.nama, kodeAkses: s.kodeAkses }));

  return {
    id: kelas.id,
    namaKelas: kelas.namaKelas,
    kodeKelas: kelas.kodeKelas,
    guruId: kelas.guruId,
    siswaList,
  };
}

export function getAllKelas(guruId: string): KelasDemo[] {
  const store = getStore();
  return [...store.kelasMap.values()]
    .filter((k) => k.guruId === guruId)
    .map(toKelasDemo);
}

export function createKelas(guruId: string, namaKelas: string): KelasDemo {
  const store = getStore();
  let kodeKelas: string;
  do {
    kodeKelas = genCode(6);
  } while (getKelasByKode(kodeKelas));

  const kelas: KelasRecord = {
    id: `kls-${Date.now()}`,
    namaKelas: namaKelas.trim(),
    kodeKelas,
    guruId,
    guruNama: 'Ibu Sari',
    siswaIds: [],
  };
  store.kelasMap.set(kelas.id, kelas);
  return toKelasDemo(kelas);
}

export function deleteKelas(kelasId: string, guruId: string): boolean {
  const store = getStore();
  const kelas = store.kelasMap.get(kelasId);
  if (!kelas || kelas.guruId !== guruId) return false;
  for (const siswaId of kelas.siswaIds) {
    store.siswaMap.delete(siswaId);
  }
  store.kelasMap.delete(kelasId);
  return true;
}

export function addSiswa(kelasId: string, nama: string): SiswaDemo | null {
  const store = getStore();
  const kelas = store.kelasMap.get(kelasId);
  if (!kelas) return null;

  const usedCodes = new Set(
    kelas.siswaIds
      .map((id) => store.siswaMap.get(id)?.kodeAkses)
      .filter((c): c is string => Boolean(c))
  );
  let kodeAkses: string;
  do {
    kodeAkses = genCode(4);
  } while (usedCodes.has(kodeAkses));

  const id = `siswa-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const siswa: SiswaRecord = {
    id,
    nama: nama.trim(),
    kodeAkses,
    kelasId,
    xpTotal: 0,
    streakCount: 0,
    lastActiveAt: null,
    status: 'belum-login',
    completedTopics: {},
    quizAttempts: [],
    quizBestXpByModul: {},
    pengukuranNapas: [],
    pengukuranRewardedKondisi: [],
    proyekAkhir: null,
    proyekAkhirRewarded: false,
    badgeIds: [],
  };
  store.siswaMap.set(id, siswa);
  kelas.siswaIds.push(id);
  return { id: siswa.id, nama: siswa.nama, kodeAkses: siswa.kodeAkses };
}

export function deleteSiswa(kelasId: string, siswaId: string): boolean {
  const store = getStore();
  const kelas = store.kelasMap.get(kelasId);
  if (!kelas) return false;
  const before = kelas.siswaIds.length;
  kelas.siswaIds = kelas.siswaIds.filter((id) => id !== siswaId);
  store.siswaMap.delete(siswaId);
  return kelas.siswaIds.length < before;
}

export function findSiswaByKodeAkses(
  kodeKelas: string,
  kodeAkses: string
): { siswa: SiswaRecord; kelas: KelasRecord } | null {
  const store = getStore();
  const kelas = [...store.kelasMap.values()].find(
    (k) => k.kodeKelas === kodeKelas.toUpperCase().trim()
  );
  if (!kelas) return null;

  const targetCode = kodeAkses.toUpperCase().trim();
  for (const siswaId of kelas.siswaIds) {
    const siswa = store.siswaMap.get(siswaId);
    if (siswa && siswa.kodeAkses === targetCode) {
      touchActivity(siswa);
      return { siswa, kelas };
    }
  }
  return null;
}

export function getLeaderboard(kelasId?: string): LeaderboardItem[] {
  const store = getStore();
  const targetKelasId = kelasId || DEFAULT_KELAS_ID;
  const kelas = store.kelasMap.get(targetKelasId) || [...store.kelasMap.values()][0];
  if (!kelas) return [];

  return kelas.siswaIds
    .map((id) => store.siswaMap.get(id))
    .filter((s): s is SiswaRecord => Boolean(s))
    .map((s) => ({
      siswaId: s.id,
      nama: s.nama,
      kelasId: s.kelasId,
      xpTotal: s.xpTotal,
      streakCount: s.streakCount,
      modulSelesai: countModulSelesai(s),
    }))
    .sort((a, b) => b.xpTotal - a.xpTotal || b.modulSelesai - a.modulSelesai);
}

export function getKelasSummary(kelasId?: string): KelasSummary {
  const store = getStore();
  const kelas =
    (kelasId ? store.kelasMap.get(kelasId) : undefined) ||
    store.kelasMap.get(DEFAULT_KELAS_ID) ||
    [...store.kelasMap.values()][0]!;

  const siswaList = kelas.siswaIds
    .map((id) => store.siswaMap.get(id))
    .filter((s): s is SiswaRecord => Boolean(s));

  const modulCompletionCounts: Record<ModulId, number> = {
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
  };

  const siswaRows = siswaList.map((s) => {
    const progress = computeModulProgress(s);
    for (const p of progress) {
      if (p.status === 'selesai') {
        modulCompletionCounts[p.modulId] += 1;
      }
    }
    const modulSelesai = progress.filter((p) => p.status === 'selesai').length;
    const latestMeasurement = s.pengukuranNapas[0]?.jumlahNapasPerMenit ?? null;

    return {
      id: s.id,
      nama: s.nama,
      kodeAkses: s.kodeAkses,
      xpTotal: s.xpTotal,
      modulSelesai,
      streak: s.streakCount,
      status: s.status,
      pengukuranTerakhir: latestMeasurement,
    };
  });

  const totalSiswa = siswaRows.length;
  const siswaAktif = siswaRows.filter((r) => r.status === 'aktif').length;
  const rataModulSelesai =
    totalSiswa > 0
      ? (siswaRows.reduce((sum, r) => sum + r.modulSelesai, 0) / totalSiswa).toFixed(1)
      : '0.0';
  const rataXP =
    totalSiswa > 0
      ? Math.round(siswaRows.reduce((sum, r) => sum + r.xpTotal, 0) / totalSiswa)
      : 0;

  return {
    kelas,
    totalSiswa,
    siswaAktif,
    rataModulSelesai,
    rataXP,
    siswaRows,
    modulCompletionCounts,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// MUTATIONS DENGAN PROTEKSI IDEMPOTENSI XP
// ─────────────────────────────────────────────────────────────────────────────

export function recordMateriSelesai(
  siswaId: string,
  modulId: string,
  topicId: string
): { success: boolean; xpGained: number; xpTotal: number; alreadyCompleted: boolean } {
  const siswa = getSiswaById(siswaId);
  if (!siswa) {
    return { success: false, xpGained: 0, xpTotal: 0, alreadyCompleted: false };
  }

  touchActivity(siswa);
  const list = siswa.completedTopics[modulId] || [];
  if (list.includes(topicId)) {
    return {
      success: true,
      xpGained: 0,
      xpTotal: siswa.xpTotal,
      alreadyCompleted: true,
    };
  }

  siswa.completedTopics[modulId] = [...list, topicId];
  siswa.xpTotal += XP_RULES.MATERI_SELESAI;

  return {
    success: true,
    xpGained: XP_RULES.MATERI_SELESAI,
    xpTotal: siswa.xpTotal,
    alreadyCompleted: false,
  };
}

export function recordQuizAttempt(
  siswaId: string,
  modulId: string,
  kuisId: string,
  jawaban: Array<{ soalId: string; jawabanDipilih: string }>,
  durasiDetik: number
): {
  success: boolean;
  skor: number;
  totalBenar: number;
  totalSoal: number;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
} {
  const siswa = getSiswaById(siswaId);
  const kuis = QUIZ_DATA[modulId];
  if (!siswa || !kuis) {
    return {
      success: false,
      skor: 0,
      totalBenar: 0,
      totalSoal: 0,
      xpGained: 0,
      xpTotal: siswa?.xpTotal ?? 0,
    };
  }

  touchActivity(siswa);

  // Verifikasi jawaban langsung di server terhadap QUIZ_DATA
  const answerMap = new Map(jawaban.map((j) => [j.soalId, j.jawabanDipilih]));
  const gradedAnswers = kuis.soalList.map((soal) => {
    const chosen = answerMap.get(soal.id) ?? '';
    return {
      soalId: soal.id,
      jawabanDipilih: chosen,
      benar: chosen === soal.kunciJawaban,
    };
  });

  const totalSoal = kuis.soalList.length;
  const totalBenar = gradedAnswers.filter((a) => a.benar).length;
  const skor = totalSoal > 0 ? Math.round((totalBenar / totalSoal) * 100) : 0;

  const attempt: QuizAttempt = {
    id: `qa-${Date.now()}`,
    createdAt: new Date().toISOString(),
    siswaId: siswa.id,
    modulId,
    kuisId,
    jawaban: gradedAnswers,
    skor,
    durasiDetik: Math.max(1, Math.round(durasiDetik || 1)),
  };
  siswa.quizAttempts.unshift(attempt);

  // Proteksi XP dobel: hanya berikan selisih peningkatan XP terbaik untuk modul ini
  const earnedPotentialXp =
    totalBenar * XP_RULES.KUIS_PER_BENAR + (skor === 100 ? XP_RULES.KUIS_BONUS_SEMPURNA : 0);
  const previousBestXp = siswa.quizBestXpByModul[modulId] ?? 0;
  const xpGained = Math.max(0, earnedPotentialXp - previousBestXp);
  if (xpGained > 0) {
    siswa.quizBestXpByModul[modulId] = earnedPotentialXp;
    siswa.xpTotal += xpGained;
  }

  let badgeUnlocked: string | undefined;
  if (modulId === '1' && skor >= 80) {
    badgeUnlocked = unlockBadge(siswa, 'ahli-alveolus');
  } else if (modulId === '4' && skor >= 60) {
    badgeUnlocked = unlockBadge(siswa, 'penjaga-paru-sehat');
  }

  return {
    success: true,
    skor,
    totalBenar,
    totalSoal,
    xpGained,
    xpTotal: siswa.xpTotal,
    badgeUnlocked,
  };
}

export function recordPengukuranNapas(
  siswaId: string,
  kondisi: 'istirahat' | 'setelah-aktivitas' | 'tarik-napas-dalam',
  jumlahNapasPerMenit: number
): {
  success: boolean;
  docId: string;
  entry: PengukuranNapas | null;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
} {
  const siswa = getSiswaById(siswaId);
  if (!siswa) {
    return { success: false, docId: '', entry: null, xpGained: 0, xpTotal: 0 };
  }

  touchActivity(siswa);

  const entry: PengukuranNapas = {
    id: `ukur-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    createdAt: new Date().toISOString(),
    siswaId: siswa.id,
    kelasId: siswa.kelasId,
    kondisi,
    jumlahNapasPerMenit,
    metodeInput: 'manual',
  };

  siswa.pengukuranNapas.unshift(entry);

  // Proteksi XP dobel: +30 XP diberikan maksimal 1x per jenis kondisi napas
  let xpGained = 0;
  if (!siswa.pengukuranRewardedKondisi.includes(kondisi)) {
    siswa.pengukuranRewardedKondisi.push(kondisi);
    xpGained = XP_RULES.PENGUKURAN_NAPAS;
    siswa.xpTotal += xpGained;
  }

  const badgeUnlocked = unlockBadge(siswa, 'master-piktogram');

  return {
    success: true,
    docId: entry.id,
    entry,
    xpGained,
    xpTotal: siswa.xpTotal,
    badgeUnlocked,
  };
}

export function recordProyekAkhir(
  siswaId: string,
  komponenTerpasang: string[],
  refleksi: string
): {
  success: boolean;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
} {
  const siswa = getSiswaById(siswaId);
  if (!siswa) {
    return { success: false, xpGained: 0, xpTotal: 0 };
  }

  touchActivity(siswa);
  siswa.proyekAkhir = {
    komponenTerpasang,
    refleksi: refleksi.trim(),
    submittedAt: new Date().toISOString(),
  };

  let xpGained = 0;
  if (!siswa.proyekAkhirRewarded) {
    siswa.proyekAkhirRewarded = true;
    xpGained = XP_RULES.PROYEK_AKHIR;
    siswa.xpTotal += xpGained;
  }

  const badgeUnlocked = unlockBadge(siswa, 'ilmuwan-paru-muda');

  return {
    success: true,
    xpGained,
    xpTotal: siswa.xpTotal,
    badgeUnlocked,
  };
}
