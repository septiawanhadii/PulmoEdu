import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GURU_ID,
  DEFAULT_KELAS_ID,
  FIRESTORE_COLLECTIONS,
  addSiswa,
  computeModulProgress,
  countModulSelesai,
  createKelas,
  deleteKelas,
  deleteSiswa,
  findSiswaByKodeAkses,
  getAllKelas,
  getKelasById,
  getKelasByKode,
  getKelasSummary,
  getLeaderboard,
  getSiswaById,
  isUsingFirestorePersistence,
  recordMateriSelesai,
  recordPengukuranNapas,
  recordProyekAkhir,
  recordQuizAttempt,
  resetAppStoreForTests,
  resolveActiveSiswa,
  setFirestoreAdminForTests,
  type FirestoreCollectionRefLike,
  type FirestoreDocRefLike,
  type FirestoreLike,
  type FirestoreQueryLike,
} from '@/lib/app-store';
import {
  SESSION_COOKIE_NAME,
  decodeSessionCookieValue,
  decodeSessionFromCookieHeader,
  encodeSessionCookieValue,
  isSecureCookieContext,
  parseCookieHeader,
} from '@/lib/session-cookie';
import { POST as postSessionRoute } from '@/pages/api/session';
import { QUIZ_DATA } from '@/content/quizData';

/**
 * Mock Firestore in-memory yang meniru perilaku Firestore Admin SDK
 * untuk menguji jalur persistensi `pulmoedu_*` tanpa koneksi jaringan.
 */
class MockFirestore implements FirestoreLike {
  readonly collections = new Map<string, Map<string, Record<string, unknown>>>();

  private getBucket(name: string): Map<string, Record<string, unknown>> {
    let bucket = this.collections.get(name);
    if (!bucket) {
      bucket = new Map();
      this.collections.set(name, bucket);
    }
    return bucket;
  }

  seedRawDocument(collectionName: string, id: string, data: Record<string, unknown>): void {
    this.getBucket(collectionName).set(id, structuredClone(data));
  }

  getRawCollection(collectionName: string): Map<string, Record<string, unknown>> {
    return this.getBucket(collectionName);
  }

  collection(collectionPath: string): FirestoreCollectionRefLike {
    const buildQuery = (
      filters: Array<{ field: string; value: unknown }> = [],
      limitCount?: number
    ): FirestoreQueryLike => ({
      where: (fieldPath, _opStr, value) =>
        buildQuery([...filters, { field: fieldPath, value }], limitCount),
      limit: (n) => buildQuery(filters, n),
      get: async () => {
        const bucket = this.getBucket(collectionPath);
        let matched = [...bucket.entries()].filter(([, doc]) =>
          filters.every((f) => doc[f.field] === f.value)
        );
        if (typeof limitCount === 'number') {
          matched = matched.slice(0, limitCount);
        }
        return {
          empty: matched.length === 0,
          docs: matched.map(([id, doc]) => ({
            id,
            data: () => structuredClone(doc),
            ref: {
              delete: async () => {
                bucket.delete(id);
              },
            },
          })),
        };
      },
    });

    const baseQuery = buildQuery();

    return {
      ...baseQuery,
      doc: (documentPath: string): FirestoreDocRefLike => ({
        id: documentPath,
        get: async () => {
          const bucket = this.getBucket(collectionPath);
          const found = bucket.get(documentPath);
          return {
            id: documentPath,
            exists: found !== undefined,
            data: () => (found ? structuredClone(found) : undefined),
          };
        },
        set: async (data: Record<string, unknown>) => {
          const bucket = this.getBucket(collectionPath);
          bucket.set(documentPath, structuredClone(data));
        },
        delete: async () => {
          const bucket = this.getBucket(collectionPath);
          bucket.delete(documentPath);
        },
      }),
    };
  }
}

