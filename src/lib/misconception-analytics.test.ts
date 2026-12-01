import test from 'node:test';
import assert from 'node:assert/strict';
import { QUIZ_DATA } from '@/content/quizData';
import {
  KONSEP_CATALOG,
  aggregateKelasMisconceptions,
  buildAttemptRemedialItems,
  getStudentRemedialRecommendations,
  type QuizAnswerRecord,
} from './misconception-analytics';
import {
  DEFAULT_GURU_ID,
  DEFAULT_KELAS_ID,
  FIRESTORE_COLLECTIONS,
  getJawabanKuisByKelas,
  getKelasMisconceptionAnalytics,
  getSiswaRemedialConcepts,
  recordQuizAttempt,
  resetAppStoreForTests,
  resetSiswaProgress,
  setFirestoreAdminForTests,
  type FirestoreCollectionRefLike,
  type FirestoreDocRefLike,
  type FirestoreLike,
  type FirestoreQueryDocSnapshotLike,
  type FirestoreQueryLike,
} from './app-store';
import { evaluateRequestAccess } from './auth-guard';

function createMockFirestore(): {
  db: FirestoreLike;
  collections: Map<string, Map<string, Record<string, unknown>>>;
} {
  const collections = new Map<string, Map<string, Record<string, unknown>>>();

  const getCol = (name: string) => {
    let map = collections.get(name);
    if (!map) {
      map = new Map();
      collections.set(name, map);
    }
    return map;
  };

  const makeQuery = (
    colName: string,
    filters: Array<{ field: string; value: unknown }> = [],
    maxLimit?: number
  ): FirestoreQueryLike => ({
    where(fieldPath: string, _op: '==', value: unknown) {
      return makeQuery(colName, [...filters, { field: fieldPath, value }], maxLimit);
    },
    limit(n: number) {
      return makeQuery(colName, filters, n);
    },
    async get() {
      const col = getCol(colName);
      let docs: FirestoreQueryDocSnapshotLike[] = [];
      for (const [id, data] of col.entries()) {
        const matches = filters.every((f) => data[f.field] === f.value);
        if (matches) {
          docs.push({
            id,
            data: () => ({ ...data }),
            ref: {
              async delete() {
                col.delete(id);
              },
            },
          });
        }
      }
      if (typeof maxLimit === 'number') {
        docs = docs.slice(0, maxLimit);
      }
      return { empty: docs.length === 0, docs };
    },
  });

  const db: FirestoreLike = {
    collection(colName: string): FirestoreCollectionRefLike {
      const base = makeQuery(colName);
      return {
        ...base,
        doc(docId: string): FirestoreDocRefLike {
          return {
            id: docId,
            async get() {
              const col = getCol(colName);
              const found = col.get(docId);
              return {
                id: docId,
                exists: Boolean(found),
                data: () => (found ? { ...found } : undefined),
              };
            },
            async set(data: Record<string, unknown>) {
              getCol(colName).set(docId, { ...data });
            },
            async delete() {
              getCol(colName).delete(docId);
            },
          };
        },
      };
    },
  };

  return { db, collections };
}

test('Seluruh 25 soal di QUIZ_DATA memiliki label konsep valid yang terhubung ke Penguat Konsep kurasi', () => {
  let totalSoal = 0;
  for (const modulId of ['1', '2', '3', '4', '5'] as const) {
    const kuis = QUIZ_DATA[modulId];
    assert.ok(kuis, `Modul ${modulId} harus ada`);
    assert.equal(kuis.soalList.length, 5, `Modul ${modulId} harus punya 5 soal`);
    for (const soal of kuis.soalList) {
      totalSoal += 1;
      const guide = KONSEP_CATALOG[soal.konsepId];
      assert.ok(guide, `konsepId ${soal.konsepId} pada ${soal.id} harus ada di KONSEP_CATALOG`);
      assert.ok(soal.konsepLabel.trim().length > 0);
      assert.ok(guide.penjelasanSingkat.length >= 30);
      assert.ok(guide.materiUrl.startsWith('/modul/'));
    }
  }
  assert.equal(totalSoal, 25);
  assert.equal(KONSEP_CATALOG['arah-gerak-diafragma'].simulasiUrl, '/simulasi-napas');
  assert.equal(KONSEP_CATALOG['perbedaan-inspirasi-ekspirasi'].simulasiUrl, '/simulasi-napas');
});

