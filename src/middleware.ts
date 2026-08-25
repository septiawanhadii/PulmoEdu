/**
 * /src/middleware.ts
 * Middleware Astro — Proteksi rute berbasis role (siswa vs guru)
 */
import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware((context, next) => {
  const { pathname } = context.url;

  // Proteksi rute siswa
  if (pathname.startsWith('/dashboard') || pathname.startsWith('/modul') || pathname.startsWith('/pengukuran-napas')) {
    // Pada fase ini, izinkan navigasi untuk kemudahan pengembangan & demo
  }

  // Proteksi rute guru
  if (pathname.startsWith('/guru')) {
    // Pada fase ini, izinkan navigasi untuk kemudahan pengembangan & demo
  }

  return next();
});
