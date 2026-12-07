import { beforeEach, describe, expect, it } from 'bun:test';
import type { Database } from 'bun:sqlite';
import { DEFAULT_DISCOVER_PREFERENCES, type DiscoverReleaseType } from '@nicotind/core';
import { discoverTestDb, libraryArtist } from '../../test-helpers/discover-db.js';
import type { SimilarArtist } from '../listenbrainz-client.js';
import type { MbArtistReleaseGroup } from '../musicbrainz-client.js';
import { LOOKUP_MAX_FAILURES, LOOKUP_PAUSE_MS } from './constants.js';
import { DiscoverLookupService, type DiscoverLookups } from './lookup.service.js';
import { setDiscoverPreferences } from './preferences.js';
import { releasesFor } from './releases.js';
import { loadDiscoverPlan, type DiscoverPlan } from './suggestions.js';

let db: Database;
let now: number;
let calls: string[];
let inFlight: number;
let mostInFlight: number;
let neighbours: Record<string, SimilarArtist[]>;
let similar: (mbid: string) => SimilarArtist[] | null;
let releases: (mbid: string, type: DiscoverReleaseType) => MbArtistReleaseGroup[] | null;
let counts: (ids: string[]) => Map<string, number | null>;

const sum = (votes: readonly number[]): number => votes.reduce((a, b) => a + b, 0);

const group = (id: string, over: Partial<MbArtistReleaseGroup> = {}): MbArtistReleaseGroup => ({
  id,
  title: id,
  firstReleaseDate: '1990-08-07',
  tags: [],
  ...over,
});

/** Records the call, and holds it open for a turn so overlapping runs would show. */
async function call<T>(name: string, answer: () => T): Promise<T> {
  calls.push(name);
  inFlight += 1;
  mostInFlight = Math.max(mostInFlight, inFlight);
  await new Promise((resolve) => setTimeout(resolve, 0));
  inFlight -= 1;
  return answer();
}

const lookups: DiscoverLookups = {
  similarArtists: (mbid) => call(`similar ${mbid}`, () => similar(mbid)),
  // Pages of 100, as the search serves them; a later page is named with its offset.
  releaseGroups: (mbid, type, offset) =>
    call(offset ? `${type} ${mbid} @${offset}` : `${type} ${mbid}`, () => {
      const all = releases(mbid, type);
      return (
        all && {
          groups: all.slice(offset, offset + 100),
          nextOffset: offset + 100 < all.length ? offset + 100 : null,
        }
      );
    }),
  listenCounts: (ids) => call(`counts ${ids.join(' ')}`, () => counts(ids)),
};

const planFor = (userId: string): DiscoverPlan =>
  loadDiscoverPlan(db, userId, { now, historyAllowed: true, combine: sum });

function service(over: { budget?: number; plan?: (userId: string) => DiscoverPlan } = {}) {
  return new DiscoverLookupService({ db, lookups, plan: planFor, now: () => now, ...over });
}

/** A library artist, and what the similar-artists source would say about it. */
function seed(name: string, albums: number, similarIds: string[]): void {
  libraryArtist(db, name, { albums });
  neighbours[`mbid-${name}`] = similarIds.map((id, i) => ({
    mbid: id,
    name: id.toUpperCase(),
    score: 100 - i * 10,
  }));
}

const releaseCalls = () => calls.filter((c) => !c.startsWith('counts') && !c.startsWith('similar'));
const asked = () =>
  db
    .query<{ artist: string; type: string; results: number }, []>(
      `SELECT artist_mbid AS artist, release_type AS type, results
         FROM discover_artist_fetches ORDER BY artist_mbid, release_type`,
    )
    .all();

beforeEach(() => {
  db = discoverTestDb();
  now = Date.UTC(2026, 11, 7, 12, 0, 0);
  calls = [];
  inFlight = 0;
  mostInFlight = 0;
  neighbours = {};
  similar = (mbid) => neighbours[mbid] ?? [];
  releases = (mbid, type) => (type === 'album' ? [group(`rg-${mbid}`)] : []);
  counts = (ids) => new Map(ids.map((id) => [id, 100]));
});

