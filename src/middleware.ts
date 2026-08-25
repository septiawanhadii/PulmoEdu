/**
 * /src/middleware.ts
 * Middleware Astro — Proteksi rute berbasis role (siswa vs guru)
 */
import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware((context, next) => {
  const { pathname } = context.url;

  // Stub middleware check — dihubungkan ke verifikasi sesi token di Fase 4
  if (pathname.startsWith('/dashboard') || pathname.startsWith('/guru')) {
    // Memperbolehkan navigasi sementara selama tahap development
  }

  return next();
});
