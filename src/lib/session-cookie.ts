/**
 * /src/lib/session-cookie.ts
 * Helper cookie sesi bertanda tangan (HMAC-SHA256), verifikasi kode akses guru
 * berbasis constant-time comparison, dan validasi origin untuk API mutasi.
 */
import crypto from 'node:crypto';
import type { UserSession } from '@/types';

export const SESSION_COOKIE_NAME = 'pulmo_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 hari

const globalForSecret = globalThis as unknown as { __pulmoSessionSecret?: string };

interface SignedSessionPayload extends UserSession {
  iat?: number;
}

function readEnvValue(key: string): string | undefined {
  const fromProcess =
    typeof process !== 'undefined' ? process.env?.[key] : undefined;
  if (typeof fromProcess === 'string' && fromProcess.trim().length > 0) {
    return fromProcess.trim();
  }

  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const fromMeta = metaEnv?.[key];
  if (typeof fromMeta === 'string' && fromMeta.trim().length > 0) {
    return fromMeta.trim();
  }

  return undefined;
}

function readConfiguredSessionSecret(): string | undefined {
  const value = readEnvValue('SESSION_SECRET');
  if (value && value.length >= 16) {
    return value;
  }
  return undefined;
}

function getSigningSecret(): string {
  const configured = readConfiguredSessionSecret();
  if (configured) {
    return configured;
  }
  if (!globalForSecret.__pulmoSessionSecret) {
    globalForSecret.__pulmoSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForSecret.__pulmoSessionSecret;
}

function signPayload(encoded: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf-8').digest();
}

/**
 * Memverifikasi kode akses guru terhadap environment variable `TEACHER_ACCESS_CODE`
 * menggunakan perbandingan constant-time (SHA-256 + timingSafeEqual).
 * Tidak pernah mencatat atau mengembalikan nilai secret.
 */
function verifyAccessCodeAgainstEnv(
  envKey: string,
  inputCode: string
): { ok: boolean; configured: boolean } {
  const expected = readEnvValue(envKey);
  if (!expected) {
    return { ok: false, configured: false };
  }

  const candidate = inputCode.trim();
  if (!candidate) {
    return { ok: false, configured: true };
  }

  const expectedDigest = sha256Buffer(expected);
  const candidateDigest = sha256Buffer(candidate);
  const ok = crypto.timingSafeEqual(expectedDigest, candidateDigest);
  return { ok, configured: true };
}

export function verifyTeacherAccessCode(inputCode: string): {
  ok: boolean;
  configured: boolean;
} {
  return verifyAccessCodeAgainstEnv('TEACHER_ACCESS_CODE', inputCode);
}

/**
 * Memverifikasi kode akses super admin terhadap environment variable
 * `ADMIN_ACCESS_CODE` (constant-time, sama seperti kode guru).
 * Tidak pernah mencatat atau mengembalikan nilai secret.
 */
export function verifyAdminAccessCode(inputCode: string): {
  ok: boolean;
  configured: boolean;
} {
  return verifyAccessCodeAgainstEnv('ADMIN_ACCESS_CODE', inputCode);
}

export function encodeSessionCookieValue(session: UserSession, issuedAtMs?: number): string {
  const payloadObj: SignedSessionPayload = {
    uid: session.uid,
    nama: session.nama,
    role: session.role,
    isLoggedIn: true,
    ...(session.role === 'siswa' ? { siswaId: session.siswaId || session.uid } : {}),
    ...(session.role === 'guru' ? { guruId: session.guruId || session.uid } : {}),
    ...(session.role === 'admin' ? { adminId: session.adminId || session.uid } : {}),
    ...(typeof session.kelasId === 'string' && session.kelasId.trim()
      ? { kelasId: session.kelasId.trim() }
      : {}),
    ...(Array.isArray(session.kelasIds) ? { kelasIds: session.kelasIds } : {}),
    ...(typeof session.sekolah === 'string' && session.sekolah.trim()
      ? { sekolah: session.sekolah.trim() }
      : {}),
    iat: typeof issuedAtMs === 'number' ? issuedAtMs : Date.now(),
  };
  const payload = Buffer.from(JSON.stringify(payloadObj), 'utf-8').toString('base64url');
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

function decodeSignedSessionInternal(
  rawValue: string | undefined
): { session: UserSession; iat: number } | null {
  if (!rawValue) return null;
  const dotIndex = rawValue.lastIndexOf('.');
  if (dotIndex <= 0) return null;

  const payload = rawValue.slice(0, dotIndex);
  const sig = rawValue.slice(dotIndex + 1);
  if (!payload || !sig) return null;

  const expectedSig = signPayload(payload);

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf-8')
    ) as Partial<SignedSessionPayload>;

    if (
      typeof parsed.uid !== 'string' ||
      !parsed.uid.trim() ||
      typeof parsed.nama !== 'string' ||
      !parsed.nama.trim() ||
      (parsed.role !== 'siswa' && parsed.role !== 'guru' && parsed.role !== 'admin')
    ) {
      return null;
    }

    const uid = parsed.uid.trim();
    const nama = parsed.nama.trim();

    // Validasi konsistensi klaim identitas sesuai role
    if (parsed.role === 'siswa') {
      if (parsed.guruId !== undefined || parsed.adminId !== undefined) return null;
      if (parsed.siswaId !== undefined && parsed.siswaId !== uid) return null;
    } else if (parsed.role === 'guru') {
      if (parsed.siswaId !== undefined || parsed.adminId !== undefined) return null;
      if (parsed.guruId !== undefined && parsed.guruId !== uid) return null;
    } else {
      if (parsed.siswaId !== undefined || parsed.guruId !== undefined) return null;
      if (parsed.adminId !== undefined && parsed.adminId !== uid) return null;
    }

    const decoded: UserSession = {
      uid,
      nama,
      role: parsed.role,
      isLoggedIn: true,
      ...(parsed.role === 'siswa'
        ? { siswaId: uid }
        : parsed.role === 'guru'
          ? { guruId: uid }
          : { adminId: uid }),
    };

    if (typeof parsed.kelasId === 'string' && parsed.kelasId.trim()) {
      decoded.kelasId = parsed.kelasId.trim();
    }
    if (
      Array.isArray(parsed.kelasIds) &&
      parsed.kelasIds.every((id): id is string => typeof id === 'string' && id.trim().length > 0)
    ) {
      decoded.kelasIds = parsed.kelasIds.map((id) => id.trim());
    }
    if (typeof parsed.sekolah === 'string' && parsed.sekolah.trim()) {
      decoded.sekolah = parsed.sekolah.trim();
    }

    const iat = typeof parsed.iat === 'number' && Number.isFinite(parsed.iat) ? parsed.iat : 0;
    return { session: decoded, iat };
  } catch {
    return null;
  }
}