describe('DiscoverLookupService — what a run asks for', () => {
  it('asks about the seeds first, strongest first, then the releases in the order the tiles show', async () => {
    seed('Fito', 3, ['b1', 'b2', 'b3']);
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    const svc = service();

    expect(svc.refresh('u1')).toBe('started');
    await svc.idle();

    expect(calls).toEqual([
      'similar mbid-Floyd',
      'similar mbid-Fito',
      'album a1',
      'counts rg-a1',
      'album a2',
      'counts rg-a2',
      'album a3',
      'counts rg-a3',
      'album b1',
      'counts rg-b1',
      'album b2',
      'counts rg-b2',
      'album b3',
      'counts rg-b3',
    ]);
    const plan = planFor('u1');
    expect(plan.rows.map((r) => r.suggestions.length)).toEqual([3, 3]);
    expect(plan.unasked).toEqual([]);
    expect(plan.wanted).toEqual([]);
  });

  it('fills every tile before asking for the other release types', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    setDiscoverPreferences(db, 'u1', {
      ...DEFAULT_DISCOVER_PREFERENCES,
      releaseTypes: ['album', 'ep'],
    });
    const svc = service();
    svc.refresh('u1');
    await svc.idle();
    expect(releaseCalls()).toEqual(['album a1', 'album a2', 'album a3', 'ep a1', 'ep a2', 'ep a3']);
  });

  it('asks about the artist that takes the place of one with nothing to offer', async () => {
    const ids = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'];
    seed('Floyd', 9, ids);
    releases = (mbid) => (mbid === 'a2' ? [] : [group(`rg-${mbid}`)]);
    const svc = service();
    svc.refresh('u1');
    await svc.idle();
    expect(releaseCalls()).toEqual(ids.map((id) => `album ${id}`));
    expect(planFor('u1').rows[0]!.suggestions.map((s) => s.mbid)).toEqual(
      ids.filter((id) => id !== 'a2'),
    );
  });

  it('has nothing to do once everything is stored', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    const svc = service();
    svc.refresh('u1');
    await svc.idle();
    calls = [];

    expect(svc.refresh('u1')).toBe('started');
    await svc.idle();
    expect(calls).toEqual([]);
    expect(svc.status('u1')).toEqual({ running: false, paused: false });
  });

  it('has nothing to do for a person with nothing to learn from', async () => {
    const svc = service();
    svc.refresh('u1');
    await svc.idle();
    expect(calls).toEqual([]);
  });
});

describe('DiscoverLookupService — what a run stores', () => {
  it('stores each release with its year, listens and tags', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    releases = (mbid) => [
      group(`rg-${mbid}`, { title: 'Canción animal', tags: [{ name: 'rock', count: 4 }] }),
      group(`rg2-${mbid}`, { firstReleaseDate: undefined }),
      group(`rg3-${mbid}`, { firstReleaseDate: '' }),
      group(`rg4-${mbid}`, { firstReleaseDate: '1973' }),
    ];
    counts = (ids) => new Map(ids.map((id) => [id, id.startsWith('rg2') ? null : 321]));
    const svc = service();
    svc.refresh('u1');
    await svc.idle();

    expect(releasesFor(db, ['a1']).get('a1')).toEqual([
      {
        releaseGroupMbid: 'rg-a1',
        releaseType: 'album',
        title: 'Canción animal',
        year: 1990,
        listenCount: 321,
        tags: [{ name: 'rock', count: 4 }],
      },
      {
        releaseGroupMbid: 'rg2-a1',
        releaseType: 'album',
        title: 'rg2-a1',
        year: null,
        listenCount: null,
        tags: [],
      },
      {
        releaseGroupMbid: 'rg3-a1',
        releaseType: 'album',
        title: 'rg3-a1',
        year: null,
        listenCount: 321,
        tags: [],
      },
      {
        releaseGroupMbid: 'rg4-a1',
        releaseType: 'album',
        title: 'rg4-a1',
        year: 1973,
        listenCount: 321,
        tags: [],
      },
    ]);
  });

  it('stores nothing for a seed whose lookup failed, and records an empty answer as asked', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    seed('Fito', 3, []);
    seed('Charly', 2, ['c1', 'c2', 'c3']);
    similar = (mbid) => (mbid === 'mbid-Charly' ? null : neighbours[mbid]!);
    const svc = service();
    svc.refresh('u1');
    await svc.idle();

    expect(
      db
        .query<{ mbid: string; results: number }, []>(
          `SELECT mbid, results FROM library_artist_relation_fetches ORDER BY mbid`,
        )
        .all(),
    ).toEqual([
      { mbid: 'mbid-Fito', results: 0 },
      { mbid: 'mbid-Floyd', results: 3 },
    ]);
    expect(calls.filter((c) => c === 'similar mbid-Fito')).toHaveLength(1);
  });

  it('records an artist with no such releases as asked, without asking for listen counts', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3', 'a4']);
    releases = (mbid) => (mbid === 'a2' ? [] : [group(`rg-${mbid}`)]);
    const svc = service();
    svc.refresh('u1');
    await svc.idle();

    expect(calls.filter((c) => c.startsWith('counts'))).toEqual([
      'counts rg-a1',
      'counts rg-a3',
      'counts rg-a4',
    ]);
    expect(asked().find((r) => r.artist === 'a2')).toEqual({
      artist: 'a2',
      type: 'album',
      results: 0,
    });
    expect(calls.filter((c) => c === 'album a2')).toHaveLength(1);
  });

  it('stores no releases when the listen counts did not answer for every one of them', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    releases = (mbid) => [group(`rg-${mbid}`), group(`rg2-${mbid}`)];
    counts = (ids) => new Map(ids.filter((id) => id !== 'rg2-a2').map((id) => [id, 5]));
    const svc = service();
    svc.refresh('u1');
    await svc.idle();

    expect(asked().map((r) => r.artist)).toEqual(['a1', 'a3']);
    expect(releasesFor(db, ['a2']).get('a2')).toBeUndefined();
    expect(planFor('u1').wanted).toEqual([{ mbid: 'a2', name: 'A2', type: 'album' }]);
  });
});

