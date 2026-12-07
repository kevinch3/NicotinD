import { beforeEach, describe, expect, it } from 'bun:test';
import type { Database } from 'bun:sqlite';
import { discoverTestDb, libraryArtist } from '../../test-helpers/discover-db.js';
import { RELATION_TTL_MS, storeSimilarArtists } from '../artist-relations.js';
import { dismissArtist } from './dismissals.js';
import { setDiscoverPreferences } from './preferences.js';
import { storeArtistReleases } from './releases.js';
import { buildSuggestions, loadDiscoverPlan } from './suggestions.js';
import { DEFAULT_DISCOVER_PREFERENCES } from '@nicotind/core';

let db: Database;
const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const sum = (votes: readonly number[]): number => votes.reduce((a, b) => a + b, 0);
const opts = { now: NOW, historyAllowed: true, combine: sum };
const idle = { running: false, paused: false };
const able = { catalog: true, source: true };

beforeEach(() => {
  db = discoverTestDb();
});

/** A seed in the library, what its listeners also play, and one album for each of those. */
function seedWith(name: string, similar: string[], albums = 1): void {
  libraryArtist(db, name, { albums });
  storeSimilarArtists(
    db,
    `mbid-${name}`,
    similar.map((id, i) => ({ mbid: id, name: id.toUpperCase(), score: 100 - i * 10 })),
    NOW,
  );
  for (const id of similar) {
    storeArtistReleases(
      db,
      id,
      'album',
      [
        {
          releaseGroupMbid: `rg-${id}`,
          title: `Album ${id}`,
          year: 1990,
          listenCount: 500,
          tags: [],
        },
      ],
      NOW,
    );
  }
}

describe('loadDiscoverPlan', () => {
  it('has nothing to say with an empty library', () => {
    expect(loadDiscoverPlan(db, 'u1', opts)).toEqual({
      seedSource: null,
      seeds: [],
      unasked: [],
      rows: [],
      wanted: [],
    });
  });

  it('names the seeds the relation source was not asked about, strongest first', () => {
    seedWith('Fito', ['x', 'y', 'z'], 3);
    libraryArtist(db, 'Floyd', { albums: 9 });
    libraryArtist(db, 'Charly', { albums: 5 });

    const plan = loadDiscoverPlan(db, 'u1', opts);
    expect(plan.seedSource).toBe('library');
    expect(plan.unasked.map((s) => s.name)).toEqual(['Floyd', 'Charly']);
    expect(plan.rows).toHaveLength(1);
  });

  it('asks again about a seed whose answer is older than it is kept, and still shows its row', () => {
    seedWith('Fito', ['x', 'y', 'z']);
    db.run(`UPDATE library_artist_relation_fetches SET fetched_at = ?`, [
      NOW - RELATION_TTL_MS - 1,
    ]);

    const plan = loadDiscoverPlan(db, 'u1', opts);
    expect(plan.unasked.map((s) => s.name)).toEqual(['Fito']);
    expect(plan.rows[0]!.suggestions).toHaveLength(3);
  });

  it('wants the releases of a candidate nothing is stored about', () => {
    seedWith('Fito', ['x', 'y', 'z']);
    storeSimilarArtists(
      db,
      'mbid-Fito',
      ['x', 'y', 'z', 'new'].map((id, i) => ({ mbid: id, name: id.toUpperCase(), score: 100 - i })),
      NOW,
    );
    expect(loadDiscoverPlan(db, 'u1', opts).wanted).toEqual([
      { mbid: 'new', name: 'NEW', type: 'album' },
    ]);
  });

  it('wants again the releases of a candidate asked about too long ago, after every tile', () => {
    seedWith('Fito', ['x', 'y', 'z']);
    db.run(`UPDATE discover_artist_fetches SET fetched_at = ? WHERE artist_mbid = 'y'`, [
      NOW - RELATION_TTL_MS - 1,
    ]);
    const plan = loadDiscoverPlan(db, 'u1', opts);
    expect(plan.rows[0]!.suggestions).toHaveLength(3);
    expect(plan.wanted).toEqual([{ mbid: 'y', name: 'Y', type: 'album' }]);
  });

  it('leaves out an artist the library holds under the same name, with no id to compare', () => {
    seedWith('Fito', ['x', 'y', 'z', 'w']);
    libraryArtist(db, 'W', { mbid: null });
    const plan = loadDiscoverPlan(db, 'u1', opts);
    expect(plan.rows[0]!.suggestions.map((s) => s.mbid)).toEqual(['x', 'y', 'z']);
  });

  it('leaves out an artist the library holds under the same id', () => {
    seedWith('Fito', ['x', 'y', 'z', 'mbid-Otro']);
    libraryArtist(db, 'Otro');
    const shown = loadDiscoverPlan(db, 'u1', opts).rows.flatMap((r) =>
      r.suggestions.map((s) => s.mbid),
    );
    expect(shown).not.toContain('mbid-Otro');
  });

  it('gives each person their own rows', () => {
    seedWith('Fito', ['x', 'y', 'z', 'w']);
    dismissArtist(db, 'u1', 'x', 'X');
    const ids = (user: string) =>
      loadDiscoverPlan(db, user, opts).rows[0]!.suggestions.map((s) => s.mbid);
    expect(ids('u1')).toEqual(['y', 'z', 'w']);
    expect(ids('u2')).toEqual(['x', 'y', 'z', 'w']);
  });

  it('applies the person’s preferences', () => {
    seedWith('Fito', ['x', 'y', 'z']);
    setDiscoverPreferences(db, 'u1', { ...DEFAULT_DISCOVER_PREFERENCES, yearFrom: 2000 });
    expect(loadDiscoverPlan(db, 'u1', opts).rows).toEqual([]);
    expect(loadDiscoverPlan(db, 'u2', opts).rows).toHaveLength(1);
  });
});

