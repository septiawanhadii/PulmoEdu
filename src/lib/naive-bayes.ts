/**
 * /src/lib/naive-bayes.ts
 * Gaussian Naive Bayes untuk prediksi kesiapan belajar siswa PulmoEdu.
 *
 * Kejujuran model (penting):
 * - Label latih adalah label TURUNAN dari ambang kurikulum yang transparan
 *   (lihat `labelKesiapanDariAmbang`), bukan label hasil observasi guru.
 * - Bila data siswa cukup dan kedua kelas label terwakili (>= 2 per kelas),
 *   parameter Gaussian (prior, mean, varians per fitur per kelas) diestimasi
 *   dari data siswa yang ada, dicampur 2 profil pseudo per kelas dari
 *   parameter referensi sebagai penghalus agar keyakinan tidak ekstrem.
 * - Bila data terlalu sedikit / satu kelas kosong, dipakai parameter
 *   referensi terdokumentasi (`PARAMETER_REFERENSI`) sebagai pseudo-data,
 *   dan UI wajib menandai mode ini.
 * - Angka "konsistensi leave-one-out" yang dihitung di sini mengukur
 *   kesesuaian model terhadap label ambang itu sendiri — BUKAN akurasi
 *   terhadap kesiapan nyata siswa. Jangan mengklaimnya sebagai akurasi.
 */
import {
  countMateriDibaca,
  countModulSelesai,
  type SiswaRecord,
} from '@/lib/app-store';

export type LabelKesiapan = 'siap-lanjut' | 'perlu-pendampingan';

export const LABEL_KESESIAPAN_TEKS: Record<LabelKesiapan, string> = {
  'siap-lanjut': 'Siap Lanjut',
  'perlu-pendampingan': 'Perlu Pendampingan',
};

export interface FiturKesiapanDef {
  id: string;
  label: string;
  satuan: string;
  maks: number;
}

export const FITUR_KESESIAPAN: FiturKesiapanDef[] = [
  { id: 'rataSkorKuis', label: 'Rata-rata skor kuis', satuan: 'poin (0–100)', maks: 100 },
  { id: 'modulSelesai', label: 'Modul selesai', satuan: 'dari 5 modul', maks: 5 },
  { id: 'materiDibaca', label: 'Materi selesai dibaca', satuan: 'topik', maks: 8 },
  { id: 'jumlahPengukuran', label: 'Pengukuran laju napas', satuan: 'kali (maks dihitung 10)', maks: 10 },
  { id: 'xpTotal', label: 'Total XP', satuan: 'XP (maks dihitung 600)', maks: 600 },
  { id: 'streak', label: 'Streak belajar', satuan: 'hari (maks dihitung 14)', maks: 14 },
  { id: 'aktivitasTerakhir', label: 'Keaktifan terakhir', satuan: 'skor 0–30 (30 = aktif hari ini)', maks: 30 },
];

export interface SampelLatih {
  fitur: number[];
  label: LabelKesiapan;
}

export interface ParameterKelas {
  label: LabelKesiapan;
  jumlahSampel: number;
  prior: number;
  mean: number[];
  varians: number[];
}

export interface ModelNaiveBayes {
  fitur: FiturKesiapanDef[];
  kelas: ParameterKelas[];
  mode: 'data-siswa' | 'parameter-referensi';
  jumlahDataLatih: number;
  distribusiLabel: Record<LabelKesiapan, number>;
  /** Konsistensi leave-one-out terhadap label ambang (bukan akurasi nyata). */
  konsistensiLeaveOneOut: number | null;
}

export interface KontribusiFitur {
  fiturId: string;
  label: string;
  nilai: number;
  /** Selisih log-likelihood fitur ini: kelas prediksi dikurangi kelas lain. */
  kontribusi: number;
  arah: 'mendukung-siap' | 'mendukung-perlu' | 'netral';
}

export interface HasilPrediksi {
  label: LabelKesiapan;
  labelTeks: string;
  probabilitas: Record<LabelKesiapan, number>;
  keyakinan: number;
  kontribusiTeratas: KontribusiFitur[];
  fitur: number[];
}

