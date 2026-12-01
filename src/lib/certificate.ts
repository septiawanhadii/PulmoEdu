/**
 * /src/lib/certificate.ts
 * Evaluasi kelayakan & data Sertifikat Digital PulmoEdu.
 *
 * Syarat kelayakan sertifikat:
 * 1. Kelima modul (Modul 1 s/d Modul 5) berstatus selesai.
 * 2. Proyek Akhir STEM (Modul 5) sudah dikumpulkan (`proyekAkhir !== null`).
 */
import { OFFICIAL_MODULES } from '@/lib/api';
import {
  computeModulProgress,
  type KelasRecord,
  type ModulId,
  type SiswaRecord,
} from '@/lib/app-store';

export interface CertificateChecklistItem {
  id: string;
  label: string;
  selesai: boolean;
  href: string;
}

export interface CertificateEvaluation {
  eligible: boolean;
  completedModulCount: number;
  totalModulCount: number;
  missingModulIds: ModulId[];
  proyekAkhirSelesai: boolean;
  missingReasons: string[];
  checklist: CertificateChecklistItem[];
  completionDateIso: string | null;
  completionDateFormatted: string | null;
  certificateNumber: string;
  siswaNama: string;
  kelasNama: string;
  sekolahNama: string;
  guruNama: string;
  xpTotal: number;
}

const ALL_MODUL_IDS: ModulId[] = ['1', '2', '3', '4', '5'];

function formatTanggalIndonesia(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function resolveCompletionDateIso(siswa: SiswaRecord): string | null {
  const timestamps: number[] = [];

  if (siswa.proyekAkhir?.submittedAt) {
    const t = Date.parse(siswa.proyekAkhir.submittedAt);
    if (Number.isFinite(t)) timestamps.push(t);
  }

  for (const attempt of siswa.quizAttempts) {
    if (attempt.createdAt) {
      const t = Date.parse(attempt.createdAt);
      if (Number.isFinite(t)) timestamps.push(t);
    }
  }

  if (timestamps.length === 0 && siswa.lastActiveAt) {
    const t = Date.parse(siswa.lastActiveAt);
    if (Number.isFinite(t)) timestamps.push(t);
  }

  if (timestamps.length === 0) return null;
  return new Date(Math.max(...timestamps)).toISOString();
}

export function evaluateCertificateEligibility(
  siswa: SiswaRecord,
  kelas?: Pick<KelasRecord, 'namaKelas' | 'sekolah' | 'guruNama'> | null
): CertificateEvaluation {
  const progressList = computeModulProgress(siswa);
  const progressByModul = new Map(progressList.map((p) => [p.modulId, p]));

  const missingModulIds: ModulId[] = [];
  const missingReasons: string[] = [];
  const checklist: CertificateChecklistItem[] = [];

  for (const modulId of ALL_MODUL_IDS) {
    const modulInfo = OFFICIAL_MODULES.find((m) => m.id === modulId);
    const judul = modulInfo ? `Modul ${modulId}: ${modulInfo.judul}` : `Modul ${modulId}`;
    const selesai = progressByModul.get(modulId)?.status === 'selesai';
    checklist.push({
      id: `modul-${modulId}`,
      label: judul,
      selesai,
      href: `/modul/${modulId}`,
    });
    if (!selesai) {
      missingModulIds.push(modulId);
      missingReasons.push(`${judul} belum diselesaikan.`);
    }
  }

  const proyekAkhirSelesai = Boolean(siswa.proyekAkhir);
  checklist.push({
    id: 'proyek-akhir',
    label: 'Proyek Akhir STEM: Model Paru-Paru Virtual',
    selesai: proyekAkhirSelesai,
    href: '/proyek-akhir',
  });
  if (!proyekAkhirSelesai) {
    missingReasons.push('Proyek Akhir STEM (Model Paru-Paru) belum dikumpulkan.');
  }

  const completedModulCount = ALL_MODUL_IDS.length - missingModulIds.length;
  const eligible = missingModulIds.length === 0 && proyekAkhirSelesai;

  const completionDateIso = eligible ? resolveCompletionDateIso(siswa) : null;
  const completionDateFormatted = completionDateIso
    ? formatTanggalIndonesia(completionDateIso)
    : null;

  const year = completionDateIso
    ? new Date(completionDateIso).getFullYear()
    : new Date().getFullYear();
  const codeSuffix = (siswa.kodeAkses || siswa.id)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  const certificateNumber = `PLM-${year}-${codeSuffix || 'SISWA'}`;

  return {
    eligible,
    completedModulCount,
    totalModulCount: ALL_MODUL_IDS.length,
    missingModulIds,
    proyekAkhirSelesai,
    missingReasons,
    checklist,
    completionDateIso,
    completionDateFormatted,
    certificateNumber,
    siswaNama: siswa.nama,
    kelasNama: kelas?.namaKelas || 'Kelas 5A',
    sekolahNama: kelas?.sekolah || 'SD Merdeka',
    guruNama: kelas?.guruNama || 'Ibu Sari',
    xpTotal: siswa.xpTotal,
  };
}
