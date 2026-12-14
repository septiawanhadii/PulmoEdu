/**
 * /src/types/index.ts
 * TypeScript Interfaces — Pulmo Edu
 * 
 * SATU-SATUNYA SUMBER KEBENARAN TIPE DATA APLIKASI.
 */

export interface Siswa {
  id: string;                 // Firebase Auth uid
  createdAt: string;          // ISO 8601
  updatedAt: string;
  nama: string;
  kelasId: string;
  avatarUrl?: string;
  xpTotal: number;
  level: number;
  streakCount: number;
  lastActiveAt: string;
  badgeIds: string[];
}

export interface Guru {
  id: string;                 // Firebase Auth uid
  createdAt: string;
  updatedAt: string;
  nama: string;
  email: string;
  kelasIds: string[];
}

export interface Kelas {
  id: string;
  createdAt: string;
  updatedAt: string;
  namaKelas: string;
  sekolah?: string;
  kodeKelas: string;          // 6 karakter unik, dipakai untuk login siswa
  guruId: string;
  jumlahSiswa: number;
}

export interface ModulProgress {
  id: string;
  siswaId: string;
  modulId: '1' | '2' | '3' | '4' | '5';
  status: 'belum' | 'berlangsung' | 'selesai';
  skorRataRata?: number;
  waktuMulai?: string;
  waktuSelesai?: string;
}

export interface QuizAttempt {
  id: string;
  createdAt: string;
  siswaId: string;
  modulId: string;
  kuisId: string;
  jawaban: Array<{ soalId: string; jawabanDipilih: string; benar: boolean }>;
  skor: number;                // 0-100
  durasiDetik: number;
}

export interface PengukuranNapas {
  id: string;
  createdAt: string;
  siswaId: string;
  kelasId: string;             // denormalized, untuk query guru tanpa join
  kondisi: 'istirahat' | 'setelah-aktivitas' | 'tarik-napas-dalam';
  jumlahNapasPerMenit: number;
  metodeInput: 'manual';
}

export interface Badge {
  id: string;
  kode: string;                // mis. 'master-piktogram'
  nama: string;
  deskripsi: string;
  iconUrl: string;
  kriteria: string;            // deskripsi teks, logic sesungguhnya di Cloud Function
}

export interface LeaderboardEntry {   // dokumen denormalized, di-update via Cloud Function
  siswaId: string;
  nama: string;
  kelasId: string;
  xpTotal: number;
  avatarUrl?: string;
}

// Payload DTOs
export interface QuizAttemptPayload {
  siswaId?: string;
  modulId: string;
  kuisId: string;
  jawaban: Array<{ soalId: string; jawabanDipilih: string; benar?: boolean }>;
  durasiDetik: number;
}

export interface PengukuranNapasPayload {
  siswaId?: string;
  kelasId?: string;
  kondisi: 'istirahat' | 'setelah-aktivitas' | 'tarik-napas-dalam';
  jumlahNapasPerMenit: number;
  metodeInput: 'manual';
}

export interface ProyekAkhirPayload {
  siswaId?: string;
  komponenTerpasang: string[];
  refleksi: string;
}

export interface UserSession {
  uid: string;
  nama: string;
  role: 'siswa' | 'guru' | 'admin';
  siswaId?: string;
  guruId?: string;
  adminId?: string;
  kelasId?: string;
  kelasIds?: string[];
  sekolah?: string;
  isLoggedIn: boolean;
}