const VARIANS_MINIMUM = 1e-4;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Rata-rata skor seluruh percobaan kuis; 0 bila belum pernah kuis. */
export function rataSkorKuis(siswa: SiswaRecord): number {
  if (siswa.quizAttempts.length === 0) return 0;
  const total = siswa.quizAttempts.reduce((sum, a) => sum + a.skor, 0);
  return total / siswa.quizAttempts.length;
}

export function ekstrakFiturKesiapan(
  siswa: SiswaRecord,
  sekarang: Date = new Date()
): number[] {
  let aktivitas = 0;
  if (siswa.lastActiveAt) {
    const selisihHari =
      (sekarang.getTime() - new Date(siswa.lastActiveAt).getTime()) / 86_400_000;
    aktivitas = clamp(30 - selisihHari, 0, 30);
  }
  return [
    clamp(rataSkorKuis(siswa), 0, 100),
    clamp(countModulSelesai(siswa), 0, 5),
    clamp(countMateriDibaca(siswa), 0, 8),
    clamp(siswa.pengukuranNapas.length, 0, 10),
    clamp(siswa.xpTotal, 0, 600),
    clamp(siswa.streakCount, 0, 14),
    aktivitas,
  ];
}

/**
 * Label turunan ambang kurikulum (transparan, bukan observasi guru):
 * "Siap Lanjut" bila rata-rata skor kuis >= 70 DAN modul selesai >= 3.
 */
