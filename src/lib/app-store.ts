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
import crypto from 'node:crypto';
import { QUIZ_DATA, type KonsepId, type QuizQuestion } from '@/content/quizData';
import { adminDb, isAdminReady } from '@/lib/firebase-admin';
import {
  KONSEP_CATALOG,
  aggregateKelasMisconceptions,
  getQuestionMeta,
  getStudentRemedialRecommendations,
  isValidKonsepId,
  type ExtraQuestionMeta,
  type KelasMisconceptionAnalytics,
  type QuizAnswerRecord,
  type StudentRemedialItem,
} from '@/lib/misconception-analytics';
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
  JAWABAN_KUIS: 'pulmoedu_jawaban_kuis',
  SOAL_GURU: 'pulmoedu_soal_guru',
  GURU: 'pulmoedu_guru',
} as const;

export type { KelasMisconceptionAnalytics, QuizAnswerRecord, StudentRemedialItem };

export type OptionLetter = 'A' | 'B' | 'C' | 'D';

export interface TeacherQuestionRecord {
  id: string;
  kelasId: string;
  guruId: string;
  modulId: ModulId;
  konsepId: KonsepId;
  konsepLabel: string;
  pertanyaan: string;
  pilihan: Array<{ id: OptionLetter; teks: string }>;
  kunciJawaban: OptionLetter;
  penjelasan: string;
  aktif: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTeacherQuestionInput {
  kelasId: string;
  guruId: string;
  modulId: ModulId;
  konsepId: KonsepId;
  pertanyaan: string;
  pilihan: Array<{ id: OptionLetter; teks: string }>;
  kunciJawaban: OptionLetter;
  penjelasan?: string;
}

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
  status: 'aktif' | 'belum-login' | 'nonaktif';
  isActive: boolean;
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
  sekolah: string;
  kodeKelas: string;
  guruId: string;
  guruNama: string;
  siswaIds: string[];
}

/**
 * Profil guru sebagai entitas tersendiri (koleksi `pulmoedu_guru`).
 * Sebelumnya guru hanya akun demo tunggal (guru-demo/Ibu Sari) + kelas.guruId;
 * record ini membuat profil guru bisa di-CRUD super admin. Kode akses guru
 * TIDAK disimpan apa adanya — hanya hash SHA-256-nya (`kodeAksesHash`),
 * kode polos hanya ditampilkan sekali saat dibuat/direset.
 * `kelasIds` adalah turunan dari kelas yang guruId-nya menunjuk guru ini
 * (sumber kebenaran assignment tetap KelasRecord.guruId).
 */
