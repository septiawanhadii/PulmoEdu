/**
 * /src/lib/session-cookie.ts
 * Helper cookie sesi bertanda tangan (HMAC-SHA256) dan validasi origin untuk API mutasi.
 */
import crypto from 'node:crypto';
import type { UserSession } from '@/types';

export const SESSION_COOKIE_NAME = 'pulmo_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 hari

const globalForSecret = globalThis as unknown as { __pulmoSessionSecret?: string };

function getSigningSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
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

export function encodeSessionCookieValue(session: UserSession): string {
  const payload = Buffer.from(JSON.stringify(session), 'utf-8').toString('base64url');
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export function decodeSessionCookieValue(rawValue: string | undefined): UserSession | null {
  if (!rawValue) return null;
  const dotIndex = rawValue.lastIndexOf('.');
  if (dotIndex <= 0) return null;

  const payload = rawValue.slice(0, dotIndex);
  const sig = rawValue.slice(dotIndex + 1);
  const expectedSig = signPayload(payload);

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as Partial<UserSession>;
    if (
      typeof parsed.uid !== 'string' ||
      typeof parsed.nama !== 'string' ||
      (parsed.role !== 'siswa' && parsed.role !== 'guru')
    ) {
      return null;
    }
    const decoded: UserSession = {
      uid: parsed.uid,
      nama: parsed.nama,
      role: parsed.role,
      isLoggedIn: true,
    };
    if (typeof parsed.kelasId === 'string') {
      decoded.kelasId = parsed.kelasId;
    }
    if (Array.isArray(parsed.kelasIds)) {
      decoded.kelasIds = parsed.kelasIds;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function buildSessionSetCookieHeader(session: UserSession, request: Request, url: URL): string {
  const value = encodeURIComponent(encodeSessionCookieValue(session));
  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' || url.protocol === 'https:';

  if (isHttps) {
    return `${SESSION_COOKIE_NAME}=${value}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`;
  }
  return `${SESSION_COOKIE_NAME}=${value}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax`;
}

export function buildClearSessionCookieHeader(request: Request, url: URL): string {
  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' || url.protocol === 'https:';

  if (isHttps) {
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
