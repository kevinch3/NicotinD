import { describe, expect, it } from 'vitest';
import {
  LANE_MIX,
  SCORE_WEIGHTS,
  assignToSlots,
  buildMosaicTiles,
  buildOfflineTiles,
  dedupeTiles,
  drawFrom,
  jitter,
  ownPlayShare,
  playWeights,
  scoreSong,
  sizingReference,
  songToTile,
  tileSize,
  type MosaicSources,
  type MosaicTile,
} from './mosaic-tiles';
import { VIBE_PRESETS } from './vibe-presets';
import type { ListeningStats, PlaylistSummary, RecentPlay, Song } from '../services/api/api-types';
import type { PreservedTrackMeta } from './preserve-store';

const song = (over: Partial<Song> = {}): Song => ({
  id: 's1',
  title: 'Track',
  artist: 'Artist',
  album: 'Album',
  albumId: 'al1',
  path: '/a.flac',
  bitRate: 320,
  size: 1000,
  created: '2026-01-01',
  ...over,
});

const recent = (i: number, over: Partial<RecentPlay> = {}): RecentPlay => ({
  songId: `r${i}`,
  title: `Recent ${i}`,
  artist: 'A',
  artistId: null,
  album: null,
  albumId: null,
  duration: null,
  coverArt: null,
  playedAt: i,
  ...over,
});

const stats = (over: Partial<ListeningStats> = {}): ListeningStats => ({
  period: 'all',
  from: 0,
  to: 1,
  totals: { plays: 0, distinctSongs: 0, distinctArtists: 0, msPlayed: 0 },
  topSongs: [],
  topArtists: [],
  topAlbums: [],
  topGenres: [],
  genreShare: {
    totalPlays: 0,
    slices: [],
    other: { plays: 0, share: 0, genreCount: 0 },
    untagged: { plays: 0, share: 0 },
  },
  clock: new Array(24).fill(0),
  ...over,
});

/** mulberry32: a seeded rng, so a draw is reproducible in a spec. */
const seeded = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const emptySources = (over: Partial<MosaicSources> = {}): MosaicSources => ({
  keepVibe: [],
  tasteBreakers: [],
  recentPlays: [],
  playlists: [],
  genres: [],
  stats: null,
  ...over,
});