test('recordQuizAttempt merekam jawaban per soal ke koleksi pulmoedu_jawaban_kuis (Firestore) tanpa mengubah aturan penilaian & XP', async () => {
  const { db, collections } = createMockFirestore();
  setFirestoreAdminForTests(db);

  try {
    // Budi (siswa-02) mengerjakan Kuis Modul 2 dengan 2 soal salah (m2-q2 & m2-q4 -> keduanya konsep arah-gerak-diafragma)
    const jawaban1 = [
      { soalId: 'm2-q1', jawabanDipilih: 'B' }, // benar
      { soalId: 'm2-q2', jawabanDipilih: 'B' }, // salah (kunci A, arah-gerak-diafragma)
      { soalId: 'm2-q3', jawabanDipilih: 'B' }, // benar
      { soalId: 'm2-q4', jawabanDipilih: 'A' }, // salah (kunci B, arah-gerak-diafragma)
      { soalId: 'm2-q5', jawabanDipilih: 'B' }, // benar
    ];

    const res1 = await recordQuizAttempt('siswa-02', '2', 'kuis-2', jawaban1, 45);
    assert.equal(res1.success, true);
    assert.equal(res1.totalBenar, 3);
    assert.equal(res1.skor, 60);
    assert.equal(res1.xpGained, 60); // 3 * 20 XP

    // Percobaan kedua dengan jawaban sama -> XP idempoten (0 XP tambahan), namun jawaban tetap terekam untuk analitik
    const res2 = await recordQuizAttempt('siswa-02', '2', 'kuis-2', jawaban1, 40);
    assert.equal(res2.success, true);
    assert.equal(res2.skor, 60);
    assert.equal(res2.xpGained, 0);

    const jawabanCol = collections.get(FIRESTORE_COLLECTIONS.JAWABAN_KUIS);
    assert.ok(jawabanCol, 'Koleksi pulmoedu_jawaban_kuis harus terisi');
    assert.equal(jawabanCol.size, 10, '2 percobaan × 5 soal = 10 dokumen jawaban');

    const kelasRecords = await getJawabanKuisByKelas(DEFAULT_KELAS_ID);
    assert.equal(kelasRecords.length, 10);
    const wrongDiafragma = kelasRecords.filter(
      (r) => r.siswaId === 'siswa-02' && r.konsepId === 'arah-gerak-diafragma' && !r.benar
    );
    assert.equal(wrongDiafragma.length, 4);
    assert.equal(wrongDiafragma[0].kelasId, DEFAULT_KELAS_ID);
    assert.equal(wrongDiafragma[0].modulId, '2');
    assert.ok(wrongDiafragma[0].timestamp.length > 10);

    // Reset progres siswa-02 harus ikut menghapus jawaban kuis siswa-02 di pulmoedu_jawaban_kuis
    await recordQuizAttempt(
      'siswa-03',
      '1',
      'kuis-1',
      [
        { soalId: 'm1-q1', jawabanDipilih: 'B' },
        { soalId: 'm1-q2', jawabanDipilih: 'A' },
        { soalId: 'm1-q3', jawabanDipilih: 'A' }, // salah (fungsi-alveolus)
        { soalId: 'm1-q4', jawabanDipilih: 'A' },
        { soalId: 'm1-q5', jawabanDipilih: 'C' },
      ],
      30
    );
    const resetRes = await resetSiswaProgress(DEFAULT_KELAS_ID, 'siswa-02', DEFAULT_GURU_ID);
    assert.equal(resetRes.success, true);

    const remaining = await getJawabanKuisByKelas(DEFAULT_KELAS_ID);
    assert.equal(remaining.length, 5, 'Hanya jawaban siswa-03 yang tersisa setelah reset siswa-02');
    assert.ok(remaining.every((r) => r.siswaId === 'siswa-03'));
  } finally {
    setFirestoreAdminForTests(undefined);
  }
});

