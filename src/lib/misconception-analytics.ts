/**
 * /src/lib/misconception-analytics.ts
 * Analitik miskonsepsi kelas & katalog Penguat Konsep (remedial kurasi statis ramah anak).
 *
 * Seluruh kalkulasi bersifat murni (tanpa ketergantungan AI Tutor / 9Router) dan hanya
 * menggunakan data jawaban kuis yang benar-benar terekam.
 */
import { QUIZ_DATA, type KonsepId, type QuizQuestion } from '@/content/quizData';

export interface QuizAnswerRecord {
  id: string;
  attemptId: string;
  siswaId: string;
  kelasId: string;
  modulId: string;
  questionId: string;
  konsepId: KonsepId;
  opsiDipilih: string;
  benar: boolean;
  timestamp: string; // ISO 8601
  sumber?: 'bawaan' | 'guru';
}

export interface KonsepRemedialGuide {
  id: KonsepId;
  label: string;
  ikon: string;
  modulId: '1' | '2' | '3' | '4' | '5';
  penjelasanSingkat: string;
  tipsIngat: string;
  materiUrl: string;
  materiLabel: string;
  simulasiUrl?: string;
  simulasiLabel?: string;
}

export const KONSEP_CATALOG: Record<KonsepId, KonsepRemedialGuide> = {
  'organ-jalur-udara': {
    id: 'organ-jalur-udara',
    label: 'Organ jalur udara',
    ikon: '👃',
    modulId: '1',
    penjelasanSingkat:
      'Udara selalu masuk pertama lewat hidung (tempat rambut halus & lendir menyaring debu), lalu turun lewat tenggorokan/trakea, bercabang ke dua bronkus, dan masuk ke paru-paru kanan serta kiri.',
    tipsIngat: 'Ingat urutannya: Hidung → Trakea → Bronkus → Bronkiolus → Alveolus.',
    materiUrl: '/modul/1/materi/organ-pernapasan',
    materiLabel: 'Baca Materi Modul 1: Organ Pernapasan',
    simulasiUrl: '/simulasi-napas',
    simulasiLabel: 'Lihat Jalur Udara di Simulasi Napas',
  },
  'fungsi-alveolus': {
    id: 'fungsi-alveolus',
    label: 'Fungsi alveolus & pertukaran gas',
    ikon: '🫧',
    modulId: '1',
    penjelasanSingkat:
      'Alveolus adalah gelembung udara super kecil di ujung paru-paru tempat tukar-menukar gas: Oksigen (O₂) yang kita hirup diserap darah, sedangkan Karbon Dioksida (CO₂) sisa tubuh dilepas untuk diembuskan keluar.',
    tipsIngat: 'O₂ masuk untuk energi tubuh, CO₂ keluar sebagai sisa napas di alveolus.',
    materiUrl: '/modul/1/materi/organ-pernapasan',
    materiLabel: 'Baca Materi Modul 1: Alveolus & Gas',
    simulasiUrl: '/simulasi-napas',
    simulasiLabel: 'Amati Aliran O₂ & CO₂ di Simulasi Napas',
  },
  'perbedaan-inspirasi-ekspirasi': {
    id: 'perbedaan-inspirasi-ekspirasi',
    label: 'Perbedaan inspirasi & ekspirasi',
    ikon: '💨',
    modulId: '2',
    penjelasanSingkat:
      'Inspirasi berarti menghirup udara masuk (rongga dada membesar, paru-paru mengembang). Ekspirasi berarti mengembuskan udara keluar (rongga dada mengecil, paru-paru mengempis).',
    tipsIngat: 'IN-spirasi = udara IN (masuk). EKS-pirasi = udara EXIT (keluar).',
    materiUrl: '/modul/2/materi/proses-inspirasi-ekspirasi',
    materiLabel: 'Baca Materi Modul 2: Inspirasi & Ekspirasi',
    simulasiUrl: '/simulasi-napas',
    simulasiLabel: 'Coba Simulasi Napas Interaktif',
  },
  'arah-gerak-diafragma': {
    id: 'arah-gerak-diafragma',
    label: 'Arah gerak diafragma',
    ikon: '⬇️',
    modulId: '2',
    penjelasanSingkat:
      'Diafragma adalah otot pembatas dada dan perut. Banyak yang keliru mengira diafragma naik saat tarik napas—padahal saat inspirasi, diafragma berkontraksi TURUN/mendatar supaya ruang dada makin luas dan udara tersedot masuk.',
    tipsIngat: 'Tarik napas = diafragma TURUN (mendatar). Embus napas = diafragma NAIK (melengkung).',
    materiUrl: '/modul/2/materi/proses-inspirasi-ekspirasi',
    materiLabel: 'Baca Materi Modul 2: Kerja Diafragma',
    simulasiUrl: '/simulasi-napas',
    simulasiLabel: 'Lihat Gerak Diafragma di Simulasi Napas',
  },
  'kapasitas-volume-paru': {
    id: 'kapasitas-volume-paru',
    label: 'Kapasitas & volume paru-paru',
    ikon: '🫁',
    modulId: '2',
    penjelasanSingkat:
      'Paru-paru tidak pernah kosong sepenuhnya. Udara tidal keluar-masuk saat bernapas santai, udara cadangan dipakai saat menarik atau mengembuskan napas sekuatnya, dan udara sisa (residu) selalu tertinggal agar paru-paru tidak mengempis.',
    tipsIngat: 'Residu = sisa yang selalu tinggal. Kapasitas vital = embusan terbesar setelah tarikan terdalam.',
    materiUrl: '/modul/2/materi/kapasitas-paru',
    materiLabel: 'Baca Materi Modul 2: Kapasitas & Volume Paru-Paru',
    simulasiUrl: '/simulasi-napas',
    simulasiLabel: 'Amati Volume Napas di Simulasi Napas',
  },
  'laju-napas-dan-aktivitas': {
    id: 'laju-napas-dan-aktivitas',
    label: 'Pengaruh aktivitas pada laju napas',
    ikon: '🏃',
    modulId: '3',
    penjelasanSingkat:
      'Saat berlari atau berolahraga, otot butuh oksigen jauh lebih banyak sehingga laju napas menjadi lebih cepat. Untuk mengukurnya, kita hitung berapa kali dada naik-turun selama 1 menit memakai stopwatch.',
    tipsIngat: 'Makin aktif tubuh bergerak, makin cepat napas bekerja memasok oksigen.',
    materiUrl: '/modul/3/materi/napas-dan-aktivitas',
    materiLabel: 'Baca Materi Modul 3: Napas & Aktivitas',
    simulasiUrl: '/simulasi-napas',
    simulasiLabel: 'Bandingkan Preset Aktivitas di Simulasi Napas',
  },
  'frekuensi-napas-normal': {
    id: 'frekuensi-napas-normal',
    label: 'Frekuensi napas normal',
    ikon: '⏱️',
    modulId: '3',
    penjelasanSingkat:
      'Saat duduk santai/istirahat, anak-anak biasanya bernapas sekitar 12 sampai 20 kali dalam 1 menit—bukan 80–100 kali (itu lebih dekat ke detak jantung!).',
    tipsIngat: 'Napas normal saat istirahat: 12–20 kali per menit.',
    materiUrl: '/modul/3/materi/napas-dan-aktivitas',
    materiLabel: 'Baca Materi Modul 3: Laju Napas Normal',
    simulasiUrl: '/simulasi-napas',
    simulasiLabel: 'Rasakan Tempo Istirahat di Simulasi Napas',
  },
  'membaca-piktogram-napas': {
    id: 'membaca-piktogram-napas',
    label: 'Membaca & mencatat piktogram napas',
    ikon: '📊',
    modulId: '3',
    penjelasanSingkat:
      'Pada Buku Piktogram, setiap 1 ikon paru-paru melambangkan 4 kali napas/menit. Jadi untuk mencari jumlah ikon, cukup bagi angka laju napasmu dengan 4 (misalnya 16 ÷ 4 = 4 ikon).',
    tipsIngat: 'Jumlah ikon = Laju napas ÷ 4. Catatan rutin membantu memantau kesehatan paru.',
    materiUrl: '/modul/3/materi/napas-dan-aktivitas',
    materiLabel: 'Baca Materi Modul 3: Piktogram Napas',
  },
  'bahaya-polusi-dan-asap': {
    id: 'bahaya-polusi-dan-asap',
    label: 'Bahaya asap rokok, polusi & perlindungan',
    ikon: '🌿',
    modulId: '4',
    penjelasanSingkat:
      'Asap rokok dan debu jalanan sangat berbahaya bagi alveolus. Kita bisa melindungi paru-paru dengan menjauhi asap rokok, memakai masker saat berada di tempat berdebu, dan merawat tanaman hijau penghasil oksigen.',
    tipsIngat: 'Jauhi asap rokok, pakai masker saat berdebu, dan perbanyak tanaman hijau.',
    materiUrl: '/modul/4/materi/kesehatan-pernapasan',
    materiLabel: 'Baca Materi Modul 4: Kesehatan Pernapasan',
  },
  'gangguan-dan-etika-napas': {
    id: 'gangguan-dan-etika-napas',
    label: 'Gangguan asma & etika batuk/bersin',
    ikon: '🤧',
    modulId: '4',
    penjelasanSingkat:
      'Asma adalah gangguan saat saluran napas menyempit sehingga napas terasa sesak. Untuk mencegah kuman menyebar di udara, tutup mulut dan hidung dengan lengan bagian dalam atau tisu saat batuk/bersin.',
    tipsIngat: 'Asma = saluran napas menyempit. Batuk/bersin = tutup dengan siku bagian dalam/tisu.',
    materiUrl: '/modul/4/materi/kesehatan-pernapasan',
    materiLabel: 'Baca Materi Modul 4: Gangguan & Etika Napas',
  },
  'model-paru-dan-tekanan-udara': {
    id: 'model-paru-dan-tekanan-udara',
    label: 'Model paru-paru & tekanan udara',
    ikon: '🔬',
    modulId: '5',
    penjelasanSingkat:
      'Pada model botol-balon, botol = rongga dada, sedotan Y = trakea & bronkus, balon dalam = paru-paru, dan karet bawah = diafragma. Perubahan ruang botol mengubah tekanan udara sehingga udara tertarik masuk atau terdorong keluar.',
    tipsIngat: 'Ruang membesar → tekanan turun → udara masuk. Ruang mengecil → tekanan naik → udara keluar.',
    materiUrl: '/modul/5/materi/proyek-model-paru-paru',
    materiLabel: 'Baca Materi Modul 5: Model Paru-Paru',
    simulasiUrl: '/simulasi-napas',
    simulasiLabel: 'Lihat Hubungan Rongga Dada di Simulasi Napas',
  },
};

