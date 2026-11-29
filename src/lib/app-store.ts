/**
 * /src/lib/app-store.ts
 * Single Source of Truth (Server-side Repository) — Pulmo Edu
 *
 * Menyatukan seluruh data kelas, siswa, progres materi, kuis, pengukuran napas,
 * proyek akhir STEM, lencana, dan leaderboard dalam satu store terpadu.
 *
 * Persistensi:
 * - Otomatis menyimpan & membaca dari Firestore melalui Firebase Admin SDK (adminDb)
 *   menggunakan koleksi berprefix `pulmoedu_` (`pulmoedu_kelas`, `pulmoedu_siswa`,
 *   `pulmoedu_pengukuran`) setiap kali `isAdminReady === true`.
 * - Otomatis fallback ke store in-memory (globalThis) saat Admin SDK belum siap,
 *   sehingga seluruh fitur tetap berjalan tanpa Firestore.
 */
import { QUIZ_DATA } from '@/content/quizData';
import { adminDb, isAdminReady } from '@/lib/firebase-admin';
import type {
  Badge,
  ModulProgress,
  PengukuranNapas,
  QuizAttempt,
  UserSession,
} from '@/types';

export type ModulId = '1' | '2' | '3' | '4' | '5';

export const FIRESTORE_COLLECTIONS = {
  KELAS: 'pulmoedu_kelas',
  SISWA: 'pulmoedu_siswa',
  PENGUKURAN: 'pulmoedu_pengukuran',
} as const;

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

/**
 * Subset struktural dari Firebase Admin Firestore yang dipakai app-store.
 * Memungkinkan injeksi mock Firestore pada unit test tanpa mengubah kode produksi.
 */
export interface FirestoreDocSnapshotLike {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}

export interface FirestoreQueryDocSnapshotLike {
  id: string;
  data(): Record<string, unknown>;
  ref: { delete(): Promise<unknown> };
}

export interface FirestoreQuerySnapshotLike {
  empty: boolean;
  docs: FirestoreQueryDocSnapshotLike[];
}

export interface FirestoreQueryLike {
  where(fieldPath: string, opStr: '==', value: unknown): FirestoreQueryLike;
  limit(limit: number): FirestoreQueryLike;
  get(): Promise<FirestoreQuerySnapshotLike>;
}

export interface FirestoreDocRefLike {
  id: string;
  get(): Promise<FirestoreDocSnapshotLike>;
  set(data: Record<string, unknown>): Promise<unknown>;
  delete(): Promise<unknown>;
}

export interface FirestoreCollectionRefLike extends FirestoreQueryLike {
  doc(documentPath: string): FirestoreDocRefLike;
}