export interface GuruRecord {
  id: string;
  nama: string;
  sekolah: string;
  kodeAksesHash: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GuruAdminView {
  id: string;
  nama: string;
  sekolah: string;
  isActive: boolean;
  kelasIds: string[];
  kelasList: Array<{ id: string; namaKelas: string; sekolah: string; kodeKelas: string; jumlahSiswa: number }>;
  punyaKodeAkses: boolean;
  isDefault: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface SiswaDemo {
  id: string;
  nama: string;
  kodeAkses: string;
  status?: 'aktif' | 'belum-login' | 'nonaktif';
  isActive?: boolean;
  xpTotal?: number;
  modulSelesai?: number;
  jumlahPengukuran?: number;
}

export interface KelasDemo {
  id: string;
  namaKelas: string;
  sekolah: string;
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

export interface KelasSummaryRow {
  id: string;
  nama: string;
  kodeAkses: string;
  xpTotal: number;
  modulSelesai: number;
  streak: number;
  status: 'aktif' | 'belum-login' | 'nonaktif';
  isActive: boolean;
  lastActiveAt: string | null;
  rataKuis: number | null;
  jumlahKuis: number;
  jumlahPengukuran: number;
  pengukuranTerakhir: number | null;
  rataNapas: number | null;
}

export interface PerluPerhatianItem {
  id: string;
  nama: string;
  kodeAkses: string;
  status: 'aktif' | 'belum-login';
  lastActiveAt: string | null;
  xpTotal: number;
  modulSelesai: number;
  alasan: string;
  prioritas: 'tinggi' | 'sedang';
}

export interface KelasSummary {
  kelas: KelasRecord;
  totalSiswa: number;
  siswaAktif: number;
  siswaNonaktif: number;
  rataModulSelesai: string;
  rataXP: number;
  siswaRows: KelasSummaryRow[];
  perluPerhatian: PerluPerhatianItem[];
  modulCompletionCounts: Record<ModulId, number>;
}

export interface PengukuranKelasItem {
  id: string;
  siswaId: string;
  siswaNama: string;
  kelasId: string;
  kondisi: PengukuranNapas['kondisi'];
  jumlahNapasPerMenit: number;
  metodeInput: 'manual';
  createdAt: string;
}

export interface PengukuranPerSiswaSummary {
  siswaId: string;
  nama: string;
  status: 'aktif' | 'belum-login' | 'nonaktif';
  jumlahPengukuran: number;
  lajuTerakhir: number | null;
  kondisiTerakhir: PengukuranNapas['kondisi'] | null;
  tanggalTerakhir: string | null;
  rataRataNapas: number | null;
}

export interface KelasPengukuranRecap {
  kelas: KelasRecord;
  totalSiswa: number;
  siswaSudahMengukur: number;
  totalPengukuran: number;
  rataKelasNapasPerMenit: number | null;
  distribusiKategori: {
    lambat: number;
    normal: number;
    cepat: number;
  };
  rataPerKondisi: Record<PengukuranNapas['kondisi'], { jumlah: number; rataRata: number | null }>;
  perSiswa: PengukuranPerSiswaSummary[];
  semuaPengukuran: PengukuranKelasItem[];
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
export const DEFAULT_SEKOLAH = 'SD Merdeka';
export const DEFAULT_GURU_ACCOUNT = {
  id: DEFAULT_GURU_ID,
  nama: 'Ibu Sari',
  sekolah: DEFAULT_SEKOLAH,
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
  guruMap: Map<string, GuruRecord>;
  jawabanKuis: QuizAnswerRecord[];
  soalGuru: TeacherQuestionRecord[];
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
        sekolah: DEFAULT_SEKOLAH,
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
      isActive: true,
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
      isActive: true,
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
      isActive: true,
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
      isActive: true,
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
      isActive: true,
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
  const guruMap = new Map<string, GuruRecord>([
    [
      DEFAULT_GURU_ID,
      {
        id: DEFAULT_GURU_ID,
        nama: DEFAULT_GURU_ACCOUNT.nama,
        sekolah: DEFAULT_GURU_ACCOUNT.sekolah,
        kodeAksesHash: null, // guru lama login via TEACHER_ACCESS_CODE
        isActive: true,
        createdAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
      },
    ],
  ]);
  return { kelasMap, siswaMap, guruMap, jawabanKuis: [], soalGuru: [] };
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
    sekolah: kelas.sekolah || DEFAULT_SEKOLAH,
    kodeKelas: kelas.kodeKelas,
    guruId: kelas.guruId,
    guruNama: kelas.guruNama,
    siswaIds: [...kelas.siswaIds],
    updatedAt: new Date().toISOString(),
  };
}

function deserializeKelasFromFirestore(id: string, data: Record<string, unknown>): KelasRecord {
  const sekolahRaw = typeof data.sekolah === 'string' ? data.sekolah.trim() : '';
  return {
    id: typeof data.id === 'string' && data.id ? data.id : id,
    namaKelas: typeof data.namaKelas === 'string' ? data.namaKelas : 'Kelas',
    sekolah: sekolahRaw || DEFAULT_SEKOLAH,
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
    isActive: siswa.isActive !== false && siswa.status !== 'nonaktif',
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
    status:
      data.isActive === false || data.status === 'nonaktif'
        ? 'nonaktif'
        : data.status === 'aktif'
          ? 'aktif'
          : 'belum-login',
    isActive: data.isActive !== false && data.status !== 'nonaktif',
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

function serializeJawabanKuisForFirestore(entry: QuizAnswerRecord): Record<string, unknown> {
  return {
    id: entry.id,
    attemptId: entry.attemptId,
    siswaId: entry.siswaId,
    kelasId: entry.kelasId,
    modulId: entry.modulId,
    questionId: entry.questionId,
    konsepId: entry.konsepId,
    opsiDipilih: entry.opsiDipilih,
    benar: Boolean(entry.benar),
    timestamp: entry.timestamp,
    sumber: entry.sumber ?? 'bawaan',
  };
}

function deserializeJawabanKuisFromFirestore(
  id: string,
  data: Record<string, unknown>
): QuizAnswerRecord | null {
  const questionId = typeof data.questionId === 'string' ? data.questionId.trim() : '';
  if (!questionId) return null;

  const meta = getQuestionMeta(questionId);
  const rawKonsep = typeof data.konsepId === 'string' ? data.konsepId : '';
  const konsepId: KonsepId | null = meta
    ? meta.soal.konsepId
    : isValidKonsepId(rawKonsep)
      ? rawKonsep
      : null;

  const rawModul = typeof data.modulId === 'string' ? data.modulId : '';
  const modulId =
    rawModul === '1' ||
    rawModul === '2' ||
    rawModul === '3' ||
    rawModul === '4' ||
    rawModul === '5'
      ? rawModul
      : meta?.modulId ?? '';

  if (!konsepId || !modulId) return null;

  const sumber: 'bawaan' | 'guru' =
    data.sumber === 'guru' ? 'guru' : meta ? 'bawaan' : 'guru';

  return {
    id: typeof data.id === 'string' && data.id ? data.id : id,
    attemptId: typeof data.attemptId === 'string' && data.attemptId ? data.attemptId : id,
    siswaId: typeof data.siswaId === 'string' ? data.siswaId : '',
    kelasId: typeof data.kelasId === 'string' ? data.kelasId : DEFAULT_KELAS_ID,
    modulId,
    questionId,
    konsepId,
    opsiDipilih: typeof data.opsiDipilih === 'string' ? data.opsiDipilih : '',
    benar: Boolean(data.benar),
    timestamp: typeof data.timestamp === 'string' ? data.timestamp : new Date(0).toISOString(),
    sumber,
  };
}

function serializeTeacherQuestionForFirestore(q: TeacherQuestionRecord): Record<string, unknown> {
  return {
    id: q.id,
    kelasId: q.kelasId,
    guruId: q.guruId,
    modulId: q.modulId,
    konsepId: q.konsepId,
    konsepLabel: q.konsepLabel,
    pertanyaan: q.pertanyaan,
    pilihan: q.pilihan.map((p) => ({ id: p.id, teks: p.teks })),
    kunciJawaban: q.kunciJawaban,
    penjelasan: q.penjelasan,
    aktif: Boolean(q.aktif),
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
  };
}

function deserializeTeacherQuestionFromFirestore(
  id: string,
  data: Record<string, unknown>
): TeacherQuestionRecord | null {
  const modulRaw = typeof data.modulId === 'string' ? data.modulId : '';
  if (
    modulRaw !== '1' &&
    modulRaw !== '2' &&
    modulRaw !== '3' &&
    modulRaw !== '4' &&
    modulRaw !== '5'
  ) {
    return null;
  }

  const konsepRaw = typeof data.konsepId === 'string' ? data.konsepId : '';
  if (!isValidKonsepId(konsepRaw)) return null;

  const pertanyaan = typeof data.pertanyaan === 'string' ? data.pertanyaan.trim() : '';
  if (!pertanyaan) return null;

  const validLetters: OptionLetter[] = ['A', 'B', 'C', 'D'];
  const rawPilihan = Array.isArray(data.pilihan) ? data.pilihan : [];
  const pilihanMap = new Map<OptionLetter, string>();
  for (const item of rawPilihan) {
    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      const optId = typeof obj.id === 'string' ? obj.id.toUpperCase() : '';
      const teks = typeof obj.teks === 'string' ? obj.teks.trim() : '';
      if (validLetters.includes(optId as OptionLetter) && teks) {
        pilihanMap.set(optId as OptionLetter, teks);
      }
    }
  }
  if (pilihanMap.size !== 4) return null;

  const kunciRaw =
    typeof data.kunciJawaban === 'string' ? data.kunciJawaban.toUpperCase() : '';
  if (!validLetters.includes(kunciRaw as OptionLetter)) return null;

  const guide = KONSEP_CATALOG[konsepRaw];
  const createdAt =
    typeof data.createdAt === 'string' ? data.createdAt : new Date(0).toISOString();
  const updatedAt =
    typeof data.updatedAt === 'string' ? data.updatedAt : createdAt;

  return {
    id: typeof data.id === 'string' && data.id ? data.id : id,
    kelasId: typeof data.kelasId === 'string' ? data.kelasId : DEFAULT_KELAS_ID,
    guruId: typeof data.guruId === 'string' ? data.guruId : DEFAULT_GURU_ID,
    modulId: modulRaw,
    konsepId: konsepRaw,
    konsepLabel:
      typeof data.konsepLabel === 'string' && data.konsepLabel.trim()
        ? data.konsepLabel.trim()
        : guide.label,
    pertanyaan,
    pilihan: validLetters.map((letter) => ({
      id: letter,
      teks: pilihanMap.get(letter)!,
    })),
    kunciJawaban: kunciRaw as OptionLetter,
    penjelasan:
      typeof data.penjelasan === 'string' && data.penjelasan.trim()
        ? data.penjelasan.trim()
        : guide.penjelasanSingkat,
    aktif: data.aktif !== false,
    createdAt,
    updatedAt,
  };
}

function teacherQuestionToQuizQuestion(q: TeacherQuestionRecord): QuizQuestion {
  return {
    id: q.id,
    konsepId: q.konsepId,
    konsepLabel: q.konsepLabel,
    pertanyaan: q.pertanyaan,
    pilihan: q.pilihan.map((p) => ({ id: p.id, teks: p.teks })),
    kunciJawaban: q.kunciJawaban,
    penjelasan: q.penjelasan,
    sumber: 'guru',
  };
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
  durasiDetik: number,
  soalListOverride?: readonly QuizQuestion[]
): {
  success: boolean;
  skor: number;
  totalBenar: number;
  totalSoal: number;
  xpGained: number;
  xpTotal: number;
  badgeUnlocked?: string;
  answerRecords: QuizAnswerRecord[];
} {
  const kuis = QUIZ_DATA[modulId];
  const soalList: QuizQuestion[] = soalListOverride
    ? [...soalListOverride]
    : kuis
      ? kuis.soalList.map((s) => ({ ...s, sumber: s.sumber ?? 'bawaan' }))
      : [];

  if (soalList.length === 0) {
    return {
      success: false,
      skor: 0,
      totalBenar: 0,
      totalSoal: 0,
      xpGained: 0,
      xpTotal: siswa.xpTotal,
      answerRecords: [],
    };
  }

  touchActivity(siswa);

  // Verifikasi jawaban langsung di server terhadap soal bawaan + soal guru aktif untuk kelas ini
  const answerMap = new Map(jawaban.map((j) => [j.soalId, j.jawabanDipilih]));
  const attemptId = `qa-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const timestamp = new Date().toISOString();

  const gradedAnswers = soalList.map((soal) => {
    const chosen = answerMap.get(soal.id) ?? '';
    return {
      soalId: soal.id,
      jawabanDipilih: chosen,
      benar: chosen === soal.kunciJawaban,
    };
  });

  const answerRecords: QuizAnswerRecord[] = soalList.map((soal) => {
    const chosen = answerMap.get(soal.id) ?? '';
    return {
      id: `${attemptId}-${soal.id}`,
      attemptId,
      siswaId: siswa.id,
      kelasId: siswa.kelasId,
      modulId,
      questionId: soal.id,
      konsepId: soal.konsepId,
      opsiDipilih: chosen,
      benar: chosen === soal.kunciJawaban,
      timestamp,
      sumber: soal.sumber ?? 'bawaan',
    };
  });

  const totalSoal = soalList.length;
  const totalBenar = gradedAnswers.filter((a) => a.benar).length;
  const skor = totalSoal > 0 ? Math.round((totalBenar / totalSoal) * 100) : 0;

  const attempt: QuizAttempt = {
    id: attemptId,
    createdAt: timestamp,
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
    answerRecords,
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

function computeRataKuisSiswa(siswa: SiswaRecord): number | null {
  if (siswa.quizAttempts.length === 0) return null;
  // Rata-rata skor terbaik per modul yang pernah dikerjakan
  const bestByModul = new Map<string, number>();
  for (const attempt of siswa.quizAttempts) {
    const prev = bestByModul.get(attempt.modulId);
    if (prev === undefined || attempt.skor > prev) {
      bestByModul.set(attempt.modulId, attempt.skor);
    }
  }
  const scores = [...bestByModul.values()];
  if (scores.length === 0) return null;
  return Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length);
}

function computeRataNapasSiswa(siswa: SiswaRecord): number | null {
  if (siswa.pengukuranNapas.length === 0) return null;
  const total = siswa.pengukuranNapas.reduce((sum, p) => sum + p.jumlahNapasPerMenit, 0);
  return Math.round(total / siswa.pengukuranNapas.length);
}

function formatInactivityReason(lastActiveAt: string | null, status: 'aktif' | 'belum-login'): string {
  if (status === 'belum-login' || !lastActiveAt) {
    return 'Belum pernah login';
  }
  const diffMs = Math.max(0, Date.now() - new Date(lastActiveAt).getTime());
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  if (diffMinutes < 60) {
    return diffMinutes <= 1 ? 'Aktif baru saja' : `Tidak aktif ${diffMinutes} menit lalu`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `Tidak aktif ${diffHours} jam lalu`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `Tidak aktif ${diffDays} hari lalu`;
}

function buildPerluPerhatian(rows: KelasSummaryRow[]): PerluPerhatianItem[] {
  const activeCandidates = rows.filter(
    (r): r is KelasSummaryRow & { status: 'aktif' | 'belum-login' } =>
      r.isActive && r.status !== 'nonaktif'
  );

  // Prioritaskan siswa yang belum pernah login, lalu urutkan dari yang paling lama tidak aktif
  const sorted = [...activeCandidates].sort((a, b) => {
    const aNever = a.status === 'belum-login' || !a.lastActiveAt;
    const bNever = b.status === 'belum-login' || !b.lastActiveAt;
    if (aNever && !bNever) return -1;
    if (!aNever && bNever) return 1;
    if (aNever && bNever) return a.nama.localeCompare(b.nama, 'id');

    const aTime = new Date(a.lastActiveAt!).getTime();
    const bTime = new Date(b.lastActiveAt!).getTime();
    return aTime - bTime;
  });

  // Tampilkan semua siswa belum login + minimal 2 siswa paling lama tidak aktif (maksimal 5)
  const neverLoggedIn = sorted.filter((r) => r.status === 'belum-login' || !r.lastActiveAt);
  const longestInactive = sorted.filter((r) => r.status === 'aktif' && Boolean(r.lastActiveAt));

  const selected: Array<KelasSummaryRow & { status: 'aktif' | 'belum-login' }> = [
    ...neverLoggedIn,
    ...longestInactive.slice(0, Math.max(2, 4 - neverLoggedIn.length)),
  ].slice(0, 5);

  return selected.map((r) => {
    const never = r.status === 'belum-login' || !r.lastActiveAt;
    return {
      id: r.id,
      nama: r.nama,
      kodeAkses: r.kodeAkses,
      status: r.status,
      lastActiveAt: r.lastActiveAt,
      xpTotal: r.xpTotal,
      modulSelesai: r.modulSelesai,
      alasan: formatInactivityReason(r.lastActiveAt, r.status),
      prioritas: never ? 'tinggi' : 'sedang',
    };
  });
}

function buildKelasSummary(kelas: KelasRecord, siswaList: SiswaRecord[]): KelasSummary {
  const modulCompletionCounts: Record<ModulId, number> = {
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
  };

  const siswaRows: KelasSummaryRow[] = siswaList.map((s) => {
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
      isActive: s.isActive !== false && s.status !== 'nonaktif',
      lastActiveAt: s.lastActiveAt,
      rataKuis: computeRataKuisSiswa(s),
      jumlahKuis: s.quizAttempts.length,
      jumlahPengukuran: s.pengukuranNapas.length,
      pengukuranTerakhir: latestMeasurement,
      rataNapas: computeRataNapasSiswa(s),
    };
  });

  const totalSiswa = siswaRows.length;
  const siswaAktif = siswaRows.filter((r) => r.status === 'aktif').length;
  const siswaNonaktif = siswaRows.filter((r) => !r.isActive || r.status === 'nonaktif').length;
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
    siswaNonaktif,
    rataModulSelesai,
    rataXP,
    siswaRows,
    perluPerhatian: buildPerluPerhatian(siswaRows),
    modulCompletionCounts,
  };
}

function buildKelasPengukuranRecap(
  kelas: KelasRecord,
  siswaList: SiswaRecord[]
): KelasPengukuranRecap {
  const semuaPengukuran: PengukuranKelasItem[] = [];
  const perSiswa: PengukuranPerSiswaSummary[] = siswaList.map((s) => {
    const entries = sortPengukuranNewestFirst(s.pengukuranNapas);
    for (const e of entries) {
      semuaPengukuran.push({
        id: e.id,
        siswaId: s.id,
        siswaNama: s.nama,
        kelasId: e.kelasId || kelas.id,
        kondisi: e.kondisi,
        jumlahNapasPerMenit: e.jumlahNapasPerMenit,
        metodeInput: e.metodeInput,
        createdAt: e.createdAt,
      });
    }

    const latest = entries[0] ?? null;
    const avg =
      entries.length > 0
        ? Math.round(
            entries.reduce((sum, item) => sum + item.jumlahNapasPerMenit, 0) / entries.length
          )
        : null;

    return {
      siswaId: s.id,
      nama: s.nama,
      status: s.status,
      jumlahPengukuran: entries.length,
      lajuTerakhir: latest ? latest.jumlahNapasPerMenit : null,
      kondisiTerakhir: latest ? latest.kondisi : null,
      tanggalTerakhir: latest ? latest.createdAt : null,
      rataRataNapas: avg,
    };
  });

  semuaPengukuran.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const totalPengukuran = semuaPengukuran.length;
  const siswaSudahMengukur = perSiswa.filter((p) => p.jumlahPengukuran > 0).length;
  const rataKelasNapasPerMenit =
    totalPengukuran > 0
      ? Math.round(
          semuaPengukuran.reduce((sum, item) => sum + item.jumlahNapasPerMenit, 0) /
            totalPengukuran
        )
      : null;

  const distribusiKategori = { lambat: 0, normal: 0, cepat: 0 };
  const kondisiBuckets: Record<PengukuranNapas['kondisi'], number[]> = {
    istirahat: [],
    'setelah-aktivitas': [],
    'tarik-napas-dalam': [],
  };

  for (const item of semuaPengukuran) {
    if (item.jumlahNapasPerMenit < 12) distribusiKategori.lambat += 1;
    else if (item.jumlahNapasPerMenit <= 20) distribusiKategori.normal += 1;
    else distribusiKategori.cepat += 1;

    kondisiBuckets[item.kondisi].push(item.jumlahNapasPerMenit);
  }

  const rataPerKondisi = {
    istirahat: {
      jumlah: kondisiBuckets.istirahat.length,
      rataRata:
        kondisiBuckets.istirahat.length > 0
          ? Math.round(
              kondisiBuckets.istirahat.reduce((s, n) => s + n, 0) / kondisiBuckets.istirahat.length
            )
          : null,
    },
    'setelah-aktivitas': {
      jumlah: kondisiBuckets['setelah-aktivitas'].length,
      rataRata:
        kondisiBuckets['setelah-aktivitas'].length > 0
          ? Math.round(
              kondisiBuckets['setelah-aktivitas'].reduce((s, n) => s + n, 0) /
                kondisiBuckets['setelah-aktivitas'].length
            )
          : null,
    },
    'tarik-napas-dalam': {
      jumlah: kondisiBuckets['tarik-napas-dalam'].length,
      rataRata:
        kondisiBuckets['tarik-napas-dalam'].length > 0
          ? Math.round(
              kondisiBuckets['tarik-napas-dalam'].reduce((s, n) => s + n, 0) /
                kondisiBuckets['tarik-napas-dalam'].length
            )
          : null,
    },
  };

  return {
    kelas,
    totalSiswa: siswaList.length,
    siswaSudahMengukur,
    totalPengukuran,
    rataKelasNapasPerMenit,
    distribusiKategori,
    rataPerKondisi,
    perSiswa,
    semuaPengukuran,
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
  sekolah: string;
  kelasId: string;
  kelasIds: string[];
}> {
  const kelasList = await getAllKelas(guruId);
  const kelasIds = kelasList.map((k) => k.id);
  // Guru bawaan lama tetap menunjuk kelas demo; guru hasil CRUD admin yang
  // belum diampu kelas TIDAK boleh otomatis mewarisi kelas demo.
  const isDefaultGuru = guruId === DEFAULT_GURU_ID;
  const primaryKelasId =
    kelasIds[0] || (isDefaultGuru ? DEFAULT_GURU_ACCOUNT.defaultKelasId : '');
  const primaryKelasRecord = primaryKelasId
    ? await getKelasById(primaryKelasId)
    : null;
  const guruRecord = (await loadAllGuruRecords()).find((g) => g.id === guruId);

  return {
    guruId,
    nama: guruRecord?.nama || primaryKelasRecord?.guruNama || DEFAULT_GURU_ACCOUNT.nama,
    sekolah:
      guruRecord?.sekolah || primaryKelasRecord?.sekolah || DEFAULT_GURU_ACCOUNT.sekolah,
    kelasId: primaryKelasId,
    kelasIds:
      kelasIds.length > 0
        ? kelasIds
        : isDefaultGuru
          ? [DEFAULT_GURU_ACCOUNT.defaultKelasId]
          : [],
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
    const found = await loadSiswaDocFromFirestore(db, siswaId, true);
    if (!found || !found.isActive || found.status === 'nonaktif') {
      return null;
    }
    return found;
  }

  const store = getMemoryStore();
  const found = store.siswaMap.get(siswaId) ?? null;
  if (!found || !found.isActive || found.status === 'nonaktif') {
    return null;
  }
  return found;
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

function toSiswaDemo(s: SiswaRecord): SiswaDemo {
  return {
    id: s.id,
    nama: s.nama,
    kodeAkses: s.kodeAkses,
    status: s.status,
    isActive: s.isActive !== false && s.status !== 'nonaktif',
    xpTotal: s.xpTotal,
    modulSelesai: countModulSelesai(s),
    jumlahPengukuran: s.pengukuranNapas.length,
  };
}

function toKelasDemoFromMemory(kelas: KelasRecord): KelasDemo {
  const store = getMemoryStore();
  const siswaList: SiswaDemo[] = kelas.siswaIds
    .map((id) => store.siswaMap.get(id))
    .filter((s): s is SiswaRecord => Boolean(s))
    .map(toSiswaDemo);

  return {
    id: kelas.id,
    namaKelas: kelas.namaKelas,
    sekolah: kelas.sekolah || DEFAULT_SEKOLAH,
    kodeKelas: kelas.kodeKelas,
    guruId: kelas.guruId,
    siswaList,
  };
}

async function toKelasDemoFromFirestore(db: FirestoreLike, kelas: KelasRecord): Promise<KelasDemo> {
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

  const siswaRecords = siswaSnap.docs.map((doc) =>
    deserializeSiswaFromFirestore(doc.id, doc.data(), pengukuranBySiswa.get(doc.id) ?? [])
  );
  const ordered = orderSiswaByKelasIds(kelas, siswaRecords);

  return {
    id: kelas.id,
    namaKelas: kelas.namaKelas,
    sekolah: kelas.sekolah || DEFAULT_SEKOLAH,
    kodeKelas: kelas.kodeKelas,
    guruId: kelas.guruId,
    siswaList: ordered.map(toSiswaDemo),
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

export async function getAllKelas(
  guruId: string,
  allowedKelasIds?: readonly string[]
): Promise<KelasDemo[]> {
  const allowedSet =
    allowedKelasIds && allowedKelasIds.length > 0 ? new Set(allowedKelasIds) : null;

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.KELAS)
      .where('guruId', '==', guruId)
      .get();

    const kelasRecords = snap.docs
      .map((doc) => deserializeKelasFromFirestore(doc.id, doc.data()))
      .filter((k) => (!allowedSet ? true : allowedSet.has(k.id)));
    return Promise.all(kelasRecords.map((kelas) => toKelasDemoFromFirestore(db, kelas)));
  }

  const store = getMemoryStore();
  return [...store.kelasMap.values()]
    .filter((k) => k.guruId === guruId && (!allowedSet || allowedSet.has(k.id)))
    .map(toKelasDemoFromMemory);
}

export async function createKelas(
  guruId: string,
  namaKelas: string,
  sekolah?: string,
  guruNama?: string
): Promise<KelasDemo> {
  let kodeKelas: string;
  do {
    kodeKelas = genCode(6);
  } while (await getKelasByKode(kodeKelas));

  let resolvedSekolah = (sekolah ?? '').trim();
  let resolvedGuruNama = (guruNama ?? '').trim();
  if (!resolvedSekolah || !resolvedGuruNama) {
    const existing = await getAllKelas(guruId);
    if (!resolvedSekolah) {
      resolvedSekolah = existing[0]?.sekolah || DEFAULT_SEKOLAH;
    }
    if (!resolvedGuruNama) {
      const firstRec = existing[0] ? await getKelasById(existing[0].id) : null;
      resolvedGuruNama = firstRec?.guruNama || DEFAULT_GURU_ACCOUNT.nama;
    }
  }

  const kelas: KelasRecord = {
    id: `kls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    namaKelas: namaKelas.trim(),
    sekolah: resolvedSekolah,
    kodeKelas,
    guruId,
    guruNama: resolvedGuruNama,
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
      sekolah: kelas.sekolah,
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

    const [siswaSnap, pengukuranSnap, jawabanSnap, soalGuruSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.SISWA).where('kelasId', '==', kelasId).get(),
      db.collection(FIRESTORE_COLLECTIONS.PENGUKURAN).where('kelasId', '==', kelasId).get(),
      db.collection(FIRESTORE_COLLECTIONS.JAWABAN_KUIS).where('kelasId', '==', kelasId).get(),
      db.collection(FIRESTORE_COLLECTIONS.SOAL_GURU).where('kelasId', '==', kelasId).get(),
    ]);

    await Promise.all([
      ...siswaSnap.docs.map((d) => d.ref.delete()),
      ...pengukuranSnap.docs.map((d) => d.ref.delete()),
      ...jawabanSnap.docs.map((d) => d.ref.delete()),
      ...soalGuruSnap.docs.map((d) => d.ref.delete()),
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
  store.jawabanKuis = store.jawabanKuis.filter((rec) => rec.kelasId !== kelasId);
  store.soalGuru = store.soalGuru.filter((q) => q.kelasId !== kelasId);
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
      isActive: true,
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

    return toSiswaDemo(siswa);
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
    isActive: true,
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
  return toSiswaDemo(siswa);
}

/**
 * Menonaktifkan satu siswa tanpa menghapus riwayat data belajarnya.
 * Siswa yang dinonaktifkan tidak dapat login kembali sampai diaktifkan ulang.
 */
export async function deactivateSiswa(
  kelasId: string,
  siswaId: string,
  guruId: string
): Promise<{ success: boolean; siswa?: SiswaDemo; error?: string }> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    if (!isValidDocId(kelasId) || !isValidDocId(siswaId)) {
      return { success: false, error: 'ID kelas atau siswa tidak valid.' };
    }

    const kelasSnap = await db.collection(FIRESTORE_COLLECTIONS.KELAS).doc(kelasId).get();
    if (!kelasSnap.exists) return { success: false, error: 'Kelas tidak ditemukan.' };
    const kelas = deserializeKelasFromFirestore(kelasSnap.id, kelasSnap.data() ?? {});
    if (kelas.guruId !== guruId) {
      return { success: false, error: 'Anda tidak memiliki izin mengelola kelas ini.' };
    }

    const siswa = await loadSiswaDocFromFirestore(db, siswaId, true);
    if (!siswa || siswa.kelasId !== kelas.id) {
      return { success: false, error: 'Siswa tidak ditemukan di kelas ini.' };
    }

    siswa.isActive = false;
    siswa.status = 'nonaktif';

    await db
      .collection(FIRESTORE_COLLECTIONS.SISWA)
      .doc(siswa.id)
      .set(serializeSiswaForFirestore(siswa));

    return { success: true, siswa: toSiswaDemo(siswa) };
  }

  const store = getMemoryStore();
  const kelas = store.kelasMap.get(kelasId);
  if (!kelas) return { success: false, error: 'Kelas tidak ditemukan.' };
  if (kelas.guruId !== guruId) {
    return { success: false, error: 'Anda tidak memiliki izin mengelola kelas ini.' };
  }

  const siswa = store.siswaMap.get(siswaId);
  if (!siswa || siswa.kelasId !== kelas.id) {
    return { success: false, error: 'Siswa tidak ditemukan di kelas ini.' };
  }

  siswa.isActive = false;
  siswa.status = 'nonaktif';
  return { success: true, siswa: toSiswaDemo(siswa) };
}

/**
 * Mereset seluruh progres belajar satu siswa saja (XP, streak, topik selesai,
 * nilai kuis, pengukuran napas, proyek akhir, dan lencana). Data siswa lain
 * di kelas tidak tersentuh.
 */
export async function resetSiswaProgress(
  kelasId: string,
  siswaId: string,
  guruId: string
): Promise<{ success: boolean; siswa?: SiswaDemo; error?: string }> {
  const applyReset = (siswa: SiswaRecord): void => {
    siswa.xpTotal = 0;
    siswa.streakCount = 0;
    siswa.lastActiveAt = null;
    siswa.status = siswa.isActive ? 'belum-login' : 'nonaktif';
    siswa.completedTopics = {};
    siswa.quizAttempts = [];
    siswa.quizBestXpByModul = {};
    siswa.pengukuranNapas = [];
    siswa.pengukuranRewardedKondisi = [];
    siswa.proyekAkhir = null;
    siswa.proyekAkhirRewarded = false;
    siswa.badgeIds = [];
  };

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    if (!isValidDocId(kelasId) || !isValidDocId(siswaId)) {
      return { success: false, error: 'ID kelas atau siswa tidak valid.' };
    }

    const kelasSnap = await db.collection(FIRESTORE_COLLECTIONS.KELAS).doc(kelasId).get();
    if (!kelasSnap.exists) return { success: false, error: 'Kelas tidak ditemukan.' };
    const kelas = deserializeKelasFromFirestore(kelasSnap.id, kelasSnap.data() ?? {});
    if (kelas.guruId !== guruId) {
      return { success: false, error: 'Anda tidak memiliki izin mengelola kelas ini.' };
    }

    const siswa = await loadSiswaDocFromFirestore(db, siswaId, false);
    if (!siswa || siswa.kelasId !== kelas.id) {
      return { success: false, error: 'Siswa tidak ditemukan di kelas ini.' };
    }

    applyReset(siswa);

    const [pengukuranSnap, jawabanSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.PENGUKURAN).where('siswaId', '==', siswa.id).get(),
      db.collection(FIRESTORE_COLLECTIONS.JAWABAN_KUIS).where('siswaId', '==', siswa.id).get(),
    ]);

