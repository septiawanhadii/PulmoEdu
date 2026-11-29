/**
 * /src/middleware.ts
 * Middleware Astro — Memverifikasi cookie sesi bertanda tangan (HMAC-SHA256),
 * menyiapkan Astro.locals, dan menegakkan guard autentikasi + role (RBAC)
 * untuk seluruh halaman SSR & API Routes sebelum handler dijalankan.
 */
import { defineMiddleware } from 'astro:middleware';
import { decodeSessionFromCookieHeader } from '@/lib/session-cookie';
import { resolveActiveSiswa } from '@/lib/app-store';
import { evaluateRequestAccess } from '@/lib/auth-guard';

export const onRequest = defineMiddleware(async (context, next) => {
  const cookieHeader = context.request.headers.get('cookie');
  const session = decodeSessionFromCookieHeader(cookieHeader);
  const activeSiswa =
    session?.role === 'siswa' ? await resolveActiveSiswa(session) : null;

  context.locals.session = session;
  context.locals.activeSiswa = activeSiswa;

  const decision = evaluateRequestAccess(context.url.pathname, session, activeSiswa);
  if (decision.action === 'redirect') {
    return context.redirect(decision.location);
  }
  if (decision.action === 'response') {
    return decision.response;
  }

  return next();
});
