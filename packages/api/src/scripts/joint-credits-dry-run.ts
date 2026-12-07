/**
 * What a change to the scan's identity rules moves, read-only: the joint-credit rule
 * (#1526) and the album fold (`planAlbumFolds`). A full scan runs at boot, so
 * deploying such a rule IS the backfill: this is the review step before merging it.
 *
 *   bun run packages/api/src/scripts/joint-credits-dry-run.ts --db <path> [--music-dir <path>] [--out report.json]
 *
 * With `--music-dir`, cache rows whose file is gone are left out, as a live full
 * scan would. That checks only that each cached path still exists: a file on disk
 * with no cache row, or tags edited since the last scan, are still not seen, so the
 * fold list can differ from the next boot scan. Run it against a disposable copy of
 * the database and the music folder before relying on it for curation carry-over.
 *
 * Builds from the DB's scan cache with the real `buildLibrary`, writes nothing and
 * reads no file. See docs/library-scanner.md "List credits".
 */
import { Database } from 'bun:sqlite';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LibraryScanner, type BuiltLibrary } from '../services/library-scanner.js';
import type { BlockedFold } from '../services/album-fold.js';

export interface StoredLibrary {
  songs: { id: string; artist: string; albumId: string }[];
  songLinks: { songId: string; artistId: string }[];
  artists: {
    id: string;
    name: string;
    albumCount: number;
    hidden: number;
    splitCompound: number;
    fragmentOf: string | null;
    starred: string | null;
    manualOverride: number;
  }[];
  /** Album rows with what a person attached to each. Optional: older callers omit it. */
  albums?: {
    id: string;
    starred: string | null;
    manualOverride: number;
    hasArtwork: number;
    userStars: number;
    openFlags: number;
  }[];
}

/** One album the fold would move into another, and what its row would take with it. */
export interface AlbumFoldRow {
  album: string;
  /** The fragment's stored row id (after aliases), whose curation is reported. */
  fromAlbumId: string;
  fromArtist: string;
  fromTracks: number;
  /** Where the folded tracks are built, after the base album's corrections. */
  toAlbumId: string;
  toArtist: string;
  toAlbum: string;
  toTracks: number;
  /** The fragment is an album row today, so the fold removes that row. */
  removesRow: boolean;
  /** What a person attached to the removed rows, together (see `removedRows`). */
  curation: string[];
  /** Each row the fold removes, with what a person attached to it. */
  removedRows: { id: string; curation: string[] }[];
}

export interface CreditChange {
  credit: string;
  songs: number;
  before: string[];
  after: string[];
}

export interface DryRunReport {
  songs: { total: number; creditsChanged: number; albumChanged: number; missing: number };
  artists: {
    before: number;
    after: number;
    added: number;
    addedGuests: number;
    removed: number;
    newlyHidden: number;
  };
  grid: { before: number; after: number };
  changes: CreditChange[];
  addedNames: string[];
  removedNames: string[];
  /** Removed rows a person starred or edited: the one loss this report exists to catch. */
  removedCurated: string[];
  /** Albums the fold moves into their base artist's album, largest first. */
  albumFolds: AlbumFoldRow[];
  /** Fragments with a base that a guard kept apart: for a person to look at. */
  blockedFolds: BlockedFold[];
}

const VARIOUS = 'various artists';