    await Promise.all([
      db
        .collection(FIRESTORE_COLLECTIONS.SISWA)
        .doc(siswa.id)
        .set(serializeSiswaForFirestore(siswa)),
      ...pengukuranSnap.docs.map((doc) => doc.ref.delete()),
      ...jawabanSnap.docs.map((doc) => doc.ref.delete()),
    ]);

    return { success: true, siswa: toSiswaDemo(siswa) };
  }

  const store = getMemoryStore();
  const kelas = store.kelasMap.get(kelasId);
  if (!kelas) return { success: false, error: 'Kelas tidak ditemukan.' };
  if (kelas.guruId !== guruId) {
    return { success: false, error: 'Anda tidak memiliki izin mengelola kelas ini.' };
  }

  const siswa = store.siswaMap.get(siswaId);
  if (!siswa || siswa.kelasId !== kelas.id) {
    return { success: false, error: 'Siswa tidak ditemukan di kelas ini.' };
  }

  applyReset(siswa);
  store.jawabanKuis = store.jawabanKuis.filter((rec) => rec.siswaId !== siswa.id);
  return { success: true, siswa: toSiswaDemo(siswa) };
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

    const [pengukuranSnap, jawabanSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.PENGUKURAN).where('siswaId', '==', siswaId).get(),
      db.collection(FIRESTORE_COLLECTIONS.JAWABAN_KUIS).where('siswaId', '==', siswaId).get(),
    ]);
    for (const doc of pengukuranSnap.docs) {
      ops.push(doc.ref.delete());
    }
    for (const doc of jawabanSnap.docs) {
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
  store.jawabanKuis = store.jawabanKuis.filter((rec) => rec.siswaId !== siswaId);
  return kelas.siswaIds.length < before;
}

