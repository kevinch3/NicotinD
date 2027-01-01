import { describe, expect, it, beforeEach, mock } from 'bun:test';
import { Database } from 'bun:sqlite';
import { Hono } from 'hono';
import { authMiddleware, signJwt } from './auth.js';
import { mintCastToken } from '../services/cast/cast-token.js';
import type { AuthEnv } from './auth.js';
import { applySchema } from '../db.js';

// Mock getDatabase to use an in-memory DB with a test user
const testDb = new Database(':memory:');
applySchema(testDb);
testDb.run(
  "INSERT INTO users (id, username, password_hash, role) VALUES ('user-123', 'testuser', 'hash', 'user')",
);
testDb.run(
  "INSERT INTO users (id, username, password_hash, role) VALUES ('user-456', 'queryuser', 'hash', 'admin')",
);

mock.module('../db.js', () => ({
  getDatabase: () => testDb,
  applySchema,
}));

describe('authMiddleware', () => {
  const SECRET = 'test-secret';
  let app: Hono<AuthEnv>;

  beforeEach(() => {
    app = new Hono();
    app.use('/protected', authMiddleware(SECRET));
    app.get('/protected', (c) => c.json({ ok: true, user: c.get('user') }));
  });

  it('returns 401 if no token is provided', async () => {
    const res = await app.request('/protected');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Missing or invalid Authorization header' });
  });

  it('returns 401 for an invalid token', async () => {
    const res = await app.request('/protected', {
      headers: { Authorization: 'Bearer invalid-token' },
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Invalid or expired token' });
  });

  it('returns 200 for a valid token in the Authorization header', async () => {
    const payload = { sub: 'user-123', username: 'testuser', role: 'user' as const };
    const token = await signJwt(payload, SECRET);

    const res = await app.request('/protected', {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    const data = (await res.json()) as { ok: boolean; user: { username: string } };
    expect(data.ok).toBe(true);
    expect(data.user.username).toBe('testuser');
  });

  it('returns 200 for a valid token in the query parameter', async () => {
    const payload = { sub: 'user-456', username: 'queryuser', role: 'admin' as const };
    const token = await signJwt(payload, SECRET);

    const res = await app.request(`/protected?token=${token}`);

    expect(res.status).toBe(200);
    const data = (await res.json()) as { user: { username: string } };
    expect(data.user.username).toBe('queryuser');
  });

  it('returns 401 if token is signed with a different secret', async () => {
    const payload = { sub: 'user-123', username: 'testuser', role: 'user' as const };
    const token = await signJwt(payload, 'wrong-secret');

    const res = await app.request('/protected', {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(401);
  });

  it('returns 403 for a disabled user', async () => {
    testDb.run(
      "INSERT OR REPLACE INTO users (id, username, password_hash, role, status) VALUES ('user-disabled', 'disabled', 'hash', 'user', 'disabled')",
    );

    const payload = { sub: 'user-disabled', username: 'disabled', role: 'user' as const };
    const token = await signJwt(payload, SECRET);

    const res = await app.request('/protected', {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Account disabled' });
  });
});

describe('authMiddleware — share JWT read-only guard', () => {
  it('allows GET requests with share JWTs', async () => {
    const app = new Hono<AuthEnv>();
    app.use('/protected', authMiddleware('test-secret'));
    app.get('/protected', (c) => c.json({ ok: true }));

    const shareToken = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user', share: true, scope: 'read' },
      'test-secret',
    );
    const res = await app.request('/protected', {
      headers: { Authorization: `Bearer ${shareToken}` },
    });
    expect(res.status).toBe(200);
  });

  it('blocks non-GET requests with share JWTs', async () => {
    const app = new Hono<AuthEnv>();
    app.use('/protected', authMiddleware('test-secret'));
    app.post('/protected', (c) => c.json({ ok: true }));

    const shareToken = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user', share: true, scope: 'read' },
      'test-secret',
    );
    const res = await app.request('/protected', {
      method: 'POST',
      headers: { Authorization: `Bearer ${shareToken}` },
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Share sessions are read-only' });
  });
});

/**
 * The user-status lookup sits inside the same `try` as `jose.jwtVerify`, whose
 * catch returns 401 "Invalid or expired token". So a database failure at that
 * moment told the client its session had expired — and a client treats 401 as
 * "you are signed out", with a message that is false: the token was fine.
 * It also meant the failure never reached `errorHandler`, so it was invisible
 * to Sentry.
 *
 * Scope is this one lookup. Hono does NOT propagate a downstream handler's
 * throw back through `await next()` (verified against hono@4.13.3: the catch
 * never fires, with or without an `onError`), so handler errors were never
 * affected — see the correction on issue #927.
 */
describe('a database failure is not an auth failure (#927)', () => {
  const SECRET = 'test-secret';
  /** A DB with no `users` table, so the status lookup throws. */
  const brokenDb = new Database(':memory:');

  async function requestWithBrokenDb(): Promise<Response> {
    mock.module('../db.js', () => ({ getDatabase: () => brokenDb, applySchema }));
    try {
      const app = new Hono<AuthEnv>();
      app.onError((e, c) => c.json({ error: 'handled', message: String(e) }, 500));
      app.use('/protected', authMiddleware(SECRET));
      app.get('/protected', (c) => c.json({ ok: true }));
      // An explicit `tv` keeps signing off the broken DB: this test is about the
      // middleware's lookup, not the mint-time one.
      const token = await signJwt(
        { sub: 'user-123', username: 'testuser', role: 'user', tv: 0 },
        SECRET,
      );
      return await app.request('/protected', { headers: { Authorization: `Bearer ${token}` } });
    } finally {
      // mock.module is process-global; restore or every later file sees brokenDb.
      mock.module('../db.js', () => ({ getDatabase: () => testDb, applySchema }));
    }
  }

  it('does not report a broken database as an expired token', async () => {
    const res = await requestWithBrokenDb();
    expect(res.status).not.toBe(401);
  });

  it('surfaces it as a server error, so it can reach the error handler', async () => {
    const res = await requestWithBrokenDb();
    expect(res.status).toBeGreaterThanOrEqual(500);
  });

  it('still returns 401 for a genuinely bad token', async () => {
    // The regression guard: separating the two must not stop rejecting real
    // auth failures.
    const app = new Hono<AuthEnv>();
    app.use('/protected', authMiddleware(SECRET));
    app.get('/protected', (c) => c.json({ ok: true }));
    const res = await app.request('/protected', { headers: { Authorization: 'Bearer not-a-jwt' } });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Invalid or expired token' });
  });
});

describe('media key (#1329)', () => {
  const SECRET = 'test-secret';
  let app: Hono<AuthEnv>;

  beforeEach(() => {
    testDb.run(
      "INSERT OR REPLACE INTO users (id, username, password_hash, role, status) VALUES ('mk-user', 'mk', 'hash-1', 'user', 'active')",
    );
    app = new Hono();
    app.use('/api/*', authMiddleware(SECRET));
    app.get('/api/cover/:id', (c) => c.json({ user: c.get('user').sub }));
    app.get('/api/stream/:id', (c) => c.json({ user: c.get('user').sub }));
    app.post('/api/cover/:id', (c) => c.json({ ok: true }));
    app.get('/api/library/songs', (c) => c.json({ ok: true }));
  });

  const key = async () => {
    const { mediaKeyFor } = await import('../services/media-key.js');
    return mediaKeyFor(testDb, SECRET, 'mk-user')!;
  };

  it('authorizes GETs of covers and streams from the query string', async () => {
    const k = await key();
    for (const path of ['/api/cover/x', '/api/stream/y']) {
      const res = await app.request(`${path}?token=${encodeURIComponent(k)}`);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ user: 'mk-user' });
    }
  });

  it('is refused outside media GETs', async () => {
    const k = await key();
    expect((await app.request(`/api/library/songs?token=${k}`)).status).toBe(401);
    expect((await app.request(`/api/cover/x?token=${k}`, { method: 'POST' })).status).toBe(401);
  });

  it('is revoked by a password change and refused for a disabled account', async () => {
    const k = await key();
    testDb.run("UPDATE users SET password_hash = 'hash-2' WHERE id = 'mk-user'");
    expect((await app.request(`/api/cover/x?token=${k}`)).status).toBe(401);
    const k2 = await key();
    expect(k2).not.toBe(k);
    expect((await app.request(`/api/cover/x?token=${k2}`)).status).toBe(200);
    testDb.run("UPDATE users SET status = 'disabled' WHERE id = 'mk-user'");
    expect((await app.request(`/api/cover/x?token=${k2}`)).status).toBe(401);
  });

  it('rejects a forged or malformed key', async () => {
    const k = await key();
    const forged = k.slice(0, -2) + (k.endsWith('AA') ? 'BB' : 'AA');
    for (const bad of [forged, 'mk1.mk-user', 'mk1.nobody.abc', 'mk1..x']) {
      expect((await app.request(`/api/cover/x?token=${encodeURIComponent(bad)}`)).status).toBe(401);
    }
  });

  it('is stable across calls, unlike a JWT', async () => {
    expect(await key()).toBe(await key());
  });
});

// Session versions (docs/email-invitations.md): a password change bumps
// `users.token_version`, and every token minted before it stops working.
describe('authMiddleware — session version', () => {
  const SECRET = 'test-secret';
  let app: Hono<AuthEnv>;

  beforeEach(() => {
    testDb.run("UPDATE users SET token_version = 0 WHERE id = 'user-123'");
    app = new Hono();
    app.use('/protected', authMiddleware(SECRET));
    app.get('/protected', (c) => c.json({ ok: true }));
  });

  const get = (token: string) =>
    app.request('/protected', { headers: { Authorization: `Bearer ${token}` } });

  it('stamps the current version into every minted token', async () => {
    testDb.run("UPDATE users SET token_version = 4 WHERE id = 'user-123'");
    const token = await signJwt({ sub: 'user-123', username: 'testuser', role: 'user' }, SECRET);
    const claims = JSON.parse(atob(token.split('.')[1]));
    expect(claims.tv).toBe(4);
    expect((await get(token)).status).toBe(200);
  });

  it('refuses a token minted before a bump, with a stable code', async () => {
    const old = await signJwt({ sub: 'user-123', username: 'testuser', role: 'user' }, SECRET);
    testDb.run("UPDATE users SET token_version = 1 WHERE id = 'user-123'");
    const res = await get(old);
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe('SESSION_REVOKED');
  });

  it('treats a pre-versioning token (no tv claim) as version 0', async () => {
    const legacy = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user', tv: undefined },
      SECRET,
    );
    // signJwt fills tv; craft a claim-less one the way an old binary minted it.
    const jose = await import('jose');
    const bare = await new jose.SignJWT({ sub: 'user-123', role: 'user' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(SECRET));
    expect((await get(legacy)).status).toBe(200);
    expect((await get(bare)).status).toBe(200);
    testDb.run("UPDATE users SET token_version = 1 WHERE id = 'user-123'");
    expect((await get(bare)).status).toBe(401);
  });

  it('never ends share sessions — their subject is the link creator', async () => {
    const jose = await import('jose');
    const share = await new jose.SignJWT({ share: true, scope: 'read' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-123')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(SECRET));
    testDb.run("UPDATE users SET token_version = 7 WHERE id = 'user-123'");
    expect((await get(share)).status).toBe(200);
  });
});

describe('authMiddleware with a cast token', () => {
  const SECRET = 'test-secret';
  const app = new Hono<AuthEnv>();
  app.use('/api/stream/*', authMiddleware(SECRET));
  app.all('/api/stream/:id', (c) => c.json({ sub: c.get('user').sub }));
  const token = () => mintCastToken(testDb, SECRET, 'user-123', '/api/stream/s1')!;

  it('lets a renderer read its one path', async () => {
    for (const method of ['GET', 'HEAD']) {
      const res = await app.request(`/api/stream/s1?token=${token()}`, { method });
      expect(res.status).toBe(200);
    }
  });

  it('refuses writes, another path and the Authorization header', async () => {
    const write = await app.request(`/api/stream/s1?token=${token()}`, { method: 'POST' });
    const other = await app.request(`/api/stream/s2?token=${token()}`);
    const header = await app.request('/api/stream/s1', {
      headers: { Authorization: `Bearer ${token()}` },
    });
    expect([write.status, other.status, header.status]).toEqual([401, 401, 401]);
  });
});
