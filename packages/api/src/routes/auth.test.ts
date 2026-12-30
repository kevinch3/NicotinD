import { describe, expect, it, beforeAll, beforeEach, mock } from 'bun:test';
import { Database } from 'bun:sqlite';
import * as jose from 'jose';
import { hashPassword } from '@nicotind/core';
import { applySchema } from '../db.js';
import { signJwt } from '../middleware/auth.js';

// In-memory DB with a test user (mirrors middleware/auth.test.ts).
const testDb = new Database(':memory:');
applySchema(testDb);
testDb.run(
  "INSERT INTO users (id, username, password_hash, role) VALUES ('user-123', 'testuser', 'hash', 'user')",
);
testDb.run("INSERT INTO user_settings (user_id) VALUES ('user-123')");

mock.module('../db.js', () => ({
  getDatabase: () => testDb,
  applySchema,
}));

const SECRET = 'test-secret-at-least-32-chars-long-xx';

describe('POST /refresh', () => {
  let app: Awaited<ReturnType<typeof makeApp>>;

  async function makeApp() {
    const { authRoutes } = await import('./auth.js');
    return authRoutes(SECRET, '30d', true);
  }

  beforeAll(async () => {
    app = await makeApp();
  });

  it('returns 401 when no token is provided', async () => {
    const res = await app.request('/refresh', { method: 'POST' });
    expect(res.status).toBe(401);
  });

  it('returns 401 for an invalid token', async () => {
    const res = await app.request('/refresh', {
      method: 'POST',
      headers: { Authorization: 'Bearer not-a-real-token' },
    });
    expect(res.status).toBe(401);
  });

  it('returns a fresh, valid token for a currently-valid token', async () => {
    const token = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user' },
      SECRET,
      '1h',
    );

    const res = await app.request('/refresh', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string };
    expect(typeof body.token).toBe('string');

    // The renewed token must verify and carry the same identity.
    const { payload } = await jose.jwtVerify(body.token, new TextEncoder().encode(SECRET));
    expect(payload.sub).toBe('user-123');
    expect(payload.username).toBe('testuser');
  });

  it('re-reads role from the DB (a promoted user gets the new role in the token)', async () => {
    testDb.run(
      "INSERT INTO users (id, username, password_hash, role) VALUES ('promote-me', 'promoted', 'hash', 'user')",
    );
    // Token was minted while they were a plain user…
    const token = await signJwt(
      { sub: 'promote-me', username: 'promoted', role: 'user' },
      SECRET,
      '1h',
    );
    // …then an admin promoted them.
    testDb.run("UPDATE users SET role = 'refiner' WHERE id = 'promote-me'");

    const res = await app.request('/refresh', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const { token: fresh } = (await res.json()) as { token: string };
    const { payload } = await jose.jwtVerify(fresh, new TextEncoder().encode(SECRET));
    expect(payload.role).toBe('refiner');
  });

  it('refuses to refresh a share token (403)', async () => {
    const shareToken = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user', share: true, scope: 'read' },
      SECRET,
    );

    const res = await app.request('/refresh', {
      method: 'POST',
      headers: { Authorization: `Bearer ${shareToken}` },
    });

    expect(res.status).toBe(403);
  });

  it('rejects a revoked device token (403) — row deletion is the revocation', async () => {
    const token = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user', deviceId: 'dev-gone' },
      SECRET,
      '1h',
    );
    const res = await app.request('/refresh', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toBe('Device revoked');
  });

  it('preserves deviceId across refresh and bumps last_seen_at', async () => {
    testDb.run(
      "INSERT INTO paired_devices (id, user_id, name, platform, created_at, last_seen_at) VALUES ('dev-1', 'user-123', 'Phone', 'android', 1, 1)",
    );
    try {
      const token = await signJwt(
        { sub: 'user-123', username: 'testuser', role: 'user', deviceId: 'dev-1' },
        SECRET,
        '1h',
      );
      const res = await app.request('/refresh', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(200);
      const { token: fresh } = (await res.json()) as { token: string };
      const { payload } = await jose.jwtVerify(fresh, new TextEncoder().encode(SECRET));
      expect(payload.deviceId).toBe('dev-1');

      const row = testDb
        .query<{ last_seen_at: number }, []>(
          "SELECT last_seen_at FROM paired_devices WHERE id = 'dev-1'",
        )
        .get();
      expect(row!.last_seen_at).toBeGreaterThan(1);
    } finally {
      testDb.run("DELETE FROM paired_devices WHERE id = 'dev-1'");
    }
  });
});

