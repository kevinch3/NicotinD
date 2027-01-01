import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Database } from 'bun:sqlite';
import type { MediaKeyUser } from '../media-key.js';

/**
 * The credential in a URL handed to a UPnP renderer. A renderer cannot send
 * headers, so the URL carries it, and it is as narrow as that allows: one user,
 * one exact path, a few hours. Never the session JWT or the media key.
 *
 * Stateless (an HMAC), so no table has to follow song ids around. The password
 * hash is part of the MAC, so a password change revokes every token.
 */
const PREFIX = 'ct1';

/** Long enough for a paused track or a late re-buffer, short enough to expire the same day. */
export const CAST_TOKEN_TTL_MS = 6 * 60 * 60 * 1000;

export function isCastToken(token: string): boolean {
  return token.startsWith(`${PREFIX}.`);
}

function sign(
  secret: string,
  userId: string,
  passwordHash: string,
  path: string,
  expires: number,
): string {
  return createHmac('sha256', secret)
    .update(JSON.stringify(['cast', userId, passwordHash, path, expires]))
    .digest('base64url');
}

export function mintCastToken(
  db: Database,
  secret: string,
  userId: string,
  path: string,
  now: number = Date.now(),
): string | null {
  const row = db
    .query<{ password_hash: string }, [string]>('SELECT password_hash FROM users WHERE id = ?')
    .get(userId);
  if (!row) return null;
  const expires = now + CAST_TOKEN_TTL_MS;
  return `${PREFIX}.${userId}.${expires}.${sign(secret, userId, row.password_hash, path, expires)}`;
}

export function verifyCastToken(
  db: Database,
  secret: string,
  token: string,
  path: string,
  now: number = Date.now(),
): MediaKeyUser | null {
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== PREFIX) return null;
  const [, userId, rawExpires, mac] = parts as [string, string, string, string];
  const expires = Number(rawExpires);
  if (!Number.isSafeInteger(expires) || expires <= now) return null;
  const row = db
    .query<{ username: string; role: string; password_hash: string; status: string }, [string]>(
      "SELECT username, role, password_hash, COALESCE(status, 'active') AS status FROM users WHERE id = ?",
    )
    .get(userId);
  if (!row || row.status === 'disabled') return null;
  const expected = Buffer.from(sign(secret, userId, row.password_hash, path, expires));
  const given = Buffer.from(mac);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return { sub: userId, username: row.username, role: row.role };
}
