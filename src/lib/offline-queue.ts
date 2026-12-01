/**
 * /src/lib/offline-queue.ts
 * Antrean tulis offline berbasis localStorage untuk aktivitas siswa:
 * - Penanda progres materi (/api/progress)
 * - Hasil kuis (/api/quiz)
 * - Pengukuran laju napas (/api/pengukuran)
 * - Proyek akhir STEM (/api/proyek-akhir)
 *
 * Menjamin urutan FIFO, deduplikasi aman, penghapusan segera setelah diterima server
 * (mencegah pengiriman ganda), serta sinkronisasi otomatis saat kembali online.
 */

export type OfflineWriteKind = 'progress' | 'quiz' | 'pengukuran' | 'proyek-akhir';

export interface OfflineQueueItem {
  id: string;
  kind: OfflineWriteKind;
  endpoint: string;
  payload: Record<string, unknown>;
  dedupeKey: string;
  createdAt: number;
  label: string;
}

export interface OfflineQueueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface FlushOfflineQueueResult {
  syncedCount: number;
  droppedCount: number;
  remainingCount: number;
  stoppedReason: 'completed' | 'offline' | 'network-error' | 'auth-required' | 'busy';
}

export interface OfflineQueueSnapshot {
  pendingCount: number;
  isFlushing: boolean;
  lastSyncedCount: number;
  lastSyncedAt: number | null;
  authRequired: boolean;
}

export const OFFLINE_QUEUE_STORAGE_KEY = 'pulmoedu_offline_queue_v1';

const ENDPOINT_BY_KIND: Record<OfflineWriteKind, string> = {
  progress: '/api/progress',
  quiz: '/api/quiz',
  pengukuran: '/api/pengukuran',
  'proyek-akhir': '/api/proyek-akhir',
};

const LABEL_BY_KIND: Record<OfflineWriteKind, string> = {
  progress: 'Progres materi',
  quiz: 'Hasil kuis',
  pengukuran: 'Pengukuran napas',
  'proyek-akhir': 'Proyek akhir STEM',
};