describe('buildSuggestions', () => {
  it('says there is nothing to learn from', () => {
    expect(buildSuggestions(loadDiscoverPlan(db, 'u1', opts), idle, able)).toEqual({
      state: 'no-seeds',
      seedSource: null,
      pending: 0,
      capabilities: able,
      rows: [],
    });
  });

  it('shapes a suggestion as the album card the Get flow already takes', () => {
    seedWith('Fito', ['x', 'y', 'z']);
    const payload = buildSuggestions(loadDiscoverPlan(db, 'u1', opts), idle, able);

    expect(payload.state).toBe('ready');
    expect(payload.seedSource).toBe('library');
    expect(payload.rows).toHaveLength(1);
    expect(payload.rows[0]).toMatchObject({
      kind: 'seed',
      seed: { id: 'art-Fito', name: 'Fito' },
      pending: 0,
    });
    expect(payload.rows[0]!.suggestions[0]).toEqual({
      mbid: 'x',
      name: 'X',
      because: [{ id: 'art-Fito', name: 'Fito' }],
      genres: [],
      albums: [
        {
          foreignAlbumId: 'rg-x',
          title: 'Album x',
          artistName: 'X',
          artistMbid: 'x',
          year: '1990',
          albumType: 'Album',
          secondaryTypes: [],
          coverUrl: `/api/cover/remote?u=${encodeURIComponent(
            'https://coverartarchive.org/release-group/rg-x/front-250',
          )}`,
          trackCount: 0,
          listenCount: 500,
        },
      ],
    });
  });

  it('names an EP and a single the way the catalog does, and omits an unknown year', () => {
    libraryArtist(db, 'Fito');
    storeSimilarArtists(
      db,
      'mbid-Fito',
      ['x', 'y', 'z'].map((id) => ({ mbid: id, name: id, score: 1 })),
      NOW,
    );
    const one = (type: 'ep' | 'single', id: string) =>
      storeArtistReleases(
        db,
        id,
        type,
        [{ releaseGroupMbid: `rg-${id}`, title: id, year: null, listenCount: null, tags: [] }],
        NOW,
      );
    one('ep', 'x');
    one('single', 'y');
    one('ep', 'z');
    setDiscoverPreferences(db, 'u1', {
      ...DEFAULT_DISCOVER_PREFERENCES,
      releaseTypes: ['ep', 'single'],
    });

    const albums = buildSuggestions(
      loadDiscoverPlan(db, 'u1', opts),
      idle,
      able,
    ).rows[0]!.suggestions.map((s) => s.albums[0]!);
    expect(albums.map((a) => a.albumType).sort()).toEqual(['EP', 'EP', 'Single']);
    expect(albums.every((a) => a.year === undefined)).toBe(true);
  });

  it('counts every lookup still missing, seeds and releases alike', () => {
    seedWith('Fito', ['x', 'y', 'z'], 3);
    libraryArtist(db, 'Floyd', { albums: 9 });
    db.run(`DELETE FROM discover_artist_fetches WHERE artist_mbid = 'z'`);
    db.run(`DELETE FROM discover_artist_albums WHERE artist_mbid = 'z'`);

    const payload = buildSuggestions(loadDiscoverPlan(db, 'u1', opts), idle, able);
    expect(payload.pending).toBe(2);
    expect(payload.rows[0]!.pending).toBe(1);
  });

  it('says a run is filling the rows, or that lookups are paused', () => {
    seedWith('Fito', ['x', 'y', 'z']);
    libraryArtist(db, 'Floyd');
    const plan = loadDiscoverPlan(db, 'u1', opts);

    expect(buildSuggestions(plan, { running: true, paused: false }, able).state).toBe('filling');
    expect(buildSuggestions(plan, { running: false, paused: true }, able).state).toBe(
      'unavailable',
    );
    expect(buildSuggestions(plan, idle, able).state).toBe('ready');
  });

  it('is ready, not unavailable, when a pause has nothing left to hold back', () => {
    seedWith('Fito', ['x', 'y', 'z']);
    const plan = loadDiscoverPlan(db, 'u1', opts);
    expect(buildSuggestions(plan, { running: false, paused: true }, able).state).toBe('ready');
  });

  it('passes on what the server can do with a Get', () => {
    const none = { catalog: false, source: false };
    expect(buildSuggestions(loadDiscoverPlan(db, 'u1', opts), idle, none).capabilities).toEqual(
      none,
    );
  });
});