export interface ModulErrorStat {
  modulId: '1' | '2' | '3' | '4' | '5';
  judulKuis: string;
  totalJawaban: number;
  jumlahSalah: number;
  tingkatKesalahanPersen: number | null;
  totalPercobaan: number;
}

export interface QuestionErrorStat {
  questionId: string;
  modulId: '1' | '2' | '3' | '4' | '5';
  pertanyaan: string;
  konsepId: KonsepId;
  konsepLabel: string;
  kunciJawaban: string;
  sumber?: 'bawaan' | 'guru';
  totalJawaban: number;
  jumlahSalah: number;
  tingkatKesalahanPersen: number | null;
  opsiSalahTerbanyak: { opsi: string; teks: string; jumlah: number } | null;
}

export interface MisconceptionRankItem {
  konsepId: KonsepId;
  label: string;
  modulId: '1' | '2' | '3' | '4' | '5';
  totalJawaban: number;
  jumlahSalah: number;
  tingkatKesalahanPersen: number;
  siswaTerdampakIds: string[];
  guide: KonsepRemedialGuide;
}

export interface StudentConceptFlag {
  konsepId: KonsepId;
  label: string;
  jumlahSalah: number;
  totalJawaban: number;
  tingkatKesalahanPersen: number;
  guide: KonsepRemedialGuide;
}