describe('POST /login, /register — stable error codes (issue #236)', () => {
  let app: Awaited<ReturnType<typeof makeApp>>;

  async function makeApp() {
    const { authRoutes } = await import('./auth.js');
    return authRoutes(SECRET, '30d', true);
  }

  beforeAll(async () => {
    app = await makeApp();
    const realHash = await hashPassword('correcthorse');
    testDb.run(
      "INSERT INTO users (id, username, password_hash, role) VALUES ('user-login', 'loginuser', ?, 'user')",
      [realHash],
    );
    testDb.run("INSERT INTO user_settings (user_id) VALUES ('user-login')");
  });

  it('login: wrong password returns INVALID_CREDENTIALS', async () => {
    const res = await app.request('/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'loginuser', password: 'wrong' }),
    });
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe('INVALID_CREDENTIALS');
  });

  it('register: an already-taken username returns USERNAME_TAKEN', async () => {
    const res = await app.request('/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'loginuser', password: 'whatever123' }),
    });
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; code: string };
    expect(body.code).toBe('USERNAME_TAKEN');
  });
});

describe('users.last_seen_at stamping', () => {
  let app: Awaited<ReturnType<typeof makeApp>>;

  async function makeApp() {
    const { authRoutes } = await import('./auth.js');
    return authRoutes(SECRET, '30d', true);
  }

  function lastSeen(id: string): number | null {
    return (
      testDb
        .query<{ last_seen_at: number | null }, [string]>(
          'SELECT last_seen_at FROM users WHERE id = ?',
        )
        .get(id)?.last_seen_at ?? null
    );
  }

  beforeAll(async () => {
    app = await makeApp();
    const realHash = await hashPassword('correcthorse');
    testDb.run(
      "INSERT INTO users (id, username, password_hash, role) VALUES ('user-seen', 'seenuser', ?, 'user')",
      [realHash],
    );
    testDb.run("INSERT INTO user_settings (user_id) VALUES ('user-seen')");
  });

  beforeEach(async () => {
    const { resetLastSeenThrottle } = await import('../services/user-last-seen.js');
    resetLastSeenThrottle();
    testDb.run("UPDATE users SET last_seen_at = NULL WHERE id = 'user-seen'");
  });

  it('stamps last_seen_at on a successful login', async () => {
    expect(lastSeen('user-seen')).toBeNull();

    const res = await app.request('/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'seenuser', password: 'correcthorse' }),
    });
    expect(res.status).toBe(200);
    expect(lastSeen('user-seen')).toBeGreaterThan(0);
  });

  it('does not stamp last_seen_at when the credentials are wrong', async () => {
    const res = await app.request('/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'seenuser', password: 'wrong' }),
    });
    expect(res.status).toBe(401);
    expect(lastSeen('user-seen')).toBeNull();
  });

  it('stamps last_seen_at on refresh, then throttles the next one', async () => {
    const token = await signJwt(
      { sub: 'user-seen', username: 'seenuser', role: 'user' },
      SECRET,
      '1h',
    );

    expect(
      (
        await app.request('/refresh', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        })
      ).status,
    ).toBe(200);
    const first = lastSeen('user-seen');
    expect(first).toBeGreaterThan(0);

    // A refresh fires on every app boot; the throttle is what keeps that from
    // being one SQLite write per boot per tab.
    expect(
      (
        await app.request('/refresh', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        })
      ).status,
    ).toBe(200);
    expect(lastSeen('user-seen')).toBe(first);
  });
});

describe('POST /dismiss-welcome', () => {
  let app: Awaited<ReturnType<typeof makeApp>>;

  async function makeApp() {
    const { authRoutes } = await import('./auth.js');
    return authRoutes(SECRET, '30d', true);
  }

  beforeAll(async () => {
    app = await makeApp();
  });

  it('returns 401 when no token is provided', async () => {
    const res = await app.request('/dismiss-welcome', { method: 'POST' });
    expect(res.status).toBe(401);
  });

  it('sets welcome_dismissed = 1 for the user', async () => {
    const token = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user' },
      SECRET,
      '1h',
    );

    const res = await app.request('/dismiss-welcome', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);

    const row = testDb
      .query<{ welcome_dismissed: number }, [string]>(
        'SELECT welcome_dismissed FROM user_settings WHERE user_id = ?',
      )
      .get('user-123') as { welcome_dismissed: number } | undefined;
    expect(row?.welcome_dismissed).toBe(1);
  });
});