export interface FirestoreLike {
  collection(collectionPath: string): FirestoreCollectionRefLike;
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
export const DEFAULT_GURU_ACCOUNT = {
  id: DEFAULT_GURU_ID,
  nama: 'Ibu Sari',
  defaultKelasId: DEFAULT_KELAS_ID,
} as const;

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

interface FirestoreRuntimeOverride {
  enabled: boolean;
  db: FirestoreLike | null;
}

const globalForStore = globalThis as unknown as {
  __pulmoEduAppStore?: AppStoreState;
  __pulmoEduFirestoreSeeded?: boolean;
  __pulmoEduFirestoreSeedPromise?: Promise<void> | null;
  __pulmoEduFirestoreOverride?: FirestoreRuntimeOverride | null;
};

function genCode(length: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function isValidDocId(id: string): boolean {
  const trimmed = id.trim();
  return Boolean(trimmed) && !trimmed.includes('/') && trimmed !== '.' && trimmed !== '..';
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

function getMemoryStore(): AppStoreState {
  if (!globalForStore.__pulmoEduAppStore) {
    globalForStore.__pulmoEduAppStore = createInitialState();
  }
  return globalForStore.__pulmoEduAppStore;
}

function getActiveFirestore(): FirestoreLike | null {
  if (globalForStore.__pulmoEduFirestoreOverride) {
    return globalForStore.__pulmoEduFirestoreOverride.enabled
      ? globalForStore.__pulmoEduFirestoreOverride.db
      : null;
  }
  if (isAdminReady && adminDb) {
    return adminDb as unknown as FirestoreLike;
  }
  return null;
}

export function isUsingFirestorePersistence(): boolean {
  return getActiveFirestore() !== null;
}

/**
 * Khusus untuk unit test — menyuntikkan mock Firestore atau memaksa mode in-memory.
 * Passing `undefined` menghapus override dan kembali ke kondisi `firebase-admin.ts`.
 */
export function setFirestoreAdminForTests(db: FirestoreLike | null | undefined): void {
  globalForStore.__pulmoEduFirestoreSeeded = false;
  globalForStore.__pulmoEduFirestoreSeedPromise = null;
  if (db === undefined) {
    globalForStore.__pulmoEduFirestoreOverride = null;
  } else {
    globalForStore.__pulmoEduFirestoreOverride = {
      enabled: db !== null,
      db,
    };
  }
}

/** Khusus untuk unit test — me-reset store in-memory & state seeding Firestore. */
export function resetAppStoreForTests(): void {
  globalForStore.__pulmoEduAppStore = createInitialState();
  globalForStore.__pulmoEduFirestoreSeeded = false;
  globalForStore.__pulmoEduFirestoreSeedPromise = null;
}

// ─────────────────────────────────────────────────────────────────────────────
// SERIALISASI & DESERIALISASI FIRESTORE (KOLEKSI BERPREFIX pulmoedu_)
// ─────────────────────────────────────────────────────────────────────────────

function serializeKelasForFirestore(kelas: KelasRecord): Record<string, unknown> {
  return {
    id: kelas.id,
    namaKelas: kelas.namaKelas,
    kodeKelas: kelas.kodeKelas,
    guruId: kelas.guruId,
    guruNama: kelas.guruNama,
    siswaIds: [...kelas.siswaIds],
    updatedAt: new Date().toISOString(),
  };
}

function deserializeKelasFromFirestore(id: string, data: Record<string, unknown>): KelasRecord {
  return {
    id: typeof data.id === 'string' && data.id ? data.id : id,
    namaKelas: typeof data.namaKelas === 'string' ? data.namaKelas : 'Kelas',
    kodeKelas: typeof data.kodeKelas === 'string' ? data.kodeKelas : '',
    guruId: typeof data.guruId === 'string' ? data.guruId : DEFAULT_GURU_ID,
    guruNama: typeof data.guruNama === 'string' ? data.guruNama : 'Ibu Sari',
    siswaIds: Array.isArray(data.siswaIds)
      ? data.siswaIds.filter((v): v is string => typeof v === 'string')
      : [],
  };
}

function serializeSiswaForFirestore(siswa: SiswaRecord): Record<string, unknown> {
  return {
    id: siswa.id,
    nama: siswa.nama,
    kodeAkses: siswa.kodeAkses,
    kelasId: siswa.kelasId,
    xpTotal: siswa.xpTotal,
    streakCount: siswa.streakCount,
    lastActiveAt: siswa.lastActiveAt ?? null,
    status: siswa.status,
    completedTopics: siswa.completedTopics,
    quizAttempts: siswa.quizAttempts,
    quizBestXpByModul: siswa.quizBestXpByModul,
    pengukuranRewardedKondisi: [...siswa.pengukuranRewardedKondisi],
    proyekAkhir: siswa.proyekAkhir
      ? {
          komponenTerpasang: [...siswa.proyekAkhir.komponenTerpasang],
          refleksi: siswa.proyekAkhir.refleksi,
          submittedAt: siswa.proyekAkhir.submittedAt,
        }
      : null,
    proyekAkhirRewarded: Boolean(siswa.proyekAkhirRewarded),
    badgeIds: [...siswa.badgeIds],
    updatedAt: new Date().toISOString(),
  };
}

function deserializeSiswaFromFirestore(
  id: string,
  data: Record<string, unknown>,
  pengukuranNapas: PengukuranNapas[] = []
): SiswaRecord {
  const completedTopics: Record<string, string[]> = {};
  if (data.completedTopics && typeof data.completedTopics === 'object') {
    for (const [key, val] of Object.entries(data.completedTopics as Record<string, unknown>)) {
      if (Array.isArray(val)) {
        completedTopics[key] = val.filter((t): t is string => typeof t === 'string');
      }
    }
  }

  const quizBestXpByModul: Record<string, number> = {};
  if (data.quizBestXpByModul && typeof data.quizBestXpByModul === 'object') {
    for (const [key, val] of Object.entries(data.quizBestXpByModul as Record<string, unknown>)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        quizBestXpByModul[key] = val;
      }
    }
  }

  const rawProyek = data.proyekAkhir as Record<string, unknown> | null | undefined;
  const proyekAkhir: ProyekAkhirRecord | null =
    rawProyek && typeof rawProyek === 'object'
      ? {
          komponenTerpasang: Array.isArray(rawProyek.komponenTerpasang)
            ? rawProyek.komponenTerpasang.filter((k): k is string => typeof k === 'string')
            : [],
          refleksi: typeof rawProyek.refleksi === 'string' ? rawProyek.refleksi : '',
          submittedAt:
            typeof rawProyek.submittedAt === 'string'
              ? rawProyek.submittedAt
              : new Date().toISOString(),
        }
      : null;

  return {
    id: typeof data.id === 'string' && data.id ? data.id : id,
    nama: typeof data.nama === 'string' ? data.nama : 'Siswa',
    kodeAkses: typeof data.kodeAkses === 'string' ? data.kodeAkses : '',
    kelasId: typeof data.kelasId === 'string' ? data.kelasId : DEFAULT_KELAS_ID,
    xpTotal: typeof data.xpTotal === 'number' && Number.isFinite(data.xpTotal) ? data.xpTotal : 0,
    streakCount:
      typeof data.streakCount === 'number' && Number.isFinite(data.streakCount)
        ? data.streakCount
        : 0,
    lastActiveAt: typeof data.lastActiveAt === 'string' ? data.lastActiveAt : null,
    status: data.status === 'aktif' ? 'aktif' : 'belum-login',
    completedTopics,
    quizAttempts: Array.isArray(data.quizAttempts) ? (data.quizAttempts as QuizAttempt[]) : [],
    quizBestXpByModul,
    pengukuranNapas,
    pengukuranRewardedKondisi: Array.isArray(data.pengukuranRewardedKondisi)
      ? data.pengukuranRewardedKondisi.filter((k): k is string => typeof k === 'string')
      : [],
    proyekAkhir,
    proyekAkhirRewarded: Boolean(data.proyekAkhirRewarded),
    badgeIds: Array.isArray(data.badgeIds)
      ? data.badgeIds.filter((b): b is string => typeof b === 'string')
      : [],
  };
}

function serializePengukuranForFirestore(entry: PengukuranNapas): Record<string, unknown> {
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    siswaId: entry.siswaId,
    kelasId: entry.kelasId,
    kondisi: entry.kondisi,
    jumlahNapasPerMenit: entry.jumlahNapasPerMenit,
    metodeInput: entry.metodeInput,
  };
}

function deserializePengukuranFromFirestore(
  id: string,
  data: Record<string, unknown>
): PengukuranNapas {
  const kondisiRaw = data.kondisi;
  const kondisi: PengukuranNapas['kondisi'] =
    kondisiRaw === 'setelah-aktivitas' || kondisiRaw === 'tarik-napas-dalam'
      ? kondisiRaw
      : 'istirahat';

  return {
    id: typeof data.id === 'string' && data.id ? data.id : id,
    createdAt:
      typeof data.createdAt === 'string' ? data.createdAt : new Date(0).toISOString(),
    siswaId: typeof data.siswaId === 'string' ? data.siswaId : '',
    kelasId: typeof data.kelasId === 'string' ? data.kelasId : DEFAULT_KELAS_ID,
    kondisi,
    jumlahNapasPerMenit:
      typeof data.jumlahNapasPerMenit === 'number' && Number.isFinite(data.jumlahNapasPerMenit)
        ? data.jumlahNapasPerMenit
        : 0,
    metodeInput: 'manual',
  };
}

function sortPengukuranNewestFirst(entries: PengukuranNapas[]): PengukuranNapas[] {
  return [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function ensureFirestoreSeeded(db: FirestoreLike): Promise<void> {
  if (globalForStore.__pulmoEduFirestoreSeeded) return;
  if (globalForStore.__pulmoEduFirestoreSeedPromise) {
    return globalForStore.__pulmoEduFirestoreSeedPromise;
  }

  const run = (async () => {
    const [kelasSnap, siswaSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.KELAS).limit(1).get(),
      db.collection(FIRESTORE_COLLECTIONS.SISWA).limit(1).get(),
    ]);

    if (kelasSnap.empty && siswaSnap.empty) {
      const seed = createInitialState();
      const writes: Promise<unknown>[] = [];

      for (const kelas of seed.kelasMap.values()) {
        writes.push(
          db
            .collection(FIRESTORE_COLLECTIONS.KELAS)
            .doc(kelas.id)
            .set(serializeKelasForFirestore(kelas))
        );
      }

      for (const siswa of seed.siswaMap.values()) {
        writes.push(
          db
            .collection(FIRESTORE_COLLECTIONS.SISWA)
            .doc(siswa.id)
            .set(serializeSiswaForFirestore(siswa))
        );
        for (const entry of siswa.pengukuranNapas) {
          writes.push(
            db
              .collection(FIRESTORE_COLLECTIONS.PENGUKURAN)
              .doc(entry.id)
              .set(serializePengukuranForFirestore(entry))
          );
        }
      }

      await Promise.all(writes);
    }

    globalForStore.__pulmoEduFirestoreSeeded = true;
  })();

  globalForStore.__pulmoEduFirestoreSeedPromise = run;
  try {
    await run;
  } finally {
    globalForStore.__pulmoEduFirestoreSeedPromise = null;
  }
}

async function loadPengukuranForSiswa(
  db: FirestoreLike,
  siswaId: string
): Promise<PengukuranNapas[]> {
  const snap = await db
    .collection(FIRESTORE_COLLECTIONS.PENGUKURAN)
    .where('siswaId', '==', siswaId)
    .get();
  return sortPengukuranNewestFirst(
    snap.docs.map((doc) => deserializePengukuranFromFirestore(doc.id, doc.data()))
  );
}

async function loadSiswaDocFromFirestore(
  db: FirestoreLike,
  siswaId: string,
  includePengukuran: boolean
): Promise<SiswaRecord | null> {
  if (!isValidDocId(siswaId)) return null;
  const docSnap = await db.collection(FIRESTORE_COLLECTIONS.SISWA).doc(siswaId).get();
  if (!docSnap.exists) return null;
  const data = docSnap.data();
  if (!data) return null;

  const pengukuran = includePengukuran ? await loadPengukuranForSiswa(db, siswaId) : [];
  return deserializeSiswaFromFirestore(docSnap.id, data, pengukuran);
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPER KALKULASI PROGRES, BADGES & LOGIKA DOMAIN BERSAMA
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

function applyMateriSelesai(
  siswa: SiswaRecord,
  modulId: string,
  topicId: string
): { success: true; xpGained: number; xpTotal: number; alreadyCompleted: boolean } {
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

function applyQuizAttempt(
  siswa: SiswaRecord,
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
  const kuis = QUIZ_DATA[modulId];
  if (!kuis) {
    return {
      success: false,
      skor: 0,
      totalBenar: 0,
      totalSoal: 0,
      xpGained: 0,
      xpTotal: siswa.xpTotal,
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

function applyPengukuranNapas(
  siswa: SiswaRecord,
  kondisi: 'istirahat' | 'setelah-aktivitas' | 'tarik-napas-dalam',
  jumlahNapasPerMenit: number
): {
  success: true;
  docId: string;
  entry: PengukuranNapas;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
} {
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

function applyProyekAkhir(
  siswa: SiswaRecord,
  komponenTerpasang: string[],
  refleksi: string
): {
  success: true;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
} {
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

function buildLeaderboardFromSiswaList(siswaList: SiswaRecord[]): LeaderboardItem[] {
  return siswaList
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

function buildKelasSummary(kelas: KelasRecord, siswaList: SiswaRecord[]): KelasSummary {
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

function orderSiswaByKelasIds(kelas: KelasRecord, siswaList: SiswaRecord[]): SiswaRecord[] {
  if (kelas.siswaIds.length === 0) return siswaList;
  const byId = new Map(siswaList.map((s) => [s.id, s]));
  const ordered: SiswaRecord[] = [];
  for (const id of kelas.siswaIds) {
    const found = byId.get(id);
    if (found) {
      ordered.push(found);
      byId.delete(id);
    }
  }
  for (const leftover of byId.values()) {
    ordered.push(leftover);
  }
  return ordered;
}

// ─────────────────────────────────────────────────────────────────────────────
// QUERIES (KELAS, SISWA, LEADERBOARD, GURU SUMMARY)
// ─────────────────────────────────────────────────────────────────────────────

export async function getSiswaById(siswaId: string): Promise<SiswaRecord | null> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    return loadSiswaDocFromFirestore(db, siswaId, true);
  }
  return getMemoryStore().siswaMap.get(siswaId) ?? null;
}

export async function getGuruAccountInfo(guruId: string = DEFAULT_GURU_ID): Promise<{
  guruId: string;
  nama: string;
  kelasId: string;
  kelasIds: string[];
}> {
  const kelasList = await getAllKelas(guruId);
  const kelasIds = kelasList.map((k) => k.id);
  const primaryKelasId = kelasIds[0] || DEFAULT_GURU_ACCOUNT.defaultKelasId;
  const primaryKelasRecord = await getKelasById(primaryKelasId);

  return {
    guruId,
    nama: primaryKelasRecord?.guruNama || DEFAULT_GURU_ACCOUNT.nama,
    kelasId: primaryKelasId,
    kelasIds: kelasIds.length > 0 ? kelasIds : [DEFAULT_GURU_ACCOUNT.defaultKelasId],
  };
}

/**
 * Menyelesaikan profil siswa aktif HANYA dari sesi siswa terverifikasi.
 * Tidak lagi melakukan fallback diam-diam ke siswa default bila tidak terautentikasi.
 */
export async function resolveActiveSiswa(
  session: UserSession | null | undefined
): Promise<SiswaRecord | null> {
  if (!session || session.role !== 'siswa') {
    return null;
  }

  const siswaId = (session.siswaId || session.uid || '').trim();
  if (!siswaId || siswaId !== session.uid) {
    return null;
  }

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    return loadSiswaDocFromFirestore(db, siswaId, true);
  }

  const store = getMemoryStore();
  return store.siswaMap.get(siswaId) ?? null;
}

export async function getKelasById(kelasId: string): Promise<KelasRecord | null> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    if (!isValidDocId(kelasId)) return null;
    const snap = await db.collection(FIRESTORE_COLLECTIONS.KELAS).doc(kelasId).get();
    if (!snap.exists) return null;
    const data = snap.data();
    return data ? deserializeKelasFromFirestore(snap.id, data) : null;
  }
  return getMemoryStore().kelasMap.get(kelasId) ?? null;
}

function toKelasDemoFromMemory(kelas: KelasRecord): KelasDemo {
  const store = getMemoryStore();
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

async function toKelasDemoFromFirestore(db: FirestoreLike, kelas: KelasRecord): Promise<KelasDemo> {
  const siswaSnap = await db
    .collection(FIRESTORE_COLLECTIONS.SISWA)
    .where('kelasId', '==', kelas.id)
    .get();

  const siswaRecords = siswaSnap.docs.map((doc) =>
    deserializeSiswaFromFirestore(doc.id, doc.data())
  );
  const ordered = orderSiswaByKelasIds(kelas, siswaRecords);

  return {
    id: kelas.id,
    namaKelas: kelas.namaKelas,
    kodeKelas: kelas.kodeKelas,
    guruId: kelas.guruId,
    siswaList: ordered.map((s) => ({
      id: s.id,
      nama: s.nama,
      kodeAkses: s.kodeAkses,
    })),
  };
}

export async function getKelasByKode(kodeKelas: string): Promise<KelasDemo | undefined> {
  const normalized = kodeKelas.toUpperCase().trim();
  if (!normalized) return undefined;

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.KELAS)
      .where('kodeKelas', '==', normalized)
      .limit(1)
      .get();
    if (snap.empty) return undefined;
    const doc = snap.docs[0];
    const kelas = deserializeKelasFromFirestore(doc.id, doc.data());
    return toKelasDemoFromFirestore(db, kelas);
  }

  const store = getMemoryStore();
  const kelas = [...store.kelasMap.values()].find((k) => k.kodeKelas === normalized);
  if (!kelas) return undefined;
  return toKelasDemoFromMemory(kelas);
}

export async function getAllKelas(guruId: string): Promise<KelasDemo[]> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.KELAS)
      .where('guruId', '==', guruId)
      .get();

    const kelasRecords = snap.docs.map((doc) => deserializeKelasFromFirestore(doc.id, doc.data()));
    return Promise.all(kelasRecords.map((kelas) => toKelasDemoFromFirestore(db, kelas)));
  }

  const store = getMemoryStore();
  return [...store.kelasMap.values()]
    .filter((k) => k.guruId === guruId)
    .map(toKelasDemoFromMemory);
}

export async function createKelas(guruId: string, namaKelas: string): Promise<KelasDemo> {
  let kodeKelas: string;
  do {
    kodeKelas = genCode(6);
  } while (await getKelasByKode(kodeKelas));

  const kelas: KelasRecord = {
    id: `kls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    namaKelas: namaKelas.trim(),
    kodeKelas,
    guruId,
    guruNama: 'Ibu Sari',
    siswaIds: [],
  };

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    await db
      .collection(FIRESTORE_COLLECTIONS.KELAS)
      .doc(kelas.id)
      .set(serializeKelasForFirestore(kelas));
    return {
      id: kelas.id,
      namaKelas: kelas.namaKelas,
      kodeKelas: kelas.kodeKelas,
      guruId: kelas.guruId,
      siswaList: [],
    };
  }

  const store = getMemoryStore();
  store.kelasMap.set(kelas.id, kelas);
  return toKelasDemoFromMemory(kelas);
}

export async function deleteKelas(kelasId: string, guruId: string): Promise<boolean> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    if (!isValidDocId(kelasId)) return false;

    const kelasRef = db.collection(FIRESTORE_COLLECTIONS.KELAS).doc(kelasId);
    const kelasSnap = await kelasRef.get();
    if (!kelasSnap.exists) return false;
    const kelas = deserializeKelasFromFirestore(kelasSnap.id, kelasSnap.data() ?? {});
    if (kelas.guruId !== guruId) return false;

    const [siswaSnap, pengukuranSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.SISWA).where('kelasId', '==', kelasId).get(),
      db.collection(FIRESTORE_COLLECTIONS.PENGUKURAN).where('kelasId', '==', kelasId).get(),
    ]);

    await Promise.all([
      ...siswaSnap.docs.map((d) => d.ref.delete()),
      ...pengukuranSnap.docs.map((d) => d.ref.delete()),
      kelasRef.delete(),
    ]);
    return true;
  }

  const store = getMemoryStore();
  const kelas = store.kelasMap.get(kelasId);
  if (!kelas || kelas.guruId !== guruId) return false;
  for (const siswaId of kelas.siswaIds) {
    store.siswaMap.delete(siswaId);
  }
  store.kelasMap.delete(kelasId);
  return true;
}

export async function addSiswa(kelasId: string, nama: string): Promise<SiswaDemo | null> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    if (!isValidDocId(kelasId)) return null;

    const kelasRef = db.collection(FIRESTORE_COLLECTIONS.KELAS).doc(kelasId);
    const kelasSnap = await kelasRef.get();
    if (!kelasSnap.exists) return null;
    const kelas = deserializeKelasFromFirestore(kelasSnap.id, kelasSnap.data() ?? {});

    const existingSiswaSnap = await db
      .collection(FIRESTORE_COLLECTIONS.SISWA)
      .where('kelasId', '==', kelasId)
      .get();
    const usedCodes = new Set(
      existingSiswaSnap.docs
        .map((d) => d.data().kodeAkses)
        .filter((c): c is string => typeof c === 'string')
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

    kelas.siswaIds.push(id);
    await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.SISWA)
        .doc(id)
        .set(serializeSiswaForFirestore(siswa)),
      kelasRef.set(serializeKelasForFirestore(kelas)),
    ]);

    return { id: siswa.id, nama: siswa.nama, kodeAkses: siswa.kodeAkses };
  }

  const store = getMemoryStore();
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

export async function deleteSiswa(kelasId: string, siswaId: string): Promise<boolean> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    if (!isValidDocId(siswaId)) return false;

    const siswaRef = db.collection(FIRESTORE_COLLECTIONS.SISWA).doc(siswaId);
    const siswaSnap = await siswaRef.get();
    if (!siswaSnap.exists) return false;
    const siswaData = siswaSnap.data() ?? {};
    const resolvedKelasId =
      kelasId && isValidDocId(kelasId)
        ? kelasId
        : typeof siswaData.kelasId === 'string'
          ? siswaData.kelasId
          : '';

    const ops: Promise<unknown>[] = [siswaRef.delete()];

    if (resolvedKelasId && isValidDocId(resolvedKelasId)) {
      const kelasRef = db.collection(FIRESTORE_COLLECTIONS.KELAS).doc(resolvedKelasId);
      const kelasSnap = await kelasRef.get();
      if (kelasSnap.exists) {
        const kelas = deserializeKelasFromFirestore(kelasSnap.id, kelasSnap.data() ?? {});
        kelas.siswaIds = kelas.siswaIds.filter((id) => id !== siswaId);
        ops.push(kelasRef.set(serializeKelasForFirestore(kelas)));
      }
    }

    const pengukuranSnap = await db
      .collection(FIRESTORE_COLLECTIONS.PENGUKURAN)
      .where('siswaId', '==', siswaId)
      .get();
    for (const doc of pengukuranSnap.docs) {
      ops.push(doc.ref.delete());
    }

    await Promise.all(ops);
    return true;
  }

  const store = getMemoryStore();
  const kelas = store.kelasMap.get(kelasId);
  if (!kelas) return false;
  const before = kelas.siswaIds.length;
  kelas.siswaIds = kelas.siswaIds.filter((id) => id !== siswaId);
  store.siswaMap.delete(siswaId);
  return kelas.siswaIds.length < before;
}

export async function findSiswaByKodeAkses(
  kodeKelas: string,
  kodeAkses: string
): Promise<{ siswa: SiswaRecord; kelas: KelasRecord } | null> {
  const normalizedKelas = kodeKelas.toUpperCase().trim();
  const targetCode = kodeAkses.toUpperCase().trim();
  if (!normalizedKelas || !targetCode) return null;

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const kelasSnap = await db
      .collection(FIRESTORE_COLLECTIONS.KELAS)
      .where('kodeKelas', '==', normalizedKelas)
      .limit(1)
      .get();
    if (kelasSnap.empty) return null;

    const kelas = deserializeKelasFromFirestore(kelasSnap.docs[0].id, kelasSnap.docs[0].data());
    const siswaSnap = await db
      .collection(FIRESTORE_COLLECTIONS.SISWA)
      .where('kelasId', '==', kelas.id)
      .get();

    const matchedDoc = siswaSnap.docs.find(
      (d) => String(d.data().kodeAkses || '').toUpperCase().trim() === targetCode
    );
    if (!matchedDoc) return null;

    const pengukuran = await loadPengukuranForSiswa(db, matchedDoc.id);
    const siswa = deserializeSiswaFromFirestore(matchedDoc.id, matchedDoc.data(), pengukuran);
    touchActivity(siswa);

    await db
      .collection(FIRESTORE_COLLECTIONS.SISWA)
      .doc(siswa.id)
      .set(serializeSiswaForFirestore(siswa));

    return { siswa, kelas };
  }

  const store = getMemoryStore();
  const kelas = [...store.kelasMap.values()].find((k) => k.kodeKelas === normalizedKelas);
  if (!kelas) return null;

  for (const siswaId of kelas.siswaIds) {
    const siswa = store.siswaMap.get(siswaId);
    if (siswa && siswa.kodeAkses === targetCode) {
      touchActivity(siswa);
      return { siswa, kelas };
    }
  }
  return null;
}

async function resolveTargetKelasFromFirestore(
  db: FirestoreLike,
  kelasId?: string
): Promise<KelasRecord | null> {
  if (kelasId && isValidDocId(kelasId)) {
    const snap = await db.collection(FIRESTORE_COLLECTIONS.KELAS).doc(kelasId).get();
    if (snap.exists && snap.data()) {
      return deserializeKelasFromFirestore(snap.id, snap.data()!);
    }
  }

  const defaultSnap = await db
    .collection(FIRESTORE_COLLECTIONS.KELAS)
    .doc(DEFAULT_KELAS_ID)
    .get();
  if (defaultSnap.exists && defaultSnap.data()) {
    return deserializeKelasFromFirestore(defaultSnap.id, defaultSnap.data()!);
  }

  const anySnap = await db.collection(FIRESTORE_COLLECTIONS.KELAS).limit(1).get();
  if (!anySnap.empty) {
    return deserializeKelasFromFirestore(anySnap.docs[0].id, anySnap.docs[0].data());
  }

  return null;
}

export async function getLeaderboard(kelasId?: string): Promise<LeaderboardItem[]> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const kelas = await resolveTargetKelasFromFirestore(db, kelasId || DEFAULT_KELAS_ID);
    if (!kelas) return [];

    const siswaSnap = await db
      .collection(FIRESTORE_COLLECTIONS.SISWA)
      .where('kelasId', '==', kelas.id)
      .get();

    const siswaList = siswaSnap.docs.map((d) => deserializeSiswaFromFirestore(d.id, d.data()));
    return buildLeaderboardFromSiswaList(siswaList);
  }

  const store = getMemoryStore();
  const targetKelasId = kelasId || DEFAULT_KELAS_ID;
  const kelas = store.kelasMap.get(targetKelasId) || [...store.kelasMap.values()][0];
  if (!kelas) return [];

  const siswaList = kelas.siswaIds
    .map((id) => store.siswaMap.get(id))
    .filter((s): s is SiswaRecord => Boolean(s));
  return buildLeaderboardFromSiswaList(siswaList);
}

export async function getKelasSummary(kelasId?: string): Promise<KelasSummary> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const kelas =
      (await resolveTargetKelasFromFirestore(db, kelasId)) ||
      createInitialState().kelasMap.get(DEFAULT_KELAS_ID)!;

    const [siswaSnap, pengukuranSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.SISWA).where('kelasId', '==', kelas.id).get(),
      db.collection(FIRESTORE_COLLECTIONS.PENGUKURAN).where('kelasId', '==', kelas.id).get(),
    ]);

    const pengukuranBySiswa = new Map<string, PengukuranNapas[]>();
    for (const doc of pengukuranSnap.docs) {
      const entry = deserializePengukuranFromFirestore(doc.id, doc.data());
      const list = pengukuranBySiswa.get(entry.siswaId) ?? [];
      list.push(entry);
      pengukuranBySiswa.set(entry.siswaId, list);
    }

    const siswaList = siswaSnap.docs.map((doc) => {
      const entries = sortPengukuranNewestFirst(pengukuranBySiswa.get(doc.id) ?? []);
      return deserializeSiswaFromFirestore(doc.id, doc.data(), entries);
    });

    return buildKelasSummary(kelas, orderSiswaByKelasIds(kelas, siswaList));
  }

  const store = getMemoryStore();
  const kelas =
    (kelasId ? store.kelasMap.get(kelasId) : undefined) ||
    store.kelasMap.get(DEFAULT_KELAS_ID) ||
    [...store.kelasMap.values()][0]!;

  const siswaList = kelas.siswaIds
    .map((id) => store.siswaMap.get(id))
    .filter((s): s is SiswaRecord => Boolean(s));

  return buildKelasSummary(kelas, siswaList);
}

// ─────────────────────────────────────────────────────────────────────────────
// MUTATIONS DENGAN PROTEKSI IDEMPOTENSI XP
// ─────────────────────────────────────────────────────────────────────────────

export async function recordMateriSelesai(
  siswaId: string,
  modulId: string,
  topicId: string
): Promise<{ success: boolean; xpGained: number; xpTotal: number; alreadyCompleted: boolean }> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const siswa = await loadSiswaDocFromFirestore(db, siswaId, false);
    if (!siswa) {
      return { success: false, xpGained: 0, xpTotal: 0, alreadyCompleted: false };
    }

    const result = applyMateriSelesai(siswa, modulId, topicId);
    await db
      .collection(FIRESTORE_COLLECTIONS.SISWA)
      .doc(siswa.id)
      .set(serializeSiswaForFirestore(siswa));
    return result;
  }

  const siswa = getMemoryStore().siswaMap.get(siswaId);
  if (!siswa) {
    return { success: false, xpGained: 0, xpTotal: 0, alreadyCompleted: false };
  }
  return applyMateriSelesai(siswa, modulId, topicId);
}

export async function recordQuizAttempt(
  siswaId: string,
  modulId: string,
  kuisId: string,
  jawaban: Array<{ soalId: string; jawabanDipilih: string }>,
  durasiDetik: number
): Promise<{
  success: boolean;
  skor: number;
  totalBenar: number;
  totalSoal: number;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
}> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const siswa = await loadSiswaDocFromFirestore(db, siswaId, false);
    if (!siswa || !QUIZ_DATA[modulId]) {
      return {
        success: false,
        skor: 0,
        totalBenar: 0,
        totalSoal: 0,
        xpGained: 0,
        xpTotal: siswa?.xpTotal ?? 0,
      };
    }

    const result = applyQuizAttempt(siswa, modulId, kuisId, jawaban, durasiDetik);
    if (result.success) {
      await db
        .collection(FIRESTORE_COLLECTIONS.SISWA)
        .doc(siswa.id)
        .set(serializeSiswaForFirestore(siswa));
    }
    return result;
  }

  const siswa = getMemoryStore().siswaMap.get(siswaId);
  if (!siswa || !QUIZ_DATA[modulId]) {
    return {
      success: false,
      skor: 0,
      totalBenar: 0,
      totalSoal: 0,
      xpGained: 0,
      xpTotal: siswa?.xpTotal ?? 0,
    };
  }
  return applyQuizAttempt(siswa, modulId, kuisId, jawaban, durasiDetik);
}

export async function recordPengukuranNapas(
  siswaId: string,
  kondisi: 'istirahat' | 'setelah-aktivitas' | 'tarik-napas-dalam',
  jumlahNapasPerMenit: number
): Promise<{
  success: boolean;
  docId: string;
  entry: PengukuranNapas | null;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
}> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const siswa = await loadSiswaDocFromFirestore(db, siswaId, false);
    if (!siswa) {
      return { success: false, docId: '', entry: null, xpGained: 0, xpTotal: 0 };
    }

    const result = applyPengukuranNapas(siswa, kondisi, jumlahNapasPerMenit);
    await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.PENGUKURAN)
        .doc(result.entry.id)
        .set(serializePengukuranForFirestore(result.entry)),
      db
        .collection(FIRESTORE_COLLECTIONS.SISWA)
        .doc(siswa.id)
        .set(serializeSiswaForFirestore(siswa)),
    ]);
    return result;
  }

  const siswa = getMemoryStore().siswaMap.get(siswaId);
  if (!siswa) {
    return { success: false, docId: '', entry: null, xpGained: 0, xpTotal: 0 };
  }
  return applyPengukuranNapas(siswa, kondisi, jumlahNapasPerMenit);
}

export async function recordProyekAkhir(
  siswaId: string,
  komponenTerpasang: string[],
  refleksi: string
): Promise<{
  success: boolean;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
}> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const siswa = await loadSiswaDocFromFirestore(db, siswaId, false);
    if (!siswa) {
      return { success: false, xpGained: 0, xpTotal: 0 };
    }

    const result = applyProyekAkhir(siswa, komponenTerpasang, refleksi);
    await db
      .collection(FIRESTORE_COLLECTIONS.SISWA)
      .doc(siswa.id)
      .set(serializeSiswaForFirestore(siswa));
    return result;
  }

  const siswa = getMemoryStore().siswaMap.get(siswaId);
  if (!siswa) {
    return { success: false, xpGained: 0, xpTotal: 0 };
  }
  return applyProyekAkhir(siswa, komponenTerpasang, refleksi);
}
