import { describe, expect, it } from 'bun:test';
import {
  DEFAULT_DISCOVER_PREFERENCES,
  type DiscoverPreferences,
  type DiscoverReleaseType,
} from '@nicotind/core';
import { ACROSS_TILES, MAX_RELEASES, MAX_SEED_ROWS, MIN_ROW, SEED_TILES } from './constants.js';
import type { StoredRelease } from './releases.js';
import { planRows, type PlanInput, type RelationEdge } from './rows.js';
import type { DiscoverSeed } from './seeds.js';

const seed = (name: string, weight: number): DiscoverSeed => ({
  id: `art-${name}`,
  name,
  mbid: `seed-${name}`,
  weight,
});

const edge = (from: string, to: string, score: number): RelationEdge => ({
  sourceMbid: `seed-${from}`,
  targetMbid: to,
  targetName: to.toUpperCase(),
  score,
});

const release = (id: string, over: Partial<StoredRelease> = {}): StoredRelease => ({
  releaseGroupMbid: id,
  releaseType: 'album',
  title: id,
  year: 2000,
  listenCount: 100,
  tags: [],
  ...over,
});

const sum = (votes: readonly number[]): number => votes.reduce((a, b) => a + b, 0);

/**
 * A plan where, unless a test says otherwise, every candidate has been asked
 * about albums and has one. `releases` and `fetched` override per candidate.
 */
function plan(
  seeds: DiscoverSeed[],
  edges: RelationEdge[],
  over: {
    releases?: Record<string, StoredRelease[]>;
    fetched?: Record<string, DiscoverReleaseType[]>;
    preferences?: Partial<DiscoverPreferences>;
    owned?: PlanInput['owned'];
    dismissed?: string[];
    combine?: PlanInput['combine'];
  } = {},
) {
  const releases = new Map<string, StoredRelease[]>();
  const fetched = new Map<string, Set<DiscoverReleaseType>>();
  for (const e of edges) {
    releases.set(e.targetMbid, over.releases?.[e.targetMbid] ?? [release(`rg-${e.targetMbid}`)]);
    fetched.set(e.targetMbid, new Set(over.fetched?.[e.targetMbid] ?? ['album']));
  }
  return planRows({
    seeds,
    edges,
    releases,
    fetched,
    owned: over.owned ?? (() => false),
    dismissed: new Set(over.dismissed ?? []),
    preferences: { ...DEFAULT_DISCOVER_PREFERENCES, ...over.preferences },
    combine: over.combine ?? sum,
  });
}

const shown = (row: { suggestions: Array<{ mbid: string }> } | undefined) =>
  row?.suggestions.map((s) => s.mbid);

const A = seed('A', 1);
const B = seed('B', 0.5);
const C = seed('C', 0.25);

/** Three candidates two seeds agree on, and three more for each of A and B. */
const agreeing = [
  edge('A', 'x', 0.9),
  edge('B', 'x', 0.8),
  edge('A', 'y', 0.5),
  edge('C', 'y', 0.4),
  edge('B', 'z', 0.6),
  edge('C', 'z', 1),
  edge('A', 'p', 1),
  edge('A', 'q', 0.8),
  edge('A', 'r', 0.6),
  edge('B', 's', 1),
  edge('B', 't', 0.7),
  edge('B', 'u', 0.3),
];