describe('GET /me', () => {
  let app: Awaited<ReturnType<typeof makeApp>>;

  async function makeApp() {
    const { authRoutes } = await import('./auth.js');
    return authRoutes(SECRET, '30d', true);
  }

  beforeAll(async () => {
    app = await makeApp();
  });

  beforeEach(() => {
    testDb.run(
      "UPDATE user_settings SET welcome_dismissed = 0, autoplay_on_load = 0 WHERE user_id = 'user-123'",
    );
  });

  it('returns 401 when no token is provided', async () => {
    const res = await app.request('/me', { method: 'GET' });
    expect(res.status).toBe(401);
  });

  it('returns user profile with welcomeDismissed false for a new user', async () => {
    const token = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user' },
      SECRET,
      '1h',
    );

    const res = await app.request('/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      id: string;
      username: string;
      role: string;
      welcomeDismissed: boolean;
    };
    expect(body.id).toBe('user-123');
    expect(body.username).toBe('testuser');
    expect(body.role).toBe('user');
    expect(body.welcomeDismissed).toBe(false);
  });

  it('hands the user a stable media key, and none to a share session (#1329)', async () => {
    const token = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user' },
      SECRET,
      '1h',
    );
    const me = async (t: string) =>
      (await (
        await app.request('/me', { method: 'GET', headers: { Authorization: `Bearer ${t}` } })
      ).json()) as { mediaKey: string | null };
    const a = (await me(token)).mediaKey;
    expect(a).toMatch(/^mk1\.user-123\./);
    const refreshed = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user' },
      SECRET,
      '2h',
    );
    expect((await me(refreshed)).mediaKey).toBe(a);
    const share = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user', share: true },
      SECRET,
      '1h',
    );
    expect((await me(share)).mediaKey).toBeNull();
  });

  it('surfaces the deployment acquisition kill-switch (#235): defaults enabled, false when off', async () => {
    const { authRoutes } = await import('./auth.js');
    const token = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user' },
      SECRET,
      '1h',
    );
    const call = async (a: ReturnType<typeof authRoutes>) =>
      (await (
        await a.request('/me', { method: 'GET', headers: { Authorization: `Bearer ${token}` } })
      ).json()) as { acquisitionEnabled: boolean };

    // Default (app + the three existing tests) → enabled.
    expect((await call(authRoutes(SECRET, '30d', true))).acquisitionEnabled).toBe(true);
    // Explicitly disabled deployment-wide.
    expect((await call(authRoutes(SECRET, '30d', true, false))).acquisitionEnabled).toBe(false);
  });

  // App boot hydrates every per-user preference from this one call (#1299).
  it('embeds the preferences object, reflecting what the per-key routes wrote', async () => {
    const token = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user' },
      SECRET,
      '1h',
    );
    testDb.run(
      "UPDATE user_settings SET radio_strategy = 'similar', theme = 'eink' WHERE user_id = 'user-123'",
    );

    const res = await app.request('/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = (await res.json()) as { preferences: Record<string, unknown> };
    expect(body.preferences).toEqual({
      homeView: null,
      mosaicKinds: null,
      theme: 'eink',
      followSystemTheme: null,
      language: null,
      radioStrategy: 'similar',
      welcomeDismissed: false,
      queueAcquired: null,
    });
  });

  it('returns welcomeDismissed true after dismiss-welcome is called', async () => {
    const token = await signJwt(
      { sub: 'user-123', username: 'testuser', role: 'user' },
      SECRET,
      '1h',
    );

    await app.request('/dismiss-welcome', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });

    const res = await app.request('/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { welcomeDismissed: boolean };
    expect(body.welcomeDismissed).toBe(true);
  });
});

// Pins a deliberate policy choice rather than driving new behavior: the
// first-user bootstrap bypasses the registration switch on purpose, so a closed
// instance can still mint its first admin. Both halves are asserted so a future
// reader cannot mistake the exemption for an oversight and "fix" it.
describe('registrationBlocked — the first-user bootstrap exemption', () => {
  // Matches the file's existing style: auth.js is imported lazily so the
  // module-level mocks above are installed first.
  const load = async () => (await import('./auth.js')).registrationBlocked;

  it('blocks a normal signup when registration is closed', async () => {
    expect((await load())(false, false)).toBe(true);
  });

  it('exempts the first user when registration is closed', async () => {
    expect((await load())(false, true)).toBe(false);
  });

  it('allows a normal signup when registration is open', async () => {
    expect((await load())(true, false)).toBe(false);
  });

  it('allows the first user when registration is open', async () => {
    expect((await load())(true, true)).toBe(false);
  });
});
