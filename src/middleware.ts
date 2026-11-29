/**
 * /src/middleware.ts
 * Middleware Astro — Membaca sesi aktif dari cookie bertanda tangan
 * dan menyiapkannya di Astro.locals untuk seluruh halaman SSR & API Routes.
 */
import { defineMiddleware } from 'astro:middleware';
import { decodeSessionFromCookieHeader } from '@/lib/session-cookie';
import { resolveActiveSiswa } from '@/lib/app-store';

export const onRequest = defineMiddleware(async (context, next) => {
  const cookieHeader = context.request.headers.get('cookie');
  const session = decodeSessionFromCookieHeader(cookieHeader);

  context.locals.session = session;
  context.locals.activeSiswa = await resolveActiveSiswa(session);

  return next();
});