describe('jitter', () => {
  it('is deterministic, so a tile keeps its size across reloads', () => {
    expect(jitter('song:abc')).toBe(jitter('song:abc'));
  });

  it('stays in 0..1 and separates neighbouring keys', () => {
    const a = jitter('song:1');
    const b = jitter('song:2');
    for (const v of [a, b]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(a).not.toBeCloseTo(b, 2);
  });
});

describe('playWeights', () => {
  it('normalizes each list against its own maximum', () => {
    const w = playWeights(
      stats({
        topSongs: [
          { songId: 'a', title: null, artist: null, plays: 10 },
          { songId: 'b', title: null, artist: null, plays: 5 },
        ],
        topArtists: [{ artist: 'Björk', plays: 4 }],
      }),
    );
    expect(w.bySong.get('a')).toBe(1);
    expect(w.bySong.get('b')).toBe(0.5);
    expect(w.byArtist.get('björk')).toBe(1);
  });

  it('returns empty maps for absent stats rather than throwing', () => {
    const w = playWeights(null);
    expect(w.bySong.size).toBe(0);
    expect(w.byGenre.size).toBe(0);
  });

  it('survives an all-zero log without dividing by zero', () => {
    const w = playWeights(
      stats({ topSongs: [{ songId: 'a', title: null, artist: null, plays: 0 }] }),
    );
    expect(w.bySong.size).toBe(0);
  });
});

describe('ownPlayShare', () => {
  // topSongs is capped at ten server-side, so the artist proxy is what gives
  // the other ~70 song tiles any personal signal at all.
  const w = playWeights(
    stats({
      topSongs: [{ songId: 'exact', title: null, artist: null, plays: 8 }],
      topArtists: [{ artist: 'Known', plays: 6 }],
    }),
  );

  it('prefers the exact song count', () => {
    expect(ownPlayShare('exact', 'Known', w)).toBe(1);
  });

  it('falls back to the artist when the song is outside the top ten', () => {
    expect(ownPlayShare('other', 'Known', w)).toBe(1);
  });

  it('matches the artist case-insensitively', () => {
    expect(ownPlayShare('other', 'kNoWn', w)).toBe(1);
  });

  it('is zero when neither is known', () => {
    expect(ownPlayShare('other', 'Stranger', w)).toBe(0);
  });
});

describe('scoreSong', () => {
  const none = playWeights(null);

  it('uses the popularity branch when popularity is known', () => {
    const k = SCORE_WEIGHTS;
    expect(scoreSong('k', 's', 'A', 1, none)).toBeCloseTo(k.songBase + k.songPopularity);
  });

  // The distinction the whole scoring rests on: normalizePopularity maps a real
  // zero-listen recording to 0, so `?? 0` would conflate "nobody listened" with
  // "we never looked" — and a 0.5 default would flatten the mosaic instead.
  it('treats popularity 0 as a real value, not as unknown', () => {
    const known = scoreSong('k', 's', 'A', 0, none);
    const unknown = scoreSong('k', 's', 'A', undefined, none);
    expect(known).toBeCloseTo(SCORE_WEIGHTS.songBase);
    expect(unknown).not.toBeCloseTo(known);
  });

  it('falls back to plays plus jitter when popularity is absent', () => {
    const k = SCORE_WEIGHTS;
    const w = playWeights(
      stats({ topSongs: [{ songId: 's', title: null, artist: null, plays: 3 }] }),
    );
    expect(scoreSong('k', 's', 'A', undefined, w)).toBeCloseTo(
      k.songBase + k.songPlaysWithoutPopularity + k.songJitter * jitter('k'),
    );
  });

  it('never leaves 0..1', () => {
    const w = playWeights(
      stats({ topSongs: [{ songId: 's', title: null, artist: null, plays: 1 }] }),
    );
    for (const pop of [undefined, 0, 0.5, 1]) {
      const v = scoreSong('k', 's', 'A', pop, w);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe('tileSize', () => {
  it('is monotonic in score', () => {
    expect(tileSize(0.9, 620)).toBeGreaterThan(tileSize(0.2, 620));
  });

  it('reproduces the reference 93–242px band at a 620px stage', () => {
    expect(tileSize(0, 620)).toBe(93);
    expect(tileSize(1, 620)).toBe(242);
  });

  it('scales with the stage, so one constant set works phone to desktop', () => {
    expect(tileSize(0.5, 390)).toBeLessThan(tileSize(0.5, 1200));
  });
});

describe('dedupeTiles', () => {
  const tile = (key: string, score: number): MosaicTile => ({
    key,
    kind: 'song',
    title: key,
    subtitle: '',
    score,
    action: { type: 'song', track: { id: key, title: key, artist: 'A' } },
  });

  it('keeps the highest-scoring tile for a key', () => {
    const out = dedupeTiles([tile('song:a', 0.2), tile('song:a', 0.9), tile('song:b', 0.5)]);
    expect(out).toHaveLength(2);
    expect(out.find((t) => t.key === 'song:a')?.score).toBe(0.9);
  });
});

describe('buildMosaicTiles', () => {
  it('emits all eight vibe presets when the caller does not narrow them', () => {
    const tiles = buildMosaicTiles(emptySources());
    expect(tiles.filter((t) => t.kind === 'vibe')).toHaveLength(8);
  });

  it('emits only the vibes the library can play (#1739)', () => {
    const fast = VIBE_PRESETS.find((p) => p.id === 'fast')!;
    const tiles = buildMosaicTiles(emptySources({ vibes: [fast] }));
    expect(tiles.filter((t) => t.kind === 'vibe').map((t) => t.key)).toEqual(['vibe:fast']);
  });

  it('gives every tile a radio-start action — the surface has one verb', () => {
    const tiles = buildMosaicTiles(
      emptySources({
        recentPlays: [recent(1)],
        tasteBreakers: [song({ id: 'tb' })],
        playlists: [
          {
            id: 'p1',
            name: 'Mix',
            description: null,
            songCount: 4,
            coverArt: null,
            kind: 'curated',
            createdAt: 0,
            modifiedAt: 0,
          } as PlaylistSummary,
        ],
        genres: [{ value: 'rock', songCount: 10 }],
      }),
    );
    expect(tiles.length).toBeGreaterThan(0);
    for (const t of tiles) {
      expect(['song', 'playlist', 'filter']).toContain(t.action.type);
    }
  });

  // The three song lanes genuinely overlap; packing the same song twice would
  // show it as separate tiles that do exactly the same thing.
  it('collapses a song appearing in several lanes into one tile', () => {
    const dup = song({ id: 'shared' });
    const tiles = buildMosaicTiles(emptySources({ keepVibe: [dup], tasteBreakers: [dup] }));
    expect(tiles.filter((t) => t.key === 'song:shared')).toHaveLength(1);
  });

  it('carries popularity into the score when the API supplied it', () => {
    const hot = buildMosaicTiles(
      emptySources({ tasteBreakers: [song({ id: 'h', popularity: 1 })] }),
    );
    const cold = buildMosaicTiles(
      emptySources({ tasteBreakers: [song({ id: 'h', popularity: 0 })] }),
    );
    const scoreOf = (t: MosaicTile[]): number => t.find((x) => x.key === 'song:h')!.score;
    expect(scoreOf(hot)).toBeGreaterThan(scoreOf(cold));
  });

  it('scores a genre by song count or personal plays, whichever is stronger', () => {
    const tiles = buildMosaicTiles(
      emptySources({
        genres: [
          { value: 'rock', songCount: 100 },
          { value: 'jazz', songCount: 1 },
        ],
        stats: stats({ topGenres: [{ genre: 'jazz', plays: 50 }] }),
      }),
    );
    const jazz = tiles.find((t) => t.key === 'genre:jazz')!;
    const rock = tiles.find((t) => t.key === 'genre:rock')!;
    // Jazz is tiny by count but heavily played, so it holds its own.
    expect(jazz.score).toBeCloseTo(rock.score);
  });
});

describe('a recent-play tile', () => {
  it('keeps the links and ids the player needs to reach each artist', () => {
    const artists = [
      { id: 'one', name: 'One', role: 'primary' as const },
      { id: 'two', name: 'Two', role: 'primary' as const },
    ];
    const [tile] = buildMosaicTiles(
      emptySources({
        recentPlays: [recent(1, { artist: 'One/Two', artistId: 'owner', albumId: 'alb', artists })],
      }),
    );
    expect(tile!.action).toMatchObject({
      type: 'song',
      track: { artists, artistId: 'owner', albumId: 'alb' },
    });
  });
});

describe('drawFrom', () => {
  const items = ['a', 'b', 'c', 'd', 'e'];

  it('draws n distinct items from the list', () => {
    const out = drawFrom(items, 3, seeded(1));
    expect(out).toHaveLength(3);
    expect(new Set(out).size).toBe(3);
    for (const x of out) expect(items).toContain(x);
  });

  it('returns the whole list, in some order, when asked for more than it holds', () => {
    expect([...drawFrom(items, 9, seeded(2))].sort()).toEqual(items);
  });

  it('is reproducible for one seed and differs across seeds', () => {
    expect(drawFrom(items, 3, seeded(7))).toEqual(drawFrom(items, 3, seeded(7)));
    const draws = new Set([1, 2, 3, 4, 5, 6].map((s) => drawFrom(items, 3, seeded(s)).join()));
    expect(draws.size).toBeGreaterThan(1);
  });

  it('leaves the input untouched', () => {
    const copy = [...items];
    drawFrom(items, 2, seeded(1));
    expect(items).toEqual(copy);
  });

  it('survives an rng that returns exactly 1, and a zero or empty ask', () => {
    expect(drawFrom(items, 2, () => 1)).toHaveLength(2);
    expect(drawFrom(items, 0, seeded(1))).toEqual([]);
    expect(drawFrom([], 3, seeded(1))).toEqual([]);
  });
});

// The recipe. Every lane is a draw from a pool, and the breakers fill the rest,
// so the wall is neither the last session nor the same twice.
describe('buildMosaicTiles — the lane draw', () => {
  const recents = (n: number): RecentPlay[] => Array.from({ length: n }, (_, i) => recent(i));
  const pool = (prefix: string, n: number): Song[] =>
    Array.from({ length: n }, (_, i) => song({ id: `${prefix}${i}` }));
  const songKeys = (tiles: MosaicTile[]): string[] =>
    tiles.filter((t) => t.kind === 'song').map((t) => t.key);

  it('shows half of the recent pool — ten of twenty — drawn at random', () => {
    expect(LANE_MIX.recent.tiles * 2).toBe(LANE_MIX.recent.pool);
    const keys = songKeys(buildMosaicTiles(emptySources({ recentPlays: recents(20) }), seeded(1)));
    expect(keys).toHaveLength(LANE_MIX.recent.tiles);
    for (const k of keys) expect(k).toMatch(/^song:r\d+$/);
  });

  it('draws a different ten on another visit', () => {
    const src = emptySources({ recentPlays: recents(20) });
    const a = songKeys(buildMosaicTiles(src, seeded(1))).sort();
    const b = songKeys(buildMosaicTiles(src, seeded(2))).sort();
    expect(a).not.toEqual(b);
  });

  it('draws keep-the-vibe the same way', () => {
    const keys = songKeys(buildMosaicTiles(emptySources({ keepVibe: pool('k', 20) }), seeded(3)));
    expect(keys).toHaveLength(LANE_MIX.keepVibe.tiles);
    for (const k of keys) expect(k).toMatch(/^song:k\d+$/);
  });

  it('shows a short pool whole, so a light history still surfaces', () => {
    const keys = songKeys(buildMosaicTiles(emptySources({ recentPlays: recents(2) }), seeded(1)));
    expect(keys.sort()).toEqual(['song:r0', 'song:r1']);
  });

  it('fills the rest of the song budget with taste breakers', () => {
    const keys = songKeys(
      buildMosaicTiles(
        emptySources({
          recentPlays: recents(20),
          keepVibe: pool('k', 20),
          tasteBreakers: pool('b', 80),
        }),
        seeded(4),
      ),
    );
    expect(keys).toHaveLength(LANE_MIX.songSlots);
    expect(keys.filter((k) => k.startsWith('song:b'))).toHaveLength(
      LANE_MIX.songSlots - LANE_MIX.recent.tiles - LANE_MIX.keepVibe.tiles,
    );
  });

  it('lets breakers take the whole budget on a fresh install with no history', () => {
    const keys = songKeys(
      buildMosaicTiles(emptySources({ tasteBreakers: pool('b', 80) }), seeded(5)),
    );
    expect(keys).toHaveLength(LANE_MIX.songSlots);
  });

  it('never lets a breaker re-admit a play that lost the draw — the cap means what it says', () => {
    const plays = recents(20);
    const asSongs = plays.map((p) => song({ id: p.songId }));
    const keys = songKeys(
      buildMosaicTiles(
        emptySources({ recentPlays: plays, tasteBreakers: [...asSongs, ...pool('b', 60)] }),
        seeded(6),
      ),
    );
    expect(keys.filter((k) => k.startsWith('song:r'))).toHaveLength(LANE_MIX.recent.tiles);
    expect(keys.filter((k) => k.startsWith('song:b'))).toHaveLength(
      LANE_MIX.songSlots - LANE_MIX.recent.tiles,
    );
  });

  it('skips a breaker the vibe pool already holds, drawn or not', () => {
    const vibe = pool('k', 20);
    const keys = songKeys(
      buildMosaicTiles(
        emptySources({ keepVibe: vibe, tasteBreakers: [...vibe, ...pool('b', 60)] }),
        seeded(7),
      ),
    );
    expect(keys.filter((k) => k.startsWith('song:k'))).toHaveLength(LANE_MIX.keepVibe.tiles);
  });
});

const assignSongsToSlots = (
  slots: Array<{ id: number; size: number }>,
  songs: Song[],
  w: ReturnType<typeof playWeights>,
) =>
  assignToSlots(
    slots,
    songs.map((s) => songToTile(s, w)),
  );

describe('assignToSlots', () => {
  const w = playWeights(null);
  const slots = [
    { id: 0, size: 100 },
    { id: 1, size: 200 },
    { id: 2, size: 150 },
  ];

  it('maps the highest score into the biggest slot, so size still means hotter', () => {
    const out = assignSongsToSlots(
      slots,
      [
        song({ id: 'cold', popularity: 0 }),
        song({ id: 'hot', popularity: 1 }),
        song({ id: 'mid', popularity: 0.5 }),
      ],
      w,
    );
    expect(out.get(1)!.key).toBe('song:hot');
    expect(out.get(2)!.key).toBe('song:mid');
    expect(out.get(0)!.key).toBe('song:cold');
  });

  it('dedupes a song the random batch returned twice', () => {
    const out = assignSongsToSlots(slots, [song({ id: 'a' }), song({ id: 'a' })], w);
    expect(out.size).toBe(1);
  });

  it('leaves surplus slots unassigned when the batch runs short', () => {
    const out = assignSongsToSlots(slots, [song({ id: 'only', popularity: 1 })], w);
    expect(out.size).toBe(1);
    // The one song still lands in the biggest slot, not an arbitrary one.
    expect(out.get(1)!.key).toBe('song:only');
  });

  it('returns an empty map for an empty batch', () => {
    expect(assignSongsToSlots(slots, [], w).size).toBe(0);
  });
});

describe('buildOfflineTiles', () => {
  const meta = (over: Partial<PreservedTrackMeta> = {}): PreservedTrackMeta => ({
    id: 'p1',
    title: 'Downloaded',
    artist: 'Artist',
    album: 'Album',
    size: 1000,
    format: 'flac',
    preservedAt: 1,
    lastAccessedAt: 1,
    source: 'user',
    ...over,
  });

  it('turns every downloaded track into a tile, plus one way to the list', () => {
    const tiles = buildOfflineTiles([meta({ id: 'a' }), meta({ id: 'b' })], '/library');
    expect(tiles.filter((t) => t.kind === 'song')).toHaveLength(2);
    const downloads = tiles.find((t) => t.kind === 'downloads')!;
    expect(downloads.action).toEqual({ type: 'route', path: '/library' });
    expect(downloads.subtitle).toBe('2 on this device');
  });

  /**
   * The rule the online surface rests on is "every tile starts a radio", and
   * offline it *cannot* hold: every radio provider fetches its next tracks
   * from the server. A song tile that offered radio here would fail on tap.
   */
  it('never offers radio — offline there is nothing to fetch a next track from', () => {
    const tiles = buildOfflineTiles([meta({ id: 'a' }), meta({ id: 'b' })], '/library');
    for (const t of tiles) {
      expect(['offline', 'route']).toContain(t.action.type);
    }
  });

  it('sizes the most recently downloaded track above the oldest', () => {
    const tiles = buildOfflineTiles(
      [meta({ id: 'old', preservedAt: 1 }), meta({ id: 'new', preservedAt: 999 })],
      '/library',
    );
    const score = (id: string): number => tiles.find((t) => t.key === `song:${id}`)!.score;
    expect(score('new')).toBeGreaterThan(score('old'));
  });

  // A cover id would build an /api/cover URL that cannot resolve offline; the
  // face falls back to its placeholder gradient when there is none.
  it('carries no cover art, since fetching one offline cannot succeed', () => {
    const tiles = buildOfflineTiles([meta({ id: 'a', coverArt: 'cover-1' })], '/library');
    expect(tiles.find((t) => t.kind === 'song')!.coverArt).toBeUndefined();
  });

  // #2072: one tile per saved track froze the iOS PWA for tens of seconds on
  // going offline — packMosaic is ~quadratic in the tile count.
  it('draws at most the online song budget, the newest saves, and still counts them all', () => {
    const many = Array.from({ length: 600 }, (_, i) => meta({ id: `t${i}`, preservedAt: i }));
    const tiles = buildOfflineTiles(many, '/library');
    const songs = tiles.filter((t) => t.kind === 'song');
    expect(songs).toHaveLength(LANE_MIX.songSlots);
    expect(songs.map((t) => t.key)).toContain('song:t599');
    expect(songs.map((t) => t.key)).not.toContain('song:t0');
    expect(tiles.find((t) => t.kind === 'downloads')!.subtitle).toBe('600 on this device');
  });

  it('renders nothing at all when the device holds no downloads', () => {
    // Not even the Downloads tile: a list of nothing is not worth a trip.
    expect(buildOfflineTiles([], '/library')).toEqual([]);
  });

  it('survives a single downloaded track, where recency has no spread', () => {
    const tiles = buildOfflineTiles([meta({ id: 'solo' })], '/library');
    const song = tiles.find((t) => t.kind === 'song')!;
    expect(Number.isFinite(song.score)).toBe(true);
    expect(song.score).toBeGreaterThan(0);
  });
});

describe('sizingReference (#1642)', () => {
  it('grows tiles on a phone and shrinks them on a big screen, relative to linear', () => {
    expect(sizingReference(390) / 390).toBeCloseTo(1.28, 2);
    expect(sizingReference(800) / 800).toBeCloseTo(0.89, 2);
    expect(sizingReference(1300) / 1300).toBeCloseTo(0.7, 2);
  });

  it('still gives a bigger screen bigger tiles, just not proportionally', () => {
    expect(sizingReference(1300)).toBeGreaterThan(sizingReference(800));
    expect(sizingReference(800)).toBeGreaterThan(sizingReference(390));
  });
});

describe('buildMosaicTiles — the lane a song tile was drawn from', () => {
  it('stamps each song tile with its lane, and no other tile', () => {
    const tiles = buildMosaicTiles(
      emptySources({
        recentPlays: [recent(1)],
        keepVibe: [song({ id: 'k1' })],
        tasteBreakers: [song({ id: 'b1' })],
        vibes: [VIBE_PRESETS[0]],
      }),
      seeded(1),
    );
    const lane = (key: string) => tiles.find((t) => t.key === key)?.lane;
    expect(lane('song:r1')).toBe('recent');
    expect(lane('song:k1')).toBe('keepVibe');
    expect(lane('song:b1')).toBe('tasteBreaker');
    for (const t of tiles.filter((t) => t.kind !== 'song')) expect(t.lane).toBeUndefined();
  });

  it('a discovery-cell song carries no lane', () => {
    const slots = [{ id: 1, size: 100 }];
    const [tile] = [...assignSongsToSlots(slots, [song({ id: 'd1' })], playWeights(null)).values()];
    expect(tile.lane).toBeUndefined();
  });
});

describe('buildMosaicTiles with chosen kinds', () => {
  const albums = Array.from({ length: 60 }, (_, i) => ({
    id: `al${i}`,
    name: `Album ${i}`,
    artist: 'A',
    coverArt: `al${i}`,
  }));
  const artists = Array.from({ length: 60 }, (_, i) => ({
    id: `ar${i}`,
    name: `Artist ${i}`,
    albumCount: i,
  }));
  const sources = (over: Partial<MosaicSources>): MosaicSources => ({
    keepVibe: [],
    tasteBreakers: Array.from({ length: 60 }, (_, i) => song({ id: `b${i}` })),
    recentPlays: [],
    playlists: [],
    genres: [{ value: 'Rock', songCount: 3 }],
    stats: null,
    albums,
    artists,
    ...over,
  });
  const count = (tiles: MosaicTile[], kind: string) => tiles.filter((t) => t.kind === kind).length;

  it('leaves albums and artists off until chosen', () => {
    const tiles = buildMosaicTiles(sources({}));
    expect(count(tiles, 'album')).toBe(0);
    expect(count(tiles, 'artist')).toBe(0);
    expect(count(tiles, 'song')).toBe(LANE_MIX.songSlots);
  });

  it('fills the field with albums alone', () => {
    const tiles = buildMosaicTiles(sources({ kinds: ['album'] }));
    expect(tiles).toHaveLength(LANE_MIX.songSlots);
    expect(tiles.every((t) => t.kind === 'album')).toBe(true);
    expect(tiles[0].action).toEqual({ type: 'album', albumId: 'al0', name: 'Album 0' });
  });

  it('shares the slots between the drawn kinds and keeps the finite ones', () => {
    const tiles = buildMosaicTiles(sources({ kinds: ['song', 'album', 'artist', 'genre'] }));
    const share = LANE_MIX.songSlots / 3;
    expect(count(tiles, 'song')).toBe(share);
    expect(count(tiles, 'album')).toBe(share);
    expect(count(tiles, 'artist')).toBe(share);
    expect(count(tiles, 'genre')).toBe(1);
    expect(count(tiles, 'vibe')).toBe(0);
  });

  it('names an artist tile after its albums', () => {
    const [first] = buildMosaicTiles(
      sources({ kinds: ['artist'], artists: [{ id: 'x', name: 'X', albumCount: 1 }] }),
    );
    expect(first).toMatchObject({ key: 'artist:x', title: 'X', subtitle: '1 album' });
  });
});