export function decodeSessionCookieValue(rawValue: string | undefined): UserSession | null {
  return decodeSignedSessionInternal(rawValue)?.session ?? null;
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseAllCookieValues(cookieHeader: string | null, name: string): string[] {
  if (!cookieHeader) return [];
  const results: string[] = [];
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      results.push(safeDecodeURIComponent(part.slice(idx + 1).trim()));
    }
  }
  return results;
}

export function parseCookieHeader(cookieHeader: string | null, name: string): string | undefined {
  return parseAllCookieValues(cookieHeader, name)[0];
}

/**
 * Mem-parse seluruh cookie `pulmo_session` pada header Cookie (termasuk bila ada
 * duplikat antara cookie lama unpartitioned dan cookie baru Partitioned) lalu
 * memilih sesi bertanda tangan valid yang paling baru diterbitkan.
 */
export function decodeSessionFromCookieHeader(cookieHeader: string | null): UserSession | null {
  const candidates = parseAllCookieValues(cookieHeader, SESSION_COOKIE_NAME);
  let best: { session: UserSession; iat: number } | null = null;

  for (const raw of candidates) {
    const parsed = decodeSignedSessionInternal(raw);
    if (!parsed) continue;
    if (!best || parsed.iat >= best.iat) {
      best = parsed;
    }
  }

  return best?.session ?? null;
}

/**
 * Mendeteksi apakah request berasal dari konteks HTTPS, reverse proxy produksi/preview,
 * atau cross-site iframe (mis. preview AI Studio / Cloud Run / Firebase App Hosting)
 * yang wajib memakai `Secure; SameSite=None; Partitioned` agar cookie tidak diblokir browser.
 */
export function isSecureCookieContext(request: Request, url: URL): boolean {
  const forwardedProto = request.headers.get('x-forwarded-proto') || '';
  if (forwardedProto.split(',').some((p) => p.trim().toLowerCase() === 'https')) {
    return true;
  }

  const forwarded = request.headers.get('forwarded') || '';
  if (/proto=https/i.test(forwarded)) {
    return true;
  }

  const origin = request.headers.get('origin') || '';
  if (origin.toLowerCase().startsWith('https://')) {
    return true;
  }

  const referer = request.headers.get('referer') || '';
  if (referer.toLowerCase().startsWith('https://')) {
    return true;
  }

  if (url.protocol === 'https:') {
    return true;
  }

  const forwardedHost = request.headers.get('x-forwarded-host') || '';
  const effectiveHost = (
    forwardedHost.split(',')[0]?.trim() ||
    request.headers.get('host') ||
    url.host
  ).toLowerCase();
  const hostname = effectiveHost.replace(/^\[|\]$/g, '').split(':')[0];
  if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1' && hostname !== '::1') {
    return true;
  }

  const secFetchDest = (request.headers.get('sec-fetch-dest') || '').toLowerCase();
  const secFetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
  if (secFetchDest === 'iframe' || secFetchSite === 'cross-site') {
    return true;
  }

  return false;
}

export function buildSessionSetCookieHeader(
  session: UserSession,
  request: Request,
  url: URL
): string {
  const value = encodeURIComponent(encodeSessionCookieValue(session));
  if (isSecureCookieContext(request, url)) {
    return `${SESSION_COOKIE_NAME}=${value}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`;
  }
  return `${SESSION_COOKIE_NAME}=${value}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax`;
}

export function buildClearSessionCookieHeader(request: Request, url: URL): string {
  if (isSecureCookieContext(request, url)) {
    return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
  }
  return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;
}

/**
 * Validasi same-origin untuk request mutasi berbasis cookie.
 */
export function isValidSameOriginRequest(request: Request, url: URL): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true; // Non-browser / same-origin fetch tanpa Origin header

  try {
    const originHost = new URL(origin).host;
    const forwardedHost = request.headers.get('x-forwarded-host');
    const host = request.headers.get('host');
    const allowedHosts = new Set(
      [url.host, host, forwardedHost]
        .filter((h): h is string => Boolean(h))
        .flatMap((h) => h.split(',').map((s) => s.trim()))
    );
    return allowedHosts.has(originHost);
  } catch {
    return false;
  }
}