describe('PulmoEdu app-store (fallback in-memory) & session-cookie', () => {
  beforeEach(() => {
    setFirestoreAdminForTests(null);
    resetAppStoreForTests();
  });

  afterEach(() => {
    setFirestoreAdminForTests(undefined);
  });

  it('berjalan dalam mode in-memory saat Admin SDK tidak siap', () => {
    assert.equal(isUsingFirestorePersistence(), false);
  });

  it('memberikan +10 XP sekali saja saat menandai topik materi selesai (idempoten)', async () => {
    const before = (await getSiswaById('siswa-02'))!;
    assert.equal(before.xpTotal, 120);

    const first = await recordMateriSelesai('siswa-02', '1', 'organ-pernapasan');
    assert.equal(first.success, true);
    assert.equal(first.xpGained, 10);
    assert.equal(first.xpTotal, 130);
    assert.equal(first.alreadyCompleted, false);

    const second = await recordMateriSelesai('siswa-02', '1', 'organ-pernapasan');
    assert.equal(second.success, true);
    assert.equal(second.xpGained, 0);
    assert.equal(second.xpTotal, 130);
    assert.equal(second.alreadyCompleted, true);
  });

  it('menilai kuis di server terhadap QUIZ_DATA, menghitung selisih XP terbaik, dan membuka lencana', async () => {
    const soalM1 = QUIZ_DATA['1'].soalList;

    // Percobaan 1: 3 benar dari 5 -> skor 60, +60 XP
    const partialAnswers = soalM1.map((soal, idx) => ({
      soalId: soal.id,
      jawabanDipilih: idx < 3 ? soal.kunciJawaban : soal.kunciJawaban === 'A' ? 'B' : 'A',
    }));

    const attempt1 = await recordQuizAttempt('siswa-02', '1', 'kuis-1', partialAnswers, 40);
    assert.equal(attempt1.success, true);
    assert.equal(attempt1.totalBenar, 3);
    assert.equal(attempt1.skor, 60);
    assert.equal(attempt1.xpGained, 60);
    assert.equal(attempt1.xpTotal, 180);
    assert.equal(attempt1.badgeUnlocked, undefined);

    // Percobaan 2: skor sama (60) -> tidak ada XP tambahan
    const attempt2 = await recordQuizAttempt('siswa-02', '1', 'kuis-1', partialAnswers, 35);
    assert.equal(attempt2.xpGained, 0);
    assert.equal(attempt2.xpTotal, 180);

    // Percobaan 3: semua benar (skor 100 -> 120 XP potensi, selisih +60 XP) & buka badge ahli-alveolus
    const perfectAnswers = soalM1.map((soal) => ({
      soalId: soal.id,
      jawabanDipilih: soal.kunciJawaban,
    }));
    const attempt3 = await recordQuizAttempt('siswa-02', '1', 'kuis-1', perfectAnswers, 30);
    assert.equal(attempt3.skor, 100);
    assert.equal(attempt3.xpGained, 60);
    assert.equal(attempt3.xpTotal, 240);
    assert.equal(attempt3.badgeUnlocked, 'ahli-alveolus');

    const siswa = (await getSiswaById('siswa-02'))!;
    assert.equal(countModulSelesai(siswa), 1);
  });

  it('menyimpan pengukuran napas manual dan memberi +30 XP sekali per kondisi', async () => {
    const first = await recordPengukuranNapas('siswa-02', 'istirahat', 16);
    assert.equal(first.success, true);
    assert.equal(first.xpGained, 30);
    assert.equal(first.xpTotal, 150);
    assert.equal(first.badgeUnlocked, 'master-piktogram');

    // Kondisi sama tidak menambah XP lagi, namun tetap tercatat di riwayat
    const repeatSame = await recordPengukuranNapas('siswa-02', 'istirahat', 17);
    assert.equal(repeatSame.xpGained, 0);
    assert.equal(repeatSame.xpTotal, 150);

    // Kondisi berbeda menambah +30 XP lagi
    const different = await recordPengukuranNapas('siswa-02', 'setelah-aktivitas', 24);
    assert.equal(different.xpGained, 30);
    assert.equal(different.xpTotal, 180);

    const siswa = (await getSiswaById('siswa-02'))!;
    assert.equal(siswa.pengukuranNapas.length, 3);
    assert.equal(siswa.pengukuranNapas[0].jumlahNapasPerMenit, 24);
  });

  it('menyimpan proyek akhir STEM (+150 XP sekali) dan menandai Modul 5 selesai', async () => {
    const res1 = await recordProyekAkhir(
      'siswa-02',
      ['botol', 'balon', 'sedotan', 'karet', 'selotip'],
      'Saat karet diafragma ditarik ke bawah, tekanan udara turun sehingga balon mengembang.'
    );
    assert.equal(res1.success, true);
    assert.equal(res1.xpGained, 150);
    assert.equal(res1.xpTotal, 270);
    assert.equal(res1.badgeUnlocked, 'ilmuwan-paru-muda');

    const res2 = await recordProyekAkhir(
      'siswa-02',
      ['botol', 'balon', 'sedotan', 'karet', 'selotip'],
      'Refleksi diperbarui setelah mencoba simulasi inspirasi dan ekspirasi lebih dari 3 kali.'
    );
    assert.equal(res2.xpGained, 0);
    assert.equal(res2.xpTotal, 270);

    const prog = computeModulProgress((await getSiswaById('siswa-02'))!);
    assert.equal(prog.find((p) => p.modulId === '5')?.status, 'selesai');
  });

  it('mensinkronkan siswa baru dari manajemen kelas ke login, leaderboard, dan ringkasan guru', async () => {
    const created = await addSiswa(DEFAULT_KELAS_ID, 'Farah Nabila');
    assert.ok(created);

    const found = await findSiswaByKodeAkses('KLS123', created.kodeAkses);
    assert.ok(found);
    assert.equal(found.siswa.nama, 'Farah Nabila');

    await recordMateriSelesai(created.id, '1', 'organ-pernapasan');
    const summary = await getKelasSummary(DEFAULT_KELAS_ID);
    const row = summary.siswaRows.find((r) => r.id === created.id);
    assert.ok(row);
    assert.equal(row.xpTotal, 10);
    assert.equal(row.status, 'aktif');

    const leaderboard = await getLeaderboard(DEFAULT_KELAS_ID);
    assert.ok(leaderboard.some((e) => e.siswaId === created.id && e.xpTotal === 10));
  });

  it('menandatangani dan memverifikasi cookie sesi serta menolak cookie yang dimodifikasi', () => {
    const session = {
      uid: 'siswa-02',
      siswaId: 'siswa-02',
      nama: 'Budi Santoso',
      role: 'siswa' as const,
      kelasId: DEFAULT_KELAS_ID,
      isLoggedIn: true,
    };

    const raw = encodeSessionCookieValue(session);
    const parsed = parseCookieHeader(
      `foo=bar; pulmo_session=${encodeURIComponent(raw)}`,
      'pulmo_session'
    );
    assert.equal(parsed, raw);

    const decoded = decodeSessionCookieValue(parsed);
    assert.deepEqual(decoded, session);

    // Modifikasi signature harus ditolak
    const tampered = `${raw.slice(0, -2)}xx`;
    assert.equal(decodeSessionCookieValue(tampered), null);
  });
});

