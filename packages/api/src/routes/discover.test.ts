import { beforeEach, describe, expect, it } from 'bun:test';
import { Hono } from 'hono';
import type { Database } from 'bun:sqlite';
import { DEFAULT_DISCOVER_PREFERENCES, type DiscoverSuggestions } from '@nicotind/core';
import type { AuthEnv } from '../middleware/auth.js';
import { errorHandler } from '../middleware/error-handler.js';
import { discoverTestDb, libraryArtist } from '../test-helpers/discover-db.js';
import { storeSimilarArtists } from '../services/artist-relations.js';
import { storeArtistReleases } from '../services/discover/releases.js';
import type { RefreshOutcome } from '../services/discover/lookup.service.js';
import { discoverRoutes, type DiscoverRouteDeps } from './discover.js';

const MBID = '3f8a5e5b-c24b-4068-9f1c-afad8829e06b';
let db: Database;
let refreshed: string[];
let outcome: RefreshOutcome;
let running: boolean;

function appFor(userId: string, role = 'user', over: Partial<DiscoverRouteDeps> = {}) {
  const app = new Hono<AuthEnv>();
  app.onError(errorHandler);
  app.use('*', async (c, next) => {
    c.set('user', { sub: userId, role } as AuthEnv['Variables']['user']);
    await next();
  });
  app.route(
    '/discover',
    discoverRoutes({
      db,
      lookups: {
        refresh: (u) => {
          refreshed.push(u);
          return outcome;
        },
        status: () => ({ running, paused: false }),
      },
      historyEnabled: () => true,
      capabilities: () => ({ catalog: true, source: false }),
      ...over,
    }),
  );
  return app;
}

const json = (method: string, body: unknown) => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

beforeEach(() => {
  db = discoverTestDb();
  refreshed = [];
  outcome = 'started';
  running = false;
});

describe('/discover/suggestions', () => {
  it('reads what is stored and starts no lookup', async () => {
    libraryArtist(db, 'Floyd');
    storeSimilarArtists(
      db,
      'mbid-Floyd',
      ['x', 'y', 'z'].map((id) => ({ mbid: id, name: id, score: 1 })),
    );
    for (const id of ['x', 'y', 'z']) {
      storeArtistReleases(db, id, 'album', [
        { releaseGroupMbid: `rg-${id}`, title: id, year: 1990, listenCount: 1, tags: [] },
      ]);
    }
    const res = await appFor('u1').request('/discover/suggestions');
    expect(res.status).toBe(200);
    const body = (await res.json()) as DiscoverSuggestions;
    expect(body.state).toBe('ready');
    expect(body.capabilities).toEqual({ catalog: true, source: false });
    expect(body.rows[0]!.suggestions.map((s) => s.mbid)).toEqual(['x', 'y', 'z']);
    expect(refreshed).toEqual([]);
  });

  it('says when the caller has a run filling the rows', async () => {
    libraryArtist(db, 'Floyd');
    running = true;
    const body = (await (
      await appFor('u1').request('/discover/suggestions')
    ).json()) as DiscoverSuggestions;
    expect(body.state).toBe('filling');
  });

  it('turns a listener away', async () => {
    expect((await appFor('u1', 'listener').request('/discover/suggestions')).status).toBe(403);
    expect(
      (await appFor('u1', 'listener').request('/discover/refresh', { method: 'POST' })).status,
    ).toBe(403);
    expect((await appFor('u1', 'listener').request('/discover/preferences')).status).toBe(403);
  });
});

describe('/discover/refresh', () => {
  it('queues a run for the caller and answers 202', async () => {
    const res = await appFor('u2').request('/discover/refresh', { method: 'POST' });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ outcome: 'started' });
    expect(refreshed).toEqual(['u2']);
  });

  it('passes on that lookups are held back', async () => {
    outcome = 'paused';
    const res = await appFor('u1').request('/discover/refresh', { method: 'POST' });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ outcome: 'paused' });
  });
});

describe('/discover/preferences', () => {
  it('reads the defaults, saves a change for the caller only', async () => {
    const app = appFor('u1');
    expect(await (await app.request('/discover/preferences')).json()).toEqual(
      DEFAULT_DISCOVER_PREFERENCES,
    );
    const next = { ...DEFAULT_DISCOVER_PREFERENCES, genresAvoided: ['Metal'], yearFrom: 1980 };
    const put = await app.request('/discover/preferences', json('PUT', next));
    expect(put.status).toBe(200);
    expect(await put.json()).toEqual(next);
    expect(await (await app.request('/discover/preferences')).json()).toEqual(next);
    expect(await (await appFor('u2').request('/discover/preferences')).json()).toEqual(
      DEFAULT_DISCOVER_PREFERENCES,
    );
  });

  it('rejects a key it does not know, and a malformed body', async () => {
    const app = appFor('u1');
    const bad = await app.request(
      '/discover/preferences',
      json('PUT', { ...DEFAULT_DISCOVER_PREFERENCES, adventurous: 3 }),
    );
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { code: string }).code).toBe('VALIDATION_ERROR');
    const broken = await app.request('/discover/preferences', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    expect(broken.status).toBe(400);
  });
});

describe('/discover/dismissals', () => {
  it('hides an artist for the caller, lists it, and restores it', async () => {
    const app = appFor('u1');
    const post = await app.request(
      '/discover/dismissals',
      json('POST', { mbid: MBID, name: 'Soda Stereo' }),
    );
    expect(post.status).toBe(201);
    const list = (await (await app.request('/discover/dismissals')).json()) as {
      dismissals: Array<{ mbid: string; name: string }>;
    };
    expect(list.dismissals.map((d) => [d.mbid, d.name])).toEqual([[MBID, 'Soda Stereo']]);
    expect(
      (
        (await (await appFor('u2').request('/discover/dismissals')).json()) as {
          dismissals: unknown[];
        }
      ).dismissals,
    ).toEqual([]);

    expect((await app.request(`/discover/dismissals/${MBID}`, { method: 'DELETE' })).status).toBe(
      200,
    );
    expect((await app.request(`/discover/dismissals/${MBID}`, { method: 'DELETE' })).status).toBe(
      404,
    );
  });

  it('needs an MusicBrainz id and a name', async () => {
    const res = await appFor('u1').request(
      '/discover/dismissals',
      json('POST', { mbid: 'soda', name: 'x' }),
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { code: string }).code).toBe('VALIDATION_ERROR');
  });
});

describe('share sessions', () => {
  it("never read a person's Discover through a share link's token", async () => {
    // A share token carries the creator's id and no role, so it reads as a user;
    // the global guard already blocks its writes, and this blocks its reads.
    const app = new Hono<AuthEnv>();
    app.onError(errorHandler);
    app.use('*', async (c, next) => {
      c.set('user', { sub: 'u1', share: true, scope: 'read' } as AuthEnv['Variables']['user']);
      await next();
    });
    app.route(
      '/discover',
      discoverRoutes({
        db,
        lookups: { refresh: () => 'started', status: () => ({ running: false, paused: false }) },
        historyEnabled: () => true,
        capabilities: () => ({ catalog: true, source: true }),
      }),
    );
    for (const path of ['/discover/suggestions', '/discover/preferences', '/discover/dismissals']) {
      expect((await app.request(path)).status, path).toBe(403);
    }
  });
});
