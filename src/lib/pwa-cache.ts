/**
 * /src/lib/pwa-cache.ts
 * Konfigurasi versi cache, pembangun daftar URL offline (app shell, 5 modul,
 * materi, kuis, dan simulasi), serta pengklasifikasi strategi caching Service Worker.
 */

export const PWA_CACHE_VERSION = 'v3';

export const PWA_CACHE_NAMES = {
  static: `pulmoedu-static-${PWA_CACHE_VERSION}`,
  materi: `pulmoedu-materi-${PWA_CACHE_VERSION}`,
  pages: `pulmoedu-pages-${PWA_CACHE_VERSION}`,
} as const;

export const PWA_MANIFEST_URL = '/manifest.webmanifest';
export const PWA_SW_URL = '/sw.js';

export type SwCacheStrategy = 'network-only' | 'cache-first' | 'network-first';

export interface MateriRouteEntry {
  modulId: '1' | '2' | '3' | '4' | '5';
  topicId: string;
}

/** Seluruh topik materi resmi dari kelima modul (sinkron dengan src/content/materi/*.md) */
export const MATERI_TOPIC_ROUTES: readonly MateriRouteEntry[] = [
  { modulId: '1', topicId: 'organ-pernapasan' },
  { modulId: '2', topicId: 'proses-inspirasi-ekspirasi' },
  { modulId: '2', topicId: 'kapasitas-paru' },
  { modulId: '3', topicId: 'napas-dan-aktivitas' },
  { modulId: '3', topicId: 'piktogram-napas' },
  { modulId: '4', topicId: 'kesehatan-pernapasan' },
  { modulId: '5', topicId: 'proyek-stem-paru' },
  { modulId: '5', topicId: 'proyek-model-paru-paru' },
] as const;

/** Aset statis publik yang aman di-precache saat SW install (tanpa butuh sesi login) */
export const STATIC_SHELL_URLS: readonly string[] = [
  '/',
  PWA_MANIFEST_URL,
  '/favicon.png?v=hitam1',
  '/icon.svg?v=hitam1',
  '/pwa-192x192.png?v=hitam1',
  '/pwa-512x512.png?v=hitam1',
  '/pwa-maskable-512x512.png?v=hitam1',
  '/apple-touch-icon.png?v=hitam1',
] as const;

const STATIC_ASSET_EXTENSIONS_RE =
  /\.(?:js|mjs|css|png|jpg|jpeg|webp|svg|ico|woff|woff2|ttf|webmanifest)(?:\?.*)?$/i;

/**
 * Membangun daftar URL app shell & aset statis yang di-precache saat install SW.
 */
export function buildPrecacheUrlList(): string[] {
  return Array.from(new Set(STATIC_SHELL_URLS));
}

/**
 * Membangun daftar URL halaman siswa (5 modul, materi, kuis, simulasi, pengukuran,
 * proyek akhir, dashboard, buku piktogram) yang dihangatkan ke cache setelah siswa login.
 */
export function buildStudentOfflineUrls(
  topics: readonly MateriRouteEntry[] = MATERI_TOPIC_ROUTES
): string[] {
  const urls: string[] = [
    '/dashboard',
    '/modul',
    '/simulasi-napas',
    '/pengukuran-napas',
    '/proyek-akhir',
    '/buku-piktogram',
    '/tutor',
  ];

  const modulIds = ['1', '2', '3', '4', '5'] as const;
  for (const id of modulIds) {
    urls.push(`/modul/${id}`);
    urls.push(`/modul/${id}/kuis`);
  }

  for (const entry of topics) {
    urls.push(`/modul/${entry.modulId}/materi/${entry.topicId}`);
  }

  return Array.from(new Set(urls));
}

/**
 * Menentukan apakah sebuah nama cache milik PulmoEdu sudah kedaluwarsa
 * dan harus dihapus saat aktivasi versi Service Worker baru.
 */
export function isObsoleteCacheName(
  cacheName: string,
  activeCacheNames: readonly string[] = Object.values(PWA_CACHE_NAMES)
): boolean {
  if (!cacheName.startsWith('pulmoedu-')) return false;
  return !activeCacheNames.includes(cacheName);
}

/**
 * Mengklasifikasikan strategi caching Service Worker berdasarkan pathname & method:
 * - Non-GET, /api/*, /guru/*, /login-* -> network-only (guard auth/RBAC & AI Tutor tetap murni online)
 * - Aset statis (/_astro/*, gambar, font, manifest) & halaman materi/simulasi -> cache-first
 * - Navigasi halaman HTML lainnya -> network-first dengan fallback cache
 */
export function classifySwRequestStrategy(
  pathname: string,
  method: string = 'GET',
  acceptHeader: string = ''
): SwCacheStrategy {
  if (method.toUpperCase() !== 'GET') return 'network-only';

  const normalized = pathname.endsWith('/') && pathname !== '/' ? pathname.slice(0, -1) : pathname;

  // Jangan pernah meng-cache API, portal guru, atau halaman autentikasi
  if (
    normalized === '/sw.js' ||
    normalized.startsWith('/api/') ||
    normalized === '/api' ||
    normalized.startsWith('/guru/') ||
    normalized === '/guru' ||
    normalized === '/login-siswa' ||
    normalized === '/login-guru'
  ) {
    return 'network-only';
  }

  // Aset statis & bundle Astro -> cache-first
  if (normalized.startsWith('/_astro/') || STATIC_ASSET_EXTENSIONS_RE.test(normalized)) {
    return 'cache-first';
  }

  // Halaman materi modul & simulasi pernapasan -> cache-first (dibuka instan saat offline)
  if (/^\/modul\/[^/]+\/materi\/[^/]+$/.test(normalized) || normalized === '/simulasi-napas') {
    return 'cache-first';
  }

  // Navigasi HTML lainnya -> network-first dengan fallback cache
  if (acceptHeader.includes('text/html') || normalized === '/' || !normalized.includes('.')) {
    return 'network-first';
  }

  return 'network-first';
}

/**
 * Mengekstrak jalur aset `/_astro/*` dari HTML halaman SSR agar Service Worker
 * ikut menyimpan bundle JS/CSS/font yang dibutuhkan halaman offline.
 */
export function extractAstroAssetUrlsFromHtml(html: string): string[] {
  if (!html) return [];
  const found = new Set<string>();
  const regex = /(?:href|src|component-url|renderer-url)=["'](\/_astro\/[^"'?#]+)["']/g;
  let match: RegExpExecArray | null = regex.exec(html);
  while (match) {
    found.add(match[1]);
    match = regex.exec(html);
  }
  return Array.from(found);
}
