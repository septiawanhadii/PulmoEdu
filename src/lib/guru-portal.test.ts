import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KELAS_ID,
  FIRESTORE_COLLECTIONS,
  getKelasPengukuranRecap,
  getKelasSummary,
  getSiswaById,
  recordMateriSelesai,
  recordPengukuranNapas,
  resetAppStoreForTests,
  resolveActiveSiswa,
  setFirestoreAdminForTests,
  type FirestoreCollectionRefLike,
  type FirestoreDocRefLike,
  type FirestoreLike,
  type FirestoreQueryLike,
} from '@/lib/app-store';
import { evaluateRequestAccess } from '@/lib/auth-guard';
import { escapeCsvCell } from '@/lib/laporan-csv';
import { decodeSessionFromCookieHeader } from '@/lib/session-cookie';
import { POST as postSessionRoute } from '@/pages/api/session';
import { DELETE as deleteKelasRoute, POST as postKelasRoute } from '@/pages/api/kelas';
import { GET as getLaporanRoute } from '@/pages/api/guru/laporan';

const TEST_SESSION_SECRET = 'unit-test-session-secret-guru-portal-step-7-0123456789abcdef';
const TEST_TEACHER_CODE = 'kode-guru-uji-step-7-2026';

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

describe('Peningkatan Portal Guru (Roadmap Langkah 7)', () => {
  const prevSessionSecret = process.env.SESSION_SECRET;
  const prevTeacherCode = process.env.TEACHER_ACCESS_CODE;

  beforeEach(() => {
    process.env.SESSION_SECRET = TEST_SESSION_SECRET;
    process.env.TEACHER_ACCESS_CODE = TEST_TEACHER_CODE;
    resetAppStoreForTests();
    setFirestoreAdminForTests(null);
  });

  afterEach(() => {
    if (prevSessionSecret === undefined) {
      delete process.env.SESSION_SECRET;
    } else {
      process.env.SESSION_SECRET = prevSessionSecret;
    }
    if (prevTeacherCode === undefined) {
      delete process.env.TEACHER_ACCESS_CODE;
    } else {
      process.env.TEACHER_ACCESS_CODE = prevTeacherCode;
    }
    setFirestoreAdminForTests(undefined);
  });

  async function buildLocalsFromCookie(cookieHeader: string | null): Promise<App.Locals> {
    const session = decodeSessionFromCookieHeader(cookieHeader);
    const activeSiswa = session?.role === 'siswa' ? await resolveActiveSiswa(session) : null;
    return { session, activeSiswa };
  }

  async function loginAsStudent(kodeKelas: string, kodeAkses: string) {
    const url = new URL('http://127.0.0.1:3000/api/session');
    const request = new Request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kodeKelas, kodeAkses }),
    });
    const response = await postSessionRoute({
      request,
      url,
      locals: { session: null, activeSiswa: null },
    } as unknown as Parameters<typeof postSessionRoute>[0]);

    const setCookie = response.headers.get('set-cookie');
    const cookiePair = setCookie ? setCookie.split(';')[0] : null;
    const locals = await buildLocalsFromCookie(cookiePair);
    return { response, cookiePair, locals };
  }

  async function loginAsTeacher() {
    const url = new URL('http://127.0.0.1:3000/api/session');
    const request = new Request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'guru', kodeAksesGuru: TEST_TEACHER_CODE }),
    });
    const response = await postSessionRoute({
      request,
      url,
      locals: { session: null, activeSiswa: null },
    } as unknown as Parameters<typeof postSessionRoute>[0]);

    const setCookie = response.headers.get('set-cookie');
    const cookiePair = setCookie ? setCookie.split(';')[0] : null;
    const locals = await buildLocalsFromCookie(cookiePair);
    return { response, cookiePair, locals };
  }

  it('menolak sesi siswa dengan 403 dari seluruh API manajemen kelas dan laporan guru', async () => {
    const { response: loginRes, locals: studentLocals } = await loginAsStudent('KLS123', 'C3D4');
    assert.equal(loginRes.status, 200);
    assert.equal(studentLocals.session?.role, 'siswa');

    // Guard middleware untuk rute baru guru
    for (const page of ['/guru/pengukuran', '/guru/laporan']) {
      const unauth = evaluateRequestAccess(page, null, null);
      assert.deepEqual(unauth, { action: 'redirect', location: '/login-guru' });

      const forbidden = evaluateRequestAccess(page, studentLocals.session, studentLocals.activeSiswa);
      assert.equal(forbidden.action, 'response');
      if (forbidden.action === 'response') {
        assert.equal(forbidden.response.status, 403);
      }
    }

    const unauthLaporanApi = evaluateRequestAccess('/api/guru/laporan', null, null);
    assert.equal(unauthLaporanApi.action, 'response');
    if (unauthLaporanApi.action === 'response') {
      assert.equal(unauthLaporanApi.response.status, 401);
    }

    const studentLaporanApi = evaluateRequestAccess(
      '/api/guru/laporan',
      studentLocals.session,
      studentLocals.activeSiswa
    );
    assert.equal(studentLaporanApi.action, 'response');
    if (studentLaporanApi.action === 'response') {
      assert.equal(studentLaporanApi.response.status, 403);
    }

    // Defense-in-depth di POST /api/kelas (add-siswa, deactivate-siswa, reset-siswa)
    const addUrl = new URL('http://127.0.0.1:3000/api/kelas?action=add-siswa');
    const addRes = await postKelasRoute({
      request: new Request(addUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kelasId: DEFAULT_KELAS_ID, nama: 'Siswa Gelap' }),
      }),
      url: addUrl,
      locals: studentLocals,
    } as unknown as Parameters<typeof postKelasRoute>[0]);
    assert.equal(addRes.status, 403);

    const deactivateUrl = new URL('http://127.0.0.1:3000/api/kelas?action=deactivate-siswa');
    const deactivateRes = await postKelasRoute({
      request: new Request(deactivateUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kelasId: DEFAULT_KELAS_ID, siswaId: 'siswa-01' }),
      }),
      url: deactivateUrl,
      locals: studentLocals,
    } as unknown as Parameters<typeof postKelasRoute>[0]);
    assert.equal(deactivateRes.status, 403);

    const resetUrl = new URL('http://127.0.0.1:3000/api/kelas?action=reset-siswa');
    const resetRes = await postKelasRoute({
      request: new Request(resetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kelasId: DEFAULT_KELAS_ID, siswaId: 'siswa-01' }),
      }),
      url: resetUrl,
      locals: studentLocals,
    } as unknown as Parameters<typeof postKelasRoute>[0]);
    assert.equal(resetRes.status, 403);

    // Defense-in-depth di GET /api/guru/laporan
    const laporanUrl = new URL(`http://127.0.0.1:3000/api/guru/laporan?kelasId=${DEFAULT_KELAS_ID}`);
    const laporanRes = await getLaporanRoute({
      request: new Request(laporanUrl, { method: 'GET' }),
      url: laporanUrl,
      locals: studentLocals,
    } as unknown as Parameters<typeof getLaporanRoute>[0]);
    assert.equal(laporanRes.status, 403);
  });

  it('menambah siswa baru menghasilkan kode login 4 karakter unik dan siswa tersebut dapat login melalui /api/session', async () => {
    const { locals: teacherLocals } = await loginAsTeacher();
    assert.equal(teacherLocals.session?.role, 'guru');

    const addUrl = new URL('http://127.0.0.1:3000/api/kelas?action=add-siswa');
    const addRes = await postKelasRoute({
      request: new Request(addUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kelasId: DEFAULT_KELAS_ID, nama: 'Nadia Kusuma' }),
      }),
      url: addUrl,
      locals: teacherLocals,
    } as unknown as Parameters<typeof postKelasRoute>[0]);

    assert.equal(addRes.status, 201);
    const body = (await addRes.json()) as {
      success: boolean;
      kodeKelas: string;
      siswa: { id: string; nama: string; kodeAkses: string; isActive: boolean };
    };
    assert.equal(body.success, true);
    assert.equal(body.kodeKelas, 'KLS123');
    assert.equal(body.siswa.nama, 'Nadia Kusuma');
    assert.equal(body.siswa.isActive, true);
    assert.match(body.siswa.kodeAkses, /^[A-Z0-9]{4}$/);

    // Siswa baru dapat langsung login memakai kode kelas & kode 4 karakter miliknya
    const studentLogin = await loginAsStudent('KLS123', body.siswa.kodeAkses);
    assert.equal(studentLogin.response.status, 200);
    assert.ok(studentLogin.cookiePair);
    assert.equal(studentLogin.locals.session?.role, 'siswa');
    assert.equal(studentLogin.locals.session?.siswaId, body.siswa.id);
    assert.equal(studentLogin.locals.activeSiswa?.id, body.siswa.id);
    assert.equal(studentLogin.locals.activeSiswa?.nama, 'Nadia Kusuma');
  });

  it('menonaktifkan siswa mencegah login ulang & menolak sesi lama, sementara data historis tetap tersimpan utuh', async () => {
    const { locals: teacherLocals } = await loginAsTeacher();

    // Tambah siswa baru lalu beri progres dan pengukuran
    const addUrl = new URL('http://127.0.0.1:3000/api/kelas?action=add-siswa');
    const addRes = await postKelasRoute({
      request: new Request(addUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kelasId: DEFAULT_KELAS_ID, nama: 'Raka Pratama' }),
      }),
      url: addUrl,
      locals: teacherLocals,
    } as unknown as Parameters<typeof postKelasRoute>[0]);
    const added = (await addRes.json()) as {
      siswa: { id: string; kodeAkses: string };
    };

    const initialLogin = await loginAsStudent('KLS123', added.siswa.kodeAkses);
    assert.equal(initialLogin.response.status, 200);
    const savedSession = initialLogin.locals.session;
    assert.ok(savedSession);

    await recordMateriSelesai(added.siswa.id, '1', 'organ-pernapasan');
    await recordPengukuranNapas(added.siswa.id, 'istirahat', 17);

    // Guru menonaktifkan siswa
    const deactivateUrl = new URL('http://127.0.0.1:3000/api/kelas?action=deactivate-siswa');
    const deactivateRes = await postKelasRoute({
      request: new Request(deactivateUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kelasId: DEFAULT_KELAS_ID, siswaId: added.siswa.id }),
      }),
      url: deactivateUrl,
      locals: teacherLocals,
    } as unknown as Parameters<typeof postKelasRoute>[0]);
    assert.equal(deactivateRes.status, 200);

    // Login ulang harus ditolak dengan 403 dan tanpa cookie
    const relogin = await loginAsStudent('KLS123', added.siswa.kodeAkses);
    assert.equal(relogin.response.status, 403);
    assert.equal(relogin.cookiePair, null);
    const reloginBody = (await relogin.response.json()) as { error?: string };
    assert.match(reloginBody.error || '', /dinonaktifkan/i);

    // Cookie lama pun tidak lagi menyelesaikan siswa aktif
    assert.equal(await resolveActiveSiswa(savedSession), null);

    // Data historis tetap ada utuh di store
    const stored = await getSiswaById(added.siswa.id);
    assert.ok(stored);
    assert.equal(stored.isActive, false);
    assert.equal(stored.status, 'nonaktif');
    assert.equal(stored.xpTotal, 40);
    assert.equal(stored.pengukuranNapas.length, 1);

    // Penghapusan siswa permanen via DELETE /api/kelas?action=del-siswa ditolak (405)
    const delSiswaUrl = new URL(
      `http://127.0.0.1:3000/api/kelas?action=del-siswa&kelasId=${DEFAULT_KELAS_ID}&siswaId=${added.siswa.id}`
    );
    const delSiswaRes = await deleteKelasRoute({
      request: new Request(delSiswaUrl, { method: 'DELETE' }),
      url: delSiswaUrl,
      locals: teacherLocals,
    } as unknown as Parameters<typeof deleteKelasRoute>[0]);
    assert.equal(delSiswaRes.status, 405);
  });

  it('mereset progres satu siswa membersihkan seluruh progres & pengukuran siswa itu saja (in-memory & Firestore), tanpa menyentuh siswa lain', async () => {
    // Uji langsung pada jalur Firestore (mockDb) agar penghapusan dokumen pulmoedu_pengukuran ikut terverifikasi
    const mockDb = new MockFirestore();
    resetAppStoreForTests();
    setFirestoreAdminForTests(mockDb);

    const { locals: teacherLocals } = await loginAsTeacher();

    // Pastikan siswa-01 (Adit) dan siswa-03 (Citra) serta siswa-05 (Eka) punya data awal
    const aditBefore = await getSiswaById('siswa-01');
    const citraBefore = await getSiswaById('siswa-03');
    const ekaBefore = await getSiswaById('siswa-05');
    assert.ok(aditBefore && citraBefore && ekaBefore);
    assert.equal(aditBefore.xpTotal, 250);
    assert.equal(aditBefore.pengukuranNapas.length, 2);
    assert.equal(aditBefore.quizAttempts.length, 1);
    assert.equal(aditBefore.badgeIds.length, 2);

    const citraInitialXp = citraBefore.xpTotal;
    const citraInitialQuizzes = citraBefore.quizAttempts.length;
    const citraInitialPengukuran = citraBefore.pengukuranNapas.length;
    const citraInitialBadges = [...citraBefore.badgeIds];

    const ekaInitialXp = ekaBefore.xpTotal;
    const ekaInitialPengukuran = ekaBefore.pengukuranNapas.length;
    const ekaInitialProyek = ekaBefore.proyekAkhir;

    // Reset hanya siswa-01 melalui POST /api/kelas?action=reset-siswa
    const resetUrl = new URL('http://127.0.0.1:3000/api/kelas?action=reset-siswa');
    const resetRes = await postKelasRoute({
      request: new Request(resetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kelasId: DEFAULT_KELAS_ID, siswaId: 'siswa-01' }),
      }),
      url: resetUrl,
      locals: teacherLocals,
    } as unknown as Parameters<typeof postKelasRoute>[0]);
    assert.equal(resetRes.status, 200);

    // Simulasikan restart server (kosongkan cache memori, baca ulang dari Firestore)
    resetAppStoreForTests();

    const aditAfter = await getSiswaById('siswa-01');
    assert.ok(aditAfter);
    assert.equal(aditAfter.xpTotal, 0);
    assert.deepEqual(aditAfter.completedTopics, {});
    assert.equal(aditAfter.quizAttempts.length, 0);
    assert.equal(aditAfter.pengukuranNapas.length, 0);
    assert.deepEqual(aditAfter.badgeIds, []);
    assert.equal(aditAfter.proyekAkhir, null);
    assert.equal(aditAfter.isActive, true);

    // Pastikan dokumen pulmoedu_pengukuran milik siswa-01 benar-benar dihapus di Firestore
    const pengukuranDocs = [...mockDb.getRawCollection(FIRESTORE_COLLECTIONS.PENGUKURAN).values()];
    assert.equal(
      pengukuranDocs.filter((d) => d.siswaId === 'siswa-01').length,
      0,
      'Dokumen pulmoedu_pengukuran milik siswa yang direset harus kosong'
    );
    assert.ok(
      pengukuranDocs.filter((d) => d.siswaId === 'siswa-03').length >= 1,
      'Dokumen pulmoedu_pengukuran milik siswa lain tidak boleh terhapus'
    );

    // Verifikasi siswa lain (Citra & Eka) benar-benar tidak tersentuh
    const citraAfter = await getSiswaById('siswa-03');
    const ekaAfter = await getSiswaById('siswa-05');
    assert.ok(citraAfter && ekaAfter);
    assert.equal(citraAfter.xpTotal, citraInitialXp);
    assert.equal(citraAfter.quizAttempts.length, citraInitialQuizzes);
    assert.equal(citraAfter.pengukuranNapas.length, citraInitialPengukuran);
    assert.deepEqual(citraAfter.badgeIds, citraInitialBadges);

    assert.equal(ekaAfter.xpTotal, ekaInitialXp);
    assert.equal(ekaAfter.pengukuranNapas.length, ekaInitialPengukuran);
    assert.deepEqual(ekaAfter.proyekAkhir, ekaInitialProyek);
  });

  it('menyusun daftar Perlu Perhatian, rekap Piktogram Kelas, dan mengekspor laporan CSV aman dari injeksi formula', async () => {
    const { locals: teacherLocals } = await loginAsTeacher();

    // 1. Cek daftar Perlu Perhatian: Doni Wijaya (belum-login) harus berada di posisi teratas
    const summary = await getKelasSummary(DEFAULT_KELAS_ID);
    assert.ok(summary.perluPerhatian.length >= 1);
    assert.equal(summary.perluPerhatian[0].id, 'siswa-04');
    assert.equal(summary.perluPerhatian[0].nama, 'Doni Wijaya');
    assert.equal(summary.perluPerhatian[0].status, 'belum-login');
    assert.equal(summary.perluPerhatian[0].prioritas, 'tinggi');

    // 2. Cek rekap pengukuran tingkat kelas (Buku Piktogram Kelas)
    const recap = await getKelasPengukuranRecap(DEFAULT_KELAS_ID);
    assert.equal(recap.totalPengukuran, 4);
    assert.equal(recap.siswaSudahMengukur, 3);
    assert.equal(recap.totalSiswa, 5);
    assert.ok(recap.rataKelasNapasPerMenit && recap.rataKelasNapasPerMenit > 0);
    assert.equal(recap.semuaPengukuran.length, 4);

    // 3. Cek sanitasi injeksi formula CSV
    assert.equal(escapeCsvCell('=SUM(A1:A5)'), `"'=SUM(A1:A5)"`);
    assert.equal(escapeCsvCell('+cmd|calc'), `"'+cmd|calc"`);
    assert.equal(escapeCsvCell('Budi, "Santoso"'), `"Budi, ""Santoso"""`);

    // 4. Cek endpoint GET /api/guru/laporan dengan sesi guru
    const laporanUrl = new URL(`http://127.0.0.1:3000/api/guru/laporan?kelasId=${DEFAULT_KELAS_ID}`);
    const laporanRes = await getLaporanRoute({
      request: new Request(laporanUrl, { method: 'GET' }),
      url: laporanUrl,
      locals: teacherLocals,
    } as unknown as Parameters<typeof getLaporanRoute>[0]);

    assert.equal(laporanRes.status, 200);
    assert.match(laporanRes.headers.get('content-type') || '', /text\/csv/i);
    assert.match(
      laporanRes.headers.get('content-disposition') || '',
      /attachment;\s*filename="laporan-kelas-KLS123-/i
    );

    const csvBytes = new Uint8Array(await laporanRes.arrayBuffer());
    assert.equal(csvBytes[0], 0xef, 'CSV harus diawali byte UTF-8 BOM (0xEF)');
    assert.equal(csvBytes[1], 0xbb, 'CSV harus diawali byte UTF-8 BOM (0xBB)');
    assert.equal(csvBytes[2], 0xbf, 'CSV harus diawali byte UTF-8 BOM (0xBF)');

    const csvText = new TextDecoder('utf-8').decode(csvBytes);
    assert.match(
      csvText,
      /"Nama Siswa","Kode Siswa","Status","XP Total","Modul Selesai \(dari 5\)","Rata-rata Nilai Kuis","Jumlah Pengukuran Napas"/
    );
    assert.match(csvText, /"Adit Pratama","A1B2","Aktif","250"/);
    assert.match(csvText, /"Doni Wijaya","G7H8","Belum Login","90"/);
    assert.match(csvText, /"Eka Putri","J9K1","Aktif","520"/);
  });
});