export async function isSiswaDeactivatedForLogin(
  kodeKelas: string,
  kodeAkses: string
): Promise<boolean> {
  const normalizedKelas = kodeKelas.toUpperCase().trim();
  const targetCode = kodeAkses.toUpperCase().trim();
  if (!normalizedKelas || !targetCode) return false;

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const kelasSnap = await db
      .collection(FIRESTORE_COLLECTIONS.KELAS)
      .where('kodeKelas', '==', normalizedKelas)
      .limit(1)
      .get();
    if (kelasSnap.empty) return false;

    const kelas = deserializeKelasFromFirestore(kelasSnap.docs[0].id, kelasSnap.docs[0].data());
    const siswaSnap = await db
      .collection(FIRESTORE_COLLECTIONS.SISWA)
      .where('kelasId', '==', kelas.id)
      .get();

    const matchedDoc = siswaSnap.docs.find(
      (d) => String(d.data().kodeAkses || '').toUpperCase().trim() === targetCode
    );
    if (!matchedDoc) return false;
    const siswa = deserializeSiswaFromFirestore(matchedDoc.id, matchedDoc.data());
    return !siswa.isActive || siswa.status === 'nonaktif';
  }

  const store = getMemoryStore();
  const kelas = [...store.kelasMap.values()].find((k) => k.kodeKelas === normalizedKelas);
  if (!kelas) return false;

  for (const siswaId of kelas.siswaIds) {
    const siswa = store.siswaMap.get(siswaId);
    if (siswa && siswa.kodeAkses === targetCode) {
      return !siswa.isActive || siswa.status === 'nonaktif';
    }
  }
  return false;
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
    if (!siswa.isActive || siswa.status === 'nonaktif') {
      return null;
    }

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
      if (!siswa.isActive || siswa.status === 'nonaktif') {
        return null;
      }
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

