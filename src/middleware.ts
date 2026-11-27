/**
 * /src/middleware.ts
 * Middleware Astro — Membaca sesi aktif dari cookie bertanda tangan
 * dan menyiapkannya di Astro.locals untuk seluruh halaman SSR & API Routes.
 */
import { defineMiddleware } from 'astro:middleware';
import {
  SESSION_COOKIE_NAME,
  decodeSessionCookieValue,
  parseCookieHeader,
} from '@/lib/session-cookie';
import { resolveActiveSiswa } from '@/lib/app-store';

export const onRequest = defineMiddleware((context, next) => {
  const cookieHeader = context.request.headers.get('cookie');
  const rawToken = parseCookieHeader(cookieHeader, SESSION_COOKIE_NAME);
  const session = decodeSessionCookieValue(rawToken);

  context.locals.session = session;
  context.locals.activeSiswa = resolveActiveSiswa(session);

  return next();
});