describe('DiscoverLookupService — when a lookup fails', () => {
  it('tries it once more, after everything else', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    let failing = 1;
    releases = (mbid) => (mbid === 'a1' && failing-- > 0 ? null : [group(`rg-${mbid}`)]);
    const svc = service();
    svc.refresh('u1');
    await svc.idle();

    expect(releaseCalls()).toEqual(['album a1', 'album a2', 'album a3', 'album a1']);
    expect(asked().map((r) => r.artist)).toEqual(['a1', 'a2', 'a3']);
  });

  it('tries a failed seed once more, then asks about what it led to', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    seed('Fito', 3, ['b1', 'b2', 'b3']);
    let failing = 1;
    similar = (mbid) => (mbid === 'mbid-Floyd' && failing-- > 0 ? null : neighbours[mbid]!);
    const svc = service();
    svc.refresh('u1');
    await svc.idle();

    expect(calls.filter((c) => !c.startsWith('counts'))).toEqual([
      'similar mbid-Floyd',
      'similar mbid-Fito',
      'album b1',
      'album b2',
      'album b3',
      'similar mbid-Floyd',
      'album a1',
      'album a2',
      'album a3',
    ]);
  });

  it('gives up on a lookup that failed twice, for the rest of the run', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    releases = (mbid) => (mbid === 'a1' ? null : [group(`rg-${mbid}`)]);
    const svc = service();
    svc.refresh('u1');
    await svc.idle();

    expect(calls.filter((c) => c === 'album a1')).toHaveLength(2);
    expect(svc.status('u1')).toEqual({ running: false, paused: false });
  });

  it('treats a lookup that throws as a failed one', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    similar = () => {
      throw new Error('socket hang up');
    };
    const svc = service();
    svc.refresh('u1');
    await svc.idle();

    expect(calls).toEqual(['similar mbid-Floyd', 'similar mbid-Floyd']);
    expect(svc.status('u1')).toEqual({ running: false, paused: false });
  });

  it(`ends the run after ${LOOKUP_MAX_FAILURES} failures in a row, and holds lookups back for a while`, async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
    releases = () => null;
    const svc = service();
    svc.refresh('u1');
    await svc.idle();

    expect(releaseCalls()).toHaveLength(LOOKUP_MAX_FAILURES);
    expect(svc.status('u1')).toEqual({ running: false, paused: true });
    expect(svc.refresh('u1')).toBe('paused');
    expect(svc.refresh('u2')).toBe('paused');
    await svc.idle();
    expect(releaseCalls()).toHaveLength(LOOKUP_MAX_FAILURES);

    now += LOOKUP_PAUSE_MS;
    releases = (mbid) => [group(`rg-${mbid}`)];
    expect(svc.status('u1').paused).toBe(false);
    expect(svc.refresh('u1')).toBe('started');
    await svc.idle();
    expect(asked()).toHaveLength(6);
  });

  it('counts failures across short runs, so an outage is held back even when each run stops early', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
    releases = () => null;
    // Room for the seed and two failed searches, then not enough for a third lookup.
    const svc = service({ budget: 4 });
    svc.refresh('u1');
    await svc.idle();
    expect(svc.status('u1').paused).toBe(false);
    svc.refresh('u1');
    await svc.idle();
    expect(svc.status('u1').paused).toBe(true);
  });

  it('does not hold lookups back for failures a success interrupts', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
    seed('Fito', 3, ['b1', 'b2', 'b3', 'b4', 'b5', 'b6']);
    const failed = new Set<string>();
    releases = (mbid) => {
      // The first four of each row fail once: never five failures in a row.
      if (/[ab][1-4]/.test(mbid) && !failed.has(mbid)) {
        failed.add(mbid);
        return null;
      }
      return [group(`rg-${mbid}`)];
    };
    const svc = service();
    svc.refresh('u1');
    await svc.idle();

    expect(svc.status('u1').paused).toBe(false);
    expect(asked()).toHaveLength(12);
  });

  it('does not start the run of someone who was waiting when lookups were held back', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
    setDiscoverPreferences(db, 'u2', { ...DEFAULT_DISCOVER_PREFERENCES, releaseTypes: ['ep'] });
    releases = () => null;
    const svc = service();
    svc.refresh('u1');
    svc.refresh('u2');
    await svc.idle();

    expect(calls.filter((c) => c.startsWith('ep '))).toEqual([]);
    expect(svc.status('u2')).toEqual({ running: false, paused: true });
  });
});

