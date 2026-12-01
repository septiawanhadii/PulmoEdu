import test from 'node:test';
import assert from 'node:assert/strict';
import type { APIContext } from 'astro';
import {
  DEFAULT_GURU_ID,
  DEFAULT_KELAS_ID,
  FIRESTORE_COLLECTIONS,
  addSiswa,
  createKelas,
  createTeacherQuestion,
  getJawabanKuisByKelas,
  getKelasById,
  getKelasMisconceptionAnalytics,
  getMergedQuizForStudent,
  getSiswaById,
  getTeacherQuestionsByKelas,
  recordQuizAttempt,
  resetAppStoreForTests,
  setFirestoreAdminForTests,
  setTeacherQuestionActive,
  type FirestoreLike,
  type SiswaRecord,
} from '@/lib/app-store';
import {
  evaluateRequestAccess,
  isGuruAuthorizedForKelas,
  resolveTeacherSelectedKelasId,
} from '@/lib/auth-guard';
import { evaluateCertificateEligibility } from '@/lib/certificate';
import {
  SESSION_COOKIE_NAME,
  decodeSessionCookieValue,
} from '@/lib/session-cookie';
import { QUIZ_DATA } from '@/content/quizData';
import {
  GET as getGuruSoal,
  POST as postGuruSoal,
  PATCH as patchGuruSoal,
} from '@/pages/api/guru/soal';
import { GET as getGuruAnalitik } from '@/pages/api/guru/analitik';
import { GET as getGuruLaporan } from '@/pages/api/guru/laporan';
import {
  GET as getKelasApi,
  POST as postKelasApi,
  DELETE as deleteKelasApi,
} from '@/pages/api/kelas';
import type { UserSession } from '@/types';

function createMockFirestore(): {
  db: FirestoreLike;
  collections: Map<string, Map<string, Record<string, unknown>>>;
} {
  const collections = new Map<string, Map<string, Record<string, unknown>>>();

  const getColMap = (path: string) => {
    let map = collections.get(path);
    if (!map) {
      map = new Map();
      collections.set(path, map);
    }
    return map;
  };

  const makeQuery = (
    path: string,
    filters: Array<{ field: string; value: unknown }> = [],
    maxLimit?: number
  ) => ({
    where(fieldPath: string, _opStr: '==', value: unknown) {
      return makeQuery(path, [...filters, { field: fieldPath, value }], maxLimit);
    },
    limit(limit: number) {
      return makeQuery(path, filters, limit);
    },
    async get() {
      const col = getColMap(path);
      let entries = [...col.entries()].filter(([, data]) =>
        filters.every((f) => data[f.field] === f.value)
      );
      if (typeof maxLimit === 'number') {
        entries = entries.slice(0, maxLimit);
      }
      return {
        empty: entries.length === 0,
        docs: entries.map(([id, data]) => ({
          id,
          data: () => ({ ...data }),
          ref: {
            async delete() {
              col.delete(id);
            },
          },
        })),
      };
    },
  });

  const db: FirestoreLike = {
    collection(collectionPath: string) {
      const col = getColMap(collectionPath);
      return {
        ...makeQuery(collectionPath),
        doc(documentPath: string) {
          return {
            id: documentPath,
            async get() {
              const found = col.get(documentPath);
              return {
                id: documentPath,
                exists: found !== undefined,
                data: () => (found ? { ...found } : undefined),
              };
            },
            async set(data: Record<string, unknown>) {
              col.set(documentPath, { ...data });
            },
            async delete() {
              col.delete(documentPath);
            },
          };
        },
      };
    },
  };

  return { db, collections };
}

function makeApiContext(
  urlStr: string,
  options: {
    method?: string;
    body?: unknown;
    session: UserSession | null;
  }
): APIContext {
  const url = new URL(urlStr);
  const headers = new Headers({
    origin: url.origin,
    host: url.host,
  });
  let bodyStr: string | undefined;
  if (options.body !== undefined) {
    headers.set('content-type', 'application/json');
    bodyStr = JSON.stringify(options.body);
  }
  const request = new Request(urlStr, {
    method: options.method ?? 'GET',
    headers,
    body: bodyStr,
  });

  return {
    request,
    url,
    locals: {
      session: options.session,
      activeSiswa: null,
    },
  } as unknown as APIContext;
}