describe('planRows — the across row', () => {
  it('holds what two or more seeds agree on, ordered by the combined votes', () => {
    const { rows } = plan([A, B, C], agreeing);
    expect(rows[0]!.kind).toBe('across');
    expect(shown(rows[0])).toEqual(['x', 'y', 'z']);
  });

  it('orders by whatever the injected combination says', () => {
    const { rows } = plan([A, B, C], agreeing, { combine: (v) => Math.min(...v) });
    expect(shown(rows[0])).toEqual(['x', 'z', 'y']);
  });

  it('hands each seed’s vote as its weight times the relation', () => {
    const seen: number[][] = [];
    plan([A, B, C], agreeing, {
      combine: (v) => {
        seen.push([...v].sort());
        return sum(v);
      },
    });
    expect(seen).toContainEqual([0.4, 0.9]);
    expect(seen).toContainEqual([0.1, 0.5]);
    expect(seen).toContainEqual([0.25, 0.3]);
    expect(seen.every((v) => v.length >= 2)).toBe(true);
  });

  it('says which library artists led to each suggestion, strongest vote first', () => {
    const { rows } = plan([A, B, C], agreeing);
    expect(rows[0]!.suggestions[0]).toMatchObject({
      mbid: 'x',
      name: 'X',
      because: [
        { id: 'art-A', name: 'A' },
        { id: 'art-B', name: 'B' },
      ],
    });
  });

  it(`shows at most ${ACROSS_TILES}`, () => {
    const many = Array.from({ length: ACROSS_TILES + 4 }, (_, i) => [
      edge('A', `c${i}`, 1 - i * 0.01),
      edge('B', `c${i}`, 1),
    ]).flat();
    const { rows } = plan([A, B], many);
    expect(rows[0]!.suggestions).toHaveLength(ACROSS_TILES);
    expect(shown(rows[0])![0]).toBe('c0');
  });

  it(`is dropped under ${MIN_ROW} tiles, and what it held goes to the seed rows`, () => {
    const edges = [
      edge('A', 'x', 0.9),
      edge('B', 'x', 0.8),
      edge('A', 'p', 1),
      edge('A', 'q', 0.8),
    ];
    const { rows } = plan([A, B], edges);
    expect(rows.map((r) => r.kind)).toEqual(['seed']);
    expect(shown(rows[0])).toEqual(['p', 'x', 'q']);
  });
});

describe('planRows — seed rows', () => {
  it('follow the seeds’ weight, each ordered by that seed’s own relation score', () => {
    const { rows } = plan([A, B, C], agreeing);
    expect(rows.slice(1).map((r) => [r.kind, r.seed, shown(r)])).toEqual([
      ['seed', { id: 'art-A', name: 'A' }, ['p', 'q', 'r']],
      ['seed', { id: 'art-B', name: 'B' }, ['s', 't', 'u']],
    ]);
  });

  it('show a candidate once, in the first row that takes it', () => {
    const { rows } = plan([A, B, C], agreeing);
    const all = rows.flatMap((r) => shown(r)!);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(9);
  });

  it(`show at most ${SEED_TILES}`, () => {
    const many = Array.from({ length: SEED_TILES + 3 }, (_, i) => edge('A', `c${i}`, 1 - i * 0.05));
    const { rows } = plan([A], many);
    expect(shown(rows[0])).toEqual(Array.from({ length: SEED_TILES }, (_, i) => `c${i}`));
  });

  it(`drop a row under ${MIN_ROW} tiles and leave its candidates for a later seed`, () => {
    const edges = [
      edge('A', 'p', 1),
      edge('A', 'q', 0.5),
      edge('B', 'q', 0.2),
      edge('B', 's', 1),
      edge('B', 't', 0.9),
    ];
    const { rows } = plan([A, B], edges);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.seed).toEqual({ id: 'art-B', name: 'B' });
    expect(shown(rows[0])).toEqual(['s', 't', 'q']);
  });

  it(`stop at ${MAX_SEED_ROWS} rows`, () => {
    const seeds = Array.from({ length: MAX_SEED_ROWS + 3 }, (_, i) => seed(`S${i}`, 1 - i * 0.05));
    const edges = seeds.flatMap((s) =>
      Array.from({ length: MIN_ROW }, (_, i) => edge(s.name, `${s.name}-c${i}`, 1 - i * 0.1)),
    );
    const { rows } = plan(seeds, edges);
    expect(rows).toHaveLength(MAX_SEED_ROWS);
    expect(rows.at(-1)!.seed!.name).toBe(`S${MAX_SEED_ROWS - 1}`);
  });

  it('have no row for a seed nothing is known about', () => {
    const { rows, wanted } = plan(
      [A, B],
      [edge('B', 's', 1), edge('B', 't', 0.9), edge('B', 'u', 0.8)],
    );
    expect(rows.map((r) => r.seed!.name)).toEqual(['B']);
    expect(wanted).toEqual([]);
  });

  it('are empty with no seeds', () => {
    expect(plan([], [])).toEqual({ rows: [], wanted: [] });
  });
});