export async function getKelasPengukuranRecap(kelasId?: string): Promise<KelasPengukuranRecap> {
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

    return buildKelasPengukuranRecap(kelas, orderSiswaByKelasIds(kelas, siswaList));
  }

  const store = getMemoryStore();
  const kelas =
    (kelasId ? store.kelasMap.get(kelasId) : undefined) ||
    store.kelasMap.get(DEFAULT_KELAS_ID) ||
    [...store.kelasMap.values()][0]!;

  const siswaList = kelas.siswaIds
    .map((id) => store.siswaMap.get(id))
    .filter((s): s is SiswaRecord => Boolean(s));

  return buildKelasPengukuranRecap(kelas, siswaList);
}

export async function getJawabanKuisByKelas(kelasId: string): Promise<QuizAnswerRecord[]> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.JAWABAN_KUIS)
      .where('kelasId', '==', kelasId)
      .get();
    return snap.docs
      .map((doc) => deserializeJawabanKuisFromFirestore(doc.id, doc.data()))
      .filter((item): item is QuizAnswerRecord => Boolean(item))
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  return getMemoryStore()
    .jawabanKuis.filter((rec) => rec.kelasId === kelasId)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

export async function getJawabanKuisBySiswa(siswaId: string): Promise<QuizAnswerRecord[]> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.JAWABAN_KUIS)
      .where('siswaId', '==', siswaId)
      .get();
    return snap.docs
      .map((doc) => deserializeJawabanKuisFromFirestore(doc.id, doc.data()))
      .filter((item): item is QuizAnswerRecord => Boolean(item))
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  return getMemoryStore()
    .jawabanKuis.filter((rec) => rec.siswaId === siswaId)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

// ─────────────────────────────────────────────────────────────────────────────
// BANK SOAL GURU (pulmoedu_soal_guru) & PENGGABUNGAN KUIS SISWA
// ─────────────────────────────────────────────────────────────────────────────