// ─────────────────────────────────────────────────────────────────────────────
// A. BANK SOAL GURU: MUNCUL DI KUIS KELAS YANG TEPAT, DINILAI SERVER-SIDE, TEREKAM
// ─────────────────────────────────────────────────────────────────────────────

test('Bank Soal Guru: soal muncul hanya di kelasnya, dinilai server-side, terekam dengan sumber "guru", dan nonaktif disembunyikan', async () => {
  setFirestoreAdminForTests(null);
  resetAppStoreForTests();

  const kelasB = await createKelas('guru-lain', 'Kelas 5B — SD Harapan', 'SD Harapan', 'Pak Budi');

  // Tambah 1 soal khusus untuk Kelas A (DEFAULT_KELAS_ID) pada Modul 2
  const created = await createTeacherQuestion({
    kelasId: DEFAULT_KELAS_ID,
    guruId: DEFAULT_GURU_ID,
    modulId: '2',
    konsepId: 'arah-gerak-diafragma',
    pertanyaan: 'Saat kita menarik napas dalam di kelas 5A, ke arah mana otot diafragma bergerak?',
    pilihan: [
      { id: 'A', teks: 'Bergerak turun dan mendatar' },
      { id: 'B', teks: 'Bergerak naik ke atas' },
      { id: 'C', teks: 'Berhenti total' },
      { id: 'D', teks: 'Menyempit ke samping' },
    ],
    kunciJawaban: 'A',
    penjelasan: 'Saat inspirasi, otot diafragma berkontraksi turun dan mendatar.',
  });

  // 1. Kuis Modul 2 untuk Kelas A menyertakan 5 soal bawaan + 1 soal guru
  const mergedKelasA = await getMergedQuizForStudent(DEFAULT_KELAS_ID, '2');
  assert.ok(mergedKelasA);
  assert.equal(mergedKelasA.soalList.length, 6);
  const teacherQInA = mergedKelasA.soalList.find((q) => q.id === created.id);
  assert.ok(teacherQInA);
  assert.equal(teacherQInA.sumber, 'guru');

  // 2. Kuis Modul 2 untuk Kelas B TIDAK menyertakan soal guru dari Kelas A
  const mergedKelasB = await getMergedQuizForStudent(kelasB.id, '2');
  assert.ok(mergedKelasB);
  assert.equal(mergedKelasB.soalList.length, 5);
  assert.equal(
    mergedKelasB.soalList.some((q) => q.id === created.id),
    false
  );

  // 3. Siswa Kelas A mengerjakan kuis: jawab semua soal bawaan benar, jawab soal guru SALAH ('B')
  const jawabanPayload = mergedKelasA.soalList.map((soal) => ({
    soalId: soal.id,
    jawabanDipilih: soal.id === created.id ? 'B' : soal.kunciJawaban,
  }));

  const attemptRes = await recordQuizAttempt('siswa-02', '2', 'kuis-2', jawabanPayload, 50);
  assert.equal(attemptRes.success, true);
  assert.equal(attemptRes.totalSoal, 6);
  assert.equal(attemptRes.totalBenar, 5);
  assert.equal(attemptRes.skor, Math.round((5 / 6) * 100));

  // 4. Jawaban soal guru terekam di jawaban kuis dengan sumber: 'guru'
  const recorded = await getJawabanKuisByKelas(DEFAULT_KELAS_ID);
  assert.equal(recorded.length, 6);
  const guruAnswerRec = recorded.find((r) => r.questionId === created.id);
  assert.ok(guruAnswerRec);
  assert.equal(guruAnswerRec.sumber, 'guru');
  assert.equal(guruAnswerRec.benar, false);
  assert.equal(guruAnswerRec.opsiDipilih, 'B');
  assert.equal(guruAnswerRec.konsepId, 'arah-gerak-diafragma');

  const builtInAnswerRec = recorded.find((r) => r.questionId === QUIZ_DATA['2'].soalList[0].id);
  assert.ok(builtInAnswerRec);
  assert.equal(builtInAnswerRec.sumber, 'bawaan');
  assert.equal(builtInAnswerRec.benar, true);

  // 5. Analitik miskonsepsi kelas otomatis menghitung soal guru
  const analytics = await getKelasMisconceptionAnalytics(DEFAULT_KELAS_ID);
  const soalStat = analytics.perSoal.find((s) => s.questionId === created.id);
  assert.ok(soalStat);
  assert.equal(soalStat.sumber, 'guru');
  assert.equal(soalStat.totalJawaban, 1);
  assert.equal(soalStat.jumlahSalah, 1);
  assert.equal(soalStat.tingkatKesalahanPersen, 100);
  assert.equal(analytics.miskonsepsiTeratas[0]?.konsepId, 'arah-gerak-diafragma');

  // 6. Nonaktifkan soal guru -> tidak muncul lagi di kuis siswa, tetapi riwayat jawaban tetap aman
  const toggleRes = await setTeacherQuestionActive(
    DEFAULT_KELAS_ID,
    created.id,
    DEFAULT_GURU_ID,
    false
  );
  assert.equal(toggleRes.success, true);
  assert.equal(toggleRes.question?.aktif, false);

  const mergedAfterDeactivate = await getMergedQuizForStudent(DEFAULT_KELAS_ID, '2');
  assert.ok(mergedAfterDeactivate);
  assert.equal(mergedAfterDeactivate.soalList.length, 5);
  assert.equal(
    mergedAfterDeactivate.soalList.some((q) => q.id === created.id),
    false
  );
  assert.equal((await getJawabanKuisByKelas(DEFAULT_KELAS_ID)).length, 6);
});