describe('planRows — who is left out', () => {
  const row = [edge('A', 'p', 1), edge('A', 'q', 0.9), edge('A', 'r', 0.8), edge('A', 's', 0.7)];

  it('never suggests an artist the library holds, by id or by name', () => {
    const edges = [...row, edge('A', 't', 0.6)];
    const { rows } = plan([A], edges, { owned: (mbid, name) => mbid === 'p' || name === 'Q' });
    expect(shown(rows[0])).toEqual(['r', 's', 't']);
  });

  it('never suggests an artist the person hid', () => {
    const edges = [...row, edge('A', 'T', 0.6)];
    const { rows } = plan([A], edges, { dismissed: ['p', 't'] });
    expect(shown(rows[0])).toEqual(['q', 'r', 's']);
  });

  it('never suggests one seed to another', () => {
    const edges = [...row, edge('A', 'seed-B', 1), edge('B', 'seed-A', 1)];
    const { rows } = plan([A, B], edges);
    expect(rows.flatMap((r) => shown(r)!)).toEqual(['p', 'q', 'r', 's']);
  });

  it('removes an artist tagged inside an avoided genre, and keeps one nobody tagged', () => {
    const { rows } = plan([A], row, {
      preferences: { genresAvoided: ['Metal'] },
      releases: {
        p: [release('rg-p', { tags: [{ name: 'death metal', count: 4 }] })],
        q: [release('rg-q', { tags: [{ name: 'rock', count: 4 }] })],
        r: [release('rg-r')],
      },
    });
    expect(shown(rows[0])).toEqual(['q', 'r', 's']);
  });

  it('moves an artist tagged inside a favoured genre up its row', () => {
    const { rows } = plan([A], row, {
      preferences: { genresFavoured: ['Dub'] },
      releases: { r: [release('rg-r', { tags: [{ name: 'dub', count: 2 }] })] },
    });
    // r: 0.8 × the boost outranks p at 1.
    expect(shown(rows[0])).toEqual(['r', 'p', 'q', 's']);
    expect(rows[0]!.suggestions[0]!.genres).toEqual(['dub']);
  });
});

describe('planRows — releases', () => {
  const row = [edge('A', 'p', 1), edge('A', 'q', 0.9), edge('A', 'r', 0.8), edge('A', 's', 0.7)];

  it('puts the most listened release first, and one without a count last', () => {
    const { rows } = plan([A], row, {
      releases: {
        p: [
          release('quiet', { listenCount: 10 }),
          release('unknown', { listenCount: null }),
          release('loud', { listenCount: 900 }),
        ],
      },
    });
    expect(rows[0]!.suggestions[0]!.releases.map((r) => r.releaseGroupMbid)).toEqual([
      'loud',
      'quiet',
      'unknown',
    ]);
  });

  it('leads with the first selected type that has a release, then by listens', () => {
    const { rows } = plan([A], row, {
      preferences: { releaseTypes: ['album', 'single'] },
      fetched: { p: ['album', 'single'] },
      releases: {
        p: [
          release('hit-single', { releaseType: 'single', listenCount: 9000 }),
          release('small-album', { listenCount: 50 }),
          release('big-album', { listenCount: 700 }),
        ],
      },
    });
    expect(rows[0]!.suggestions[0]!.releases.map((r) => r.releaseGroupMbid)).toEqual([
      'big-album',
      'hit-single',
      'small-album',
    ]);
  });

  it(`keeps at most ${MAX_RELEASES} per artist`, () => {
    const { rows } = plan([A], row, {
      releases: {
        p: Array.from({ length: MAX_RELEASES + 3 }, (_, i) =>
          release(`rg-${i}`, { listenCount: 100 - i }),
        ),
      },
    });
    expect(rows[0]!.suggestions[0]!.releases).toHaveLength(MAX_RELEASES);
  });

  it('offers only the selected types', () => {
    const { rows } = plan([A], row, {
      fetched: { p: ['album', 'ep'] },
      releases: { p: [release('an-ep', { releaseType: 'ep' }), release('an-album')] },
    });
    expect(rows[0]!.suggestions[0]!.releases.map((r) => r.releaseGroupMbid)).toEqual(['an-album']);
  });

  it('offers only the chosen era, and leaves out a release with no year once an era is set', () => {
    const { rows } = plan([A], row, {
      preferences: { yearFrom: 1980, yearTo: 1989 },
      releases: {
        p: [
          release('too-old', { year: 1979 }),
          release('first', { year: 1980 }),
          release('last', { year: 1989, listenCount: 5 }),
          release('too-new', { year: 1990 }),
          release('undated', { year: null }),
        ],
        q: [release('rg-q', { year: 1985 })],
        r: [release('rg-r', { year: 1985 })],
        s: [release('rg-s', { year: 1985 })],
      },
    });
    expect(rows[0]!.suggestions[0]!.releases.map((r) => r.releaseGroupMbid)).toEqual([
      'first',
      'last',
    ]);
  });

  it('accepts an open-ended era', () => {
    const { rows } = plan([A], row, {
      preferences: { yearFrom: 1995 },
      releases: { p: [release('rg-p', { year: 1990 })] },
    });
    expect(shown(rows[0])).toEqual(['q', 'r', 's']);
  });

  it('skips an artist with nothing to offer once every selected type was asked', () => {
    const { rows, wanted } = plan([A], row, { releases: { p: [] } });
    expect(shown(rows[0])).toEqual(['q', 'r', 's']);
    expect(wanted).toEqual([]);
  });
});