test('aggregateKelasMisconceptions menghitung tingkat kesalahan per modul/soal, peringkat Miskonsepsi Teratas, dan penanda siswa salah berulang', () => {
  // 1. Uji kondisi data kosong (jujur 0 percobaan)
  const empty = aggregateKelasMisconceptions([], [{ id: 'siswa-01', nama: 'Adit Pratama' }]);
  assert.equal(empty.totalPercobaanTerekam, 0);
  assert.equal(empty.totalJawabanTerekam, 0);
  assert.equal(empty.miskonsepsiTeratas.length, 0);
  assert.equal(empty.penandaSiswa.length, 0);
  assert.ok(empty.perModul.every((m) => m.tingkatKesalahanPersen === null));

  // 2. Uji data multi-siswa & multi-konsep
  const records: QuizAnswerRecord[] = [
    // Percobaan A (siswa-01, modul 2): salah 2 soal arah-gerak-diafragma, benar sisanya
    { id: '1', attemptId: 'att-1', siswaId: 'siswa-01', kelasId: 'k1', modulId: '2', questionId: 'm2-q1', konsepId: 'perbedaan-inspirasi-ekspirasi', opsiDipilih: 'B', benar: true, timestamp: '2026-11-30T10:00:00Z' },
    { id: '2', attemptId: 'att-1', siswaId: 'siswa-01', kelasId: 'k1', modulId: '2', questionId: 'm2-q2', konsepId: 'arah-gerak-diafragma', opsiDipilih: 'B', benar: false, timestamp: '2026-11-30T10:00:00Z' },
    { id: '3', attemptId: 'att-1', siswaId: 'siswa-01', kelasId: 'k1', modulId: '2', questionId: 'm2-q3', konsepId: 'perbedaan-inspirasi-ekspirasi', opsiDipilih: 'B', benar: true, timestamp: '2026-11-30T10:00:00Z' },
    { id: '4', attemptId: 'att-1', siswaId: 'siswa-01', kelasId: 'k1', modulId: '2', questionId: 'm2-q4', konsepId: 'arah-gerak-diafragma', opsiDipilih: 'A', benar: false, timestamp: '2026-11-30T10:00:00Z' },
    { id: '5', attemptId: 'att-1', siswaId: 'siswa-01', kelasId: 'k1', modulId: '2', questionId: 'm2-q5', konsepId: 'fungsi-alveolus', opsiDipilih: 'B', benar: true, timestamp: '2026-11-30T10:00:00Z' },
    // Percobaan B (siswa-02, modul 2): salah m2-q2 (arah-gerak-diafragma, opsi B lagi), benar lainnya
    { id: '6', attemptId: 'att-2', siswaId: 'siswa-02', kelasId: 'k1', modulId: '2', questionId: 'm2-q1', konsepId: 'perbedaan-inspirasi-ekspirasi', opsiDipilih: 'B', benar: true, timestamp: '2026-11-30T10:10:00Z' },
    { id: '7', attemptId: 'att-2', siswaId: 'siswa-02', kelasId: 'k1', modulId: '2', questionId: 'm2-q2', konsepId: 'arah-gerak-diafragma', opsiDipilih: 'B', benar: false, timestamp: '2026-11-30T10:10:00Z' },
    { id: '8', attemptId: 'att-2', siswaId: 'siswa-02', kelasId: 'k1', modulId: '2', questionId: 'm2-q3', konsepId: 'perbedaan-inspirasi-ekspirasi', opsiDipilih: 'A', benar: false, timestamp: '2026-11-30T10:10:00Z' },
    { id: '9', attemptId: 'att-2', siswaId: 'siswa-02', kelasId: 'k1', modulId: '2', questionId: 'm2-q4', konsepId: 'arah-gerak-diafragma', opsiDipilih: 'B', benar: true, timestamp: '2026-11-30T10:10:00Z' },
    { id: '10', attemptId: 'att-2', siswaId: 'siswa-02', kelasId: 'k1', modulId: '2', questionId: 'm2-q5', konsepId: 'fungsi-alveolus', opsiDipilih: 'B', benar: true, timestamp: '2026-11-30T10:10:00Z' },
  ];

  const analytics = aggregateKelasMisconceptions(records, [
    { id: 'siswa-01', nama: 'Adit Pratama', status: 'aktif' },
    { id: 'siswa-02', nama: 'Budi Santoso', status: 'aktif' },
  ]);

  assert.equal(analytics.totalPercobaanTerekam, 2);
  assert.equal(analytics.totalJawabanTerekam, 10);
  assert.equal(analytics.siswaBerpartisipasi, 2);

  // Modul 2: 4 salah dari 10 jawaban = 40%
  const mod2 = analytics.perModul.find((m) => m.modulId === '2')!;
  assert.equal(mod2.jumlahSalah, 4);
  assert.equal(mod2.totalJawaban, 10);
  assert.equal(mod2.tingkatKesalahanPersen, 40);
  assert.equal(mod2.totalPercobaan, 2);

  // Soal m2-q2: 2 salah dari 2 jawaban = 100%, pengecoh terbanyak opsi B (2x)
  const q2 = analytics.perSoal.find((q) => q.questionId === 'm2-q2')!;
  assert.equal(q2.tingkatKesalahanPersen, 100);
  assert.equal(q2.opsiSalahTerbanyak?.opsi, 'B');
  assert.equal(q2.opsiSalahTerbanyak?.jumlah, 2);

  // Peringkat Miskonsepsi Teratas: #1 arah-gerak-diafragma (3/4 = 75%), #2 perbedaan-inspirasi-ekspirasi (1/4 = 25%)
  assert.equal(analytics.miskonsepsiTeratas.length, 2);
  assert.equal(analytics.miskonsepsiTeratas[0].konsepId, 'arah-gerak-diafragma');
  assert.equal(analytics.miskonsepsiTeratas[0].tingkatKesalahanPersen, 75);
  assert.equal(analytics.miskonsepsiTeratas[0].jumlahSalah, 3);
  assert.equal(analytics.miskonsepsiTeratas[0].siswaTerdampakIds.length, 2);
  assert.equal(analytics.miskonsepsiTeratas[1].konsepId, 'perbedaan-inspirasi-ekspirasi');
  assert.equal(analytics.miskonsepsiTeratas[1].tingkatKesalahanPersen, 25);

  // Penanda siswa: hanya siswa-01 yang salah berulang (>= 2x) pada arah-gerak-diafragma;
  // siswa-02 hanya salah 1x pada masing-masing konsep sehingga tidak ditandai berulang.
  assert.equal(analytics.penandaSiswa.length, 1);
  assert.equal(analytics.penandaSiswa[0].siswaId, 'siswa-01');
  assert.equal(analytics.penandaSiswa[0].konsepBerulang[0].konsepId, 'arah-gerak-diafragma');
  assert.equal(analytics.penandaSiswa[0].konsepBerulang[0].jumlahSalah, 2);
});