export interface StudentMisconceptionFlagRow {
  siswaId: string;
  nama: string;
  status?: string;
  totalSalahBerulang: number;
  konsepBerulang: StudentConceptFlag[];
}

export interface KelasMisconceptionAnalytics {
  totalJawabanTerekam: number;
  totalPercobaanTerekam: number;
  siswaBerpartisipasi: number;
  perModul: ModulErrorStat[];
  perSoal: QuestionErrorStat[];
  miskonsepsiTeratas: MisconceptionRankItem[];
  penandaSiswa: StudentMisconceptionFlagRow[];
}

export interface StudentRemedialItem {
  konsepId: KonsepId;
  label: string;
  jumlahSalah: number;
  totalJawaban: number;
  berulang: boolean;
  guide: KonsepRemedialGuide;
}

const QUESTION_INDEX = new Map<string, { modulId: '1' | '2' | '3' | '4' | '5'; soal: QuizQuestion }>();
for (const modulId of ['1', '2', '3', '4', '5'] as const) {
  const kuis = QUIZ_DATA[modulId];
  if (!kuis) continue;
  for (const soal of kuis.soalList) {
    QUESTION_INDEX.set(soal.id, { modulId, soal });
  }
}

export const KONSEP_IDS = Object.keys(KONSEP_CATALOG) as KonsepId[];

