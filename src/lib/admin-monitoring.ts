/**
 * /src/lib/admin-monitoring.ts
 * Agregasi monitoring mendetail per murid untuk Super Admin:
 * progres modul, skor kuis, riwayat jawaban + miskonsepsi, pengukuran
 * laju napas, XP/badge/streak, proyek akhir, dan status sertifikat.
 * Murni membaca data yang sudah ada di app-store.
 */
import {
  BADGE_CATALOG,
  computeModulProgress,
  countMateriDibaca,
  countModulSelesai,
  getAllJawabanKuisAdmin,
  getAllKelasAdmin,
  getAllSiswaAdmin,
  type KelasRecord,
  type SiswaRecord,
} from '@/lib/app-store';
import { evaluateCertificateEligibility } from '@/lib/certificate';
import {
  KONSEP_CATALOG,
  getQuestionMeta,
  getStudentRemedialRecommendations,
  type QuizAnswerRecord,
} from '@/lib/misconception-analytics';
import {
  bangunModelKesiapan,
  prediksiSemuaSiswa,
  rataSkorKuis,
  type ModelNaiveBayes,
  type PrediksiSiswa,
} from '@/lib/naive-bayes';

export const JUDUL_MODUL: Record<string, string> = {
  '1': 'Organ Pernapasan',
  '2': 'Inspirasi & Ekspirasi',
  '3': 'Laju Napas & Piktogram',
  '4': 'Kesehatan Paru',
  '5': 'Proyek STEM Model Paru',
};

export interface DetailModulSiswa {
  modulId: string;
  judul: string;
  status: 'belum' | 'berlangsung' | 'selesai';
  topikSelesai: string[];
  skorTerbaik: number | null;
  rataSkor: number | null;
  jumlahPercobaan: number;
}

export interface DetailJawabanSiswa {
  id: string;
  timestamp: string;
  modulId: string;
  pertanyaan: string;
  konsepLabel: string;
  opsiDipilih: string;
  benar: boolean;
  sumber: 'bawaan' | 'guru';
}

export interface DetailMonitoringSiswa {
  siswa: SiswaRecord;
  kelas: KelasRecord | null;
  modul: DetailModulSiswa[];
  modulSelesai: number;
  materiDibaca: number;
  rataSkorKuis: number | null;
  jumlahPercobaanKuis: number;
  jawaban: DetailJawabanSiswa[];
  totalJawaban: number;
  totalBenar: number;
  akurasiJawabanPersen: number | null;
  miskonsepsi: Array<{
    konsepId: string;
    label: string;
    jumlahSalah: number;
    totalJawaban: number;
    tingkatKesalahanPersen: number;
    berulang: boolean;
    tipsIngat: string;
  }>;
  pengukuran: SiswaRecord['pengukuranNapas'];
  rataNapas: number | null;
  badgeNama: string[];
  proyekAkhir: SiswaRecord['proyekAkhir'];
  sertifikat: {
    eligible: boolean;
    completedModulCount: number;
    missingReasons: string[];
    certificateNumber: string;
  };
  prediksi: PrediksiSiswa | null;
}

export interface DataAdminLengkap {
  kelasList: KelasRecord[];
  siswaList: SiswaRecord[];
  jawabanList: QuizAnswerRecord[];
  model: ModelNaiveBayes;
  prediksiBySiswaId: Map<string, PrediksiSiswa>;
}

export async function muatDataAdminLengkap(): Promise<DataAdminLengkap> {
  const [kelasList, siswaList, jawabanList] = await Promise.all([
    getAllKelasAdmin(),
    getAllSiswaAdmin(),
    getAllJawabanKuisAdmin(),
  ]);
  const model = bangunModelKesiapan(siswaList);
  const prediksiBySiswaId = new Map(
    prediksiSemuaSiswa(model, siswaList).map((p) => [p.siswaId, p])
  );
  return { kelasList, siswaList, jawabanList, model, prediksiBySiswaId };
}