test('Rekomendasi remedial siswa (setelah kuis & dashboard) menandai konsep yang perlu diperkuat dan merespons perbaikan', async () => {
  // 1. buildAttemptRemedialItems langsung dari hasil kuis
  const attemptRemedials = buildAttemptRemedialItems('3', [
    { soalId: 'm3-q1', jawabanDipilih: 'B', benar: true },
    { soalId: 'm3-q2', jawabanDipilih: 'C', benar: true },
    { soalId: 'm3-q3', jawabanDipilih: 'B', benar: false }, // frekuensi-napas-normal
    { soalId: 'm3-q4', jawabanDipilih: 'B', benar: true },
    { soalId: 'm3-q5', jawabanDipilih: 'A', benar: true },
  ]);
  assert.equal(attemptRemedials.length, 1);
  assert.equal(attemptRemedials[0].konsepId, 'frekuensi-napas-normal');
  assert.equal(attemptRemedials[0].guide.materiUrl, '/modul/3/materi/napas-dan-aktivitas');
  assert.equal(attemptRemedials[0].guide.simulasiUrl, '/simulasi-napas');

  // 2. Uji getStudentRemedialRecommendations: 1x salah lalu diperbaiki pada percobaan berikutnya -> tidak muncul lagi
  const improvedRecords: QuizAnswerRecord[] = [
    { id: 'r1', attemptId: 'a1', siswaId: 's1', kelasId: 'k1', modulId: '3', questionId: 'm3-q3', konsepId: 'frekuensi-napas-normal', opsiDipilih: 'B', benar: false, timestamp: '2026-11-30T08:00:00Z' },
    { id: 'r2', attemptId: 'a2', siswaId: 's1', kelasId: 'k1', modulId: '3', questionId: 'm3-q3', konsepId: 'frekuensi-napas-normal', opsiDipilih: 'A', benar: true, timestamp: '2026-11-30T09:00:00Z' },
  ];
  assert.equal(getStudentRemedialRecommendations(improvedRecords).length, 0);

  // 3. Integrasi end-to-end in-memory store: rekam kuis lalu baca getSiswaRemedialConcepts & getKelasMisconceptionAnalytics
  setFirestoreAdminForTests(null);
  resetAppStoreForTests();
  try {
    await recordQuizAttempt(
      'siswa-02',
      '1',
      'kuis-1',
      [
        { soalId: 'm1-q1', jawabanDipilih: 'A' }, // salah (organ-jalur-udara)
        { soalId: 'm1-q2', jawabanDipilih: 'B' }, // salah (organ-jalur-udara)
        { soalId: 'm1-q3', jawabanDipilih: 'C' }, // benar
        { soalId: 'm1-q4', jawabanDipilih: 'A' }, // benar
        { soalId: 'm1-q5', jawabanDipilih: 'C' }, // benar
      ],
      35
    );

    const studentRemedial = await getSiswaRemedialConcepts('siswa-02');
    assert.equal(studentRemedial.length, 1);
    assert.equal(studentRemedial[0].konsepId, 'organ-jalur-udara');
    assert.equal(studentRemedial[0].berulang, true);

    const kelasAnalytics = await getKelasMisconceptionAnalytics(DEFAULT_KELAS_ID);
    assert.equal(kelasAnalytics.totalPercobaanTerekam, 1);
    assert.equal(kelasAnalytics.miskonsepsiTeratas[0].konsepId, 'organ-jalur-udara');
    assert.equal(kelasAnalytics.penandaSiswa.length, 1);
    assert.equal(kelasAnalytics.penandaSiswa[0].siswaId, 'siswa-02');
  } finally {
    setFirestoreAdminForTests(undefined);
  }
});