describe('PulmoEdu app-store (jalur Firestore dengan mock adminDb)', () => {
  let mockDb: MockFirestore;

  beforeEach(() => {
    mockDb = new MockFirestore();
    // Simulasikan koleksi eksisting proyek Justify agar teruji isolasinya
    mockDb.seedRawDocument('drafts', 'draft-1', { title: 'Justify draft' });
    mockDb.seedRawDocument('leads', 'lead-1', { email: 'lead@example.com' });

    resetAppStoreForTests();
    setFirestoreAdminForTests(mockDb);
  });

  afterEach(() => {
    setFirestoreAdminForTests(undefined);
  });

  it('melakukan seed awal ke koleksi berprefix pulmoedu_ tanpa menyentuh koleksi drafts/leads', async () => {
    assert.equal(isUsingFirestorePersistence(), true);

    assert.equal(await resolveActiveSiswa(null), null);

    const active = await resolveActiveSiswa({
      uid: 'siswa-01',
      siswaId: 'siswa-01',
      nama: 'Adit Pratama',
      role: 'siswa',
      kelasId: DEFAULT_KELAS_ID,
      isLoggedIn: true,
    });
    assert.ok(active);
    assert.equal(active.id, 'siswa-01');
    assert.equal(active.nama, 'Adit Pratama');
    assert.equal(active.pengukuranNapas.length, 2);

    // Pastikan seluruh koleksi PulmoEdu memakai prefix pulmoedu_
    assert.equal(mockDb.getRawCollection(FIRESTORE_COLLECTIONS.KELAS).size, 1);
    assert.equal(mockDb.getRawCollection(FIRESTORE_COLLECTIONS.SISWA).size, 5);
    assert.equal(mockDb.getRawCollection(FIRESTORE_COLLECTIONS.PENGUKURAN).size, 4);

    // Koleksi lain milik proyek Justify tidak tersentuh dan tidak ada koleksi tanpa prefix
    assert.equal(mockDb.getRawCollection('drafts').size, 1);
    assert.equal(mockDb.getRawCollection('leads').size, 1);
    assert.equal(mockDb.collections.has('kelas'), false);
    assert.equal(mockDb.collections.has('siswa'), false);
  });

  it('mempersistenkan kelas & siswa baru serta menghapusnya bersih lintas restart server', async () => {
    const newKelas = await createKelas(DEFAULT_GURU_ID, 'Kelas 6B — SD Nusantara');
    const newSiswa = await addSiswa(newKelas.id, 'Gilang Ramadhan');
    assert.ok(newSiswa);

    // Simulasi restart server (hapus cache memori, pertahankan Firestore mock)
    resetAppStoreForTests();

    const fetchedKelas = await getKelasByKode(newKelas.kodeKelas);
    assert.ok(fetchedKelas);
    assert.equal(fetchedKelas.namaKelas, 'Kelas 6B — SD Nusantara');
    assert.equal(fetchedKelas.siswaList.length, 1);
    assert.equal(fetchedKelas.siswaList[0].id, newSiswa.id);

    const allKelas = await getAllKelas(DEFAULT_GURU_ID);
    assert.equal(allKelas.length, 2);

    const login = await findSiswaByKodeAkses(newKelas.kodeKelas, newSiswa.kodeAkses);
    assert.ok(login);
    assert.equal(login.siswa.status, 'aktif');
    assert.equal(login.siswa.streakCount, 1);

    // Tambah pengukuran lalu hapus siswa & pastikan pengukuran ikut terhapus
    await recordPengukuranNapas(newSiswa.id, 'istirahat', 18);
    const beforeDel = await getSiswaById(newSiswa.id);
    assert.equal(beforeDel?.pengukuranNapas.length, 1);

    const deletedSiswa = await deleteSiswa(newKelas.id, newSiswa.id);
    assert.equal(deletedSiswa, true);
    assert.equal(await getSiswaById(newSiswa.id), null);

    const remainingForDeleted = [...mockDb.getRawCollection(FIRESTORE_COLLECTIONS.PENGUKURAN).values()]
      .filter((doc) => doc.siswaId === newSiswa.id);
    assert.equal(remainingForDeleted.length, 0);

    const deletedKelas = await deleteKelas(newKelas.id, DEFAULT_GURU_ID);
    assert.equal(deletedKelas, true);
    assert.equal(await getKelasById(newKelas.id), null);
  });

  it('mempersistenkan progres materi, kuis, pengukuran napas, proyek akhir, dan menurunkan leaderboard dari Firestore', async () => {
    // 1. Materi (+10 XP, idempoten)
    const m1 = await recordMateriSelesai('siswa-02', '1', 'organ-pernapasan');
    assert.equal(m1.xpGained, 10);
    assert.equal(m1.xpTotal, 130);
    const m2 = await recordMateriSelesai('siswa-02', '1', 'organ-pernapasan');
    assert.equal(m2.xpGained, 0);
    assert.equal(m2.alreadyCompleted, true);

    // 2. Kuis Modul 1 sempurna (+120 XP & badge ahli-alveolus, ulangi -> +0 XP)
    const perfectM1 = QUIZ_DATA['1'].soalList.map((soal) => ({
      soalId: soal.id,
      jawabanDipilih: soal.kunciJawaban,
    }));
    const q1 = await recordQuizAttempt('siswa-02', '1', 'kuis-1', perfectM1, 28);
    assert.equal(q1.skor, 100);
    assert.equal(q1.xpGained, 120);
    assert.equal(q1.xpTotal, 250);
    assert.equal(q1.badgeUnlocked, 'ahli-alveolus');

    const qRepeat = await recordQuizAttempt('siswa-02', '1', 'kuis-1', perfectM1, 25);
    assert.equal(qRepeat.xpGained, 0);
    assert.equal(qRepeat.xpTotal, 250);

    // 3. Pengukuran napas (tersimpan di pulmoedu_pengukuran, +30 XP sekali per kondisi)
    const p1 = await recordPengukuranNapas('siswa-02', 'istirahat', 16);
    assert.equal(p1.xpGained, 30);
    assert.equal(p1.xpTotal, 280);
    assert.equal(p1.badgeUnlocked, 'master-piktogram');
    assert.ok(mockDb.getRawCollection(FIRESTORE_COLLECTIONS.PENGUKURAN).has(p1.docId));

    const pSame = await recordPengukuranNapas('siswa-02', 'istirahat', 17);
    assert.equal(pSame.xpGained, 0);
    assert.equal(pSame.xpTotal, 280);

    // 4. Proyek akhir (+150 XP sekali & badge ilmuwan-paru-muda)
    const pr1 = await recordProyekAkhir(
      'siswa-02',
      ['botol', 'balon', 'sedotan', 'karet', 'selotip'],
      'Tekanan rongga dada turun saat diafragma berkontraksi sehingga udara masuk ke paru-paru.'
    );
    assert.equal(pr1.xpGained, 150);
    assert.equal(pr1.xpTotal, 430);
    assert.equal(pr1.badgeUnlocked, 'ilmuwan-paru-muda');

    const prRepeat = await recordProyekAkhir(
      'siswa-02',
      ['botol', 'balon', 'sedotan', 'karet', 'selotip'],
      'Pembaruan refleksi simulasi inspirasi dan ekspirasi paru-paru.'
    );
    assert.equal(prRepeat.xpGained, 0);
    assert.equal(prRepeat.xpTotal, 430);

    // Simulasi restart server — semua data harus terhidrasi utuh dari Firestore
    resetAppStoreForTests();

    const hydrated = (await getSiswaById('siswa-02'))!;
    assert.equal(hydrated.xpTotal, 430);
    assert.deepEqual(hydrated.completedTopics['1'], ['organ-pernapasan']);
    assert.equal(hydrated.quizAttempts.length, 2);
    assert.equal(hydrated.pengukuranNapas.length, 2);
    assert.ok(hydrated.proyekAkhir);
    assert.equal(countModulSelesai(hydrated), 2); // Modul 1 (kuis) & Modul 5 (proyek akhir)

    // Leaderboard & Ringkasan Guru diturunkan dari data Firestore
    const leaderboard = await getLeaderboard(DEFAULT_KELAS_ID);
    assert.equal(leaderboard[0].siswaId, 'siswa-05'); // 520 XP
    assert.equal(leaderboard[1].siswaId, 'siswa-02'); // 430 XP (naik di atas siswa-03 420 XP!)
    assert.equal(leaderboard[1].modulSelesai, 2);

    const summary = await getKelasSummary(DEFAULT_KELAS_ID);
    const budiRow = summary.siswaRows.find((r) => r.id === 'siswa-02');
    assert.ok(budiRow);
    assert.equal(budiRow.xpTotal, 430);
    assert.equal(budiRow.modulSelesai, 2);
    assert.ok(budiRow.pengukuranTerakhir === 16 || budiRow.pengukuranTerakhir === 17);
  });
});