export function compareCredits(built: BuiltLibrary, stored: StoredLibrary): DryRunReport {
  const storedArtist = new Map(stored.artists.map((a) => [a.id, a]));
  const builtArtist = new Map(built.artists.map((a) => [a.id, a]));
  const nameOf = (id: string) => builtArtist.get(id)?.name ?? storedArtist.get(id)?.name ?? id;

  const group = (links: { song: string; artist: string }[]) => {
    const out = new Map<string, string[]>();
    for (const l of links) {
      const list = out.get(l.song) ?? [];
      // The table's primary key collapses a repeat to one link.
      if (!list.includes(l.artist)) out.set(l.song, [...list, l.artist]);
    }
    return out;
  };
  const before = group(stored.songLinks.map((l) => ({ song: l.songId, artist: l.artistId })));
  const after = group(built.songArtists.map((l) => ({ song: l.parentId, artist: l.artistId })));
  const builtSong = new Map(built.songs.map((s) => [s.id, s]));
  const sameSet = (a: string[], b: string[]) =>
    a.length === b.length && [...a].sort().join() === [...b].sort().join();

  const changed = new Map<string, CreditChange>();
  let creditsChanged = 0;
  let albumChanged = 0;
  let missing = 0;
  for (const song of stored.songs) {
    const now = builtSong.get(song.id);
    if (!now) {
      missing++;
      continue;
    }
    if (now.albumId !== song.albumId) albumChanged++;
    const was = before.get(song.id) ?? [];
    const is = after.get(song.id) ?? [];
    if (sameSet(was, is)) continue;
    creditsChanged++;
    const key = `${now.artist}\u0000${[...is].sort().join()}`;
    const entry = changed.get(key);
    if (entry) entry.songs++;
    else {
      changed.set(key, {
        credit: now.artist,
        songs: 1,
        before: was.map(nameOf),
        after: is.map(nameOf),
      });
    }
  }

  const onGrid = (a: {
    name: string;
    albumCount: number;
    hidden: number;
    splitCompound: number | boolean;
    fragmentOf: string | null;
  }) =>
    !a.hidden &&
    !a.splitCompound &&
    a.fragmentOf === null &&
    a.albumCount > 0 &&
    a.name.toLowerCase() !== VARIOUS;

  const storedAlbum = new Map((stored.albums ?? []).map((a) => [a.id, a]));
  const builtAlbumIds = new Set(built.albums.map((a) => a.id));
  const storedAlbumOfSong = new Map(stored.songs.map((s) => [s.id, s.albumId]));
  const albumFolds: AlbumFoldRow[] = built.albumFolds
    .map((f) => {
      // The rows the fold's songs are stored under now: whatever the build no
      // longer produces is removed by the next scan, with what is attached to it.
      // An alias added since the last scan can leave the songs on an old fragment
      // row while the fold's own id (`fromRowId`) is the surviving base row.
      const storedRows = [
        ...new Set(f.songIds.map((id) => storedAlbumOfSong.get(id)).filter((id) => id != null)),
      ] as string[];
      const candidates = storedRows.length > 0 ? storedRows : [f.fromRowId];
      const removed = candidates.filter((id) => !builtAlbumIds.has(id));
      const rows = removed.map((id) => storedAlbum.get(id)).filter((r) => r !== undefined);
      const removedRows = rows.map((row) => {
        const curation: string[] = [];
        if (row.starred != null) curation.push('starred');
        if (row.manualOverride) curation.push('manual override');
        if (row.hasArtwork) curation.push('artwork');
        if (row.userStars) curation.push(`user stars: ${row.userStars}`);
        if (row.openFlags) curation.push(`open flags: ${row.openFlags}`);
        return { id: row.id, curation };
      });
      const curation = removedRows.flatMap((r) => r.curation);
      const row = rows[0];
      return {
        album: f.album,
        fromAlbumId: row?.id ?? removed[0] ?? f.fromRowId,
        fromArtist: f.fromArtist,
        fromTracks: f.fromTracks,
        toAlbumId: f.landsIn?.albumId ?? f.toAlbumId,
        toArtist: f.landsIn?.artist ?? f.toArtist,
        toAlbum: f.landsIn?.album ?? f.album,
        toTracks: f.toTracks,
        removesRow: row !== undefined,
        curation,
        removedRows,
      };
    })
    .sort((a, b) => b.fromTracks - a.fromTracks || a.fromArtist.localeCompare(b.fromArtist, 'en'));

  const added = built.artists.filter((a) => !storedArtist.has(a.id));
  const removed = stored.artists.filter((a) => !builtArtist.has(a.id));
  return {
    songs: { total: stored.songs.length, creditsChanged, albumChanged, missing },
    artists: {
      before: stored.artists.length,
      after: built.artists.length,
      added: added.length,
      addedGuests: added.filter((a) => a.albumCount === 0).length,
      removed: removed.length,
      newlyHidden: built.artists.filter(
        (a) => a.splitCompound && storedArtist.get(a.id)?.splitCompound === 0,
      ).length,
    },
    grid: {
      before: stored.artists.filter(onGrid).length,
      after: built.artists.filter((a) => {
        const was = storedArtist.get(a.id);
        return onGrid({
          name: a.name,
          albumCount: a.albumCount,
          hidden: was?.hidden ?? 0,
          splitCompound: a.splitCompound,
          fragmentOf: was?.fragmentOf ?? null,
        });
      }).length,
    },
    changes: [...changed.values()].sort(
      (a, b) => b.songs - a.songs || a.credit.localeCompare(b.credit, 'en'),
    ),
    addedNames: added.map((a) => a.name).sort((a, b) => a.localeCompare(b, 'en')),
    removedNames: removed.map((a) => a.name).sort((a, b) => a.localeCompare(b, 'en')),
    removedCurated: removed
      .filter((a) => a.starred !== null || a.manualOverride !== 0)
      .map((a) => a.name),
    albumFolds,
    blockedFolds: built.blockedFolds,
  };
}