test('Rute /guru/analitik dan /api/guru/analitik dijaga khusus role guru', () => {
  // Tanpa sesi
  const unauthPage = evaluateRequestAccess('/guru/analitik', null, null);
  assert.equal(unauthPage.action, 'redirect');
  if (unauthPage.action === 'redirect') {
    assert.equal(unauthPage.location, '/login-guru');
  }
  const unauthApi = evaluateRequestAccess('/api/guru/analitik', null, null);
  assert.equal(unauthApi.action, 'response');
  if (unauthApi.action === 'response') {
    assert.equal(unauthApi.response.status, 401);
  }

  // Sesi siswa -> 403
  const siswaSession = {
    uid: 'siswa-02',
    siswaId: 'siswa-02',
    nama: 'Budi Santoso',
    role: 'siswa' as const,
    kelasId: DEFAULT_KELAS_ID,
    isLoggedIn: true,
  };
  const studentPage = evaluateRequestAccess('/guru/analitik', siswaSession, null);
  assert.equal(studentPage.action, 'response');
  if (studentPage.action === 'response') {
    assert.equal(studentPage.response.status, 403);
  }
  const studentApi = evaluateRequestAccess('/api/guru/analitik', siswaSession, null);
  assert.equal(studentApi.action, 'response');
  if (studentApi.action === 'response') {
    assert.equal(studentApi.response.status, 403);
  }

  // Sesi guru -> allow
  const guruSession = {
    uid: DEFAULT_GURU_ID,
    guruId: DEFAULT_GURU_ID,
    nama: 'Ibu Sari',
    role: 'guru' as const,
    kelasId: DEFAULT_KELAS_ID,
    isLoggedIn: true,
  };
  assert.equal(evaluateRequestAccess('/guru/analitik', guruSession, null).action, 'allow');
  assert.equal(evaluateRequestAccess('/api/guru/analitik', guruSession, null).action, 'allow');
});
