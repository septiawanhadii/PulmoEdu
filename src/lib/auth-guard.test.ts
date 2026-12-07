import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GURU_ACCOUNT,
  DEFAULT_GURU_ID,
  DEFAULT_KELAS_ID,
  getSiswaById,
  resetAppStoreForTests,
  resolveActiveSiswa,
  setFirestoreAdminForTests,
} from '@/lib/app-store';
import {
  SESSION_COOKIE_NAME,
  decodeSessionCookieValue,
  decodeSessionFromCookieHeader,
  encodeSessionCookieValue,
  verifyTeacherAccessCode,
} from '@/lib/session-cookie';
import { evaluateRequestAccess } from '@/lib/auth-guard';
import {
  DELETE as deleteSessionRoute,
  GET as getSessionRoute,
  POST as postSessionRoute,
} from '@/pages/api/session';
import {
  DELETE as deleteKelasRoute,
  GET as getKelasRoute,
  POST as postKelasRoute,
} from '@/pages/api/kelas';
import { GET as getProgressRoute, POST as postProgressRoute } from '@/pages/api/progress';
import { POST as postQuizRoute } from '@/pages/api/quiz';
import { GET as getPengukuranRoute, POST as postPengukuranRoute } from '@/pages/api/pengukuran';
import { POST as postProyekAkhirRoute } from '@/pages/api/proyek-akhir';
import { GET as getLeaderboardRoute } from '@/pages/api/leaderboard';
import { POST as postAiTutorRoute } from '@/pages/api/ai-tutor';
import type { UserSession } from '@/types';

const TEST_SESSION_SECRET = 'unit-test-session-secret-pulmoedu-64-chars-minimum-0123456789abcdef';
const TEST_TEACHER_CODE = 'kode-guru-uji-rahasia-2026';

