/*
 * /public/sw.js
 * Service Worker PulmoEdu — Mode Offline & PWA (Berversi)
 *
 * Strategi:
 * - Versi cache eksplisit (`v1`): aktivasi versi baru otomatis menghapus cache `pulmoedu-*` lama.
 * - Cache-First (dengan pembaruan latar saat online): aset statis (/_astro/*, ikon, font, manifest)
 *   serta halaman materi modul (/modul/[id]/materi/[topic]) dan /simulasi-napas.
 * - Network-First dengan fallback cache: navigasi halaman siswa lainnya (/dashboard, /modul, /modul/[id],
 *   /modul/[id]/kuis, /pengukuran-napas, /proyek-akhir, /buku-piktogram, /tutor, /profil, /leaderboard).
 * - Network-Only: semua permintaan non-GET, /api/*, /guru/*, dan halaman login agar autentikasi,
 *   RBAC, dan AI Tutor (9Router) tidak pernah melayani data palsu dari cache.
 */

const CACHE_VERSION = 'v3';
const STATIC_CACHE = `pulmoedu-static-${CACHE_VERSION}`;
const MATERI_CACHE = `pulmoedu-materi-${CACHE_VERSION}`;
const PAGES_CACHE = `pulmoedu-pages-${CACHE_VERSION}`;
const ACTIVE_CACHES = [STATIC_CACHE, MATERI_CACHE, PAGES_CACHE];

const STATIC_SHELL_URLS = [
  '/',
  '/manifest.webmanifest',
  '/favicon.png?v=hitam1',
  '/icon.svg?v=hitam1',
  '/pwa-192x192.png?v=hitam1',
  '/pwa-512x512.png?v=hitam1',
  '/pwa-maskable-512x512.png?v=hitam1',
  '/apple-touch-icon.png?v=hitam1',
];

const STATIC_EXT_RE = /\.(?:js|mjs|css|png|jpg|jpeg|webp|svg|ico|woff|woff2|ttf|webmanifest)(?:\?.*)?$/i;

function isNetworkOnlyPath(pathname) {
  const normalized = pathname.endsWith('/') && pathname !== '/' ? pathname.slice(0, -1) : pathname;
  return (
    normalized === '/sw.js' ||
    normalized === '/api' ||
    normalized.startsWith('/api/') ||
    normalized === '/guru' ||
    normalized.startsWith('/guru/') ||
    normalized === '/login-siswa' ||
    normalized === '/login-guru'
  );
}

function isStaticAssetPath(pathname) {
  return pathname.startsWith('/_astro/') || STATIC_EXT_RE.test(pathname);
}

function isMateriOrSimulationPath(pathname) {
  const normalized = pathname.endsWith('/') && pathname !== '/' ? pathname.slice(0, -1) : pathname;
  return /^\/modul\/[^/]+\/materi\/[^/]+$/.test(normalized) || normalized === '/simulasi-napas';
}

function extractAstroAssets(html) {
  if (!html) return [];
  const assets = new Set();
  const re = /(?:href|src|component-url|renderer-url)=["'](\/_astro\/[^"'?#]+)["']/g;
  let match = re.exec(html);
  while (match) {
    assets.add(match[1]);
    match = re.exec(html);
  }
  return Array.from(assets);
}

function buildOfflineFallbackResponse() {
  const html = `<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Sedang Offline — PulmoEdu</title>
    <style>
      body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; background: #f3f6eb; color: #19455E; font-family: system-ui, -apple-system, sans-serif; }
      .card { max-width: 420px; width: 100%; background: #fff; border: 1px solid #92c3a5; border-radius: 20px; padding: 28px; text-align: center; box-shadow: 0 8px 24px rgba(25,69,94,0.08); }
      h1 { margin: 8px 0 10px; font-size: 22px; }
      p { margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #416377; }
      .links { display: flex; flex-direction: column; gap: 10px; }
      a { display: block; padding: 12px 16px; border-radius: 12px; text-decoration: none; font-weight: 700; font-size: 14px; }
      .primary { background: #568366; color: #fff; }
      .secondary { background: #f3f6eb; color: #19455E; border: 1px solid #92c3a5; }
    </style>
  </head>
  <body>
    <main class="card">
      <div style="font-size:44px">📡</div>
      <h1>Kamu Sedang Offline</h1>
      <p>Halaman ini belum tersimpan di perangkatmu. Kamu tetap bisa membuka halaman yang sudah tersimpan untuk membaca materi, mengerjakan kuis, atau mencoba Simulasi Napas.</p>
      <div class="links">
        <a class="primary" href="/modul">📚 Buka Daftar Modul</a>
        <a class="secondary" href="/simulasi-napas">🫁 Buka Simulasi Napas</a>
        <a class="secondary" href="/dashboard">🏠 Kembali ke Dashboard</a>
      </div>
    </main>
  </body>
</html>`;
  return new Response(html, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// ── INSTALL: Precache App Shell & Aset Statis ────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.allSettled(
          STATIC_SHELL_URLS.map((url) =>
            fetch(url, { credentials: 'same-origin' })
              .then((res) => {
                if (res && res.ok && !res.redirected) {
                  return cache.put(url, res);
                }
                return undefined;
              })
              .catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

// ── ACTIVATE: Bersihkan Cache Versi Lama ─────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((name) => name.startsWith('pulmoedu-') && !ACTIVE_CACHES.includes(name))
            .map((oldName) => caches.delete(oldName))
        )
      )
      .then(() => self.clients.claim())
  );
});

