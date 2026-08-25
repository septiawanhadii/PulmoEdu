/**
 * /src/lib/demo-store.ts
 * In-Memory Demo Store — Pulmo Edu
 *
 * Menyimpan data kelas & siswa sementara di memori server selama mode demo
 * (tanpa Firebase). Data AKAN HILANG saat server di-restart.
 *
 * Di production, semua operasi ini diarahkan ke Firestore.
 */

export interface SiswaDemo {
  id: string;
  nama: string;
  kodeAkses: string; // 4 karakter unik dalam satu kelas, contoh: A1B2
}

export interface KelasDemo {
  id: string;
  namaKelas: string;
  kodeKelas: string; // 6 karakter unik global
  guruId: string;
  siswaList: SiswaDemo[];
}

// ── Helper: Generate random alphanumeric code ──
function genCode(length: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ambiguous chars excluded (0,O,1,I)
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

// ── Seeded Demo Data — kelas KLS123 sudah ada sejak awal ──
const globalStore = (globalThis as unknown as { __pulmoEduDemoStore?: Map<string, KelasDemo> }).__pulmoEduDemoStore;

const STORE: Map<string, KelasDemo> = globalStore || new Map([
  [
    'kls-5a-merdeka',
    {
      id: 'kls-5a-merdeka',
      namaKelas: 'Kelas 5A — SD Merdeka',
      kodeKelas: 'KLS123',
      guruId: 'guru-demo',
      siswaList: [
        { id: 'siswa-01', nama: 'Adit Pratama',     kodeAkses: 'A1B2' },
        { id: 'siswa-02', nama: 'Budi Santoso',     kodeAkses: 'C3D4' },
        { id: 'siswa-03', nama: 'Citra Lestari',    kodeAkses: 'E5F6' },
        { id: 'siswa-04', nama: 'Doni Wijaya',      kodeAkses: 'G7H8' },
        { id: 'siswa-05', nama: 'Eka Putri',        kodeAkses: 'J9K1' },
      ],
    },
  ],
]);

(globalThis as unknown as { __pulmoEduDemoStore: Map<string, KelasDemo> }).__pulmoEduDemoStore = STORE;

// ── KELAS CRUD ──

export function getAllKelas(guruId: string): KelasDemo[] {
  return [...STORE.values()].filter((k) => k.guruId === guruId);
}

export function getKelasByKode(kodeKelas: string): KelasDemo | undefined {
  return [...STORE.values()].find((k) => k.kodeKelas === kodeKelas.toUpperCase());
}

export function createKelas(guruId: string, namaKelas: string): KelasDemo {
  // Generate kode unik yang belum dipakai
  let kodeKelas: string;
  do { kodeKelas = genCode(6); } while (getKelasByKode(kodeKelas));

  const kelas: KelasDemo = {
    id: `kls-${Date.now()}`,
    namaKelas: namaKelas.trim(),
    kodeKelas,
    guruId,
    siswaList: [],
  };
  STORE.set(kelas.id, kelas);
  return kelas;
}

export function deleteKelas(kelasId: string, guruId: string): boolean {
  const kelas = STORE.get(kelasId);
  if (!kelas || kelas.guruId !== guruId) return false;
  STORE.delete(kelasId);
  return true;
}

// ── SISWA CRUD ──

export function addSiswa(kelasId: string, nama: string): SiswaDemo | null {
  const kelas = STORE.get(kelasId);
  if (!kelas) return null;

  // Generate kode akses unik dalam kelas ini
  const usedCodes = new Set(kelas.siswaList.map((s) => s.kodeAkses));
  let kodeAkses: string;
  do { kodeAkses = genCode(4); } while (usedCodes.has(kodeAkses));

  const siswa: SiswaDemo = {
    id: `siswa-${Date.now()}`,
    nama: nama.trim(),
    kodeAkses,
  };
  kelas.siswaList.push(siswa);
  return siswa;
}

export function deleteSiswa(kelasId: string, siswaId: string): boolean {
  const kelas = STORE.get(kelasId);
  if (!kelas) return false;
  const before = kelas.siswaList.length;
  kelas.siswaList = kelas.siswaList.filter((s) => s.id !== siswaId);
  return kelas.siswaList.length < before;
}

export function findSiswaByKodeAkses(kodeKelas: string, kodeAkses: string): { siswa: SiswaDemo; kelas: KelasDemo } | null {
  const kelas = getKelasByKode(kodeKelas);
  if (!kelas) return null;
  const siswa = kelas.siswaList.find(
    (s) => s.kodeAkses === kodeAkses.toUpperCase().trim()
  );
  if (!siswa) return null;
  return { siswa, kelas };
}