export function bangunDetailMonitoring(
  data: DataAdminLengkap,
  siswaId: string
): DetailMonitoringSiswa | null {
  const siswa = data.siswaList.find((s) => s.id === siswaId);
  if (!siswa) return null;
  const kelas = data.kelasList.find((k) => k.id === siswa.kelasId) ?? null;

  const progress = computeModulProgress(siswa);
  const modul: DetailModulSiswa[] = progress.map((p) => {
    const attempts = siswa.quizAttempts.filter((a) => a.modulId === p.modulId);
    return {
      modulId: p.modulId,
      judul: JUDUL_MODUL[p.modulId] ?? `Modul ${p.modulId}`,
      status: p.status,
      topikSelesai: siswa.completedTopics[p.modulId] ?? [],
      skorTerbaik: attempts.length ? Math.max(...attempts.map((a) => a.skor)) : null,
      rataSkor: attempts.length
        ? Math.round(attempts.reduce((sum, a) => sum + a.skor, 0) / attempts.length)
        : null,
      jumlahPercobaan: attempts.length,
    };
  });

  const jawabanSiswa = data.jawabanList.filter((j) => j.siswaId === siswaId);
  const jawaban: DetailJawabanSiswa[] = [...jawabanSiswa]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .map((j) => {
      const meta = getQuestionMeta(j.questionId);
      return {
        id: j.id,
        timestamp: j.timestamp,
        modulId: j.modulId,
        pertanyaan: meta?.soal.pertanyaan ?? `Soal ${j.questionId} (soal guru)`,
        konsepLabel: KONSEP_CATALOG[j.konsepId]?.label ?? j.konsepId,
        opsiDipilih: j.opsiDipilih,
        benar: j.benar,
        sumber: j.sumber ?? 'bawaan',
      };
    });
  const totalBenar = jawabanSiswa.filter((j) => j.benar).length;

  const remedial = getStudentRemedialRecommendations(jawabanSiswa);
  const sertifikatEval = evaluateCertificateEligibility(siswa, kelas);

  return {
    siswa,
    kelas,
    modul,
    modulSelesai: countModulSelesai(siswa),
    materiDibaca: countMateriDibaca(siswa),
    rataSkorKuis: siswa.quizAttempts.length ? Math.round(rataSkorKuis(siswa)) : null,
    jumlahPercobaanKuis: siswa.quizAttempts.length,
    jawaban,
    totalJawaban: jawabanSiswa.length,
    totalBenar,
    akurasiJawabanPersen: jawabanSiswa.length
      ? Math.round((totalBenar / jawabanSiswa.length) * 100)
      : null,
    miskonsepsi: remedial.map((r) => ({
      konsepId: r.konsepId,
      label: r.label,
      jumlahSalah: r.jumlahSalah,
      totalJawaban: r.totalJawaban,
      tingkatKesalahanPersen: r.totalJawaban
        ? Math.round((r.jumlahSalah / r.totalJawaban) * 100)
        : 0,
      berulang: r.berulang,
      tipsIngat: r.guide.tipsIngat,
    })),
    pengukuran: [...siswa.pengukuranNapas].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    rataNapas: siswa.pengukuranNapas.length
      ? Math.round(
          (siswa.pengukuranNapas.reduce((sum, p) => sum + p.jumlahNapasPerMenit, 0) /
            siswa.pengukuranNapas.length) *
            10
        ) / 10
      : null,
    badgeNama: siswa.badgeIds
      .map((kode) => BADGE_CATALOG[kode]?.nama)
      .filter((nama): nama is string => Boolean(nama)),
    proyekAkhir: siswa.proyekAkhir,
    sertifikat: {
      eligible: sertifikatEval.eligible,
      completedModulCount: sertifikatEval.completedModulCount,
      missingReasons: sertifikatEval.missingReasons,
      certificateNumber: sertifikatEval.certificateNumber,
    },
    prediksi: data.prediksiBySiswaId.get(siswaId) ?? null,
  };
}