describe('Resolusi login siswa & cookie sesi (/api/session + resolveActiveSiswa)', () => {
  const DEMO_STUDENTS = [
    { kodeAkses: 'A1B2', expectedUid: 'siswa-01', expectedNama: 'Adit Pratama', expectedXp: 250 },
    { kodeAkses: 'C3D4', expectedUid: 'siswa-02', expectedNama: 'Budi Santoso', expectedXp: 120 },
    { kodeAkses: 'E5F6', expectedUid: 'siswa-03', expectedNama: 'Citra Lestari', expectedXp: 420 },
    { kodeAkses: 'G7H8', expectedUid: 'siswa-04', expectedNama: 'Doni Wijaya', expectedXp: 90 },
    { kodeAkses: 'J9K1', expectedUid: 'siswa-05', expectedNama: 'Eka Putri', expectedXp: 520 },
  ] as const;

  let mockDb: MockFirestore;

  beforeEach(() => {
    mockDb = new MockFirestore();
    resetAppStoreForTests();
    setFirestoreAdminForTests(mockDb);
  });

  afterEach(() => {
    setFirestoreAdminForTests(undefined);
  });

  async function invokeLogin(
    kodeKelas: string,
    kodeAkses: string,
    extraHeaders: Record<string, string> = {}
  ): Promise<Response> {
    const url = new URL('http://127.0.0.1:3000/api/session');
    const request = new Request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...extraHeaders,
      },
      body: JSON.stringify({ kodeKelas, kodeAkses }),
    });

    return postSessionRoute({
      request,
      url,
      locals: {} as never,
    } as unknown as Parameters<typeof postSessionRoute>[0]);
  }

  it('menyelesaikan login setiap siswa demo (A1B2, C3D4, E5F6, G7H8, J9K1) ke siswa yang tepat dan menulis ke Firestore dengan siswaId tersebut', async () => {
    const previewHost = 'ais-dev-preview.asia-east1.run.app';
    const previewHeaders = {
      Origin: `https://${previewHost}`,
      'X-Forwarded-Host': previewHost,
      Referer: `https://${previewHost}/login-siswa`,
    };

    for (const demo of DEMO_STUDENTS) {
      const res = await invokeLogin('KLS123', demo.kodeAkses, previewHeaders);
      assert.equal(res.status, 200, `Login ${demo.kodeAkses} harus sukses`);

      const body = (await res.json()) as {
        success: boolean;
        siswa: { uid: string; nama: string; kelasId: string; xpTotal: number };
      };
      assert.equal(body.success, true);
      assert.equal(body.siswa.uid, demo.expectedUid);
      assert.equal(body.siswa.nama, demo.expectedNama);
      assert.equal(body.siswa.xpTotal, demo.expectedXp);

      const setCookie = res.headers.get('set-cookie');
      assert.ok(setCookie, `Set-Cookie wajib ada untuk ${demo.kodeAkses}`);
      assert.match(setCookie, /HttpOnly/i);
      assert.match(setCookie, /Secure/i);
      assert.match(setCookie, /SameSite=None/i);
      assert.match(setCookie, /Partitioned/i);

      // Kirim kembali nilai cookie dari Set-Cookie seperti browser di halaman /dashboard
      const cookiePair = setCookie.split(';')[0];
      const decodedSession = decodeSessionFromCookieHeader(cookiePair);
      assert.ok(decodedSession);
      assert.equal(decodedSession.uid, demo.expectedUid);
      assert.equal(decodedSession.nama, demo.expectedNama);

      const resolvedSiswa = await resolveActiveSiswa(decodedSession);
      assert.ok(resolvedSiswa, `resolveActiveSiswa wajib menemukan ${demo.expectedUid}`);
      assert.equal(resolvedSiswa.id, demo.expectedUid);
      assert.equal(resolvedSiswa.nama, demo.expectedNama);
    }

    // Pastikan penulisan ke Firestore untuk Budi (C3D4) membawa siswaId "siswa-02", bukan "siswa-01"
    const loginBudi = await invokeLogin('KLS123', 'C3D4', previewHeaders);
    const budiCookie = loginBudi.headers.get('set-cookie')!.split(';')[0];
    const budiSession = decodeSessionFromCookieHeader(budiCookie);
    const budiActive = await resolveActiveSiswa(budiSession);
    assert.ok(budiActive);
    assert.equal(budiActive.id, 'siswa-02');

    const measurement = await recordPengukuranNapas(budiActive.id, 'istirahat', 18);
    assert.equal(measurement.success, true);
    const savedDoc = mockDb
      .getRawCollection(FIRESTORE_COLLECTIONS.PENGUKURAN)
      .get(measurement.docId);
    assert.ok(savedDoc);
    assert.equal(savedDoc.siswaId, 'siswa-02');
  });

  it('menolak kode siswa atau kode kelas yang tidak dikenal dan tidak membuat sesi untuk siapa pun', async () => {
    const invalidCases = [
      { kodeKelas: 'KLS123', kodeAkses: 'ZZZZ', expectedStatus: 404 },
      { kodeKelas: 'SALAH9', kodeAkses: 'C3D4', expectedStatus: 404 },
      { kodeKelas: 'KLS123', kodeAkses: 'X', expectedStatus: 400 },
      { kodeKelas: 'KLS123', kodeAkses: '   ', expectedStatus: 400 },
    ];

    for (const tc of invalidCases) {
      const res = await invokeLogin(tc.kodeKelas, tc.kodeAkses);
      assert.equal(res.status, tc.expectedStatus);
      assert.equal(
        res.headers.get('set-cookie'),
        null,
        `Login tidak valid (${tc.kodeKelas}/${tc.kodeAkses}) tidak boleh membuat Set-Cookie`
      );
      const body = (await res.json()) as { error?: string; success?: boolean };
      assert.equal(body.success, undefined);
      assert.ok(body.error);
    }
  });

  it('mendeteksi konteks HTTPS/proxy/iframe dan memilih sesi terbaru bila ada duplikat cookie', () => {
    const proxyUrl = new URL('http://0.0.0.0:3000/api/session');
    const proxyReq = new Request(proxyUrl, {
      method: 'POST',
      headers: {
        Origin: 'https://ais-dev-example.asia-east1.run.app',
        'X-Forwarded-Host': 'ais-dev-example.asia-east1.run.app',
      },
    });
    assert.equal(isSecureCookieContext(proxyReq, proxyUrl), true);

    const localUrl = new URL('http://127.0.0.1:3000/api/session');
    const localReq = new Request(localUrl, { method: 'POST' });
    assert.equal(isSecureCookieContext(localReq, localUrl), false);

    // Simulasikan header Cookie berisi cookie lama (siswa-01) dan cookie baru (siswa-02)
    const oldToken = encodeSessionCookieValue(
      {
        uid: 'siswa-01',
        nama: 'Adit Pratama',
        role: 'siswa',
        kelasId: DEFAULT_KELAS_ID,
        isLoggedIn: true,
      },
      1_700_000_000_000
    );
    const newToken = encodeSessionCookieValue(
      {
        uid: 'siswa-02',
        nama: 'Budi Santoso',
        role: 'siswa',
        kelasId: DEFAULT_KELAS_ID,
        isLoggedIn: true,
      },
      1_700_000_100_000
    );

    const duplicateHeader = `${SESSION_COOKIE_NAME}=invalid.sig; ${SESSION_COOKIE_NAME}=${encodeURIComponent(oldToken)}; ${SESSION_COOKIE_NAME}=${encodeURIComponent(newToken)}`;
    const chosen = decodeSessionFromCookieHeader(duplicateHeader);
    assert.ok(chosen);
    assert.equal(chosen.uid, 'siswa-02');
    assert.equal(chosen.nama, 'Budi Santoso');
  });
});