export function labelKesiapanDariAmbang(siswa: SiswaRecord): LabelKesiapan {
  return rataSkorKuis(siswa) >= 70 && countModulSelesai(siswa) >= 3
    ? 'siap-lanjut'
    : 'perlu-pendampingan';
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function varians(values: number[], rata: number): number {
  if (values.length < 2) return VARIANS_MINIMUM;
  const v = values.reduce((sum, x) => sum + (x - rata) ** 2, 0) / values.length;
  return Math.max(v, VARIANS_MINIMUM);
}

/** Melatih Gaussian Naive Bayes generik dari sampel berlabel. */
export function latihGaussianNaiveBayes(
  sampel: SampelLatih[],
  fitur: FiturKesiapanDef[] = FITUR_KESESIAPAN
): ModelNaiveBayes {
  const labels: LabelKesiapan[] = ['siap-lanjut', 'perlu-pendampingan'];
  const distribusiLabel: Record<LabelKesiapan, number> = {
    'siap-lanjut': 0,
    'perlu-pendampingan': 0,
  };
  for (const s of sampel) distribusiLabel[s.label] += 1;

  const kelas: ParameterKelas[] = labels.map((label) => {
    const milik = sampel.filter((s) => s.label === label);
    const jumlahFitur = fitur.length;
    const meanPerFitur: number[] = [];
    const variansPerFitur: number[] = [];
    for (let i = 0; i < jumlahFitur; i += 1) {
      const kolom = milik.map((s) => s.fitur[i] ?? 0);
      const m = kolom.length > 0 ? mean(kolom) : 0;
      meanPerFitur.push(m);
      // Lantai varians per fitur (5% dari skala maksimum fitur) agar data
      // kecil dengan varians nyaris nol tidak menghasilkan keyakinan 100%
      // yang menyesatkan. Varians tunggal/kosong memakai varians global.
      const lantaiVarians = Math.max((fitur[i]?.maks ?? 1) * 0.05, 0.1) ** 2;
      variansPerFitur.push(
        kolom.length >= 2
          ? Math.max(varians(kolom, m), lantaiVarians)
          : Math.max(
              varians(
                sampel.map((s) => s.fitur[i] ?? 0),
                mean(sampel.map((s) => s.fitur[i] ?? 0))
              ),
              lantaiVarians
            )
      );
    }
    return {
      label,
      jumlahSampel: milik.length,
      // Prior Laplace-smoothed agar kelas kosong tidak berprobabilitas nol mutlak.
      prior: (milik.length + 1) / (sampel.length + labels.length),
      mean: meanPerFitur,
      varians: variansPerFitur,
    };
  });

  return {
    fitur,
    kelas,
    mode: 'data-siswa',
    jumlahDataLatih: sampel.length,
    distribusiLabel,
    konsistensiLeaveOneOut: null,
  };
}

function logLikelihoodGaussian(x: number, meanKelas: number, variansKelas: number): number {
  const v = Math.max(variansKelas, VARIANS_MINIMUM);
  return -0.5 * Math.log(2 * Math.PI * v) - ((x - meanKelas) ** 2) / (2 * v);
}

export function prediksiNaiveBayes(
  model: ModelNaiveBayes,
  fitur: number[]
): HasilPrediksi {
  const logPosterior = new Map<LabelKesiapan, number>();
  const logLikPerFitur = new Map<LabelKesiapan, number[]>();
  for (const kelas of model.kelas) {
    let total = Math.log(Math.max(kelas.prior, 1e-12));
    const perFitur: number[] = [];
    for (let i = 0; i < model.fitur.length; i += 1) {
      const ll = logLikelihoodGaussian(fitur[i] ?? 0, kelas.mean[i] ?? 0, kelas.varians[i] ?? 1);
      perFitur.push(ll);
      total += ll;
    }
    logPosterior.set(kelas.label, total);
    logLikPerFitur.set(kelas.label, perFitur);
  }

  const maksLog = Math.max(...logPosterior.values());
  const probabilitas = {} as Record<LabelKesiapan, number>;
  let penyebut = 0;
  for (const [label, lp] of logPosterior) {
    const exp = Math.exp(lp - maksLog);
    probabilitas[label] = exp;
    penyebut += exp;
  }
  for (const label of Object.keys(probabilitas) as LabelKesiapan[]) {
    probabilitas[label] = penyebut > 0 ? probabilitas[label] / penyebut : 0.5;
  }

  const labelPrediksi: LabelKesiapan =
    probabilitas['siap-lanjut'] >= probabilitas['perlu-pendampingan']
      ? 'siap-lanjut'
      : 'perlu-pendampingan';
  const labelLain: LabelKesiapan =
    labelPrediksi === 'siap-lanjut' ? 'perlu-pendampingan' : 'siap-lanjut';

  const kontribusi: KontribusiFitur[] = model.fitur.map((def, i) => {
    const selisihSiapPerlu =
      (logLikPerFitur.get('siap-lanjut')?.[i] ?? 0) -
      (logLikPerFitur.get('perlu-pendampingan')?.[i] ?? 0);
    return {
      fiturId: def.id,
      label: def.label,
      nilai: fitur[i] ?? 0,
      kontribusi:
        labelPrediksi === 'siap-lanjut' ? selisihSiapPerlu : -selisihSiapPerlu,
      arah:
        Math.abs(selisihSiapPerlu) < 0.05
          ? 'netral'
          : selisihSiapPerlu > 0
            ? 'mendukung-siap'
            : 'mendukung-perlu',
    };
  });

  return {
    label: labelPrediksi,
    labelTeks: LABEL_KESESIAPAN_TEKS[labelPrediksi],
    probabilitas,
    keyakinan: probabilitas[labelPrediksi],
    kontribusiTeratas: [...kontribusi]
      .sort((a, b) => Math.abs(b.kontribusi) - Math.abs(a.kontribusi))
      .slice(0, 3),
    fitur,
  };
}

/**
 * Parameter referensi terdokumentasi, dipakai HANYA bila data siswa belum
 * cukup (total < 4 atau salah satu kelas label < 2). Nilai mean mencerminkan
 * profil tipikal tiap kelas menurut ambang kurikulum; varians dipilih lebar
 * agar keyakinan tidak berlebihan.
 */
const PARAMETER_REFERENSI: Record<LabelKesiapan, { mean: number[]; varians: number[] }> = {
  'siap-lanjut': {
    mean: [85, 4, 6, 3, 420, 6, 24],
    varians: [225, 1, 4, 4, 22500, 9, 64],
  },
  'perlu-pendampingan': {
    mean: [45, 1, 2, 1, 130, 2, 10],
    varians: [625, 1.5, 4, 2, 14400, 6, 100],
  },
};

function modelParameterReferensi(
  distribusiLabel: Record<LabelKesiapan, number>,
  jumlahData: number
): ModelNaiveBayes {
  const labels: LabelKesiapan[] = ['siap-lanjut', 'perlu-pendampingan'];
  return {
    fitur: FITUR_KESESIAPAN,
    kelas: labels.map((label) => ({
      label,
      jumlahSampel: distribusiLabel[label],
      prior: 0.5,
      mean: PARAMETER_REFERENSI[label].mean,
      varians: PARAMETER_REFERENSI[label].varians,
    })),
    mode: 'parameter-referensi',
    jumlahDataLatih: jumlahData,
    distribusiLabel,
    konsistensiLeaveOneOut: null,
  };
}

/**
 * Dua profil pseudo per kelas dari parameter referensi, dicampurkan sebagai
 * penghalus (smoothing) agar data kecil tidak menghasilkan keyakinan 100%.
 * Bukan data murid dan tidak dihitung dalam jumlahDataLatih/distribusiLabel.
 */
function sampelPseudoReferensi(): SampelLatih[] {
  const hasil: SampelLatih[] = [];
  for (const label of ['siap-lanjut', 'perlu-pendampingan'] as LabelKesiapan[]) {
    const ref = PARAMETER_REFERENSI[label];
    for (const arah of [-0.5, 0.5]) {
      hasil.push({
        label,
        fitur: ref.mean.map((m, i) => m + arah * Math.sqrt(ref.varians[i] ?? 1)),
      });
    }
  }
  return hasil;
}

function hitungKonsistensiLeaveOneOut(sampel: SampelLatih[]): number | null {
  if (sampel.length < 6) return null;
  let benar = 0;
  for (let i = 0; i < sampel.length; i += 1) {
    const latih = [...sampel.filter((_, idx) => idx !== i), ...sampelPseudoReferensi()];
    const model = latihGaussianNaiveBayes(latih);
    const hasil = prediksiNaiveBayes(model, sampel[i].fitur);
    if (hasil.label === sampel[i].label) benar += 1;
  }
  return benar / sampel.length;
}

/**
 * Membangun model kesiapan dari daftar siswa nyata. Siswa nonaktif tetap
 * dihitung sebagai data latih historis; prediksi per siswa dilakukan
 * terpisah oleh pemanggil.
 */
export function bangunModelKesiapan(
  siswaList: SiswaRecord[],
  sekarang: Date = new Date()
): ModelNaiveBayes {
  const sampel: SampelLatih[] = siswaList.map((siswa) => ({
    fitur: ekstrakFiturKesiapan(siswa, sekarang),
    label: labelKesiapanDariAmbang(siswa),
  }));
  const distribusiLabel: Record<LabelKesiapan, number> = {
    'siap-lanjut': sampel.filter((s) => s.label === 'siap-lanjut').length,
    'perlu-pendampingan': sampel.filter((s) => s.label === 'perlu-pendampingan').length,
  };

  if (
    sampel.length < 4 ||
    distribusiLabel['siap-lanjut'] < 2 ||
    distribusiLabel['perlu-pendampingan'] < 2
  ) {
    return modelParameterReferensi(distribusiLabel, sampel.length);
  }

  const model = latihGaussianNaiveBayes([...sampel, ...sampelPseudoReferensi()]);
  // Laporkan hanya data murid nyata, bukan profil pseudo penghalus.
  model.jumlahDataLatih = sampel.length;
  model.distribusiLabel = distribusiLabel;
  for (const kelas of model.kelas) {
    kelas.jumlahSampel = distribusiLabel[kelas.label];
  }
  model.konsistensiLeaveOneOut = hitungKonsistensiLeaveOneOut(sampel);
  return model;
}

export interface PrediksiSiswa {
  siswaId: string;
  hasil: HasilPrediksi;
  labelAmbang: LabelKesiapan;
}

export function prediksiSemuaSiswa(
  model: ModelNaiveBayes,
  siswaList: SiswaRecord[],
  sekarang: Date = new Date()
): PrediksiSiswa[] {
  return siswaList.map((siswa) => ({
    siswaId: siswa.id,
    hasil: prediksiNaiveBayes(model, ekstrakFiturKesiapan(siswa, sekarang)),
    labelAmbang: labelKesiapanDariAmbang(siswa),
  }));
}