describe('planRows — what is still wanted', () => {
  const row = [edge('A', 'p', 1), edge('A', 'q', 0.9), edge('A', 'r', 0.8), edge('A', 's', 0.7)];

  it('holds a slot for an artist not asked about yet, and wants its first selected type', () => {
    const { rows, wanted } = plan([A], row, {
      releases: { q: [], s: [] },
      fetched: { q: [], s: [] },
    });
    expect(shown(rows[0])).toEqual(['p', 'r']);
    expect(rows[0]!.pending).toBe(2);
    expect(wanted).toEqual([
      { mbid: 'q', name: 'Q', type: 'album' },
      { mbid: 's', name: 'S', type: 'album' },
    ]);
  });

  it('keeps a row that is all placeholders', () => {
    const none = { p: [], q: [], r: [], s: [] };
    const { rows, wanted } = plan([A], row, { releases: none, fetched: none });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.suggestions).toEqual([]);
    expect(rows[0]!.pending).toBe(4);
    expect(wanted.map((w) => w.mbid)).toEqual(['p', 'q', 'r', 's']);
  });

  it('wants lookups in the order the tiles are shown, across row first', () => {
    const none = Object.fromEntries('xyzpqrstu'.split('').map((id) => [id, []]));
    const { wanted } = plan([A, B, C], agreeing, { releases: none, fetched: none });
    expect(wanted.map((w) => w.mbid)).toEqual(['x', 'y', 'z', 'p', 'q', 'r', 's', 't', 'u']);
  });

  it('does not want an artist beyond the tiles a row shows', () => {
    const many = Array.from({ length: SEED_TILES + 3 }, (_, i) => edge('A', `c${i}`, 1 - i * 0.05));
    const none = Object.fromEntries(many.map((e) => [e.targetMbid, []]));
    const { wanted } = plan([A], many, { releases: none, fetched: none });
    expect(wanted).toHaveLength(SEED_TILES);
  });

  it('wants the next selected type when the first gave nothing to offer', () => {
    const { rows, wanted } = plan([A], row, {
      preferences: { releaseTypes: ['album', 'ep', 'single'] },
      releases: { p: [] },
      fetched: {
        p: ['album'],
        q: ['album', 'ep', 'single'],
        r: ['album', 'ep', 'single'],
        s: ['album', 'ep', 'single'],
      },
    });
    expect(rows[0]!.pending).toBe(1);
    expect(wanted).toEqual([{ mbid: 'p', name: 'P', type: 'ep' }]);
  });

  it('fills every tile before completing the other types of an artist already shown', () => {
    const { wanted } = plan([A], row, {
      preferences: { releaseTypes: ['album', 'ep'] },
      releases: { s: [] },
      fetched: { p: ['album'], q: ['album', 'ep'], r: ['album'], s: [] },
    });
    expect(wanted).toEqual([
      { mbid: 's', name: 'S', type: 'album' },
      { mbid: 'p', name: 'P', type: 'ep' },
      { mbid: 'r', name: 'R', type: 'ep' },
    ]);
  });

  it('wants nothing for an artist that is left out', () => {
    const { wanted } = plan([A], row, {
      releases: { p: [], q: [] },
      fetched: { p: [], q: [] },
      dismissed: ['p'],
      owned: (mbid) => mbid === 'q',
    });
    expect(wanted).toEqual([]);
  });
});