describe('DiscoverLookupService — being polite', () => {
  it('stops at the request budget, and the next run carries on from there', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    const svc = service({ budget: 3 });
    svc.refresh('u1');
    await svc.idle();
    expect(calls).toEqual(['similar mbid-Floyd', 'album a1', 'counts rg-a1']);

    calls = [];
    svc.refresh('u1');
    await svc.idle();
    // A search and its counts start only when both fit in what is left.
    expect(calls).toEqual(['album a2', 'counts rg-a2']);
  });

  it('reads every page of a prolific artist before storing its releases', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    const many = Array.from({ length: 101 }, (_, i) => group(`rg-${i}`));
    releases = (mbid) => (mbid === 'a1' ? many : [group(`rg-${mbid}`)]);
    counts = (ids) => new Map(ids.map((id) => [id, id === 'rg-100' ? 9999 : 1]));
    const svc = service();
    svc.refresh('u1');
    await svc.idle();
    expect(calls).toContain('album a1 @100');
    const stored = releasesFor(db, ['a1']).get('a1') ?? [];
    expect(stored).toHaveLength(101);
    expect(stored.find((r) => r.releaseGroupMbid === 'rg-100')?.listenCount).toBe(9999);
  });

  it('stores nothing for a lookup the budget cannot finish, and finishes it next run', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    const many = Array.from({ length: 101 }, (_, i) => group(`rg-${i}`));
    releases = (mbid) => (mbid === 'a1' ? many : [group(`rg-${mbid}`)]);
    const svc = service({ budget: 3 });
    svc.refresh('u1');
    await svc.idle();
    expect(calls).toEqual(['similar mbid-Floyd', 'album a1']);
    calls = [];
    // Room for the two pages and their two batches of listen counts.
    const roomier = service();
    roomier.refresh('u1');
    await roomier.idle();
    expect(calls.slice(0, 3)).toEqual([
      'album a1',
      'album a1 @100',
      'counts ' + many.map((g) => g.id).join(' '),
    ]);
  });

  it('starts one run for two requests from the same person', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    const svc = service();

    expect(svc.refresh('u1')).toBe('started');
    expect(svc.refresh('u1')).toBe('running');
    expect(svc.status('u1')).toEqual({ running: true, paused: false });
    expect(svc.status('u2')).toEqual({ running: false, paused: false });
    await svc.idle();

    expect(calls.filter((c) => c === 'similar mbid-Floyd')).toHaveLength(1);
    expect(svc.status('u1').running).toBe(false);
  });

  it('runs one person at a time', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    setDiscoverPreferences(db, 'u2', { ...DEFAULT_DISCOVER_PREFERENCES, releaseTypes: ['ep'] });
    releases = (mbid, type) => [group(`${type}-${mbid}`)];
    const svc = service();

    svc.refresh('u1');
    svc.refresh('u2');
    expect(svc.status('u2').running).toBe(true);
    await svc.idle();

    expect(mostInFlight).toBe(1);
    const firstOfSecond = calls.findIndex((c) => c.startsWith('ep '));
    const lastOfFirst = calls.reduce(
      (last, c, i) => (c.startsWith('counts album-') ? i : last),
      -1,
    );
    expect(firstOfSecond).toBeGreaterThan(lastOfFirst);
    // The second person's run reuses what the first one's stored about the seed.
    expect(calls.filter((c) => c.startsWith('similar'))).toHaveLength(1);
    expect(calls.filter((c) => c.startsWith('ep '))).toHaveLength(3);
  });

  it('keeps working after a run that broke', async () => {
    seed('Floyd', 9, ['a1', 'a2', 'a3']);
    const svc = service({
      plan: (userId) => {
        if (userId === 'u1') throw new Error('database is locked');
        return planFor(userId);
      },
    });
    svc.refresh('u1');
    svc.refresh('u2');
    await svc.idle();

    expect(svc.status('u1').running).toBe(false);
    expect(asked()).toHaveLength(3);
  });
});
