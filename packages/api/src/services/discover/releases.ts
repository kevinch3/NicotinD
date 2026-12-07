/**
 * What Discover knows about artists the library does not hold: their studio
 * releases, and a ledger of which (artist, release type) was asked and when
 * (docs/discover.md). Shared by every user; nothing here is personal.
 */
import type { Database } from 'bun:sqlite';
import { DISCOVER_RELEASE_TYPES, type DiscoverReleaseType } from '@nicotind/core';
import type { MbGenre } from '../genre-resolve.js';
import { SQL_PARAM_CHUNK, chunked, placeholders } from '../sql-chunk.js';

export interface StoredRelease {
  /** The MusicBrainz release-group id. */
  releaseGroupMbid: string;
  releaseType: DiscoverReleaseType;
  title: string;
  year: number | null;
  /** Total ListenBrainz listens; null when the source has none. */
  listenCount: number | null;
  tags: MbGenre[];
}

/**
 * Replace what is stored for one artist and release type, and record that it
 * was asked. An empty list is an answer too: without the ledger row an artist
 * with no EPs would be asked about them on every visit.
 */
export function storeArtistReleases(
  db: Database,
  artistMbid: string,
  type: DiscoverReleaseType,
  releases: ReadonlyArray<Omit<StoredRelease, 'releaseType'>>,
  now = Date.now(),
): void {
  db.transaction(() => {
    db.run(`DELETE FROM discover_artist_albums WHERE artist_mbid = ? AND release_type = ?`, [
      artistMbid,
      type,
    ]);
    const insert = db.prepare(
      `INSERT OR REPLACE INTO discover_artist_albums
         (artist_mbid, release_group_mbid, release_type, title, year, listen_count, tags)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const r of releases) {
      insert.run(
        artistMbid,
        r.releaseGroupMbid,
        type,
        r.title,
        r.year,
        r.listenCount,
        JSON.stringify(r.tags),
      );
    }
    db.run(
      `INSERT INTO discover_artist_fetches (artist_mbid, release_type, fetched_at, results)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(artist_mbid, release_type)
       DO UPDATE SET fetched_at = excluded.fetched_at, results = excluded.results`,
      [artistMbid, type, now, releases.length],
    );
  })();
}

function isReleaseType(v: string): v is DiscoverReleaseType {
  return (DISCOVER_RELEASE_TYPES as readonly string[]).includes(v);
}

/** The release types asked about since `cutoff`, for each artist that has any. */
export function fetchedReleaseTypes(
  db: Database,
  artistMbids: readonly string[],
  cutoff: number,
): Map<string, Set<DiscoverReleaseType>> {
  const out = new Map<string, Set<DiscoverReleaseType>>();
  for (const ids of chunked(artistMbids, SQL_PARAM_CHUNK)) {
    const rows = db
      .query<{ artist_mbid: string; release_type: string }, (string | number)[]>(
        `SELECT artist_mbid, release_type FROM discover_artist_fetches
          WHERE fetched_at > ? AND artist_mbid IN (${placeholders(ids.length)})`,
      )
      .all(cutoff, ...ids);
    for (const r of rows) {
      if (!isReleaseType(r.release_type)) continue;
      const types = out.get(r.artist_mbid) ?? new Set<DiscoverReleaseType>();
      types.add(r.release_type);
      out.set(r.artist_mbid, types);
    }
  }
  return out;
}

function parseTags(raw: string): MbGenre[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((t: unknown) => {
      const tag = t as { name?: unknown; count?: unknown } | null;
      return typeof tag?.name === 'string' && typeof tag.count === 'number'
        ? [{ name: tag.name, count: tag.count }]
        : [];
    });
  } catch {
    return [];
  }
}

/** The stored releases of each artist that has any. */
export function releasesFor(
  db: Database,
  artistMbids: readonly string[],
): Map<string, StoredRelease[]> {
  const out = new Map<string, StoredRelease[]>();
  for (const ids of chunked(artistMbids, SQL_PARAM_CHUNK)) {
    const rows = db
      .query<
        {
          artist_mbid: string;
          release_group_mbid: string;
          release_type: string;
          title: string;
          year: number | null;
          listen_count: number | null;
          tags: string;
        },
        string[]
      >(
        `SELECT artist_mbid, release_group_mbid, release_type, title, year, listen_count, tags
           FROM discover_artist_albums
          WHERE artist_mbid IN (${placeholders(ids.length)})
          ORDER BY artist_mbid, release_group_mbid`,
      )
      .all(...ids);
    for (const r of rows) {
      if (!isReleaseType(r.release_type)) continue;
      const list = out.get(r.artist_mbid) ?? [];
      list.push({
        releaseGroupMbid: r.release_group_mbid,
        releaseType: r.release_type,
        title: r.title,
        year: r.year,
        listenCount: r.listen_count,
        tags: parseTags(r.tags),
      });
      out.set(r.artist_mbid, list);
    }
  }
  return out;
}
