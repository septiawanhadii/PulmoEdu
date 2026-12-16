import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineWrite,
  flushOfflineQueue,
  getOfflineQueueSnapshot,
  readOfflineQueue,
  type OfflineQueueStorageLike,
} from './offline-queue';
import {
  MATERI_TOPIC_ROUTES,
  PWA_CACHE_NAMES,
  PWA_MANIFEST_URL,
  PWA_SW_URL,
  buildPrecacheUrlList,
  buildStudentOfflineUrls,
  classifySwRequestStrategy,
  extractAstroAssetUrlsFromHtml,
  isObsoleteCacheName,
} from './pwa-cache';

function createMemoryStorage(): OfflineQueueStorageLike {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeJsonResponse(status: number, body: Record<string, unknown> = { success: true }): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ── 1. Pengujian Antrean Tulis Offline (offline-queue.ts) ────────────────

test('enqueueOfflineWrite menyimpan 4 jenis aktivitas dalam urutan FIFO dan endpoint tepat', () => {
  const storage = createMemoryStorage();

  enqueueOfflineWrite('progress', { modulId: '1', topicId: 'organ-pernapasan' }, { storage, now: 1000 });
  enqueueOfflineWrite(
    'quiz',
    { modulId: '1', kuisId: 'kuis-1', jawaban: [{ soalId: 'm1-q1', jawabanDipilih: 'A' }], durasiDetik: 25 },
    { storage, now: 2000 }
  );
  enqueueOfflineWrite(
    'pengukuran',
    { kondisi: 'istirahat', jumlahNapasPerMenit: 16, metodeInput: 'manual' },
    { storage, now: 3000 }
  );
  enqueueOfflineWrite(
    'proyek-akhir',
    { komponenTerpasang: ['botol', 'balon', 'sedotan', 'karet', 'selotip'], refleksi: 'Diafragma turun saat inspirasi.' },
    { storage, now: 4000 }
  );

  const items = readOfflineQueue(storage);
  assert.equal(items.length, 4);
  assert.deepEqual(
    items.map((i) => ({ kind: i.kind, endpoint: i.endpoint })),
    [
      { kind: 'progress', endpoint: '/api/progress' },
      { kind: 'quiz', endpoint: '/api/quiz' },
      { kind: 'pengukuran', endpoint: '/api/pengukuran' },
      { kind: 'proyek-akhir', endpoint: '/api/proyek-akhir' },
    ]
  );
});

test('enqueueOfflineWrite melakukan deduplikasi untuk progres, kuis identik, dan proyek akhir serta menjaga pengukuran unik', () => {
  const storage = createMemoryStorage();

  const p1 = enqueueOfflineWrite('progress', { modulId: '2', topicId: 'proses-inspirasi-ekspirasi' }, { storage, now: 100 });
  const p2 = enqueueOfflineWrite('progress', { modulId: '2', topicId: 'proses-inspirasi-ekspirasi' }, { storage, now: 200 });
  assert.equal(p1.deduplicated, false);
  assert.equal(p2.deduplicated, true);

  enqueueOfflineWrite('proyek-akhir', { komponenTerpasang: ['botol'], refleksi: 'Draft awal refleksi siswa.' }, { storage, now: 300 });
  const pa2 = enqueueOfflineWrite(
    'proyek-akhir',
    { komponenTerpasang: ['botol', 'balon'], refleksi: 'Refleksi final lebih lengkap.' },
    { storage, now: 400 }
  );
  assert.equal(pa2.deduplicated, true);

  // Dua pengukuran berbeda tidak boleh saling menimpa
  enqueueOfflineWrite('pengukuran', { kondisi: 'istirahat', jumlahNapasPerMenit: 16, metodeInput: 'manual' }, { storage, now: 500 });
  enqueueOfflineWrite('pengukuran', { kondisi: 'setelah-aktivitas', jumlahNapasPerMenit: 26, metodeInput: 'manual' }, { storage, now: 600 });

  const items = readOfflineQueue(storage);
  assert.equal(items.length, 4);
  const proyekItem = items.find((i) => i.kind === 'proyek-akhir');
  assert.equal(proyekItem?.payload.refleksi, 'Refleksi final lebih lengkap.');
});

test('flushOfflineQueue mengirim FIFO lalu menghapus setiap entri sehingga tidak ada pengiriman ganda', async () => {
  const storage = createMemoryStorage();
  enqueueOfflineWrite('progress', { modulId: '1', topicId: 'organ-pernapasan' }, { storage, now: 10 });
  enqueueOfflineWrite('pengukuran', { kondisi: 'istirahat', jumlahNapasPerMenit: 18, metodeInput: 'manual' }, { storage, now: 20 });

  const sentCalls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const fakeFetch = async (url: string, init?: RequestInit) => {
    sentCalls.push({
      url,
      body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
    });
    return makeJsonResponse(200);
  };

  const firstFlush = await flushOfflineQueue({
    storage,
    fetchFn: fakeFetch,
    isOnline: () => true,
  });

  assert.equal(firstFlush.syncedCount, 2);
  assert.equal(firstFlush.remainingCount, 0);
  assert.equal(firstFlush.stoppedReason, 'completed');
  assert.deepEqual(
    sentCalls.map((c) => c.url),
    ['/api/progress', '/api/pengukuran']
  );
  assert.equal(readOfflineQueue(storage).length, 0);

  // Panggil flush kedua kali -> tidak boleh mengirim ulang apa pun
  const secondFlush = await flushOfflineQueue({
    storage,
    fetchFn: fakeFetch,
    isOnline: () => true,
  });
  assert.equal(secondFlush.syncedCount, 0);
  assert.equal(sentCalls.length, 2);
});

test('flushOfflineQueue tidak mengirim ulang item yang sudah sukses bila koneksi terputus di tengah jalan', async () => {
  const storage = createMemoryStorage();
  enqueueOfflineWrite('progress', { modulId: '1', topicId: 'organ-pernapasan' }, { storage, now: 10 });
  enqueueOfflineWrite('progress', { modulId: '2', topicId: 'proses-inspirasi-ekspirasi' }, { storage, now: 20 });
  enqueueOfflineWrite('pengukuran', { kondisi: 'istirahat', jumlahNapasPerMenit: 17, metodeInput: 'manual' }, { storage, now: 30 });

  let attempt = 0;
  const deliveredEndpoints: string[] = [];
  const flakyFetch = async (url: string, init?: RequestInit) => {
    attempt += 1;
    if (attempt === 2) {
      throw new TypeError('Failed to fetch');
    }
    const parsed = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    deliveredEndpoints.push(`${url}:${String(parsed.modulId ?? parsed.jumlahNapasPerMenit)}`);
    return makeJsonResponse(200);
  };

  const partial = await flushOfflineQueue({
    storage,
    fetchFn: flakyFetch,
    isOnline: () => true,
  });
  assert.equal(partial.syncedCount, 1);
  assert.equal(partial.remainingCount, 2);
  assert.equal(partial.stoppedReason, 'network-error');

  // Koneksi kembali -> hanya item ke-2 dan ke-3 yang dikirim
  const resumed = await flushOfflineQueue({
    storage,
    fetchFn: flakyFetch,
    isOnline: () => true,
  });
  assert.equal(resumed.syncedCount, 2);
  assert.equal(resumed.remainingCount, 0);
  assert.equal(resumed.stoppedReason, 'completed');
  assert.deepEqual(deliveredEndpoints, [
    '/api/progress:1',
    '/api/progress:2',
    '/api/pengukuran:17',
  ]);
});

test('flushOfflineQueue berhenti aman saat offline, menyimpan antrean saat 401, dan membuang error validasi 400 tanpa memblokir antrean', async () => {
  const storage = createMemoryStorage();
  enqueueOfflineWrite('progress', { modulId: '1', topicId: 'organ-pernapasan' }, { storage, now: 10 });
  enqueueOfflineWrite('pengukuran', { kondisi: 'istirahat', jumlahNapasPerMenit: 16, metodeInput: 'manual' }, { storage, now: 20 });

  let calls = 0;
  const offlineRes = await flushOfflineQueue({
    storage,
    fetchFn: async () => {
      calls += 1;
      return makeJsonResponse(200);
    },
    isOnline: () => false,
  });
  assert.equal(offlineRes.stoppedReason, 'offline');
  assert.equal(offlineRes.remainingCount, 2);
  assert.equal(calls, 0);

  // Simulasi 401 (sesi berakhir) -> antrean harus dipertahankan
  const unauthRes = await flushOfflineQueue({
    storage,
    fetchFn: async () => makeJsonResponse(401, { error: 'Harap login' }),
    isOnline: () => true,
  });
  assert.equal(unauthRes.stoppedReason, 'auth-required');
  assert.equal(unauthRes.remainingCount, 2);
  assert.equal(getOfflineQueueSnapshot(storage).authRequired, true);

  // Simulasi item #1 kena 400 permanen, item #2 sukses 200 -> item #1 dibuang, item #2 tetap terkirim
  let step = 0;
  const mixedRes = await flushOfflineQueue({
    storage,
    fetchFn: async () => {
      step += 1;
      return step === 1 ? makeJsonResponse(400, { error: 'Invalid' }) : makeJsonResponse(200);
    },
    isOnline: () => true,
  });
  assert.equal(mixedRes.droppedCount, 1);
  assert.equal(mixedRes.syncedCount, 1);
  assert.equal(mixedRes.remainingCount, 0);
  assert.equal(mixedRes.stoppedReason, 'completed');
});

// ── 2. Pengujian Pembangun Daftar Cache & Strategi SW (pwa-cache.ts) ─────

test('buildPrecacheUrlList mencakup app shell, manifest, dan seluruh ikon PWA', () => {
  const list = buildPrecacheUrlList();
  assert.ok(list.includes('/'));
  assert.ok(list.includes(PWA_MANIFEST_URL));
  assert.ok(list.includes('/pwa-192x192.png?v=hitam1'));
  assert.ok(list.includes('/pwa-512x512.png?v=hitam1'));
  assert.ok(list.includes('/pwa-maskable-512x512.png?v=hitam1'));
  assert.ok(list.includes('/apple-touch-icon.png?v=hitam1'));
  assert.equal(PWA_SW_URL, '/sw.js');
});

test('buildStudentOfflineUrls mencakup kelima modul, seluruh materi, kuis, dan simulasi napas', () => {
  const urls = buildStudentOfflineUrls();
  for (const id of ['1', '2', '3', '4', '5']) {
    assert.ok(urls.includes(`/modul/${id}`), `Harus mencakup /modul/${id}`);
    assert.ok(urls.includes(`/modul/${id}/kuis`), `Harus mencakup /modul/${id}/kuis`);
  }
  for (const entry of MATERI_TOPIC_ROUTES) {
    assert.ok(
      urls.includes(`/modul/${entry.modulId}/materi/${entry.topicId}`),
      `Harus mencakup materi modul ${entry.modulId}`
    );
  }
  assert.ok(urls.includes('/simulasi-napas'));
  assert.ok(urls.includes('/pengukuran-napas'));
  assert.ok(urls.includes('/proyek-akhir'));
  assert.ok(urls.includes('/dashboard'));
});

test('classifySwRequestStrategy mengklasifikasikan cache-first, network-first, dan network-only secara tepat', () => {
  // Static assets & materi & simulasi -> cache-first
  assert.equal(classifySwRequestStrategy('/_astro/QuizIsland.abc123.js', 'GET'), 'cache-first');
  assert.equal(classifySwRequestStrategy('/pwa-192x192.png?v=hitam1', 'GET'), 'cache-first');
  assert.equal(classifySwRequestStrategy('/modul/2/materi/proses-inspirasi-ekspirasi', 'GET', 'text/html'), 'cache-first');
  assert.equal(classifySwRequestStrategy('/simulasi-napas', 'GET', 'text/html'), 'cache-first');

  // Navigasi dinamis siswa -> network-first dengan fallback cache
  assert.equal(classifySwRequestStrategy('/dashboard', 'GET', 'text/html'), 'network-first');
  assert.equal(classifySwRequestStrategy('/modul/1/kuis', 'GET', 'text/html'), 'network-first');
  assert.equal(classifySwRequestStrategy('/pengukuran-napas', 'GET', 'text/html'), 'network-first');
  assert.equal(classifySwRequestStrategy('/tutor', 'GET', 'text/html'), 'network-first');

  // API, portal guru, login, SW, dan non-GET -> network-only
  assert.equal(classifySwRequestStrategy('/api/ai-tutor', 'POST'), 'network-only');
  assert.equal(classifySwRequestStrategy('/api/progress', 'GET'), 'network-only');
  assert.equal(classifySwRequestStrategy('/guru/dashboard', 'GET', 'text/html'), 'network-only');
  assert.equal(classifySwRequestStrategy('/login-siswa', 'GET', 'text/html'), 'network-only');
  assert.equal(classifySwRequestStrategy('/login-guru', 'GET', 'text/html'), 'network-only');
  assert.equal(classifySwRequestStrategy('/sw.js', 'GET'), 'network-only');
  assert.equal(classifySwRequestStrategy('/modul/1', 'POST'), 'network-only');
});

test('isObsoleteCacheName menghapus cache PulmoEdu versi lama tanpa menyentuh cache aktif atau eksternal', () => {
  assert.equal(isObsoleteCacheName('pulmoedu-static-v0'), true);
  assert.equal(isObsoleteCacheName('pulmoedu-pages-old'), true);
  assert.equal(isObsoleteCacheName(PWA_CACHE_NAMES.static), false);
  assert.equal(isObsoleteCacheName(PWA_CACHE_NAMES.materi), false);
  assert.equal(isObsoleteCacheName(PWA_CACHE_NAMES.pages), false);
  assert.equal(isObsoleteCacheName('third-party-cache-v1'), false);
});

test('extractAstroAssetUrlsFromHtml mengekstrak aset /_astro/* secara unik dari HTML SSR', () => {
  const html = `
    <link rel="stylesheet" href="/_astro/index.12345.css">
    <script type="module" src="/_astro/client.abc.js"></script>
    <astro-island component-url="/_astro/QuizIsland.xyz.js" renderer-url="/_astro/client.abc.js"></astro-island>
  `;
  const assets = extractAstroAssetUrlsFromHtml(html);
  assert.deepEqual(assets.sort(), [
    '/_astro/QuizIsland.xyz.js',
    '/_astro/client.abc.js',
    '/_astro/index.12345.css',
  ]);
});