export async function getTeacherQuestionsByKelas(
  kelasId: string,
  options?: { modulId?: ModulId; activeOnly?: boolean }
): Promise<TeacherQuestionRecord[]> {
  const cleanKelasId = kelasId.trim();
  if (!cleanKelasId) return [];

  const filterAndSort = (items: TeacherQuestionRecord[]): TeacherQuestionRecord[] =>
    items
      .filter((q) => {
        if (options?.modulId && q.modulId !== options.modulId) return false;
        if (options?.activeOnly && !q.aktif) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const snap = await db
      .collection(FIRESTORE_COLLECTIONS.SOAL_GURU)
      .where('kelasId', '==', cleanKelasId)
      .get();
    const list = snap.docs
      .map((doc) => deserializeTeacherQuestionFromFirestore(doc.id, doc.data()))
      .filter((q): q is TeacherQuestionRecord => Boolean(q));
    return filterAndSort(list);
  }

  const list = getMemoryStore().soalGuru.filter((q) => q.kelasId === cleanKelasId);
  return filterAndSort(list);
}

export async function createTeacherQuestion(
  input: CreateTeacherQuestionInput
): Promise<TeacherQuestionRecord> {
  const guide = KONSEP_CATALOG[input.konsepId];
  const nowIso = new Date().toISOString();
  const validLetters: OptionLetter[] = ['A', 'B', 'C', 'D'];
  const pilihanByLetter = new Map<OptionLetter, string>();
  for (const opt of input.pilihan) {
    pilihanByLetter.set(opt.id, opt.teks.trim());
  }

  const record: TeacherQuestionRecord = {
    id: `sg-m${input.modulId}-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    kelasId: input.kelasId.trim(),
    guruId: input.guruId.trim(),
    modulId: input.modulId,
    konsepId: input.konsepId,
    konsepLabel: guide.label,
    pertanyaan: input.pertanyaan.trim(),
    pilihan: validLetters.map((letter) => ({
      id: letter,
      teks: pilihanByLetter.get(letter) ?? '',
    })),
    kunciJawaban: input.kunciJawaban,
    penjelasan: input.penjelasan?.trim() || guide.penjelasanSingkat,
    aktif: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    await db
      .collection(FIRESTORE_COLLECTIONS.SOAL_GURU)
      .doc(record.id)
      .set(serializeTeacherQuestionForFirestore(record));
    return record;
  }

  getMemoryStore().soalGuru.unshift(record);
  return record;
}

export async function setTeacherQuestionActive(
  kelasId: string,
  questionId: string,
  guruId: string,
  aktif: boolean
): Promise<{ success: boolean; question?: TeacherQuestionRecord; error?: string }> {
  const cleanKelasId = kelasId.trim();
  const cleanQId = questionId.trim();
  const nowIso = new Date().toISOString();

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    if (!isValidDocId(cleanKelasId) || !isValidDocId(cleanQId)) {
      return { success: false, error: 'ID kelas atau soal tidak valid.' };
    }

    const kelasSnap = await db.collection(FIRESTORE_COLLECTIONS.KELAS).doc(cleanKelasId).get();
    if (!kelasSnap.exists) return { success: false, error: 'Kelas tidak ditemukan.' };
    const kelas = deserializeKelasFromFirestore(kelasSnap.id, kelasSnap.data() ?? {});
    if (kelas.guruId !== guruId) {
      return { success: false, error: 'Anda tidak memiliki izin mengelola bank soal kelas ini.' };
    }

    const docRef = db.collection(FIRESTORE_COLLECTIONS.SOAL_GURU).doc(cleanQId);
    const snap = await docRef.get();
    if (!snap.exists) return { success: false, error: 'Soal guru tidak ditemukan.' };
    const existing = deserializeTeacherQuestionFromFirestore(snap.id, snap.data() ?? {});
    if (!existing || existing.kelasId !== kelas.id) {
      return { success: false, error: 'Soal guru tidak ditemukan di kelas ini.' };
    }

    const updated: TeacherQuestionRecord = {
      ...existing,
      aktif,
      updatedAt: nowIso,
    };
    await docRef.set(serializeTeacherQuestionForFirestore(updated));
    return { success: true, question: updated };
  }

  const store = getMemoryStore();
  const kelas = store.kelasMap.get(cleanKelasId);
  if (!kelas) return { success: false, error: 'Kelas tidak ditemukan.' };
  if (kelas.guruId !== guruId) {
    return { success: false, error: 'Anda tidak memiliki izin mengelola bank soal kelas ini.' };
  }

  const idx = store.soalGuru.findIndex(
    (q) => q.id === cleanQId && q.kelasId === kelas.id
  );
  if (idx === -1) {
    return { success: false, error: 'Soal guru tidak ditemukan di kelas ini.' };
  }

  const updated: TeacherQuestionRecord = {
    ...store.soalGuru[idx],
    aktif,
    updatedAt: nowIso,
  };
  store.soalGuru[idx] = updated;
  return { success: true, question: updated };
}

/**
 * Menggabungkan bank soal bawaan (5 soal per modul) dengan soal buatan guru yang berstatus
 * aktif untuk kelas siswa tersebut pada modul terkait.
 */
export async function getMergedQuizForStudent(
  kelasId: string,
  modulId: string
): Promise<{ judulKuis: string; soalList: QuizQuestion[] } | null> {
  const base = QUIZ_DATA[modulId];
  if (!base) return null;

  const builtInQuestions: QuizQuestion[] = base.soalList.map((s) => ({
    ...s,
    sumber: 'bawaan',
  }));

  if (
    modulId !== '1' &&
    modulId !== '2' &&
    modulId !== '3' &&
    modulId !== '4' &&
    modulId !== '5'
  ) {
    return { judulKuis: base.judulKuis, soalList: builtInQuestions };
  }

  const teacherQuestions = await getTeacherQuestionsByKelas(kelasId, {
    modulId,
    activeOnly: true,
  });

  // Tampilkan soal guru berurutan dari yang lebih dulu dibuat agar urutan stabil saat dikerjakan siswa
  const orderedTeacherQuestions = [...teacherQuestions]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(teacherQuestionToQuizQuestion);

  return {
    judulKuis: base.judulKuis,
    soalList: [...builtInQuestions, ...orderedTeacherQuestions],
  };
}

export async function getKelasMisconceptionAnalytics(
  kelasId?: string
): Promise<KelasMisconceptionAnalytics & { kelas: KelasRecord }> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const kelas =
      (await resolveTargetKelasFromFirestore(db, kelasId)) ||
      createInitialState().kelasMap.get(DEFAULT_KELAS_ID)!;

    const [siswaSnap, jawabanSnap, soalGuruSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.SISWA).where('kelasId', '==', kelas.id).get(),
      db.collection(FIRESTORE_COLLECTIONS.JAWABAN_KUIS).where('kelasId', '==', kelas.id).get(),
      db.collection(FIRESTORE_COLLECTIONS.SOAL_GURU).where('kelasId', '==', kelas.id).get(),
    ]);

    const siswaList = siswaSnap.docs.map((doc) =>
      deserializeSiswaFromFirestore(doc.id, doc.data())
    );
    const orderedSiswa = orderSiswaByKelasIds(kelas, siswaList);
    const records = jawabanSnap.docs
      .map((doc) => deserializeJawabanKuisFromFirestore(doc.id, doc.data()))
      .filter((item): item is QuizAnswerRecord => Boolean(item));
    const extraQuestions: ExtraQuestionMeta[] = soalGuruSnap.docs
      .map((doc) => deserializeTeacherQuestionFromFirestore(doc.id, doc.data()))
      .filter((q): q is TeacherQuestionRecord => Boolean(q))
      .map((q) => ({ modulId: q.modulId, soal: teacherQuestionToQuizQuestion(q) }));

    return {
      kelas,
      ...aggregateKelasMisconceptions(records, orderedSiswa, { extraQuestions }),
    };
  }

  const store = getMemoryStore();
  const kelas =
    (kelasId ? store.kelasMap.get(kelasId) : undefined) ||
    store.kelasMap.get(DEFAULT_KELAS_ID) ||
    [...store.kelasMap.values()][0]!;

  const siswaList = kelas.siswaIds
    .map((id) => store.siswaMap.get(id))
    .filter((s): s is SiswaRecord => Boolean(s));
  const records = store.jawabanKuis.filter((rec) => rec.kelasId === kelas.id);
  const extraQuestions: ExtraQuestionMeta[] = store.soalGuru
    .filter((q) => q.kelasId === kelas.id)
    .map((q) => ({ modulId: q.modulId, soal: teacherQuestionToQuizQuestion(q) }));

  return {
    kelas,
    ...aggregateKelasMisconceptions(records, siswaList, { extraQuestions }),
  };
}

export async function getSiswaRemedialConcepts(siswaId: string): Promise<StudentRemedialItem[]> {
  const records = await getJawabanKuisBySiswa(siswaId);
  return getStudentRemedialRecommendations(records);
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

    const mergedQuiz = await getMergedQuizForStudent(siswa.kelasId, modulId);
    const result = applyQuizAttempt(
      siswa,
      modulId,
      kuisId,
      jawaban,
      durasiDetik,
      mergedQuiz?.soalList
    );
    if (result.success) {
      await Promise.all([
        db
          .collection(FIRESTORE_COLLECTIONS.SISWA)
          .doc(siswa.id)
          .set(serializeSiswaForFirestore(siswa)),
        ...result.answerRecords.map((rec) =>
          db
            .collection(FIRESTORE_COLLECTIONS.JAWABAN_KUIS)
            .doc(rec.id)
            .set(serializeJawabanKuisForFirestore(rec))
        ),
      ]);
    }
    const { answerRecords: _recorded, ...publicResult } = result;
    return publicResult;
  }

  const store = getMemoryStore();
  const siswa = store.siswaMap.get(siswaId);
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
  const mergedQuiz = await getMergedQuizForStudent(siswa.kelasId, modulId);
  const result = applyQuizAttempt(
    siswa,
    modulId,
    kuisId,
    jawaban,
    durasiDetik,
    mergedQuiz?.soalList
  );
  if (result.success && result.answerRecords.length > 0) {
    store.jawabanKuis.push(...result.answerRecords);
  }
  const { answerRecords: _recorded, ...publicResult } = result;
  return publicResult;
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

// ─────────────────────────────────────────────────────────────────────────────
// SUPER ADMIN: CRUD GURU (pulmoedu_guru), CRUD SISWA LINTAS KELAS, MONITORING
// ─────────────────────────────────────────────────────────────────────────────

function hashGuruAccessCode(code: string): string {
  return crypto.createHash('sha256').update(code.trim(), 'utf-8').digest('hex');
}

function serializeGuruForFirestore(guru: GuruRecord): Record<string, unknown> {
  return {
    id: guru.id,
    nama: guru.nama,
    sekolah: guru.sekolah,
    kodeAksesHash: guru.kodeAksesHash,
    isActive: guru.isActive !== false,
    createdAt: guru.createdAt,
    updatedAt: guru.updatedAt,
  };
}

function deserializeGuruFromFirestore(
  id: string,
  data: Record<string, unknown>
): GuruRecord {
  const nowIso = new Date().toISOString();
  return {
    id: typeof data.id === 'string' && data.id ? data.id : id,
    nama: typeof data.nama === 'string' && data.nama.trim() ? data.nama : 'Guru',
    sekolah:
      typeof data.sekolah === 'string' && data.sekolah.trim()
        ? data.sekolah
        : DEFAULT_SEKOLAH,
    kodeAksesHash:
      typeof data.kodeAksesHash === 'string' && data.kodeAksesHash
        ? data.kodeAksesHash
        : null,
    isActive: data.isActive !== false,
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : nowIso,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : nowIso,
  };
}

async function loadAllKelasRecords(): Promise<KelasRecord[]> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const snap = await db.collection(FIRESTORE_COLLECTIONS.KELAS).get();
    return snap.docs.map((doc) => deserializeKelasFromFirestore(doc.id, doc.data()));
  }
  return [...getMemoryStore().kelasMap.values()];
}

async function loadAllGuruRecords(): Promise<GuruRecord[]> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const snap = await db.collection(FIRESTORE_COLLECTIONS.GURU).get();
    return snap.docs.map((doc) => deserializeGuruFromFirestore(doc.id, doc.data()));
  }
  return [...getMemoryStore().guruMap.values()];
}

async function persistGuruRecord(guru: GuruRecord): Promise<void> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    await db
      .collection(FIRESTORE_COLLECTIONS.GURU)
      .doc(guru.id)
      .set(serializeGuruForFirestore(guru));
    return;
  }
  getMemoryStore().guruMap.set(guru.id, guru);
}

async function persistKelasRecord(kelas: KelasRecord): Promise<void> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    await db
      .collection(FIRESTORE_COLLECTIONS.KELAS)
      .doc(kelas.id)
      .set(serializeKelasForFirestore(kelas));
    return;
  }
  getMemoryStore().kelasMap.set(kelas.id, kelas);
}

async function persistSiswaRecord(siswa: SiswaRecord): Promise<void> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    await db
      .collection(FIRESTORE_COLLECTIONS.SISWA)
      .doc(siswa.id)
      .set(serializeSiswaForFirestore(siswa));
    return;
  }
  getMemoryStore().siswaMap.set(siswa.id, siswa);
}

/**
 * Daftar guru untuk super admin. Menggabungkan record `pulmoedu_guru`
 * dengan guru turunan dari kelas yang sudah ada (mis. guru-demo/Ibu Sari
 * dari data lama yang belum punya record), agar tidak ada guru yang hilang
 * dari daftar hanya karena koleksi barunya masih kosong.
 */
export async function getAllGuruAdmin(): Promise<GuruAdminView[]> {
  const [guruRecords, kelasList, siswaList] = await Promise.all([
    loadAllGuruRecords(),
    loadAllKelasRecords(),
    getAllSiswaAdmin(),
  ]);
  const jumlahSiswaByKelas = new Map<string, number>();
  for (const siswa of siswaList) {
    jumlahSiswaByKelas.set(siswa.kelasId, (jumlahSiswaByKelas.get(siswa.kelasId) ?? 0) + 1);
  }

  const byId = new Map<string, GuruRecord>();
  for (const guru of guruRecords) byId.set(guru.id, guru);
  for (const kelas of kelasList) {
    if (!byId.has(kelas.guruId)) {
      byId.set(kelas.guruId, {
        id: kelas.guruId,
        nama: kelas.guruNama || DEFAULT_GURU_ACCOUNT.nama,
        sekolah: kelas.sekolah || DEFAULT_SEKOLAH,
        kodeAksesHash: null,
        isActive: true,
        createdAt: '',
        updatedAt: '',
      });
    }
  }
  if (!byId.has(DEFAULT_GURU_ID)) {
    byId.set(DEFAULT_GURU_ID, {
      id: DEFAULT_GURU_ID,
      nama: DEFAULT_GURU_ACCOUNT.nama,
      sekolah: DEFAULT_GURU_ACCOUNT.sekolah,
      kodeAksesHash: null,
      isActive: true,
      createdAt: '',
      updatedAt: '',
    });
  }

  return [...byId.values()]
    .map((guru) => {
      const kelasDiampu = kelasList.filter((k) => k.guruId === guru.id);
      return {
        id: guru.id,
        nama: guru.nama,
        sekolah: guru.sekolah,
        isActive: guru.isActive !== false,
        kelasIds: kelasDiampu.map((k) => k.id),
        kelasList: kelasDiampu.map((k) => ({
          id: k.id,
          namaKelas: k.namaKelas,
          sekolah: k.sekolah,
          kodeKelas: k.kodeKelas,
          jumlahSiswa: jumlahSiswaByKelas.get(k.id) ?? k.siswaIds.length,
        })),
        punyaKodeAkses: Boolean(guru.kodeAksesHash),
        isDefault: guru.id === DEFAULT_GURU_ID,
        createdAt: guru.createdAt || null,
        updatedAt: guru.updatedAt || null,
      } satisfies GuruAdminView;
    })
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

async function applyGuruKelasAssignment(
  guru: GuruRecord,
  kelasIds: string[]
): Promise<void> {
  const kelasList = await loadAllKelasRecords();
  const targetIds = new Set(kelasIds);
  const writes: Promise<void>[] = [];
  for (const kelas of kelasList) {
    if (targetIds.has(kelas.id) && kelas.guruId !== guru.id) {
      kelas.guruId = guru.id;
      kelas.guruNama = guru.nama;
      writes.push(persistKelasRecord(kelas));
    } else if (targetIds.has(kelas.id) && kelas.guruNama !== guru.nama) {
      kelas.guruNama = guru.nama;
      writes.push(persistKelasRecord(kelas));
    } else if (!targetIds.has(kelas.id) && kelas.guruId === guru.id && guru.id !== DEFAULT_GURU_ID) {
      // Kelas yang dilepas dari guru ini kembali ke guru bawaan agar tidak
      // yatim (tetap bisa diakses portal guru lama).
      kelas.guruId = DEFAULT_GURU_ID;
      kelas.guruNama = DEFAULT_GURU_ACCOUNT.nama;
      writes.push(persistKelasRecord(kelas));
    }
  }
  await Promise.all(writes);
}

export async function createGuruAdmin(input: {
  nama: string;
  sekolah: string;
  kelasIds: string[];
}): Promise<{ guru: GuruAdminView; kodeAkses: string }> {
  const nowIso = new Date().toISOString();
  const kodeAkses = `GURU-${genCode(6)}`;
  const guru: GuruRecord = {
    id: `guru-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    nama: input.nama.trim(),
    sekolah: input.sekolah.trim() || DEFAULT_SEKOLAH,
    kodeAksesHash: hashGuruAccessCode(kodeAkses),
    isActive: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await persistGuruRecord(guru);
  await applyGuruKelasAssignment(guru, input.kelasIds);
  const view = (await getAllGuruAdmin()).find((g) => g.id === guru.id)!;
  return { guru: view, kodeAkses };
}

export async function updateGuruAdmin(
  guruId: string,
  input: { nama: string; sekolah: string; kelasIds: string[]; isActive: boolean }
): Promise<GuruAdminView | null> {
  const existing = (await loadAllGuruRecords()).find((g) => g.id === guruId);
  const nowIso = new Date().toISOString();
  const guru: GuruRecord = existing
    ? { ...existing }
    : {
        // Guru turunan data lama (belum ada record): materialisasi sekarang.
        id: guruId,
        nama: input.nama.trim(),
        sekolah: input.sekolah.trim() || DEFAULT_SEKOLAH,
        kodeAksesHash: null,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
  guru.nama = input.nama.trim();
  guru.sekolah = input.sekolah.trim() || DEFAULT_SEKOLAH;
  guru.isActive = input.isActive;
  guru.updatedAt = nowIso;
  await persistGuruRecord(guru);
  await applyGuruKelasAssignment(guru, input.kelasIds);
  return (await getAllGuruAdmin()).find((g) => g.id === guruId) ?? null;
}

export async function deleteGuruAdmin(
  guruId: string
): Promise<{ success: boolean; error?: string }> {
  if (guruId === DEFAULT_GURU_ID) {
    return {
      success: false,
      error: 'Guru bawaan (Ibu Sari) tidak dapat dihapus karena menjadi penampung kelas lama. Nonaktifkan saja bila perlu.',
    };
  }
  const kelasList = await loadAllKelasRecords();
  const writes: Promise<void>[] = [];
  for (const kelas of kelasList) {
    if (kelas.guruId === guruId) {
      kelas.guruId = DEFAULT_GURU_ID;
      kelas.guruNama = DEFAULT_GURU_ACCOUNT.nama;
      writes.push(persistKelasRecord(kelas));
    }
  }
  await Promise.all(writes);

  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    if (isValidDocId(guruId)) {
      await db.collection(FIRESTORE_COLLECTIONS.GURU).doc(guruId).delete();
    }
  } else {
    getMemoryStore().guruMap.delete(guruId);
  }
  return { success: true };
}

export async function resetGuruAccessCodeAdmin(
  guruId: string
): Promise<{ success: boolean; kodeAkses?: string; error?: string }> {
  if (guruId === DEFAULT_GURU_ID) {
    return {
      success: false,
      error: 'Kode akses guru bawaan diatur lewat TEACHER_ACCESS_CODE di server, bukan dari panel ini.',
    };
  }
  const existing = (await loadAllGuruRecords()).find((g) => g.id === guruId);
  if (!existing) return { success: false, error: 'Guru tidak ditemukan.' };
  const kodeAkses = `GURU-${genCode(6)}`;
  existing.kodeAksesHash = hashGuruAccessCode(kodeAkses);
  existing.updatedAt = new Date().toISOString();
  await persistGuruRecord(existing);
  return { success: true, kodeAkses };
}

/**
 * Mencari guru aktif berdasarkan kode akses pribadinya (hasil CRUD admin).
 * Dipakai login guru selain jalur lama TEACHER_ACCESS_CODE.
 */
export async function findGuruByAccessCode(
  kodeAkses: string
): Promise<GuruRecord | null> {
  const candidate = kodeAkses.trim();
  if (!candidate) return null;
  const hash = hashGuruAccessCode(candidate);
  const guruList = await loadAllGuruRecords();
  const found = guruList.find(
    (g) => g.kodeAksesHash && g.kodeAksesHash === hash && g.isActive !== false
  );
  return found ?? null;
}

export async function getAllKelasAdmin(): Promise<KelasRecord[]> {
  const kelasList = await loadAllKelasRecords();
  return kelasList.sort((a, b) => a.namaKelas.localeCompare(b.namaKelas, 'id'));
}

/** Seluruh siswa lintas kelas/sekolah (dengan riwayat pengukuran) untuk admin. */
export async function getAllSiswaAdmin(): Promise<SiswaRecord[]> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const [siswaSnap, pengukuranSnap] = await Promise.all([
      db.collection(FIRESTORE_COLLECTIONS.SISWA).get(),
      db.collection(FIRESTORE_COLLECTIONS.PENGUKURAN).get(),
    ]);
    const pengukuranBySiswa = new Map<string, PengukuranNapas[]>();
    for (const doc of pengukuranSnap.docs) {
      const entry = deserializePengukuranFromFirestore(doc.id, doc.data());
      const list = pengukuranBySiswa.get(entry.siswaId) ?? [];
      list.push(entry);
      pengukuranBySiswa.set(entry.siswaId, list);
    }
    return siswaSnap.docs
      .map((doc) =>
        deserializeSiswaFromFirestore(
          doc.id,
          doc.data(),
          sortPengukuranNewestFirst(pengukuranBySiswa.get(doc.id) ?? [])
        )
      )
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }
  return [...getMemoryStore().siswaMap.values()].sort((a, b) =>
    a.nama.localeCompare(b.nama, 'id')
  );
}