export function isValidKonsepId(value: string): value is KonsepId {
  return Object.prototype.hasOwnProperty.call(KONSEP_CATALOG, value);
}

export function getQuestionMeta(
  questionId: string
): { modulId: '1' | '2' | '3' | '4' | '5'; soal: QuizQuestion } | undefined {
  return QUESTION_INDEX.get(questionId);
}

export function getKonsepGuide(konsepId: KonsepId): KonsepRemedialGuide {
  return KONSEP_CATALOG[konsepId];
}

export interface ExtraQuestionMeta {
  modulId: '1' | '2' | '3' | '4' | '5';
  soal: QuizQuestion;
}

/**
 * Mengagregasi data analitik miskonsepsi kelas HANYA dari jawaban kuis yang benar-benar terekam
 * (termasuk soal bawaan maupun soal buatan guru kelas).
 */
export function aggregateKelasMisconceptions(
  records: readonly QuizAnswerRecord[],
  siswaList: ReadonlyArray<{ id: string; nama: string; status?: string }>,
  options?: {
    repeatedWrongThreshold?: number;
    extraQuestions?: readonly ExtraQuestionMeta[];
  }
): KelasMisconceptionAnalytics {
  const repeatedThreshold = options?.repeatedWrongThreshold ?? 2;

  const combinedIndex = new Map<
    string,
    { modulId: '1' | '2' | '3' | '4' | '5'; soal: QuizQuestion; sumber: 'bawaan' | 'guru' }
  >();
  for (const [qId, entry] of QUESTION_INDEX.entries()) {
    combinedIndex.set(qId, { ...entry, sumber: 'bawaan' });
  }
  if (options?.extraQuestions) {
    for (const extra of options.extraQuestions) {
      combinedIndex.set(extra.soal.id, {
        modulId: extra.modulId,
        soal: { ...extra.soal, sumber: extra.soal.sumber ?? 'guru' },
        sumber: extra.soal.sumber ?? 'guru',
      });
    }
  }

  const attemptIds = new Set<string>();
  const activeSiswaIds = new Set<string>();

  const modulBuckets = new Map<
    '1' | '2' | '3' | '4' | '5',
    { total: number; wrong: number; attempts: Set<string> }
  >();
  for (const modulId of ['1', '2', '3', '4', '5'] as const) {
    modulBuckets.set(modulId, { total: 0, wrong: 0, attempts: new Set<string>() });
  }

  const questionBuckets = new Map<
    string,
    { total: number; wrong: number; wrongOptionCounts: Map<string, number> }
  >();
  for (const qId of combinedIndex.keys()) {
    questionBuckets.set(qId, { total: 0, wrong: 0, wrongOptionCounts: new Map() });
  }

  const conceptBuckets = new Map<
    KonsepId,
    { total: number; wrong: number; affectedStudents: Set<string> }
  >();

  // siswaId -> konsepId -> { total, wrong }
  const studentConceptBuckets = new Map<string, Map<KonsepId, { total: number; wrong: number }>>();

  let validRecordCount = 0;

  for (const rec of records) {
    const meta = combinedIndex.get(rec.questionId);
    const fallbackModulId =
      rec.modulId === '1' ||
      rec.modulId === '2' ||
      rec.modulId === '3' ||
      rec.modulId === '4' ||
      rec.modulId === '5'
        ? rec.modulId
        : null;
    const fallbackKonsepId = isValidKonsepId(rec.konsepId) ? rec.konsepId : null;

    if (!meta && (!fallbackModulId || !fallbackKonsepId)) continue;

    validRecordCount += 1;
    const modulId = meta ? meta.modulId : fallbackModulId!;
    const konsepId = meta ? meta.soal.konsepId : fallbackKonsepId!;

    attemptIds.add(rec.attemptId);
    activeSiswaIds.add(rec.siswaId);

    // 1. Per modul
    const mBucket = modulBuckets.get(modulId)!;
    mBucket.total += 1;
    if (!rec.benar) mBucket.wrong += 1;
    mBucket.attempts.add(rec.attemptId);

    // 2. Per soal (jika soal ada di indeks bawaan atau soal guru)
    const qBucket = questionBuckets.get(rec.questionId);
    if (qBucket) {
      qBucket.total += 1;
      if (!rec.benar) {
        qBucket.wrong += 1;
        const opsi = (rec.opsiDipilih || '').trim() || '(kosong)';
        qBucket.wrongOptionCounts.set(opsi, (qBucket.wrongOptionCounts.get(opsi) ?? 0) + 1);
      }
    }

    // 3. Per konsep
    let cBucket = conceptBuckets.get(konsepId);
    if (!cBucket) {
      cBucket = { total: 0, wrong: 0, affectedStudents: new Set() };
      conceptBuckets.set(konsepId, cBucket);
    }
    cBucket.total += 1;
    if (!rec.benar) {
      cBucket.wrong += 1;
      cBucket.affectedStudents.add(rec.siswaId);
    }

    // 4. Per siswa × konsep
    let scMap = studentConceptBuckets.get(rec.siswaId);
    if (!scMap) {
      scMap = new Map();
      studentConceptBuckets.set(rec.siswaId, scMap);
    }
    const sc = scMap.get(konsepId) ?? { total: 0, wrong: 0 };
    sc.total += 1;
    if (!rec.benar) sc.wrong += 1;
    scMap.set(konsepId, sc);
  }

  // Susun perModul
  const perModul: ModulErrorStat[] = (['1', '2', '3', '4', '5'] as const).map((modulId) => {
    const bucket = modulBuckets.get(modulId)!;
    return {
      modulId,
      judulKuis: QUIZ_DATA[modulId]?.judulKuis ?? `Modul ${modulId}`,
      totalJawaban: bucket.total,
      jumlahSalah: bucket.wrong,
      tingkatKesalahanPersen:
        bucket.total > 0 ? Math.round((bucket.wrong / bucket.total) * 100) : null,
      totalPercobaan: bucket.attempts.size,
    };
  });

  // Susun perSoal (25 soal bawaan + soal guru kelas)
  const perSoal: QuestionErrorStat[] = [];
  for (const [qId, entry] of combinedIndex.entries()) {
    const bucket = questionBuckets.get(qId)!;
    let opsiSalahTerbanyak: QuestionErrorStat['opsiSalahTerbanyak'] = null;
    for (const [opsi, jumlah] of bucket.wrongOptionCounts.entries()) {
      if (!opsiSalahTerbanyak || jumlah > opsiSalahTerbanyak.jumlah) {
        const optText = entry.soal.pilihan.find((p) => p.id === opsi)?.teks ?? 'Tidak dijawab';
        opsiSalahTerbanyak = { opsi, teks: optText, jumlah };
      }
    }
    perSoal.push({
      questionId: entry.soal.id,
      modulId: entry.modulId,
      pertanyaan: entry.soal.pertanyaan,
      konsepId: entry.soal.konsepId,
      konsepLabel: entry.soal.konsepLabel,
      kunciJawaban: entry.soal.kunciJawaban,
      sumber: entry.sumber,
      totalJawaban: bucket.total,
      jumlahSalah: bucket.wrong,
      tingkatKesalahanPersen:
        bucket.total > 0 ? Math.round((bucket.wrong / bucket.total) * 100) : null,
      opsiSalahTerbanyak,
    });
  }

  // Urutkan perSoal: soal yang sudah punya jawaban & error rate tertinggi di atas
  perSoal.sort((a, b) => {
    const aHas = a.totalJawaban > 0 ? 1 : 0;
    const bHas = b.totalJawaban > 0 ? 1 : 0;
    if (aHas !== bHas) return bHas - aHas;
    const rateDiff = (b.tingkatKesalahanPersen ?? -1) - (a.tingkatKesalahanPersen ?? -1);
    if (rateDiff !== 0) return rateDiff;
    if (b.jumlahSalah !== a.jumlahSalah) return b.jumlahSalah - a.jumlahSalah;
    return a.questionId.localeCompare(b.questionId);
  });

  // Susun peringkat Miskonsepsi Teratas (hanya konsep dengan minimal 1 jawaban salah)
  const miskonsepsiTeratas: MisconceptionRankItem[] = [];
  for (const [konsepId, bucket] of conceptBuckets.entries()) {
    if (bucket.wrong <= 0 || bucket.total <= 0) continue;
    const guide = KONSEP_CATALOG[konsepId];
    miskonsepsiTeratas.push({
      konsepId,
      label: guide.label,
      modulId: guide.modulId,
      totalJawaban: bucket.total,
      jumlahSalah: bucket.wrong,
      tingkatKesalahanPersen: Math.round((bucket.wrong / bucket.total) * 100),
      siswaTerdampakIds: [...bucket.affectedStudents],
      guide,
    });
  }

  miskonsepsiTeratas.sort((a, b) => {
    if (b.tingkatKesalahanPersen !== a.tingkatKesalahanPersen) {
      return b.tingkatKesalahanPersen - a.tingkatKesalahanPersen;
    }
    if (b.jumlahSalah !== a.jumlahSalah) {
      return b.jumlahSalah - a.jumlahSalah;
    }
    return a.label.localeCompare(b.label, 'id');
  });

  // Susun penanda per siswa untuk siswa yang berulang kali salah pada konsep yang sama (>= repeatedThreshold)
  const siswaById = new Map(siswaList.map((s) => [s.id, s]));
  const penandaSiswa: StudentMisconceptionFlagRow[] = [];

  for (const [siswaId, conceptMap] of studentConceptBuckets.entries()) {
    const konsepBerulang: StudentConceptFlag[] = [];
    for (const [konsepId, stat] of conceptMap.entries()) {
      if (stat.wrong >= repeatedThreshold) {
        const guide = KONSEP_CATALOG[konsepId];
        konsepBerulang.push({
          konsepId,
          label: guide.label,
          jumlahSalah: stat.wrong,
          totalJawaban: stat.total,
          tingkatKesalahanPersen: Math.round((stat.wrong / stat.total) * 100),
          guide,
        });
      }
    }

    if (konsepBerulang.length > 0) {
      konsepBerulang.sort(
        (a, b) => b.jumlahSalah - a.jumlahSalah || b.tingkatKesalahanPersen - a.tingkatKesalahanPersen
      );
      const siswaInfo = siswaById.get(siswaId);
      penandaSiswa.push({
        siswaId,
        nama: siswaInfo?.nama ?? siswaId,
        status: siswaInfo?.status,
        totalSalahBerulang: konsepBerulang.reduce((sum, item) => sum + item.jumlahSalah, 0),
        konsepBerulang,
      });
    }
  }

  penandaSiswa.sort(
    (a, b) =>
      b.konsepBerulang.length - a.konsepBerulang.length ||
      b.totalSalahBerulang - a.totalSalahBerulang ||
      a.nama.localeCompare(b.nama, 'id')
  );

  return {
    totalJawabanTerekam: validRecordCount,
    totalPercobaanTerekam: attemptIds.size,
    siswaBerpartisipasi: activeSiswaIds.size,
    perModul,
    perSoal,
    miskonsepsiTeratas,
    penandaSiswa,
  };
}

