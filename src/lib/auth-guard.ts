/**
 * /src/lib/auth-guard.ts
 * Aturan otorisasi berbasis role (RBAC) di sisi server untuk Middleware Astro
 * dan seluruh API Route PulmoEdu.
 */
import type { UserSession } from '@/types';
import type { SiswaRecord } from '@/lib/app-store';

export type AccessDecision =
  | { action: 'allow' }
  | { action: 'redirect'; location: string }
  | { action: 'response'; response: Response };

const STUDENT_ONLY_PAGE_PREFIXES = [
  '/dashboard',
  '/modul',
  '/pengukuran-napas',
  '/simulasi-napas',
  '/buku-piktogram',
  '/proyek-akhir',
  '/profil',
  '/sertifikat',
  '/tutor',
] as const;

const SHARED_AUTH_PAGE_PREFIXES = ['/leaderboard'] as const;

const TEACHER_API_PREFIXES = ['/api/kelas', '/api/guru'] as const;

const STUDENT_ONLY_API_PREFIXES = [
  '/api/progress',
  '/api/quiz',
  '/api/pengukuran',
  '/api/proyek-akhir',
] as const;

const SHARED_AUTH_API_PREFIXES = ['/api/leaderboard', '/api/ai-tutor'] as const;

const ADMIN_API_PREFIXES = ['/api/admin'] as const;

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isAdminPagePath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return matchesPrefix(normalized, '/admin') && normalized !== '/admin/login';
}

export function isAdminApiPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return ADMIN_API_PREFIXES.some((prefix) => matchesPrefix(normalized, prefix));
}

export function isTeacherPagePath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return matchesPrefix(normalized, '/guru');
}

export function isTeacherApiPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return TEACHER_API_PREFIXES.some((prefix) => matchesPrefix(normalized, prefix));
}

export function isStudentOnlyPagePath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return STUDENT_ONLY_PAGE_PREFIXES.some((prefix) => matchesPrefix(normalized, prefix));
}

export function isSharedAuthPagePath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return SHARED_AUTH_PAGE_PREFIXES.some((prefix) => matchesPrefix(normalized, prefix));
}

export function isStudentOnlyApiPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return STUDENT_ONLY_API_PREFIXES.some((prefix) => matchesPrefix(normalized, prefix));
}

export function isSharedAuthApiPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return SHARED_AUTH_API_PREFIXES.some((prefix) => matchesPrefix(normalized, prefix));
}