// ── MESSAGE: Hangatkan Cache Halaman Siswa Setelah Login / Bersihkan Saat Logout ──
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'CLEAR_USER_CACHE') {
    event.waitUntil(Promise.all([caches.delete(MATERI_CACHE), caches.delete(PAGES_CACHE)]));
    return;
  }

  if (data.type === 'WARM_STUDENT_CACHE' && Array.isArray(data.urls)) {
    event.waitUntil(warmStudentPages(data.urls));
  }
});

async function warmStudentPages(urls) {
  const staticCache = await caches.open(STATIC_CACHE);
  const materiCache = await caches.open(MATERI_CACHE);
  const pagesCache = await caches.open(PAGES_CACHE);
  const discoveredAssets = new Set();

  for (const url of urls) {
    if (typeof url !== 'string' || !url.startsWith('/') || isNetworkOnlyPath(url)) continue;
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res || !res.ok || res.redirected || res.status !== 200) continue;

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('text/html')) continue;

      const cloneForHtml = res.clone();
      const html = await cloneForHtml.text();
      for (const assetUrl of extractAstroAssets(html)) {
        discoveredAssets.add(assetUrl);
      }

      const targetCache = isMateriOrSimulationPath(url) ? materiCache : pagesCache;
      await targetCache.put(url, res);
    } catch {
      // Abaikan bila koneksi terputus di tengah pemanasan cache
    }
  }

  for (const assetUrl of discoveredAssets) {
    try {
      const existing = await staticCache.match(assetUrl);
      if (existing) continue;
      const assetRes = await fetch(assetUrl, { credentials: 'same-origin' });
      if (assetRes && assetRes.ok && !assetRes.redirected) {
        await staticCache.put(assetUrl, assetRes);
      }
    } catch {
      // Abaikan kegagalan satu aset
    }
  }
}

// ── FETCH: Cache-First (Statis & Materi) / Network-First (Navigasi) ──────
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isNetworkOnlyPath(url.pathname)) return;

  // 1. Aset Statis (/_astro/*, ikon, font, manifest) -> Cache-First
  if (isStaticAssetPath(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const networkRes = await fetch(request);
        if (networkRes && networkRes.ok && !networkRes.redirected) {
          cache.put(request, networkRes.clone());
        }
        return networkRes;
      })
    );
    return;
  }

  // 2. Halaman Materi Modul & Simulasi Napas -> Cache-First (plus pembaruan latar saat online)
  if (isMateriOrSimulationPath(url.pathname)) {
    event.respondWith(
      caches.open(MATERI_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.ok && !res.redirected && res.status === 200) {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }

        const fresh = await networkPromise;
        return fresh || buildOfflineFallbackResponse();
      })
    );
    return;
  }

  // 3. Navigasi halaman lainnya -> Network-First dengan fallback cache
  const accept = request.headers.get('accept') || '';
  if (request.mode === 'navigate' || accept.includes('text/html')) {
    event.respondWith(
      caches.open(PAGES_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok && !networkRes.redirected && networkRes.status === 200) {
            cache.put(request, networkRes.clone());
          }
          return networkRes;
        } catch {
          const cached = (await cache.match(request)) || (await caches.match(url.pathname));
          return cached || buildOfflineFallbackResponse();
        }
      })
    );
  }
});