/**
 * Menyusun daftar saran penguatan konsep ("Ayo Perkuat Lagi") untuk seorang siswa
 * berdasarkan riwayat jawaban kuis terekamnya.
 *
 * Konsep ditandai bila:
 * - siswa salah berulang (>= 2 kali) pada konsep tersebut, ATAU
 * - pada percobaan terbaru untuk soal-soal konsep tersebut, siswa masih menjawab salah.
 * Jika siswa mengulang kuis dan menjawab benar semua soal konsep pada percobaan terbaru,
 * konsep yang hanya salah 1x otomatis tidak lagi muncul agar terasa responsif dan menyemangati.
 */
export function getStudentRemedialRecommendations(
  studentRecords: readonly QuizAnswerRecord[],
  options?: { repeatedWrongThreshold?: number }
): StudentRemedialItem[] {
  const repeatedThreshold = options?.repeatedWrongThreshold ?? 2;
  if (studentRecords.length === 0) return [];

  // Urutkan kronologis agar status terbaru per soal akurat
  const ordered = [...studentRecords].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const latestByQuestion = new Map<string, QuizAnswerRecord>();
  const countsByConcept = new Map<KonsepId, { total: number; wrong: number }>();

  for (const rec of ordered) {
    const meta = QUESTION_INDEX.get(rec.questionId);
    const konsepId = meta
      ? meta.soal.konsepId
      : isValidKonsepId(rec.konsepId)
        ? rec.konsepId
        : null;
    if (!konsepId) continue;

    latestByQuestion.set(rec.questionId, rec);
    const curr = countsByConcept.get(konsepId) ?? { total: 0, wrong: 0 };
    curr.total += 1;
    if (!rec.benar) curr.wrong += 1;
    countsByConcept.set(konsepId, curr);
  }

  // Cek konsep mana yang masih salah di jawaban terbaru
  const latestWrongConcepts = new Set<KonsepId>();
  for (const rec of latestByQuestion.values()) {
    const meta = QUESTION_INDEX.get(rec.questionId);
    const konsepId = meta
      ? meta.soal.konsepId
      : isValidKonsepId(rec.konsepId)
        ? rec.konsepId
        : null;
    if (konsepId && !rec.benar) {
      latestWrongConcepts.add(konsepId);
    }
  }

  const recommendations: StudentRemedialItem[] = [];
  for (const [konsepId, stat] of countsByConcept.entries()) {
    const berulang = stat.wrong >= repeatedThreshold;
    const masihSalahTerbaru = latestWrongConcepts.has(konsepId);
    if (!masihSalahTerbaru && !berulang) continue;
    if (stat.wrong <= 0) continue;

    const guide = KONSEP_CATALOG[konsepId];
    recommendations.push({
      konsepId,
      label: guide.label,
      jumlahSalah: stat.wrong,
      totalJawaban: stat.total,
      berulang,
      guide,
    });
  }

  recommendations.sort((a, b) => {
    if (a.berulang !== b.berulang) return a.berulang ? -1 : 1;
    if (b.jumlahSalah !== a.jumlahSalah) return b.jumlahSalah - a.jumlahSalah;
    return a.label.localeCompare(b.label, 'id');
  });

  return recommendations;
}