function jsonError(status: 401 | 403, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * Mengembalikan halaman blokir HTTP 403 dalam Bahasa Indonesia tanpa memuat
 * data halaman target sama sekali.
 */
export function buildForbiddenPageResponse(
  requiredRole: 'guru' | 'siswa' | 'admin',
  currentRole: 'guru' | 'siswa' | 'admin'
): Response {
  const isTeacherArea = requiredRole === 'guru';
  const isAdminArea = requiredRole === 'admin';
  const title = isAdminArea
    ? 'Akses Ditolak — Super Admin'
    : isTeacherArea
      ? 'Akses Ditolak — Portal Guru'
      : 'Akses Ditolak — Area Siswa';
  const heading = isAdminArea
    ? 'Halaman Ini Khusus untuk Super Admin'
    : isTeacherArea
      ? 'Halaman Ini Khusus untuk Guru'
      : 'Halaman Ini Khusus untuk Siswa';
  const currentLabel =
    currentRole === 'admin' ? 'Super Admin' : currentRole === 'guru' ? 'Guru' : 'Siswa';
  const description = isAdminArea
    ? `Anda sedang masuk sebagai ${currentLabel}, sehingga tidak memiliki izin untuk membuka area Super Admin.`
    : isTeacherArea
      ? `Anda sedang masuk sebagai ${currentLabel}, sehingga tidak memiliki izin untuk membuka Portal Guru maupun melihat data kelas.`
      : `Anda sedang masuk sebagai ${currentLabel}. Halaman aktivitas belajar ini ditujukan khusus untuk akun Siswa.`;
  const backHref =
    currentRole === 'admin'
      ? '/admin/dashboard'
      : currentRole === 'guru'
        ? '/guru/dashboard'
        : '/dashboard';
  const backLabel =
    currentRole === 'admin'
      ? '← Kembali ke Dashboard Super Admin'
      : currentRole === 'guru'
        ? '← Kembali ke Dashboard Guru'
        : '← Kembali ke Dashboard Siswa';
  const switchHref = isAdminArea ? '/admin/login' : isTeacherArea ? '/login-guru' : '/login-siswa';
  const switchLabel = isAdminArea
    ? 'Masuk sebagai Super Admin'
    : isTeacherArea
      ? 'Masuk sebagai Guru'
      : 'Masuk sebagai Siswa';

  const html = `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title} | Pulmo Edu</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: #f0f9ff;
        color: #0f172a;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      .card {
        max-width: 460px;
        width: 100%;
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 20px;
        padding: 32px;
        text-align: center;
        box-shadow: 0 12px 30px rgba(15, 23, 42, 0.08);
      }
      .badge {
        display: inline-block;
        padding: 4px 12px;
        border-radius: 999px;
        background: #fee2e2;
        color: #b91c1c;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.04em;
        margin-bottom: 12px;
      }
      h1 {
        margin: 0 0 10px;
        font-size: 22px;
        line-height: 1.3;
      }
      p {
        margin: 0 0 24px;
        font-size: 14px;
        line-height: 1.6;
        color: #475569;
      }
      .actions {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .btn-primary {
        display: block;
        padding: 12px 18px;
        border-radius: 12px;
        background: #0284c7;
        color: #ffffff;
        text-decoration: none;
        font-weight: 700;
        font-size: 14px;
      }
      .btn-secondary {
        display: block;
        padding: 10px 18px;
        border-radius: 12px;
        background: #f8fafc;
        color: #0f172a;
        border: 1px solid #cbd5e1;
        text-decoration: none;
        font-weight: 600;
        font-size: 13px;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="badge">AKSES DITOLAK • 403</div>
      <h1>${heading}</h1>
      <p>${description}</p>
      <div class="actions">
        <a class="btn-primary" href="${backHref}">${backLabel}</a>
        <a class="btn-secondary" href="${switchHref}">${switchLabel}</a>
      </div>
    </main>
  </body>
</html>`;

  return new Response(html, {
    status: 403,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * Evaluasi izin akses untuk Middleware Astro berdasarkan pathname & sesi terverifikasi.
 */
export function evaluateRequestAccess(
  pathname: string,
  session: UserSession | null,
  activeSiswa: SiswaRecord | null
): AccessDecision {
  // 0a. Halaman khusus Super Admin (/admin/* selain /admin/login yang publik)
  if (isAdminPagePath(pathname)) {
    if (!session) {
      return { action: 'redirect', location: '/admin/login' };
    }
    if (session.role !== 'admin') {
      return {
        action: 'response',
        response: buildForbiddenPageResponse('admin', session.role),
      };
    }
    return { action: 'allow' };
  }

  // 0b. API khusus Super Admin (/api/admin/*)
  if (isAdminApiPath(pathname)) {
    if (!session) {
      return {
        action: 'response',
        response: jsonError(401, 'Autentikasi super admin diperlukan. Silakan masuk sebagai super admin terlebih dahulu.'),
      };
    }
    if (session.role !== 'admin') {
      return {
        action: 'response',
        response: jsonError(403, 'Akses ditolak. Endpoint ini khusus untuk Super Admin.'),
      };
    }
    return { action: 'allow' };
  }

  // 1. Halaman khusus Guru (/guru, /guru/*)
  if (isTeacherPagePath(pathname)) {
    if (!session) {
      return { action: 'redirect', location: '/login-guru' };
    }
    if (session.role !== 'guru') {
      return {
        action: 'response',
        response: buildForbiddenPageResponse('guru', session.role),
      };
    }
    return { action: 'allow' };
  }

  // 2. API khusus Guru (/api/kelas)
  if (isTeacherApiPath(pathname)) {
    if (!session) {
      return {
        action: 'response',
        response: jsonError(401, 'Autentikasi guru diperlukan. Silakan masuk sebagai guru terlebih dahulu.'),
      };
    }
    if (session.role !== 'guru') {
      return {
        action: 'response',
        response: jsonError(403, 'Akses ditolak. Endpoint ini khusus untuk Guru.'),
      };
    }
    return { action: 'allow' };
  }

  // 3. Halaman khusus Siswa
  if (isStudentOnlyPagePath(pathname)) {
    if (!session) {
      return { action: 'redirect', location: '/login-siswa' };
    }
    if (session.role !== 'siswa') {
      return {
        action: 'response',
        response: buildForbiddenPageResponse('siswa', session.role),
      };
    }
    if (!activeSiswa) {
      return { action: 'redirect', location: '/login-siswa' };
    }
    return { action: 'allow' };
  }

  // 4. Halaman terautentikasi bersama (/leaderboard — bisa dibuka Siswa maupun Guru)
  if (isSharedAuthPagePath(pathname)) {
    if (!session) {
      return { action: 'redirect', location: '/login-siswa' };
    }
    if (session.role === 'admin') {
      return {
        action: 'response',
        response: buildForbiddenPageResponse('siswa', session.role),
      };
    }
    if (session.role === 'siswa' && !activeSiswa) {
      return { action: 'redirect', location: '/login-siswa' };
    }
    return { action: 'allow' };
  }

  // 5. API khusus Siswa (/api/progress, /api/quiz, /api/pengukuran, /api/proyek-akhir)
  if (isStudentOnlyApiPath(pathname)) {
    if (!session) {
      return {
        action: 'response',
        response: jsonError(401, 'Autentikasi diperlukan. Silakan masuk sebagai siswa terlebih dahulu.'),
      };
    }
    if (session.role !== 'siswa') {
      return {
        action: 'response',
        response: jsonError(403, 'Akses ditolak. Endpoint ini khusus untuk Siswa.'),
      };
    }
    if (!activeSiswa) {
      return {
        action: 'response',
        response: jsonError(401, 'Sesi siswa tidak valid atau sudah berakhir. Silakan masuk kembali.'),
      };
    }
    return { action: 'allow' };
  }

  // 6. API terautentikasi bersama (/api/leaderboard, /api/ai-tutor)
  if (isSharedAuthApiPath(pathname)) {
    if (!session) {
      return {
        action: 'response',
        response: jsonError(401, 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.'),
      };
    }
    if (session.role === 'admin') {
      return {
        action: 'response',
        response: jsonError(403, 'Akses ditolak. Endpoint ini khusus untuk Siswa dan Guru.'),
      };
    }
    if (session.role === 'siswa' && !activeSiswa) {
      return {
        action: 'response',
        response: jsonError(401, 'Sesi siswa tidak valid atau sudah berakhir. Silakan masuk kembali.'),
      };
    }
    return { action: 'allow' };
  }

  // 7. Rute publik (/, /login-siswa, /login-guru, /admin/login, /api/session, aset statis)
  return { action: 'allow' };
}

// ─────────────────────────────────────────────────────────────────────────────
// DEFENSE-IN-DEPTH GUARDS UNTUK API ROUTE HANDLERS
// ─────────────────────────────────────────────────────────────────────────────

export function requireGuruApi(
  locals: Pick<App.Locals, 'session'>
): { ok: true; session: UserSession; guruId: string } | { ok: false; response: Response } {
  const session = locals.session;
  if (!session) {
    return {
      ok: false,
      response: jsonError(401, 'Autentikasi guru diperlukan. Silakan masuk sebagai guru terlebih dahulu.'),
    };
  }
  if (session.role !== 'guru') {
    return {
      ok: false,
      response: jsonError(403, 'Akses ditolak. Endpoint ini khusus untuk Guru.'),
    };
  }
  return {
    ok: true,
    session,
    guruId: session.guruId || session.uid,
  };
}

export function requireAdminApi(
  locals: Pick<App.Locals, 'session'>
): { ok: true; session: UserSession; adminId: string } | { ok: false; response: Response } {
  const session = locals.session;
  if (!session) {
    return {
      ok: false,
      response: jsonError(401, 'Autentikasi super admin diperlukan. Silakan masuk sebagai super admin terlebih dahulu.'),
    };
  }
  if (session.role !== 'admin') {
    return {
      ok: false,
      response: jsonError(403, 'Akses ditolak. Endpoint ini khusus untuk Super Admin.'),
    };
  }
  return { ok: true, session, adminId: session.adminId || session.uid };
}

export function requireSiswaApi(
  locals: Pick<App.Locals, 'session' | 'activeSiswa'>
):
  | { ok: true; session: UserSession; siswa: SiswaRecord; siswaId: string }
  | { ok: false; response: Response } {
  const session = locals.session;
  if (!session) {
    return {
      ok: false,
      response: jsonError(401, 'Autentikasi diperlukan. Silakan masuk sebagai siswa terlebih dahulu.'),
    };
  }
  if (session.role !== 'siswa') {
    return {
      ok: false,
      response: jsonError(403, 'Akses ditolak. Endpoint ini khusus untuk Siswa.'),
    };
  }
  const activeSiswa = locals.activeSiswa;
  const sessionSiswaId = session.siswaId || session.uid;
  if (!activeSiswa || activeSiswa.id !== sessionSiswaId) {
    return {
      ok: false,
      response: jsonError(401, 'Sesi siswa tidak valid atau sudah berakhir. Silakan masuk kembali.'),
    };
  }
  return {
    ok: true,
    session,
    siswa: activeSiswa,
    siswaId: sessionSiswaId,
  };
}

export function requireAnyAuthApi(
  locals: Pick<App.Locals, 'session' | 'activeSiswa'>
): { ok: true; session: UserSession } | { ok: false; response: Response } {
  const session = locals.session;
  if (!session) {
    return {
      ok: false,
      response: jsonError(401, 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.'),
    };
  }
  if (session.role === 'admin') {
    return {
      ok: false,
      response: jsonError(403, 'Akses ditolak. Endpoint ini khusus untuk Siswa dan Guru.'),
    };
  }
  if (session.role === 'siswa') {
    const sessionSiswaId = session.siswaId || session.uid;
    if (!locals.activeSiswa || locals.activeSiswa.id !== sessionSiswaId) {
      return {
        ok: false,
        response: jsonError(401, 'Sesi siswa tidak valid atau sudah berakhir. Silakan masuk kembali.'),
      };
    }
  }
  return { ok: true, session };
}

// ─────────────────────────────────────────────────────────────────────────────
// CLASS-SCOPING GUARDS UNTUK MULTI-KELAS / MULTI-SEKOLAH (GURU)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Mengembalikan daftar kelasId yang diizinkan oleh klaim sesi guru yang bertanda tangan.
 */
export function getAllowedKelasIdsForSession(session: UserSession | null | undefined): string[] {
  if (!session || session.role !== 'guru') return [];
  const ids = new Set<string>();
  if (Array.isArray(session.kelasIds)) {
    for (const id of session.kelasIds) {
      const trimmed = typeof id === 'string' ? id.trim() : '';
      if (trimmed) ids.add(trimmed);
    }
  }
  if (ids.size === 0 && typeof session.kelasId === 'string' && session.kelasId.trim()) {
    ids.add(session.kelasId.trim());
  }
  return [...ids];
}

/**
 * Memverifikasi apakah sesi guru memiliki hak akses terhadap `targetKelasId`.
 * Menolak lintas kelas apabila `targetKelasId` tidak tercantum pada klaim `kelasIds` sesi guru
 * atau pemilik kelas (`kelasOwnerGuruId`) tidak cocok dengan `guruId` sesi.
 */
export function isGuruAuthorizedForKelas(
  session: UserSession | null | undefined,
  targetKelasId: string,
  kelasOwnerGuruId?: string
): boolean {
  if (!session || session.role !== 'guru') return false;
  const cleanTarget = targetKelasId.trim();
  if (!cleanTarget) return false;

  const allowedIds = getAllowedKelasIdsForSession(session);
  if (!allowedIds.includes(cleanTarget)) {
    return false;
  }

  if (kelasOwnerGuruId !== undefined) {
    const sessionGuruId = session.guruId || session.uid;
    if (kelasOwnerGuruId !== sessionGuruId) {
      return false;
    }
  }

  return true;
}

/**
 * Guard API khusus guru dengan penegakan pembatasan ruang lingkup kelas (class-scoping).
 * Mengembalikan HTTP 403 jika guru mencoba membaca/mengubah data kelas di luar wewenangnya.
 */
export function requireGuruKelasAccess(
  locals: Pick<App.Locals, 'session'>,
  targetKelasId: string,
  kelasOwnerGuruId?: string
): { ok: true; session: UserSession; guruId: string; kelasId: string } | { ok: false; response: Response } {
  const auth = requireGuruApi(locals);
  if (!auth.ok) return auth;

  const cleanTarget = targetKelasId.trim();
  if (!cleanTarget) {
    return {
      ok: false,
      response: jsonError(403, 'Kelas target tidak valid atau tidak diizinkan.'),
    };
  }

  if (!isGuruAuthorizedForKelas(auth.session, cleanTarget, kelasOwnerGuruId)) {
    return {
      ok: false,
      response: jsonError(403, 'Akses ditolak. Anda tidak memiliki izin mengakses data kelas ini.'),
    };
  }

  return {
    ok: true,
    session: auth.session,
    guruId: auth.guruId,
    kelasId: cleanTarget,
  };
}

/**
 * Mengembalikan halaman blokir HTTP 403 ketika guru mencoba membuka data kelas
 * atau siswa yang berada di luar daftar kelas miliknya.
 */
export function buildForbiddenKelasPageResponse(): Response {
  const html = `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Akses Kelas Ditolak | Pulmo Edu</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: #f0f9ff;
        color: #0f172a;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      .card {
        max-width: 460px;
        width: 100%;
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 20px;
        padding: 32px;
        text-align: center;
        box-shadow: 0 12px 30px rgba(15, 23, 42, 0.08);
      }
      .badge {
        display: inline-block;
        padding: 4px 12px;
        border-radius: 999px;
        background: #fee2e2;
        color: #b91c1c;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.04em;
        margin-bottom: 12px;
      }
      h1 { margin: 0 0 10px; font-size: 22px; line-height: 1.3; }
      p { margin: 0 0 24px; font-size: 14px; line-height: 1.6; color: #475569; }
      .btn-primary {
        display: block;
        padding: 12px 18px;
        border-radius: 12px;
        background: #0284c7;
        color: #ffffff;
        text-decoration: none;
        font-weight: 700;
        font-size: 14px;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="badge">AKSES KELAS DITOLAK • 403</div>
      <h1>Kelas di Luar Wewenang Anda</h1>
      <p>Anda hanya dapat mengakses data siswa, bank soal, dan analitik dari kelas yang terhubung dengan akun guru Anda.</p>
      <a class="btn-primary" href="/guru/dashboard">← Kembali ke Dashboard Guru</a>
    </main>
  </body>
</html>`;

  return new Response(html, {
    status: 403,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * Menyelesaikan kelasId aktif untuk halaman SSR Portal Guru (`?kelasId=...`),
 * menolak dengan HTTP 403 bila parameter kelasId berada di luar kelas milik guru.
 */
export function resolveTeacherSelectedKelasId(
  session: UserSession,
  requestedKelasId: string | null | undefined,
  fallbackKelasId: string
): { ok: true; kelasId: string; allowedKelasIds: string[] } | { ok: false; response: Response } {
  const allowedKelasIds = getAllowedKelasIdsForSession(session);
  const cleanRequested = (requestedKelasId ?? '').trim();

  if (allowedKelasIds.length === 0) {
    return { ok: false, response: buildForbiddenKelasPageResponse() };
  }

  if (cleanRequested) {
    if (!isGuruAuthorizedForKelas(session, cleanRequested)) {
      return { ok: false, response: buildForbiddenKelasPageResponse() };
    }
    return { ok: true, kelasId: cleanRequested, allowedKelasIds };
  }

  const primary = allowedKelasIds[0] || session.kelasId || fallbackKelasId;
  return { ok: true, kelasId: primary, allowedKelasIds };
}