function getDefaultStorage(): OfflineQueueStorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function createQueueId(): string {
  return `oq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Membangun kunci deduplikasi agar penulisan identik yang ditekan berulang saat offline
 * tidak menumpuk ganda di antrean.
 */
export function buildOfflineDedupeKey(
  kind: OfflineWriteKind,
  payload: Record<string, unknown>
): string {
  if (kind === 'progress') {
    return `progress:${String(payload.modulId ?? '')}:${String(payload.topicId ?? '')}`;
  }
  if (kind === 'proyek-akhir') {
    return 'proyek-akhir:modul-5';
  }
  if (kind === 'quiz') {
    const jawaban = Array.isArray(payload.jawaban) ? payload.jawaban : [];
    const sig = jawaban
      .map((j) => {
        const obj = j as Record<string, unknown>;
        return `${String(obj.soalId ?? '')}=${String(obj.jawabanDipilih ?? '')}`;
      })
      .join('|');
    return `quiz:${String(payload.kuisId ?? payload.modulId ?? '')}:${sig}`;
  }
  // Pengukuran napas: unik per kiriman kecuali payload membawa clientNonce identik
  const nonce = payload.clientNonce ? String(payload.clientNonce) : createQueueId();
  return `pengukuran:${String(payload.kondisi ?? '')}:${String(payload.jumlahNapasPerMenit ?? '')}:${nonce}`;
}

/**
 * Membaca seluruh entri antrean offline (terurut FIFO berdasarkan createdAt).
 */
export function readOfflineQueue(
  storage: OfflineQueueStorageLike | null | undefined = getDefaultStorage()
): OfflineQueueItem[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is OfflineQueueItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.endpoint === 'string' &&
          typeof item.kind === 'string' &&
          typeof item.payload === 'object' &&
          item.payload !== null
      )
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

function writeOfflineQueue(
  items: OfflineQueueItem[],
  storage: OfflineQueueStorageLike | null | undefined = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Abaikan jika kuota penyimpanan penuh
  }
}

// ── State & Listener untuk UI Status Banner ──────────────────────────────

type QueueListener = (snapshot: OfflineQueueSnapshot) => void;
const listeners = new Set<QueueListener>();
let flushingLock = false;
let lastSyncedCount = 0;
let lastSyncedAt: number | null = null;
let authRequiredFlag = false;

export function getOfflineQueueSnapshot(
  storage: OfflineQueueStorageLike | null | undefined = getDefaultStorage()
): OfflineQueueSnapshot {
  return {
    pendingCount: readOfflineQueue(storage).length,
    isFlushing: flushingLock,
    lastSyncedCount,
    lastSyncedAt,
    authRequired: authRequiredFlag,
  };
}

function notifyListeners(
  storage: OfflineQueueStorageLike | null | undefined = getDefaultStorage()
): void {
  const snap = getOfflineQueueSnapshot(storage);
  for (const listener of listeners) {
    listener(snap);
  }
}

export function subscribeOfflineQueue(listener: QueueListener): () => void {
  listeners.add(listener);
  listener(getOfflineQueueSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function clearLastSyncNotice(): void {
  lastSyncedCount = 0;
  lastSyncedAt = null;
  notifyListeners();
}

/**
 * Menambahkan tulisan tertunda ke antrean offline.
 * Jika entri dengan dedupeKey yang sama sudah ada di antrean, perbarui payload-nya
 * tanpa membuat duplikat ganda.
 */
export function enqueueOfflineWrite(
  kind: OfflineWriteKind,
  payload: Record<string, unknown>,
  options?: {
    storage?: OfflineQueueStorageLike | null;
    now?: number;
    label?: string;
  }
): { item: OfflineQueueItem; deduplicated: boolean; queueLength: number } {
  const storage = options?.storage !== undefined ? options.storage : getDefaultStorage();
  const existing = readOfflineQueue(storage);
  const dedupeKey = buildOfflineDedupeKey(kind, payload);
  const now = options?.now ?? Date.now();

  // Salin payload tanpa field internal clientNonce agar server menerima format persis sama
  const cleanPayload = { ...payload };
  delete cleanPayload.clientNonce;

  const dupIdx = existing.findIndex((entry) => entry.dedupeKey === dedupeKey);
  if (dupIdx !== -1) {
    const updated: OfflineQueueItem = {
      ...existing[dupIdx],
      payload: cleanPayload,
      label: options?.label ?? existing[dupIdx].label,
    };
    const nextList = [...existing];
    nextList[dupIdx] = updated;
    writeOfflineQueue(nextList, storage);
    notifyListeners(storage);
    return { item: updated, deduplicated: true, queueLength: nextList.length };
  }

  const item: OfflineQueueItem = {
    id: createQueueId(),
    kind,
    endpoint: ENDPOINT_BY_KIND[kind],
    payload: cleanPayload,
    dedupeKey,
    createdAt: now,
    label: options?.label ?? LABEL_BY_KIND[kind],
  };

  const nextList = [...existing, item];
  writeOfflineQueue(nextList, storage);
  notifyListeners(storage);
  return { item, deduplicated: false, queueLength: nextList.length };
}

/**
 * Menghapus satu entri dari antrean segera setelah diterima server.
 */
export function removeOfflineQueueItem(
  itemId: string,
  storage: OfflineQueueStorageLike | null | undefined = getDefaultStorage()
): OfflineQueueItem[] {
  const next = readOfflineQueue(storage).filter((entry) => entry.id !== itemId);
  writeOfflineQueue(next, storage);
  return next;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Mengirim seluruh antrean tertunda secara berurutan (FIFO) ke API routes server.
 * Setiap entri dihapus dari storage segera setelah respons 2xx diterima agar tidak
 * pernah terkirim dua kali meski koneksi terputus di tengah sinkronisasi.
 */
export async function flushOfflineQueue(options?: {
  storage?: OfflineQueueStorageLike | null;
  fetchFn?: FetchLike;
  isOnline?: () => boolean;
}): Promise<FlushOfflineQueueResult> {
  if (flushingLock) {
    const current = readOfflineQueue(options?.storage);
    return {
      syncedCount: 0,
      droppedCount: 0,
      remainingCount: current.length,
      stoppedReason: 'busy',
    };
  }

  const storage = options?.storage !== undefined ? options.storage : getDefaultStorage();
  const checkOnline =
    options?.isOnline ??
    (() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));

  if (!checkOnline()) {
    const current = readOfflineQueue(storage);
    return {
      syncedCount: 0,
      droppedCount: 0,
      remainingCount: current.length,
      stoppedReason: 'offline',
    };
  }

  const queue = readOfflineQueue(storage);
  if (queue.length === 0) {
    return {
      syncedCount: 0,
      droppedCount: 0,
      remainingCount: 0,
      stoppedReason: 'completed',
    };
  }

  const fetchImpl: FetchLike =
    options?.fetchFn ??
    ((url, init) => fetch(url, init));

  flushingLock = true;
  authRequiredFlag = false;
  notifyListeners(storage);

  let syncedCount = 0;
  let droppedCount = 0;
  let stoppedReason: FlushOfflineQueueResult['stoppedReason'] = 'completed';

  try {
    for (const item of queue) {
      if (!checkOnline()) {
        stoppedReason = 'offline';
        break;
      }

      let response: Response;
      try {
        response = await fetchImpl(item.endpoint, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.payload),
        });
      } catch {
        // Koneksi terputus saat mengirim -> pertahankan item ini & sisanya
        stoppedReason = 'network-error';
        break;
      }

      if (response.ok) {
        // Berhasil diterima server -> hapus segera agar tidak terkirim dua kali
        removeOfflineQueueItem(item.id, storage);
        syncedCount += 1;
        continue;
      }

      if (response.status === 401) {
        // Sesi login habis -> hentikan flush dan simpan sisa antrean
        authRequiredFlag = true;
        stoppedReason = 'auth-required';
        break;
      }

      if (response.status >= 400 && response.status < 500) {
        // Error validasi permanen (400/403/404) -> buang entri agar tidak memblokir antrean
        removeOfflineQueueItem(item.id, storage);
        droppedCount += 1;
        continue;
      }

      // 5xx -> error server sementara, coba lagi nanti
      stoppedReason = 'network-error';
      break;
    }
  } finally {
    flushingLock = false;
    if (syncedCount > 0) {
      lastSyncedCount = syncedCount;
      lastSyncedAt = Date.now();
    }
    notifyListeners(storage);
  }

  return {
    syncedCount,
    droppedCount,
    remainingCount: readOfflineQueue(storage).length,
    stoppedReason,
  };
}

/**
 * Helper deteksi apakah error fetch merupakan kegagalan jaringan (offline/timeout).
 */
export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (err instanceof TypeError) return true;
  if (err instanceof Error && /failed to fetch|network|offline|load failed/i.test(err.message)) {
    return true;
  }
  return false;
}