export function loadStored(db: Database): StoredLibrary {
  return {
    songs: db
      .query<StoredLibrary['songs'][number], []>(
        'SELECT id, artist, album_id AS albumId FROM library_songs',
      )
      .all(),
    songLinks: db
      .query<StoredLibrary['songLinks'][number], []>(
        'SELECT song_id AS songId, artist_id AS artistId FROM library_song_artists ORDER BY position',
      )
      .all(),
    artists: db
      .query<StoredLibrary['artists'][number], []>(
        `SELECT id, name, album_count AS albumCount, hidden, split_compound AS splitCompound,
                fragment_of AS fragmentOf, starred, manual_override AS manualOverride
           FROM library_artists`,
      )
      .all(),
    albums: db
      .query<NonNullable<StoredLibrary['albums']>[number], []>(
        `SELECT a.id, a.starred, a.manual_override AS manualOverride,
                EXISTS (SELECT 1 FROM library_artwork w WHERE w.id = a.id) AS hasArtwork,
                (SELECT COUNT(*) FROM user_starred_items u
                  WHERE u.item_type = 'album' AND u.item_id = a.id) AS userStars,
                (SELECT COUNT(*) FROM curation_flags f
                  WHERE f.target_kind = 'album' AND f.target_id = a.id
                    AND f.resolved_at IS NULL) AS openFlags
           FROM library_albums a`,
      )
      .all(),
  };
}

if (import.meta.main) {
  const arg = (name: string) => {
    const i = process.argv.indexOf(name);
    return i > -1 ? process.argv[i + 1] : undefined;
  };
  const path = arg('--db');
  if (!path) throw new Error('--db <path> is required');
  const db = new Database(path, { readonly: true });
  const musicDir = arg('--music-dir');
  let dropped = 0;
  const keep = musicDir
    ? (relPath: string) => {
        const live = existsSync(join(musicDir, relPath));
        if (!live) dropped++;
        return live;
      }
    : undefined;
  const report = compareCredits(new LibraryScanner('', db).previewFullBuild(keep), loadStored(db));
  console.log(
    musicDir
      ? `input: scan cache checked against ${musicDir}; ${dropped} row(s) for missing files left out. Uncached files and tags edited since the last scan are not seen.`
      : 'input: scan cache as stored (pass --music-dir to leave out rows for files deleted since the last scan; until then, do not rely on this report for curation carry-over)',
  );
  const out = arg('--out');
  if (out) writeFileSync(out, JSON.stringify(report, null, 2));
  for (const f of report.albumFolds) {
    const lost =
      f.removedRows.length > 1
        ? `  [rows removed: ${f.removedRows.map((r) => `${r.id}${r.curation.length ? ` (${r.curation.join(', ')})` : ''}`).join('; ')}]`
        : f.curation.length > 0
          ? `  [not carried: ${f.curation.join(', ')}]`
          : '';
    console.log(
      `fold  ${f.fromArtist} – ${f.album} (${f.fromTracks}) → ${f.toArtist} – ${f.toAlbum} (${f.toTracks})${lost}`,
    );
  }
  for (const b of report.blockedFolds) {
    console.log(
      `kept  ${b.artist} – ${b.album} (${b.tracks}): ${b.reason}${b.toArtist ? `, base ${b.toArtist}` : ''}`,
    );
  }
  console.log(
    JSON.stringify(
      {
        songs: report.songs,
        artists: report.artists,
        grid: report.grid,
        removedCurated: report.removedCurated,
        changedCredits: report.changes.length,
        albumFolds: report.albumFolds.length,
        albumFoldsWithCuration: report.albumFolds.filter((f) => f.curation.length > 0).length,
        blockedFolds: report.blockedFolds.length,
      },
      null,
      2,
    ),
  );
}
