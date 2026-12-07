/**
 * Whose taste Discover learns from (docs/discover.md): up to `SEED_LIMIT`
 * library artists with a MusicBrainz id, each weighed against the person's
 * strongest. An artist without an id is skipped: there is nothing to look up.
 */
import type { Database } from 'bun:sqlite';
import type { DiscoverResolvedSource, DiscoverSeedSource } from '@nicotind/core';
import { artistMbidIndex } from '../artist-relations.js';
import { topPlayedArtists } from '../listening-stats.js';
import { starredItems } from '../user-stars.js';

export const SEED_LIMIT = 20;
/** `auto` moves on to the next source below this many seeds. */
export const AUTO_MIN_SEEDS = 5;
/** History reads this far back first, and all of it only when that is thin. */
const HISTORY_WINDOW_MS = 365 * 24 * 3_600_000;

export interface DiscoverSeed {
  /** The library artist. */
  id: string;
  name: string;
  mbid: string;
  /** 0–1, against this person's strongest seed. */
  weight: number;
}

export interface DiscoverSeeds {
  /** What the seeds came from; null when `auto` found nothing to learn from. */
  source: DiscoverResolvedSource | null;
  seeds: DiscoverSeed[];
}

export interface SeedOptions {
  /** False when listening history is not collected for this person. */
  historyAllowed: boolean;
  now: number;
}

/** One artist's standing in a source. `full` is an explicit star: weight 1. */
interface Standing {
  artistId: string;
  amount: number;
  full?: boolean;
}

interface Library {
  mbidOf: Map<string, string>;
  artistOf: Map<string, string>;
  nameOf: Map<string, string>;
}

function library(db: Database): Library {
  const nameOf = new Map<string, string>();
  for (const a of db
    .query<{ id: string; name: string }, []>(`SELECT id, name FROM library_artists`)
    .all()) {
    nameOf.set(a.id, a.name);
  }
  return { ...artistMbidIndex(db), nameOf };
}

function toSeeds(lib: Library, standings: readonly Standing[]): DiscoverSeed[] {
  // Two spellings of one artist share an id: one seed, under the larger spelling.
  const byMbid = new Map<string, { amount: number; full: boolean }>();
  for (const s of standings) {
    const mbid = lib.mbidOf.get(s.artistId);
    if (!mbid) continue;
    const seen = byMbid.get(mbid) ?? { amount: 0, full: false };
    byMbid.set(mbid, { amount: seen.amount + s.amount, full: seen.full || s.full === true });
  }
  const top = Math.max(0, ...[...byMbid.values()].map((v) => v.amount));
  return [...byMbid.entries()]
    .flatMap(([mbid, v]) => {
      const id = lib.artistOf.get(mbid);
      const weight = v.full ? 1 : top > 0 ? v.amount / top : 0;
      if (!id || weight <= 0) return [];
      return [{ seed: { id, name: lib.nameOf.get(id) ?? '', mbid, weight }, ...v }];
    })
    .sort(
      (a, b) =>
        b.seed.weight - a.seed.weight ||
        Number(b.full) - Number(a.full) ||
        b.amount - a.amount ||
        a.seed.name.localeCompare(b.seed.name),
    )
    .slice(0, SEED_LIMIT)
    .map((s) => s.seed);
}

function historySeeds(
  db: Database,
  lib: Library,
  userId: string,
  opts: SeedOptions,
): DiscoverSeed[] {
  if (!opts.historyAllowed) return [];
  const since = (from: number): DiscoverSeed[] =>
    toSeeds(
      lib,
      topPlayedArtists(db, userId, { from, to: opts.now }).map((a) => ({
        artistId: a.artistId,
        amount: a.plays,
      })),
    );
  const recent = since(opts.now - HISTORY_WINDOW_MS);
  return recent.length >= AUTO_MIN_SEEDS ? recent : since(0);
}

function likedSeeds(db: Database, lib: Library, userId: string): DiscoverSeed[] {
  const liked = db
    .query<{ artist_id: string; n: number }, [string]>(
      `SELECT artist_id, COUNT(*) AS n FROM (
         SELECT DISTINCT s.id AS song_id, COALESCE(ca.id, s.artist_id) AS artist_id
           FROM playlists p
           JOIN playlist_songs ps ON ps.playlist_id = p.id
           JOIN library_songs s ON s.id = ps.song_id
      LEFT JOIN library_song_artists sa ON sa.song_id = s.id
      LEFT JOIN library_artists ca ON ca.id = sa.artist_id
          WHERE p.user_id = ? AND p.kind = 'liked'
       ) GROUP BY artist_id`,
    )
    .all(userId)
    .map((r): Standing => ({ artistId: r.artist_id, amount: r.n }));
  const starred = [...starredItems(db, userId, 'artist').keys()].map((artistId): Standing => ({
    artistId,
    amount: 0,
    full: true,
  }));
  return toSeeds(lib, [...liked, ...starred]);
}

function librarySeeds(db: Database, lib: Library): DiscoverSeed[] {
  return toSeeds(
    lib,
    db
      .query<{ id: string; album_count: number }, []>(
        `SELECT id, album_count FROM library_artists
          WHERE hidden = 0 AND split_compound = 0 AND fragment_of IS NULL`,
      )
      .all()
      .map((a) => ({ artistId: a.id, amount: a.album_count })),
  );
}

const AUTO_ORDER: readonly DiscoverResolvedSource[] = ['history', 'liked', 'library'];

/**
 * The person's seeds from `source`. `auto` takes the first of history, likes
 * and the shared library that yields `AUTO_MIN_SEEDS`, and the richest of them
 * when none does. An explicit source is honoured however thin it is.
 */
export function discoverSeeds(
  db: Database,
  userId: string,
  source: DiscoverSeedSource,
  opts: SeedOptions,
): DiscoverSeeds {
  const lib = library(db);
  const from = (s: DiscoverResolvedSource): DiscoverSeed[] =>
    s === 'history'
      ? historySeeds(db, lib, userId, opts)
      : s === 'liked'
        ? likedSeeds(db, lib, userId)
        : librarySeeds(db, lib);
  if (source !== 'auto') return { source, seeds: from(source) };

  let richest: DiscoverSeeds = { source: null, seeds: [] };
  for (const candidate of AUTO_ORDER) {
    const seeds = from(candidate);
    if (seeds.length >= AUTO_MIN_SEEDS) return { source: candidate, seeds };
    if (seeds.length > richest.seeds.length) richest = { source: candidate, seeds };
  }
  return richest;
}