/**
 * Menyusun daftar Penguat Konsep langsung dari hasil 1 percobaan kuis
 * (dipakai di layar selesai QuizIsland, termasuk saat offline & termasuk soal guru).
 */
export function buildAttemptRemedialItems(
  modulId: string,
  gradedAnswers: ReadonlyArray<{ soalId: string; jawabanDipilih: string; benar: boolean }>,
  soalListOverride?: readonly QuizQuestion[]
): StudentRemedialItem[] {
  const kuis = QUIZ_DATA[modulId];
  if (!kuis && !soalListOverride) return [];

  const counts = new Map<KonsepId, { total: number; wrong: number }>();
  const soalById = new Map<string, QuizQuestion>();
  if (kuis) {
    for (const s of kuis.soalList) {
      soalById.set(s.id, s);
    }
  }
  if (soalListOverride) {
    for (const s of soalListOverride) {
      soalById.set(s.id, s);
    }
  }

  for (const ans of gradedAnswers) {
    const soal = soalById.get(ans.soalId);
    if (!soal) continue;
    const curr = counts.get(soal.konsepId) ?? { total: 0, wrong: 0 };
    curr.total += 1;
    if (!ans.benar) curr.wrong += 1;
    counts.set(soal.konsepId, curr);
  }

  const items: StudentRemedialItem[] = [];
  for (const [konsepId, stat] of counts.entries()) {
    if (stat.wrong <= 0) continue;
    const guide = KONSEP_CATALOG[konsepId];
    items.push({
      konsepId,
      label: guide.label,
      jumlahSalah: stat.wrong,
      totalJawaban: stat.total,
      berulang: stat.wrong >= 2,
      guide,
    });
  }

  items.sort((a, b) => b.jumlahSalah - a.jumlahSalah || a.label.localeCompare(b.label, 'id'));
  return items;
}