test('Bank Soal Guru: persistensi Firestore memakai koleksi pulmoedu_soal_guru dan pulmoedu_jawaban_kuis', async () => {
  const { db, collections } = createMockFirestore();
  setFirestoreAdminForTests(db);

  try {
    const q = await createTeacherQuestion({
      kelasId: DEFAULT_KELAS_ID,
      guruId: DEFAULT_GURU_ID,
      modulId: '1',
      konsepId: 'fungsi-alveolus',
      pertanyaan: 'Gas apakah yang diserap oleh darah di dalam alveolus paru-paru?',
      pilihan: [
        { id: 'A', teks: 'Oksigen (O2)' },
        { id: 'B', teks: 'Karbon Dioksida (CO2)' },
        { id: 'C', teks: 'Uap Air' },
        { id: 'D', teks: 'Asap Debu' },
      ],
      kunciJawaban: 'A',
    });

    // Tersimpan di koleksi pulmoedu_soal_guru
    const soalGuruCol = collections.get(FIRESTORE_COLLECTIONS.SOAL_GURU);
    assert.ok(soalGuruCol);
    assert.equal(soalGuruCol.has(q.id), true);

    const listFromDb = await getTeacherQuestionsByKelas(DEFAULT_KELAS_ID);
    assert.equal(listFromDb.length, 1);
    assert.equal(listFromDb[0].id, q.id);

    const merged = await getMergedQuizForStudent(DEFAULT_KELAS_ID, '1');
    assert.ok(merged);
    assert.equal(merged.soalList.length, 6);

    const res = await recordQuizAttempt(
      'siswa-02',
      '1',
      'kuis-1',
      merged.soalList.map((soal) => ({ soalId: soal.id, jawabanDipilih: soal.kunciJawaban })),
      42
    );
    assert.equal(res.success, true);
    assert.equal(res.totalSoal, 6);
    assert.equal(res.totalBenar, 6);
    assert.equal(res.skor, 100);

    const jawabanCol = collections.get(FIRESTORE_COLLECTIONS.JAWABAN_KUIS);
    assert.ok(jawabanCol);
    const savedTeacherAnswer = [...jawabanCol.values()].find((doc) => doc.questionId === q.id);
    assert.ok(savedTeacherAnswer);
    assert.equal(savedTeacherAnswer.sumber, 'guru');
    assert.equal(savedTeacherAnswer.benar, true);
  } finally {
    setFirestoreAdminForTests(null);
    resetAppStoreForTests();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// B. MULTI-SEKOLAH / MULTI-KELAS & ISOLASI RUANG LINGKUP KELAS (CLASS SCOPING)
// ─────────────────────────────────────────────────────────────────────────────

test('Class Scoping: guru kelas A ditolak (HTTP 403) saat mengakses bank soal, analitik, laporan, atau mutasi kelas B', async () => {
  setFirestoreAdminForTests(null);
  resetAppStoreForTests();

  const kelasB = await createKelas('guru-sekolah-b', 'Kelas 5A — SD Nusantara', 'SD Nusantara', 'Pak Rudi');
  const siswaB = await addSiswa(kelasB.id, 'Fajar Nugroho');
  assert.ok(siswaB);

  const soalKelasB = await createTeacherQuestion({
    kelasId: kelasB.id,
    guruId: 'guru-sekolah-b',
    modulId: '3',
    konsepId: 'frekuensi-napas-normal',
    pertanyaan: 'Berapa kisaran laju napas normal anak saat duduk tenang?',
    pilihan: [
      { id: 'A', teks: '12 sampai 20 kali per menit' },
      { id: 'B', teks: '60 sampai 80 kali per menit' },
      { id: 'C', teks: '2 sampai 4 kali per menit' },
      { id: 'D', teks: '100 kali per menit' },
    ],
    kunciJawaban: 'A',
  });

  // Sesi Guru A hanya memiliki izin untuk DEFAULT_KELAS_ID (Kelas 5A — SD Merdeka)
  const guruASession: UserSession = {
    uid: DEFAULT_GURU_ID,
    guruId: DEFAULT_GURU_ID,
    nama: 'Ibu Sari',
    sekolah: 'SD Merdeka',
    role: 'guru',
    kelasId: DEFAULT_KELAS_ID,
    kelasIds: [DEFAULT_KELAS_ID],
    isLoggedIn: true,
  };

  // 1. GET /api/guru/soal?kelasId=kelasB -> 403
  const resGetSoalB = await getGuruSoal(
    makeApiContext(`http://localhost:3000/api/guru/soal?kelasId=${kelasB.id}`, {
      session: guruASession,
    })
  );
  assert.equal(resGetSoalB.status, 403);

  // 2. POST /api/guru/soal ke kelasB -> 403
  const resPostSoalB = await postGuruSoal(
    makeApiContext('http://localhost:3000/api/guru/soal', {
      method: 'POST',
      session: guruASession,
      body: {
        kelasId: kelasB.id,
        modulId: '1',
        konsepId: 'organ-jalur-udara',
        pertanyaan: 'Percobaan menyisipkan soal ke kelas guru lain.',
        opsiA: 'A',
        opsiB: 'B',
        opsiC: 'C',
        opsiD: 'D',
        kunciJawaban: 'A',
      },
    })
  );
  assert.equal(resPostSoalB.status, 403);

  // 3. PATCH /api/guru/soal untuk menonaktifkan soal kelasB -> 403
  const resPatchSoalB = await patchGuruSoal(
    makeApiContext('http://localhost:3000/api/guru/soal', {
      method: 'PATCH',
      session: guruASession,
      body: {
        kelasId: kelasB.id,
        questionId: soalKelasB.id,
        aktif: false,
      },
    })
  );
  assert.equal(resPatchSoalB.status, 403);

  // 4. GET /api/guru/analitik?kelasId=kelasB -> 403
  const resAnalitikB = await getGuruAnalitik(
    makeApiContext(`http://localhost:3000/api/guru/analitik?kelasId=${kelasB.id}`, {
      session: guruASession,
    })
  );
  assert.equal(resAnalitikB.status, 403);

  // 5. GET /api/guru/laporan?kelasId=kelasB -> 403
  const resLaporanB = await getGuruLaporan(
    makeApiContext(`http://localhost:3000/api/guru/laporan?kelasId=${kelasB.id}`, {
      session: guruASession,
    })
  );
  assert.equal(resLaporanB.status, 403);

  // 6. POST /api/kelas?action=add-siswa ke kelasB -> 403
  const resAddSiswaB = await postKelasApi(
    makeApiContext('http://localhost:3000/api/kelas?action=add-siswa', {
      method: 'POST',
      session: guruASession,
      body: { action: 'add-siswa', kelasId: kelasB.id, nama: 'Siswa Penyusup' },
    })
  );
  assert.equal(resAddSiswaB.status, 403);

  // 7. DELETE /api/kelas?id=kelasB -> 403
  const resDeleteB = await deleteKelasApi(
    makeApiContext(`http://localhost:3000/api/kelas?id=${kelasB.id}`, {
      method: 'DELETE',
      session: guruASession,
    })
  );
  assert.equal(resDeleteB.status, 403);

  // 8. SSR page selector untuk kelasB -> 403
  const pageResolved = resolveTeacherSelectedKelasId(guruASession, kelasB.id, DEFAULT_KELAS_ID);
  assert.equal(pageResolved.ok, false);
  if (!pageResolved.ok) {
    assert.equal(pageResolved.response.status, 403);
  }
  assert.equal(isGuruAuthorizedForKelas(guruASession, kelasB.id), false);

  // 9. Guru A TETAP bisa membaca kelas A sendiri (200)
  const resGetSoalA = await getGuruSoal(
    makeApiContext(`http://localhost:3000/api/guru/soal?kelasId=${DEFAULT_KELAS_ID}`, {
      session: guruASession,
    })
  );
  assert.equal(resGetSoalA.status, 200);

  const resAnalitikA = await getGuruAnalitik(
    makeApiContext(`http://localhost:3000/api/guru/analitik?kelasId=${DEFAULT_KELAS_ID}`, {
      session: guruASession,
    })
  );
  assert.equal(resAnalitikA.status, 200);

  // 10. Siswa mencoba memanggil /api/guru/soal -> 403
  const siswaSession: UserSession = {
    uid: 'siswa-01',
    siswaId: 'siswa-01',
    nama: 'Adit Pratama',
    role: 'siswa',
    kelasId: DEFAULT_KELAS_ID,
    isLoggedIn: true,
  };
  const resSiswaSoal = await getGuruSoal(
    makeApiContext(`http://localhost:3000/api/guru/soal?kelasId=${DEFAULT_KELAS_ID}`, {
      session: siswaSession,
    })
  );
  assert.equal(resSiswaSoal.status, 403);
});

test('Multi-kelas: guru dapat membuat kelas tambahan di sekolahnya dengan kode unik & cookie sesi diperbarui', async () => {
  setFirestoreAdminForTests(null);
  resetAppStoreForTests();

  const guruASession: UserSession = {
    uid: DEFAULT_GURU_ID,
    guruId: DEFAULT_GURU_ID,
    nama: 'Ibu Sari',
    sekolah: 'SD Merdeka',
    role: 'guru',
    kelasId: DEFAULT_KELAS_ID,
    kelasIds: [DEFAULT_KELAS_ID],
    isLoggedIn: true,
  };

  const createRes = await postKelasApi(
    makeApiContext('http://localhost:3000/api/kelas', {
      method: 'POST',
      session: guruASession,
      body: { namaKelas: 'Kelas 5B — SD Merdeka', sekolah: 'SD Merdeka' },
    })
  );
  assert.equal(createRes.status, 201);
  const setCookie = createRes.headers.get('set-cookie');
  assert.ok(setCookie && setCookie.includes(`${SESSION_COOKIE_NAME}=`));

  const payload = (await createRes.json()) as {
    kelas: { id: string; namaKelas: string; sekolah: string; kodeKelas: string };
  };
  assert.equal(payload.kelas.namaKelas, 'Kelas 5B — SD Merdeka');
  assert.equal(payload.kelas.sekolah, 'SD Merdeka');
  assert.equal(payload.kelas.kodeKelas.length, 6);
  assert.notEqual(payload.kelas.kodeKelas, 'KLS123');

  // Verifikasi isi cookie sesi yang diperbarui benar-benar memuat kelas baru dan sekolah
  const cookieMatch = setCookie?.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));
  assert.ok(cookieMatch?.[1]);
  const refreshedSession = decodeSessionCookieValue(decodeURIComponent(cookieMatch[1]));
  assert.ok(refreshedSession);
  assert.equal(refreshedSession.role, 'guru');
  assert.equal(refreshedSession.sekolah, 'SD Merdeka');
  assert.ok(refreshedSession.kelasIds?.includes(DEFAULT_KELAS_ID));
  assert.ok(refreshedSession.kelasIds?.includes(payload.kelas.id));

  // Dengan sesi yang diperbarui, GET /api/kelas mengembalikan 2 kelas milik guru tersebut (tidak termasuk kelas guru lain)
  await createKelas('guru-lain', 'Kelas 6A — SD Lain', 'SD Lain', 'Pak Amir');
  const updatedSession: UserSession = {
    ...guruASession,
    kelasIds: [DEFAULT_KELAS_ID, payload.kelas.id],
  };
  const listRes = await getKelasApi(
    makeApiContext('http://localhost:3000/api/kelas', { session: updatedSession })
  );
  assert.equal(listRes.status, 200);
  const listJson = (await listRes.json()) as { kelas: Array<{ id: string; sekolah: string }> };
  assert.equal(listJson.kelas.length, 2);
  assert.equal(
    listJson.kelas.every((k) => k.sekolah === 'SD Merdeka'),
    true
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// C. SERTIFIKAT DIGITAL: ATURAN KELAYAKAN & AKSES HALAMAN
// ─────────────────────────────────────────────────────────────────────────────

function makeStudent(overrides: Partial<SiswaRecord>): SiswaRecord {
  return {
    id: 'siswa-test',
    nama: 'Nadia Putri',
    kodeAkses: 'N1P2',
    kelasId: DEFAULT_KELAS_ID,
    xpTotal: 0,
    streakCount: 1,
    lastActiveAt: '2026-11-28T08:00:00.000Z',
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
    ...overrides,
  };
}

test('Sertifikat Digital: layak hanya jika 5/5 modul selesai DAN proyek akhir STEM dikumpulkan', async () => {
  setFirestoreAdminForTests(null);
  resetAppStoreForTests();
  const kelas = await getKelasById(DEFAULT_KELAS_ID);
  assert.ok(kelas);

  // 1. Siswa tuntas 5/5 modul + proyek akhir -> LAYAK
  const completeStudent = makeStudent({
    xpTotal: 780,
    quizAttempts: [
      { id: 'q1', createdAt: '2026-11-20T09:00:00.000Z', siswaId: 'siswa-test', modulId: '1', kuisId: 'kuis-1', jawaban: [], skor: 100, durasiDetik: 30 },
      { id: 'q2', createdAt: '2026-11-21T09:00:00.000Z', siswaId: 'siswa-test', modulId: '2', kuisId: 'kuis-2', jawaban: [], skor: 80, durasiDetik: 35 },
      { id: 'q3', createdAt: '2026-11-22T09:00:00.000Z', siswaId: 'siswa-test', modulId: '3', kuisId: 'kuis-3', jawaban: [], skor: 100, durasiDetik: 40 },
      { id: 'q4', createdAt: '2026-11-23T09:00:00.000Z', siswaId: 'siswa-test', modulId: '4', kuisId: 'kuis-4', jawaban: [], skor: 100, durasiDetik: 40 },
      { id: 'q5', createdAt: '2026-11-24T09:00:00.000Z', siswaId: 'siswa-test', modulId: '5', kuisId: 'kuis-5', jawaban: [], skor: 100, durasiDetik: 45 },
    ],
    proyekAkhir: {
      komponenTerpasang: ['botol', 'sedotan', 'balon-paru', 'balon-diafragma'],
      refleksi: 'Ketika karet diafragma ditarik ke bawah, balon paru-paru mengembang!',
      submittedAt: '2026-11-25T10:30:00.000Z',
    },
  });

  const evalComplete = evaluateCertificateEligibility(completeStudent, kelas);
  assert.equal(evalComplete.eligible, true);
  assert.equal(evalComplete.completedModulCount, 5);
  assert.equal(evalComplete.proyekAkhirSelesai, true);
  assert.deepEqual(evalComplete.missingModulIds, []);
  assert.deepEqual(evalComplete.missingReasons, []);
  assert.equal(evalComplete.completionDateIso, '2026-11-25T10:30:00.000Z');
  assert.ok(evalComplete.completionDateFormatted);
  assert.equal(evalComplete.sekolahNama, 'SD Merdeka');
  assert.equal(evalComplete.guruNama, 'Ibu Sari');
  assert.equal(evalComplete.xpTotal, 780);
  assert.equal(evalComplete.certificateNumber, 'PLM-2026-N1P2');

  // 2. Siswa selesai kuis Modul 1-5 tetapi BELUM mengumpulkan proyek akhir -> BELUM LAYAK
  const missingProyekStudent = makeStudent({
    quizAttempts: completeStudent.quizAttempts,
    proyekAkhir: null,
  });
  const evalNoProyek = evaluateCertificateEligibility(missingProyekStudent, kelas);
  assert.equal(evalNoProyek.eligible, false);
  assert.equal(evalNoProyek.completedModulCount, 5);
  assert.equal(evalNoProyek.proyekAkhirSelesai, false);
  assert.equal(evalNoProyek.completionDateIso, null);
  assert.equal(
    evalNoProyek.missingReasons.some((r) => r.includes('Proyek Akhir')),
    true
  );

  // 3. Siswa sudah mengumpulkan proyek akhir tetapi belum menyelesaikan Modul 2 & 4 -> BELUM LAYAK
  const missingModulStudent = makeStudent({
    quizAttempts: [
      completeStudent.quizAttempts[0],
      completeStudent.quizAttempts[2],
    ],
    proyekAkhir: completeStudent.proyekAkhir,
  });
  const evalMissingModul = evaluateCertificateEligibility(missingModulStudent, kelas);
  assert.equal(evalMissingModul.eligible, false);
  assert.deepEqual(evalMissingModul.missingModulIds, ['2', '4']);
  assert.equal(evalMissingModul.proyekAkhirSelesai, true);
  assert.equal(evalMissingModul.missingReasons.length, 2);

  // 4. Siswa seed (Eka Putri, 4 modul, belum proyek akhir) -> BELUM LAYAK
  const eka = await getSiswaById('siswa-05');
  assert.ok(eka);
  const evalEka = evaluateCertificateEligibility(eka, kelas);
  assert.equal(evalEka.eligible, false);
  assert.equal(evalEka.completedModulCount, 4);
  assert.equal(evalEka.proyekAkhirSelesai, false);
});

test('Akses /sertifikat dijaga khusus role siswa di auth-guard', async () => {
  setFirestoreAdminForTests(null);
  resetAppStoreForTests();
  const siswa = await getSiswaById('siswa-01');
  assert.ok(siswa);

  // Anonim -> redirect /login-siswa
  const anonDecision = evaluateRequestAccess('/sertifikat', null, null);
  assert.deepEqual(anonDecision, { action: 'redirect', location: '/login-siswa' });

  // Guru -> 403 (guru melihat sertifikat lewat /guru/siswa/[siswaId]/sertifikat)
  const guruSession: UserSession = {
    uid: DEFAULT_GURU_ID,
    guruId: DEFAULT_GURU_ID,
    nama: 'Ibu Sari',
    role: 'guru',
    kelasId: DEFAULT_KELAS_ID,
    kelasIds: [DEFAULT_KELAS_ID],
    isLoggedIn: true,
  };
  const guruDecision = evaluateRequestAccess('/sertifikat', guruSession, null);
  assert.equal(guruDecision.action, 'response');
  if (guruDecision.action === 'response') {
    assert.equal(guruDecision.response.status, 403);
  }

  // Siswa -> allow
  const siswaSession: UserSession = {
    uid: siswa.id,
    siswaId: siswa.id,
    nama: siswa.nama,
    role: 'siswa',
    kelasId: siswa.kelasId,
    isLoggedIn: true,
  };
  const siswaDecision = evaluateRequestAccess('/sertifikat', siswaSession, siswa);
  assert.deepEqual(siswaDecision, { action: 'allow' });
});