describe('Autentikasi sesi berbasis role & proteksi RBAC (Roadmap Langkah 6)', () => {
  const prevSessionSecret = process.env.SESSION_SECRET;
  const prevTeacherCode = process.env.TEACHER_ACCESS_CODE;

  beforeEach(() => {
    process.env.SESSION_SECRET = TEST_SESSION_SECRET;
    process.env.TEACHER_ACCESS_CODE = TEST_TEACHER_CODE;
    resetAppStoreForTests();
    // Pakai in-memory store yang terisolasi untuk uji auth & RBAC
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

  async function loginAsStudent(kodeKelas: string, kodeAkses: string): Promise<{
    response: Response;
    cookiePair: string | null;
    locals: App.Locals;
  }> {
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

  async function loginAsTeacher(kodeAksesGuru: string): Promise<{
    response: Response;
    cookiePair: string | null;
    locals: App.Locals;
  }> {
    const url = new URL('http://127.0.0.1:3000/api/session');
    const request = new Request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'guru', kodeAksesGuru }),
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

  it('menolak sesi siswa dari halaman guru dan API guru dengan 403 tanpa membocorkan data guru', async () => {
    const { response: loginRes, locals: studentLocals } = await loginAsStudent('KLS123', 'C3D4');
    assert.equal(loginRes.status, 200);
    assert.equal(studentLocals.session?.role, 'siswa');
    assert.equal(studentLocals.session?.siswaId, 'siswa-02');

    // 1. Guard middleware untuk halaman /guru/* mengembalikan 403 HTML tanpa data guru/kelas
    for (const guruPath of ['/guru', '/guru/dashboard', '/guru/kelas', '/guru/siswa/siswa-01']) {
      const decision = evaluateRequestAccess(
        guruPath,
        studentLocals.session,
        studentLocals.activeSiswa
      );
      assert.equal(decision.action, 'response', `Rute ${guruPath} harus memblokir siswa`);
      if (decision.action === 'response') {
        assert.equal(decision.response.status, 403);
        const bodyText = await decision.response.text();
        assert.match(bodyText, /Khusus untuk Guru/i);
        assert.doesNotMatch(bodyText, /KLS123/);
        assert.doesNotMatch(bodyText, /Ibu Sari/);
      }
    }

    // 2. Guard middleware untuk /api/kelas mengembalikan 403 JSON
    const apiDecision = evaluateRequestAccess(
      '/api/kelas',
      studentLocals.session,
      studentLocals.activeSiswa
    );
    assert.equal(apiDecision.action, 'response');
    if (apiDecision.action === 'response') {
      assert.equal(apiDecision.response.status, 403);
    }

    // 3. Defense-in-depth langsung di handler GET/POST/DELETE /api/kelas
    const kelasUrl = new URL('http://127.0.0.1:3000/api/kelas');
    const getRes = await getKelasRoute({
      request: new Request(kelasUrl, { method: 'GET' }),
      url: kelasUrl,
      locals: studentLocals,
    } as unknown as Parameters<typeof getKelasRoute>[0]);
    assert.equal(getRes.status, 403);
    const getBody = (await getRes.json()) as { kelas?: unknown; error?: string };
    assert.equal(getBody.kelas, undefined, 'Data kelas tidak boleh dikembalikan ke siswa');
    assert.ok(getBody.error);

    const postRes = await postKelasRoute({
      request: new Request(kelasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ namaKelas: 'Kelas Ilegal' }),
      }),
      url: kelasUrl,
      locals: studentLocals,
    } as unknown as Parameters<typeof postKelasRoute>[0]);
    assert.equal(postRes.status, 403);

    const delUrl = new URL(`http://127.0.0.1:3000/api/kelas?id=${DEFAULT_KELAS_ID}`);
    const delRes = await deleteKelasRoute({
      request: new Request(delUrl, { method: 'DELETE' }),
      url: delUrl,
      locals: studentLocals,
    } as unknown as Parameters<typeof deleteKelasRoute>[0]);
    assert.equal(delRes.status, 403);
  });

  it('menerima login guru dengan TEACHER_ACCESS_CODE yang benar dan mengizinkan akses rute guru & /api/kelas', async () => {
    // Kode salah harus ditolak dengan 401 dan tanpa Set-Cookie
    const wrongLogin = await loginAsTeacher('kode-salah-123');
    assert.equal(wrongLogin.response.status, 401);
    assert.equal(wrongLogin.cookiePair, null);
    assert.equal(wrongLogin.locals.session, null);

    // Login guru dengan kode benar
    const { response: loginRes, cookiePair, locals: teacherLocals } =
      await loginAsTeacher(TEST_TEACHER_CODE);
    assert.equal(loginRes.status, 200);
    assert.ok(cookiePair, 'Login guru valid harus menerbitkan cookie pulmo_session');
    assert.ok(teacherLocals.session);
    assert.equal(teacherLocals.session.role, 'guru');
    assert.equal(teacherLocals.session.uid, DEFAULT_GURU_ID);
    assert.equal(teacherLocals.session.guruId, DEFAULT_GURU_ID);
    assert.equal(teacherLocals.session.nama, DEFAULT_GURU_ACCOUNT.nama);
    assert.equal(teacherLocals.session.kelasId, DEFAULT_KELAS_ID);
    assert.equal(teacherLocals.activeSiswa, null);

    // Middleware mengizinkan guru membuka /guru/*, /api/kelas, dan /leaderboard
    for (const allowedPath of [
      '/guru/dashboard',
      '/guru/kelas',
      '/guru/siswa/siswa-01',
      '/api/kelas',
      '/leaderboard',
      '/api/leaderboard',
    ]) {
      const decision = evaluateRequestAccess(
        allowedPath,
        teacherLocals.session,
        teacherLocals.activeSiswa
      );
      assert.equal(decision.action, 'allow', `Guru harus diizinkan pada ${allowedPath}`);
    }

    // Handler GET & POST /api/kelas menerima sesi guru
    const kelasUrl = new URL('http://127.0.0.1:3000/api/kelas');
    const getRes = await getKelasRoute({
      request: new Request(kelasUrl, { method: 'GET' }),
      url: kelasUrl,
      locals: teacherLocals,
    } as unknown as Parameters<typeof getKelasRoute>[0]);
    assert.equal(getRes.status, 200);
    const getBody = (await getRes.json()) as { kelas: Array<{ kodeKelas: string }> };
    assert.ok(getBody.kelas.some((k) => k.kodeKelas === 'KLS123'));

    const postRes = await postKelasRoute({
      request: new Request(kelasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ namaKelas: 'Kelas 5B — SD Merdeka' }),
      }),
      url: kelasUrl,
      locals: teacherLocals,
    } as unknown as Parameters<typeof postKelasRoute>[0]);
    assert.equal(postRes.status, 201);

    // Env TEACHER_ACCESS_CODE kosong → verifikasi melaporkan tidak terkonfigurasi & POST /api/session → 503
    delete process.env.TEACHER_ACCESS_CODE;
    assert.deepEqual(verifyTeacherAccessCode(TEST_TEACHER_CODE), {
      ok: false,
      configured: false,
    });
    const unconfiguredLogin = await loginAsTeacher(TEST_TEACHER_CODE);
    assert.equal(unconfiguredLogin.response.status, 503);
    assert.equal(unconfiguredLogin.cookiePair, null);
  });

  it('menolak request tanpa sesi: redirect ke login untuk halaman dan 401 untuk seluruh API terlindungi', async () => {
    const emptyLocals: App.Locals = { session: null, activeSiswa: null };

    // resolveActiveSiswa(null) tidak boleh lagi diam-diam mengembalikan siswa-01
    assert.equal(await resolveActiveSiswa(null), null);

    // Halaman guru → redirect /login-guru
    for (const guruPage of ['/guru', '/guru/dashboard', '/guru/kelas', '/guru/siswa/siswa-01']) {
      const decision = evaluateRequestAccess(guruPage, null, null);
      assert.deepEqual(decision, { action: 'redirect', location: '/login-guru' });
    }

    // Halaman siswa & bersama → redirect /login-siswa
    for (const studentPage of [
      '/dashboard',
      '/modul',
      '/modul/1',
      '/pengukuran-napas',
      '/buku-piktogram',
      '/proyek-akhir',
      '/profil',
      '/tutor',
      '/leaderboard',
    ]) {
      const decision = evaluateRequestAccess(studentPage, null, null);
      assert.deepEqual(decision, { action: 'redirect', location: '/login-siswa' });
    }

    // Halaman publik tetap diizinkan tanpa sesi
    for (const publicPath of ['/', '/login-siswa', '/login-guru', '/api/session']) {
      const decision = evaluateRequestAccess(publicPath, null, null);
      assert.deepEqual(decision, { action: 'allow' });
    }

    // Seluruh API terlindungi → 401
    for (const protectedApi of [
      '/api/kelas',
      '/api/progress',
      '/api/quiz',
      '/api/pengukuran',
      '/api/proyek-akhir',
      '/api/leaderboard',
      '/api/ai-tutor',
    ]) {
      const decision = evaluateRequestAccess(protectedApi, null, null);
      assert.equal(decision.action, 'response', `API ${protectedApi} harus mengembalikan 401`);
      if (decision.action === 'response') {
        assert.equal(decision.response.status, 401);
      }
    }

    // Defense-in-depth langsung pada setiap API handler tanpa sesi → 401
    const sessionStatusRes = await getSessionRoute({
      url: new URL('http://127.0.0.1:3000/api/session'),
      locals: emptyLocals,
    } as unknown as Parameters<typeof getSessionRoute>[0]);
    assert.equal(sessionStatusRes.status, 401);

    const kelasRes = await getKelasRoute({
      request: new Request('http://127.0.0.1:3000/api/kelas'),
      url: new URL('http://127.0.0.1:3000/api/kelas'),
      locals: emptyLocals,
    } as unknown as Parameters<typeof getKelasRoute>[0]);
    assert.equal(kelasRes.status, 401);

    const progressRes = await getProgressRoute({
      locals: emptyLocals,
    } as unknown as Parameters<typeof getProgressRoute>[0]);
    assert.equal(progressRes.status, 401);

    const quizRes = await postQuizRoute({
      request: new Request('http://127.0.0.1:3000/api/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modulId: '1', kuisId: 'kuis-1', jawaban: [] }),
      }),
      url: new URL('http://127.0.0.1:3000/api/quiz'),
      locals: emptyLocals,
    } as unknown as Parameters<typeof postQuizRoute>[0]);
    assert.equal(quizRes.status, 401);

    const pengukuranRes = await getPengukuranRoute({
      locals: emptyLocals,
    } as unknown as Parameters<typeof getPengukuranRoute>[0]);
    assert.equal(pengukuranRes.status, 401);

    const proyekRes = await postProyekAkhirRoute({
      request: new Request('http://127.0.0.1:3000/api/proyek-akhir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          komponenTerpasang: ['botol'],
          refleksi: 'Refleksi minimal dua puluh karakter untuk uji.',
        }),
      }),
      url: new URL('http://127.0.0.1:3000/api/proyek-akhir'),
      locals: emptyLocals,
    } as unknown as Parameters<typeof postProyekAkhirRoute>[0]);
    assert.equal(proyekRes.status, 401);

    const leaderboardRes = await getLeaderboardRoute({
      url: new URL('http://127.0.0.1:3000/api/leaderboard'),
      locals: emptyLocals,
    } as unknown as Parameters<typeof getLeaderboardRoute>[0]);
    assert.equal(leaderboardRes.status, 401);

    const aiTutorRes = await postAiTutorRoute({
      request: new Request('http://127.0.0.1:3000/api/ai-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pesan: 'Halo Pak Alvi' }),
      }),
      url: new URL('http://127.0.0.1:3000/api/ai-tutor'),
      locals: emptyLocals,
    } as unknown as Parameters<typeof postAiTutorRoute>[0]);
    assert.equal(aiTutorRes.status, 401);
  });

  it('menolak cookie sesi yang dirusak, dipalsukan, atau diubah role-nya', async () => {
    const studentSession: UserSession = {
      uid: 'siswa-02',
      siswaId: 'siswa-02',
      nama: 'Budi Santoso',
      role: 'siswa',
      kelasId: DEFAULT_KELAS_ID,
      isLoggedIn: true,
    };
    const validToken = encodeSessionCookieValue(studentSession);
    const [payloadB64, sig] = validToken.split('.');

    // 1. Ubah payload dari role 'siswa' ke 'guru' memakai tanda tangan lama
    const escalatedPayload = Buffer.from(
      JSON.stringify({
        uid: DEFAULT_GURU_ID,
        guruId: DEFAULT_GURU_ID,
        nama: 'Ibu Sari',
        role: 'guru',
        kelasId: DEFAULT_KELAS_ID,
        isLoggedIn: true,
        iat: Date.now(),
      }),
      'utf-8'
    ).toString('base64url');
    const forgedRoleCookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(`${escalatedPayload}.${sig}`)}`;
    assert.equal(decodeSessionFromCookieHeader(forgedRoleCookie), null);

    // 2. Ubah satu karakter pada signature
    const flippedSig = `${sig.slice(0, -1)}${sig.endsWith('a') ? 'b' : 'a'}`;
    assert.equal(decodeSessionCookieValue(`${payloadB64}.${flippedSig}`), null);

    // 3. Token tanpa tanda tangan atau format rusak
    assert.equal(decodeSessionCookieValue(payloadB64), null);
    assert.equal(decodeSessionCookieValue('bukan-cookie-valid'), null);

    // 4. Token yang ditandatangani dengan SESSION_SECRET berbeda harus ditolak
    process.env.SESSION_SECRET = 'secret-lain-yang-berbeda-0123456789abcdef0123456789abcdef';
    assert.equal(decodeSessionCookieValue(validToken), null);
    const localsAfterSecretChange = await buildLocalsFromCookie(
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(validToken)}`
    );
    assert.equal(localsAfterSecretChange.session, null);
    const decision = evaluateRequestAccess('/guru/dashboard', localsAfterSecretChange.session, null);
    assert.deepEqual(decision, { action: 'redirect', location: '/login-guru' });
  });

  it('mengikat identitas sesi pada semua API tulis siswa — siswaId di request body tidak bisa menimpa akun siswa lain', async () => {
    // Login sebagai Budi Santoso (siswa-02, kode C3D4)
    const { response: loginRes, locals: budiLocals } = await loginAsStudent('KLS123', 'C3D4');
    assert.equal(loginRes.status, 200);
    assert.equal(budiLocals.activeSiswa?.id, 'siswa-02');

    // Catat kondisi awal Adit (siswa-01) sebelum upaya spoofing
    const aditBefore = await getSiswaById('siswa-01');
    assert.ok(aditBefore);
    const aditInitialXp = aditBefore.xpTotal;
    const aditInitialTopics = [...(aditBefore.completedTopics['2'] || [])];
    const aditInitialQuizCount = aditBefore.quizAttempts.length;
    const aditInitialPengukuranCount = aditBefore.pengukuranNapas.length;
    const aditInitialProyek = aditBefore.proyekAkhir;

    // 1. POST /api/progress mencoba memalsukan siswaId: 'siswa-01'
    const progressUrl = new URL('http://127.0.0.1:3000/api/progress');
    const progressRes = await postProgressRoute({
      request: new Request(progressUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siswaId: 'siswa-01',
          modulId: '2',
          topicId: 'mekanisme-inspirasi',
        }),
      }),
      url: progressUrl,
      locals: budiLocals,
    } as unknown as Parameters<typeof postProgressRoute>[0]);
    assert.equal(progressRes.status, 200);

    // 2. POST /api/quiz mencoba memalsukan siswaId: 'siswa-01'
    const quizUrl = new URL('http://127.0.0.1:3000/api/quiz');
    const quizRes = await postQuizRoute({
      request: new Request(quizUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siswaId: 'siswa-01',
          modulId: '1',
          kuisId: 'kuis-1',
          jawaban: [{ soalId: 'm1-q1', jawabanDipilih: 'b' }],
          durasiDetik: 30,
        }),
      }),
      url: quizUrl,
      locals: budiLocals,
    } as unknown as Parameters<typeof postQuizRoute>[0]);
    assert.equal(quizRes.status, 200);

    // 3. POST /api/pengukuran mencoba memalsukan siswaId: 'siswa-01'
    const pengukuranUrl = new URL('http://127.0.0.1:3000/api/pengukuran');
    const pengukuranRes = await postPengukuranRoute({
      request: new Request(pengukuranUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siswaId: 'siswa-01',
          kondisi: 'tarik-napas-dalam',
          jumlahNapasPerMenit: 14,
          metodeInput: 'manual',
        }),
      }),
      url: pengukuranUrl,
      locals: budiLocals,
    } as unknown as Parameters<typeof postPengukuranRoute>[0]);
    assert.equal(pengukuranRes.status, 200);

    // 4. POST /api/proyek-akhir mencoba memalsukan siswaId: 'siswa-01'
    const proyekUrl = new URL('http://127.0.0.1:3000/api/proyek-akhir');
    const proyekRes = await postProyekAkhirRoute({
      request: new Request(proyekUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siswaId: 'siswa-01',
          komponenTerpasang: ['botol', 'sedotan', 'balon-kecil', 'membran'],
          refleksi: 'Ketika membran ditarik ke bawah, udara masuk dan balon paru-paru mengembang.',
        }),
      }),
      url: proyekUrl,
      locals: budiLocals,
    } as unknown as Parameters<typeof postProyekAkhirRoute>[0]);
    assert.equal(proyekRes.status, 200);

    // Verifikasi: Adit (siswa-01) TIDAK berubah sama sekali
    const aditAfter = await getSiswaById('siswa-01');
    assert.ok(aditAfter);
    assert.equal(aditAfter.xpTotal, aditInitialXp);
    assert.deepEqual(aditAfter.completedTopics['2'] || [], aditInitialTopics);
    assert.equal(aditAfter.quizAttempts.length, aditInitialQuizCount);
    assert.equal(aditAfter.pengukuranNapas.length, aditInitialPengukuranCount);
    assert.equal(aditAfter.proyekAkhir, aditInitialProyek);

    // Verifikasi: seluruh perubahan masuk ke Budi (siswa-02)
    const budiAfter = await getSiswaById('siswa-02');
    assert.ok(budiAfter);
    assert.ok((budiAfter.completedTopics['2'] || []).includes('mekanisme-inspirasi'));
    assert.ok(budiAfter.quizAttempts.length >= 1);
    assert.ok(
      budiAfter.pengukuranNapas.some(
        (p) => p.siswaId === 'siswa-02' && p.kondisi === 'tarik-napas-dalam'
      )
    );
    assert.ok(budiAfter.proyekAkhir);
    assert.ok(budiAfter.xpTotal > 120);
  });

  it('menghapus cookie sesi saat logout melalui DELETE /api/session', async () => {
    const url = new URL('http://127.0.0.1:3000/api/session');
    const res = await deleteSessionRoute({
      request: new Request(url, { method: 'DELETE' }),
      url,
      locals: { session: null, activeSiswa: null },
    } as unknown as Parameters<typeof deleteSessionRoute>[0]);
    assert.equal(res.status, 200);
    const setCookie = res.headers.get('set-cookie');
    assert.ok(setCookie);
    assert.match(setCookie, /pulmo_session=;/);
    assert.match(setCookie, /Max-Age=0/i);
  });

  it('membatasi /api/leaderboard ke kelas siswa sendiri dan menolak lintas kelas guru', async () => {
    const { locals: studentLocals } = await loginAsStudent('KLS123', 'C3D4');
    const otherClassRes = await getLeaderboardRoute({
      url: new URL('http://127.0.0.1:3000/api/leaderboard?kelasId=kelas-lain-ilegal'),
      locals: studentLocals,
    } as unknown as Parameters<typeof getLeaderboardRoute>[0]);
    assert.equal(otherClassRes.status, 200);
    const otherBody = (await otherClassRes.json()) as { kelasId: string };
    assert.equal(otherBody.kelasId, DEFAULT_KELAS_ID);

    const { locals: teacherLocals } = await loginAsTeacher(TEST_TEACHER_CODE);
    const forbiddenGuruRes = await getLeaderboardRoute({
      url: new URL('http://127.0.0.1:3000/api/leaderboard?kelasId=kelas-lain-ilegal'),
      locals: teacherLocals,
    } as unknown as Parameters<typeof getLeaderboardRoute>[0]);
    assert.equal(forbiddenGuruRes.status, 403);
  });
});
