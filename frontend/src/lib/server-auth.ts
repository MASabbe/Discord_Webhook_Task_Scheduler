import 'server-only';
import { cookies } from 'next/headers';

export const AUTH_COOKIE_NAME = 'ts_api_key';

export function getBackendInternalUrl(): string {
  const raw = process.env.BACKEND_INTERNAL_URL?.trim() || 'http://localhost:3001';
  return raw.replace(/\/+$/, '');
}

export function isCookieSecure(): boolean {
  return process.env.COOKIE_SECURE === 'true';
}

export function authCookieOptions(maxAgeSeconds = 60 * 60 * 24 * 7) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: isCookieSecure(),
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

export async function getApiKeyFromCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(AUTH_COOKIE_NAME)?.value ?? null;
}