export async function getAllJawabanKuisAdmin(): Promise<QuizAnswerRecord[]> {
  const db = getActiveFirestore();
  if (db) {
    await ensureFirestoreSeeded(db);
    const snap = await db.collection(FIRESTORE_COLLECTIONS.JAWABAN_KUIS).get();
    return snap.docs
      .map((doc) => deserializeJawabanKuisFromFirestore(doc.id, doc.data()))
      .filter((item): item is QuizAnswerRecord => Boolean(item))
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }
  return [...getMemoryStore().jawabanKuis].sort((a, b) =>
    a.timestamp.localeCompare(b.timestamp)
  );
}

export async function updateSiswaAdmin(
  siswaId: string,
  input: { nama: string; kelasId: string; kodeAkses: string; isActive: boolean }
): Promise<{ success: boolean; siswa?: SiswaRecord; error?: string }> {
  const siswa = await getSiswaById(siswaId);
  if (!siswa) return { success: false, error: 'Siswa tidak ditemukan.' };
  const kelasList = await loadAllKelasRecords();
  const targetKelas = kelasList.find((k) => k.id === input.kelasId);
  if (!targetKelas) return { success: false, error: 'Kelas tujuan tidak ditemukan.' };

  const kodeAkses = input.kodeAkses.trim().toUpperCase();
  const semuaSiswa = await getAllSiswaAdmin();
  const bentrok = semuaSiswa.some(
    (s) =>
      s.id !== siswaId &&
      s.kelasId === targetKelas.id &&
      s.kodeAkses.toUpperCase() === kodeAkses
  );
  if (bentrok) {
    return { success: false, error: 'Kode siswa sudah dipakai siswa lain di kelas tujuan.' };
  }

  const kelasLama = kelasList.find((k) => k.id === siswa.kelasId);
  siswa.nama = input.nama.trim();
  siswa.kodeAkses = kodeAkses;
  siswa.isActive = input.isActive;
  siswa.status = input.isActive
    ? siswa.lastActiveAt
      ? 'aktif'
      : 'belum-login'
    : 'nonaktif';

  const writes: Promise<void>[] = [];
  if (kelasLama && kelasLama.id !== targetKelas.id) {
    kelasLama.siswaIds = kelasLama.siswaIds.filter((id) => id !== siswaId);
    writes.push(persistKelasRecord(kelasLama));
  }
  if (!targetKelas.siswaIds.includes(siswaId)) {
    targetKelas.siswaIds.push(siswaId);
    writes.push(persistKelasRecord(targetKelas));
  }
  siswa.kelasId = targetKelas.id;
  writes.push(persistSiswaRecord(siswa));
  await Promise.all(writes);
  return { success: true, siswa };
}

export async function setSiswaActiveAdmin(
  siswaId: string,
  isActive: boolean
): Promise<{ success: boolean; error?: string }> {
  const siswa = await getSiswaById(siswaId);
  if (!siswa) return { success: false, error: 'Siswa tidak ditemukan.' };
  siswa.isActive = isActive;
  siswa.status = isActive ? (siswa.lastActiveAt ? 'aktif' : 'belum-login') : 'nonaktif';
  await persistSiswaRecord(siswa);
  return { success: true };
}
