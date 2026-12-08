import { refreshAlbumArtStamps } from './album-art-stamp.js';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join, relative, resolve, sep, extname } from 'node:path';
import { readdir, stat } from 'node:fs/promises';
import { AUDIO_EXTENSIONS, createLogger } from '@nicotind/core';
import type { Database } from 'bun:sqlite';
import {
  albumGroupKey,
  normalizeArtistForGrouping,
  normalizeForGrouping,
  pickDisplayName,
} from './album-grouping.js';
import { jobCanonicalTracklists } from './acquisition-job-store.js';
import { isVariousArtists } from './compilation-tagger.js';
import { inferFolderAlbum, inferMetadataFromPath, hasUsableValue } from './path-inference.js';
import { getMusicMetadata, trackNoFromParse } from './music-metadata-loader.js';
import { featureTagsFromNative, keyFromParse, workTagsFromParse } from './audio-tags.js';
import {
  normalizeTrackTitle,
  selectAlbumTracksDetailed,
  trackIdentityKey,
} from './library-track-select.js';
import {
  planAlbumFolds,
  type AlbumFold,
  type BlockedFold,
  type BuiltAlbumFold,
  type FoldAlbum,
  type FoldTrack,
} from './album-fold.js';
import {
  isHiddenFile,
  isReservedPath,
  isReservedTopLevel,
  reservedDirsFor,
} from './library-paths.js';
import {
  loadOverrides,
  songOverrideKey,
  type MetadataOverrideValue,
} from './metadata-override-store.js';
import {
  confirmAtomicNames,
  creditMembers,
  isKnownMember,
  memberOfCredit,
  primaryCredit,
  splitArtists,
  type ArtistCredit,
} from './artist-split.js';
import {
  loadSplitAuthority,
  emptyAuthority,
  type SplitAuthority,
} from './artist-identity-store.js';
import {
  pruneOrphanAlbum,
  refreshAlbumAggregate,
  refreshAlbumArtistDisplay,
  refreshArtistRow,
} from './library-aggregates.js';
import { findRepresentedFragments, type ArtistAlbumScope } from './library-quality.js';
import {
  applyGenreOverride,
  emptyOverrideIndex,
  loadGenreOverrides,
  type OverrideIndex,
} from './genre-overrides.js';
import { partitionByCache, loadScanCache, saveScanCache, type FileStat } from './scan-cache.js';
import { repointPlaylistsBeforePrune } from './playlist-repoint.js';
import {
  repointGenreOverrideForSong,
  repointGenreOverridesBeforePrune,
  type GenreOverrideRepointResult,
} from './genre-override-repoint.js';
import {
  splitGenres,
  buildKnownFromRaw,
  genreKey,
  loadGenreContext,
  emptyGenreContext,
  refreshGenreCounts,
  type GenreContext,
} from './genre-split.js';
import { libraryEvents } from './library-events.js';
import { optimizeDatabase } from '../db.js';
import {
  linkKeysOf,
  linkTuple,
  loadLinkKeys,
  loadStoredSongs,
  songUnchanged,
} from './scan-diff.js';

const log = createLogger('library-scanner');

/**
 * How many files to tag-parse in parallel. Tag reads are IO + CPU bound; a pool
 * bounded to the core count keeps a large cold scan busy without starving the
 * event loop or opening thousands of file handles at once.
 */
const TAG_READ_CONCURRENCY = Math.max(2, Math.min(8, cpus().length || 4));

/**
 * Run `fn` over `items` with at most `limit` in flight, preserving input order
 * in the returned results. Pure/generic — unit-testable without the scanner.
 */
export async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (true) {
      const idx = next++;
      if (idx >= items.length) return;
      results[idx] = await fn(items[idx]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** File extensions we treat as scannable audio. */
// Canonical set lives in core (#845) — re-exported so the many existing
// importers of this symbol keep working.
export { AUDIO_EXTENSIONS };

const CONTENT_TYPES: Record<string, string> = {
  mp3: 'audio/mpeg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  wav: 'audio/wav',
  wma: 'audio/x-ms-wma',
  webm: 'audio/webm',
};

/** Raw, IO-derived view of one audio file — the pure aggregation input. */
export interface ScannedTrack {
  /** Every artist the file itself lists, when it stores them as a list (#1601). */
  artistList?: string[];
  /** The file has been read for that list; absent on rows cached before it existed. */
  artistListRead?: boolean;
  relPath: string;
  size: number;
  mtimeMs: number;
  suffix: string;
  contentType: string;
  duration: number;
  bitRate: number;
  /** Sample rate in Hz (e.g. 44100), from the container format. Absent when unknown. */
  sampleRate?: number;
  /** Bit depth in bits/sample (e.g. 16/24). Lossless-only; absent for lossy/unknown. */
  bitDepth?: number;
  /** Channel count (1 = mono, 2 = stereo, …). Absent when unknown. */
  channels?: number;
  /**
   * Whether the file carries an attached picture (issue #952). Recorded here so
   * the health report can separate "no canonical artwork row" from "renders
   * nothing" — 94% of mp3s carry one and 0 of 1,719 non-mp3 files do, so the two
   * numbers differ by ~3x. Absent on a parse failure, and on a `scan_cache` row
   * written before the v3 flush.
   */
  hasEmbeddedArt?: boolean;
  title?: string;
  artist?: string;
  albumArtist?: string;
  album?: string;
  track?: number;
  disc?: number;
  year?: number;
  /**
   * Raw genre tag value(s). New parses store the FULL frame array; rows cached
   * before the multi-genre migration hold the old single string — both shapes
   * are valid splitGenres input, so stale cache rows still scan correctly.
   */
  genre?: string | string[];
  composer?: string;
  conductor?: string;
  work?: string;
  movement?: string;
  movementNumber?: number;
  bpm?: number;
  key?: string;
  energy?: number;
  loudness?: number;
  danceability?: number;
  valence?: number;
  acousticness?: number;
  instrumental?: number;
  mood?: string;
}

export interface SongRow {
  id: string;
  albumId: string;
  title: string;
  artist: string;
  artistId: string;
  albumArtist: string;
  albumArtistId: string;
  track: number | null;
  disc: number | null;
  duration: number;
  year: number | null;
  genre: string | null;
  composer: string | null;
  conductor: string | null;
  work: string | null;
  movement: string | null;
  movementNumber: number | null;
  bpm: number | null;
  key: string | null;
  energy: number | null;
  loudness: number | null;
  danceability: number | null;
  valence: number | null;
  acousticness: number | null;
  instrumental: number | null;
  mood: string | null;
  coverArt: string;
  path: string;
  size: number;
  bitRate: number;
  sampleRate: number | null;
  bitDepth: number | null;
  channels: number | null;
  suffix: string;
  contentType: string;
  /** 1/0 when the file was parsed, null when it was not (issue #952). */
  hasEmbeddedArt: number | null;
  created: string;
}

export interface AlbumRow {
  id: string;
  name: string;
  artist: string;
  artistId: string;
  coverArt: string;
  songCount: number;
  duration: number;
  year: number | null;
  genre: string | null;
  created: string;
}

export interface ArtistRow {
  id: string;
  name: string;
  albumCount: number;
  coverArt: string | null;
  /** True when the name is a compound the splitter resolves into >1 primary credit. */
  splitCompound: boolean;
}

export interface GenreRow {
  name: string;
  songCount: number;
  albumCount: number;
}

export interface ArtistLink {
  parentId: string;
  artistId: string;
  role: 'primary' | 'featuring';
  position: number;
}

export interface SongGenreLink {
  songId: string;
  genre: string;
  position: number;
}

export interface BuiltLibrary {
  songs: SongRow[];
  albums: AlbumRow[];
  artists: ArtistRow[];
  genres: GenreRow[];
  songArtists: ArtistLink[];
  albumArtists: ArtistLink[];
  songGenres: SongGenreLink[];
  /**
   * Files the selector dropped because a same-album keeper carries the same
   * `trackIdentityKey` — exact duplicates, served by the keeper. Plain data so
   * it survives the worker's structured clone (#1479).
   */
  sameTrackDuplicates: Array<{ relPath: string; keptRelPath: string }>;
  /**
   * Albums this build folded into their base artist's album, and the ones a guard
   * kept apart. Plain data, for the same reason. The fold is already applied to
   * `songs` and `albums`; these are the record of it.
   */
  albumFolds: BuiltAlbumFold[];
  blockedFolds: BlockedFold[];
}

/** Raw fragment album id → the base album artist its tracks belong under. */
export type AlbumFoldMap = ReadonlyMap<string, string>;

const UNKNOWN_ARTIST = 'Unknown Artist';
const UNKNOWN_ALBUM = 'Unknown Album';

/**
 * The album-level genre: the most frequent *primary* (position-0) genre across
 * the album's tracks (issue #222). Ties break toward the first-seen genre (the
 * update is strictly-greater), so the result is deterministic. Nulls are
 * ignored; an all-null album is null. This replaces the old first-processed-track
 * `genres[0]`, which made the album's genre an artifact of scan order rather than
 * a property of the album.
 */
export function mostCommonGenre(genres: (string | null | undefined)[]): string | null {
  const counts = new Map<string, number>();
  let best: string | null = null;
  let bestCount = 0;
  for (const g of genres) {
    if (!g) continue;
    const n = (counts.get(g) ?? 0) + 1;
    counts.set(g, n);
    if (n > bestCount) {
      bestCount = n;
      best = g;
    }
  }
  return best;
}

/**
 * Normalise tag text to NFC at the scanner's read boundary (issue #961).
 *
 * macOS decomposes filenames and tags, so an album ripped there arrives as NFD
 * while the same album ripped elsewhere arrives composed. Both render
 * identically and neither is equal to the other in SQL: prod held Donny Benét's
 * *The Don* as 7 NFD rows and 1 NFC, and Rosalía as 8 against 4.
 *
 * Catalogues are **not** fragmented by this — `normalizeArtistForGrouping` folds
 * the two forms, so all 8 songs sit under one artist row, and that is why the
 * defect stayed invisible. What it breaks is every EXACT comparison, where the
 * difference cannot be seen in a log, a query result or the UI:
 * `completeness`/`titleMismatch` counts an NFD title as unmatched, and any
 * `GROUP BY artist` splits one artist into two rows that print the same.
 *
 * NFC is the target because it is the Unicode-recommended interchange form and
 * already dominates here — 16 of 19,184 song artists were decomposed.
 */
/** Work tags with their text NFC-normalised, like every tag string entering the library. */
function nfcWork(w: Pick<ScannedTrack, 'work' | 'movement' | 'movementNumber'>) {
  return { work: nfc(w.work), movement: nfc(w.movement), movementNumber: w.movementNumber };
}

/** A credit array (`common.composers`, `common.conductors`) as one `; `-joined string (#1083). */
function joinCredits(v: string[] | undefined): string | undefined {
  const parts = (v ?? []).map((x) => x.trim()).filter(Boolean);
  return parts.length > 0 ? parts.join('; ') : undefined;
}

/**
 * The artist fields a parse yields. A list the file stores as a list (an `ARTISTS`
 * tag, ID3v2.4 values) is trusted. ID3v2.2/2.3 keeps one string, so music-metadata
 * cuts it at each `/`, and `common.artist` is only the first piece: `AC/DC` reads as
 * `AC`. That text is put back and left to the scanner's list rule (#1601).
 */
export function artistFieldsFromParse(
  common: { artist?: string; artists?: string[] } | undefined,
  format: { tagTypes?: string[] } | undefined,
): { artist: string | undefined; artistList?: string[] } {
  // A one-entry list equal to the display credit is that credit, not a list. (music-metadata
  // 11 made one from every lone ARTIST; 13 leaves `artists` unset instead, #2089.)
  const raw = common?.artists ?? [];
  if (raw.length === 1 && raw[0] === common?.artist) return { artist: common?.artist };
  const list = raw
    .flatMap((a) => a.split(';'))
    .map((a) => a.trim())
    .filter(Boolean);
  if (list.length < 2) return { artist: common?.artist };
  const cutAtSlash = format?.tagTypes?.some((t) => t === 'ID3v2.2' || t === 'ID3v2.3');
  return cutAtSlash ? { artist: list.join('/') } : { artist: common?.artist, artistList: list };
}

export function nfc(v: string | undefined): string | undefined {
  return v == null ? v : v.normalize('NFC');
}

function sha1(input: string): string {
  return createHash('sha1').update(input).digest('hex');
}

/** Stable song id from its path — survives rescans so curation/playback persist. */
export function songId(relPath: string): string {
  return sha1(`song:${relPath}`);
}

/** Stable artist id — same normalized artist always maps to one id. */
export function artistIdFor(artist: string): string {
  return sha1(`artist:${normalizeArtistForGrouping(artist)}`);
}

/**
 * Stable album id from artist + title group key. Because the key strips
 * diacritics/punctuation/edition qualifiers (see album-grouping.ts), every
 * edition and punctuation-variant folder of one release collapses to a single
 * id at scan time — no post-hoc merge/reconciliation needed.
 */
export function albumIdFor(artist: string, album: string): string {
  return sha1(`album:${albumGroupKey(artist, album)}`);
}

function contentTypeFor(suffix: string): string {
  return CONTENT_TYPES[suffix] ?? 'application/octet-stream';
}

/**
 * True when a track is a loose single rather than part of a real album: it has
 * no usable album identity (`UNKNOWN_ALBUM`) or it sits in the organizer's
 * synthetic `<Artist>/Singles/` bucket. Such a track becomes its **own** single
 * release named after its title — so each loose track is one card (out of the
 * album grid) instead of all of an artist's loose tracks collapsing into one
 * hidden "Singles" bucket. Pure/exported for unit testing.
 */
export function isLooseSinglesBucket(dir: string, album: string): boolean {
  if (album === UNKNOWN_ALBUM) return true;
  return isSinglesBucketDir(dir) || album.trim().toLowerCase() === 'singles';
}

/**
 * The directory half of `isLooseSinglesBucket`, without the album name — a
 * `<Artist>/Singles/` folder is a bucket by construction, whatever the tracks
 * in it are currently called. Readers need this half on its own: by the time a
 * bucket track is in the database its album name is its own *title* (rewritten
 * above), so the name conditions can no longer identify where it lives.
 */
export function isSinglesBucketDir(dir: string): boolean {
  const leaf = dir.split(/[\\/]+/).pop() ?? '';
  return leaf.trim().toLowerCase() === 'singles';
}

/**
 * Resolve final artist/album/title for a track, falling back to path inference
 * when ID3 tags are missing (common with Soulseek peers).
 *
 * Three artist values come out, because display and ownership are different
 * questions that used to share one answer (issue #817):
 *   - `albumArtist`  — groups the album and owns it.
 *   - `trackArtist`  — the **credit** shown for this track.
 *   - `trackArtistOwner` — the name this track's `artist_id` is minted from.
 *
 * On a compilation all three differ meaningfully: albumArtist = "Various
 * Artists", and both track values are the actual performer. On a normal album
 * the credit may be a collaboration ("Green Velvet, Riva Starr") while
 * ownership stays with the album artist, so a per-track `feat.` cannot mint a
 * new artist and fragment the grid.
 */
function resolveTags(
  t: ScannedTrack,
  overrides?: ReadonlyMap<string, MetadataOverrideValue>,
  folds?: AlbumFoldMap,
): {
  albumArtist: string;
  trackArtist: string;
  trackArtistOwner: string;
  album: string;
  title: string;
  year: number | undefined;
  /** A loose single: `album` is the track's own title. */
  loose: boolean;
} {
  const dir = t.relPath
    .split(/[\\/]+/)
    .slice(0, -1)
    .join('/');
  const inferred = inferMetadataFromPath(t.relPath, dir);

  // Album artist: used for album grouping and artist ownership.
  let albumArtist =
    (hasUsableValue(t.albumArtist) && t.albumArtist) ||
    (hasUsableValue(t.artist) && t.artist) ||
    (hasUsableValue(inferred.artist) ? inferred.artist : undefined) ||
    UNKNOWN_ARTIST;

  // Track artist: the actual performer on this track. The per-track ARTIST tag
  // used to be honoured ONLY on a compilation and discarded everywhere else, so
  // a collaboration credit was unwritable on a normal album — a tag write landed
  // on disk, the rescan read it, and this line overwrote it with the album
  // artist, which the #760 verify-on-write guard then correctly refused (issue
  // #817: every track of Green Velvet's *Unshakable* is a different
  // collaboration, and none of the 13 credits could be stored).
  //
  // The tag is now honoured everywhere. Ownership is what stays pinned: a
  // differing per-track artist is usually a `feat.` variant, and minting an
  // artist id from it is the fragmentation `splitArtists` and
  // `library_artist_identity` exist to prevent. So the credit follows the tag
  // and the id follows the album — except on a compilation, where the performer
  // IS the owner and pinning ownership to "Various Artists" would hand every
  // compilation track to an artist the grid deliberately hides.
  const albumArtistIsVA = hasUsableValue(t.albumArtist) && isVariousArtists(t.albumArtist!);
  const taggedTrackArtist = hasUsableValue(t.artist) ? t.artist! : undefined;
  let trackArtist = taggedTrackArtist ?? albumArtist;
  let trackArtistOwner = albumArtistIsVA ? trackArtist : albumArtist;

  const title =
    (hasUsableValue(t.title) && t.title) ||
    (hasUsableValue(inferred.title) ? inferred.title : undefined) ||
    t.relPath
      .split(/[\\/]+/)
      .pop()
      ?.replace(/\.[^/.]+$/, '') ||
    'Unknown';

  let album =
    (hasUsableValue(t.album) && t.album) ||
    inferFolderAlbum(dir, albumArtist) ||
    (hasUsableValue(inferred.album) ? inferred.album : undefined) ||
    UNKNOWN_ALBUM;

  // A loose single (no real album, or the synthetic Singles bucket) becomes its
  // own single release named after the track title. `albumIdFor(artist, title)`
  // gives each loose track a distinct album id, while format-dupes of the same
  // title still collapse via the shared normalized-title group key.
  const loose = isLooseSinglesBucket(dir, album);
  if (loose) {
    album = title;
    // A loose single belongs to whoever performed it, so a
    // "Various Artists" album artist is meaningless here — it only means the
    // source tagged a playlist, not a compilation (issue #593: spotdl writes
    // ALBUMARTIST=Various Artists + ALBUM=Unknown on every track of a Spotify
    // playlist). Adopt the performer that trackArtist already resolved, so the
    // single is owned by whoever actually made it. A genuine compilation keeps
    // a real album name and never reaches this branch.
    if (albumArtistIsVA && trackArtist !== albumArtist) {
      albumArtist = trackArtist;
      trackArtistOwner = trackArtist;
    }
  }

  // A fragment of another artist's album (see `planTrackFolds`) is that album's:
  // its tracks group and are owned as if they were tagged with the base album
  // artist. Applied before the overrides so a correction made to the base album
  // reaches the folded tracks too. The credit is the track's own fact and stays.
  const base = folds?.get(albumIdFor(albumArtist, album));
  if (base !== undefined) {
    albumArtist = base;
    trackArtistOwner = base;
  }

  let year = t.year ?? undefined;

  // User-confirmed correction (e.g. a mis-tagged "<Desconocido>" artist): look up
  // by the **raw** albumId derived from the on-disk tags above, then substitute
  // the corrected names/year so downstream artistId/albumId re-bucket. Stable
  // across rescans — tags never change, so the raw key is reproducible.
  // A song-scoped override (#1866) applies after it and wins for that song: it is
  // how one album row holding two releases is split.
  for (const ov of [
    overrides?.get(albumIdFor(albumArtist, album)),
    overrides?.get(songOverrideKey(songId(t.relPath))),
  ]) {
    if (!ov) continue;
    if (ov.artist != null) {
      albumArtist = ov.artist;
      if (!albumArtistIsVA) {
        trackArtistOwner = ov.artist;
        // The override corrects the ALBUM's artist (a mis-tagged
        // "<Desconocido>"), so it replaces a credit that was only ever a copy
        // of that album artist. A real per-track credit is a different fact and
        // survives — otherwise fixing an album artist would silently erase every
        // collaboration on it (issue #817).
        if (taggedTrackArtist === undefined) trackArtist = ov.artist;
      }
    }
    if (ov.album != null) album = ov.album;
    if (ov.year != null) year = ov.year;
  }

  return { albumArtist, trackArtist, trackArtistOwner, album, title, year, loose };
}

/** A title without its bracketed qualifiers, so `Song (feat. X)` meets `Song`. */
const bareTitle = (title: string): string =>
  title.replace(/\s*[([][^)\]]*[)\]]/g, '').trim() || title;

/**
 * Plan which albums in `tracks` are fragments of another album: an album whose
 * album artist adds a collaborator to an artist that owns an album of the same
 * title. Read from the tags alone, before overrides, so the answer is a fact about
 * the files and a later correction to the base album carries the folded tracks
 * with it. → `planAlbumFolds`
 */
export function planTrackFolds(
  tracks: readonly ScannedTrack[],
  overrides?: ReadonlyMap<string, MetadataOverrideValue>,
  canonicalWhole?: ReadonlySet<string>,
  /** Another curator's decision keyed on this album (an album-scoped genre override). */
  curated?: (albumArtist: string, album: string) => boolean,
  /** The spelling an artist's id is minted from (`library_artist_aliases`). */
  aliasOf: (name: string) => string = (name) => name,
  /** Only these raw fragment ids may fold (see `PlanAlbumFoldsOptions.foldsOnly`). */
  foldsOnly?: ReadonlySet<string>,
  /** What selection keys tracks by, so the planner checks the same keys. */
  selection: {
    canonicalByAlbum?: ReadonlyMap<string, string[]>;
    knownRelPaths?: ReadonlySet<string>;
    /** Stored album rows carrying curation that this plan may not retire. */
    curatedRows?: ReadonlySet<string>;
  } = {},
): {
  folds: AlbumFoldMap;
  albumFolds: AlbumFold[];
  blockedFolds: BlockedFold[];
  /** Raw album id → every file it holds, before selection drops duplicates. */
  filesOf: ReadonlyMap<string, string[]>;
} {
  const albums = new Map<string, FoldAlbum & { tracks: FoldTrack[]; years: number[] }>();
  // Where a base is finally stored: two bases that a correction or an alias merge
  // into one album share what they hold.
  const destinationOf = (a: { albumId: string; artist: string; album: string }): string => {
    const fix = overrides?.get(a.albumId);
    return albumIdFor(aliasOf(fix?.artist ?? a.artist), fix?.album ?? a.album);
  };
  /** Destination id → tracks a song-scoped correction moves there. */
  const strays = new Map<string, FoldTrack[]>();
  const seenTracks = new Map<string, { -readonly [K in keyof FoldTrack]: FoldTrack[K] }>();
  const filesOf = new Map<string, string[]>();
  for (const t of tracks) {
    const { albumArtist, album, title, loose } = resolveTags(t);
    const albumId = albumIdFor(albumArtist, album);
    let acc = albums.get(albumId);
    if (!acc) {
      acc = {
        albumId,
        artist: albumArtist,
        album,
        titleKey: normalizeForGrouping(album),
        years: [],
        overridden: (overrides?.has(albumId) ?? false) || (curated?.(albumArtist, album) ?? false),
        loose,
        tracks: [],
      };
      albums.set(albumId, acc);
    }
    const songFix = overrides?.get(songOverrideKey(songId(t.relPath)));
    if (songFix) acc.overridden = true;
    filesOf.set(albumId, [...(filesOf.get(albumId) ?? []), t.relPath]);
    if (t.year != null && !acc.years.includes(t.year)) acc.years.push(t.year);
    // One entry per track and number, not per file: a FLAC beside its MP3 is one
    // track. Two copies of one title numbered differently stay two entries, so the
    // planner sees both slots whichever copy selection keeps, and blocks the fold.
    const identity = trackIdentityKey(title, t.track, t.disc);
    const seen = `${albumId}\u0000${identity}\u0000${t.track ?? ''}`;
    const unindexed = !(selection.knownRelPaths?.has(t.relPath) ?? false);
    let entry = seenTracks.get(seen);
    if (entry) {
      // One copy not indexed yet is enough for selection to key it by the tracklist.
      if (unindexed) entry.unindexed = true;
    } else {
      const bare = trackIdentityKey(bareTitle(title), t.track, t.disc);
      entry = {
        disc: t.disc ?? 1,
        track: t.track ?? null,
        titleKeys: bare === identity ? [identity] : [identity, bare],
        norm: normalizeTrackTitle(title, t.track),
        unindexed,
      };
      seenTracks.set(seen, entry);
      acc.tracks.push(entry);
    }
    // A song moved by its own correction lands where `resolveTags` puts it: the
    // album correction first, then the song's. Recorded per file, before the
    // copies collapse, so the answer does not depend on which copy is read first.
    // It still counts in its own album too, which only ever blocks more.
    if (songFix && (songFix.artist != null || songFix.album != null)) {
      const albumFix = overrides?.get(albumId);
      const artist = songFix.artist ?? albumFix?.artist ?? albumArtist;
      const name = songFix.album ?? albumFix?.album ?? album;
      const dest = albumIdFor(aliasOf(artist), name);
      if (dest !== destinationOf(acc)) strays.set(dest, [...(strays.get(dest) ?? []), entry]);
    }
  }
  const plan = planAlbumFolds([...albums.values()], canonicalWhole, {
    aliasOf,
    foldsOnly,
    destinationOf,
    strays,
    // Selection keys an album by the id its corrections mint, before aliases.
    canonicalOf: selection.canonicalByAlbum
      ? (a) => {
          const fix = overrides?.get(a.albumId);
          return selection.canonicalByAlbum!.get(
            albumIdFor(fix?.artist ?? a.artist, fix?.album ?? a.album),
          );
        }
      : undefined,
    // The row a fragment is stored under: its id after aliases.
    keep: selection.curatedRows
      ? (a) => selection.curatedRows!.has(albumIdFor(aliasOf(a.artist), a.album))
      : undefined,
  });
  return {
    folds: new Map(plan.folds.map((f) => [f.fromAlbumId, f.toArtist])),
    albumFolds: plan.folds,
    blockedFolds: plan.blocked,
    filesOf,
  };
}

/**
 * The folds a build applies, with the alias lookup it mints ids through: the one
 * place both `buildLibrary` and the audit's keeper search get them, so the audit
 * resolves a file to exactly the album a full scan would put it in.
 */
export function planLibraryFolds(
  tracks: readonly ScannedTrack[],
  overrides: ReadonlyMap<string, MetadataOverrideValue> | undefined,
  authority: SplitAuthority,
  genreOverrides: OverrideIndex,
  opts: {
    foldsOnly?: ReadonlySet<string>;
    canonicalByAlbum?: ReadonlyMap<string, string[]>;
    knownRelPaths?: ReadonlySet<string>;
    curatedRows?: ReadonlySet<string>;
  } = {},
): ReturnType<typeof planTrackFolds> & { aliasOf: (name: string) => string } {
  const aliasOf = (name: string): string =>
    authority.aliases.get(normalizeArtistForGrouping(name)) ?? name;
  const plan = planTrackFolds(
    tracks,
    overrides,
    authority.canonicalWhole,
    // An album-scoped genre decision is keyed on the album a fold would dissolve.
    (artist, album) => genreOverrides.album.has(albumGroupKey(aliasOf(artist), album)),
    aliasOf,
    opts.foldsOnly,
    {
      canonicalByAlbum: opts.canonicalByAlbum,
      knownRelPaths: opts.knownRelPaths,
      curatedRows: opts.curatedRows,
    },
  );
  return { ...plan, aliasOf };
}

/**
 * Reduce a flat track list to a clean, consumable set: one best-quality file per
 * track per album. Groups by the same album id the scanner mints (so cross-folder
 * editions dedupe together), then defers to `selectAlbumTracks` — which keys to
 * the canonical Lidarr tracklist when `canonicalByAlbum` has one (dropping foreign
 * rips) and otherwise collapses format-duplicates by title. Pure.
 *
 * `knownRelPaths` (the files the library already holds) is forwarded so the
 * canonical list only ever governs admission — see `selectAlbumTracks` (#776).
 */
export function selectLibraryTracks(
  tracks: ScannedTrack[],
  canonicalByAlbum?: Map<string, string[]>,
  overrides?: ReadonlyMap<string, MetadataOverrideValue>,
  knownRelPaths?: ReadonlySet<string>,
  folds?: AlbumFoldMap,
): ScannedTrack[] {
  return selectLibraryTracksDetailed(tracks, canonicalByAlbum, overrides, knownRelPaths, folds)
    .kept;
}

/** {@link selectLibraryTracks} plus the exact duplicates it collapsed (#1479). */
export function selectLibraryTracksDetailed(
  tracks: ScannedTrack[],
  canonicalByAlbum?: Map<string, string[]>,
  overrides?: ReadonlyMap<string, MetadataOverrideValue>,
  knownRelPaths?: ReadonlySet<string>,
  folds?: AlbumFoldMap,
): {
  kept: ScannedTrack[];
  sameTrackDuplicates: Array<{ relPath: string; keptRelPath: string }>;
} {
  const byAlbum = new Map<
    string,
    Array<{
      track: ScannedTrack;
      relPath: string;
      title: string;
      suffix: string;
      bitRate: number;
      disc: number | null;
      trackNumber: number | null;
    }>
  >();
  for (const t of tracks) {
    const { albumArtist, album, title } = resolveTags(t, overrides, folds);
    const albId = albumIdFor(albumArtist, album);
    const arr = byAlbum.get(albId) ?? [];
    // `disc` rides along because album identity collapses discs, so it is the
    // only thing separating one album's repeated titles (issue #747).
    arr.push({
      track: t,
      relPath: t.relPath,
      title,
      suffix: t.suffix,
      bitRate: t.bitRate,
      disc: t.disc ?? null,
      // Tagged track number, so `selectAlbumTracks` can tell a leading digit
      // that IS the track's own prefix from one that's part of the title (#1089).
      trackNumber: t.track ?? null,
    });
    byAlbum.set(albId, arr);
  }
  const kept: ScannedTrack[] = [];
  const sameTrackDuplicates: Array<{ relPath: string; keptRelPath: string }> = [];
  for (const [albId, group] of byAlbum) {
    const sel = selectAlbumTracksDetailed(group, canonicalByAlbum?.get(albId), knownRelPaths);
    for (const k of sel.kept) kept.push(k.track);
    for (const [loser, winner] of sel.supersededBy) {
      if (
        trackIdentityKey(loser.title, loser.trackNumber, loser.disc) ===
        trackIdentityKey(winner.title, winner.trackNumber, winner.disc)
      )
        sameTrackDuplicates.push({ relPath: loser.relPath, keptRelPath: winner.relPath });
    }
  }
  return { kept, sameTrackDuplicates };
}

/**
 * For each unindexed path, the indexed song that serves it: same album (as the
 * scanner resolves it from cached tags + overrides) and same
 * `trackIdentityKey`. The audit's cross-folder counterpart of the scan's
 * `sameTrackDuplicates` — the selector dedupes by album, not folder, so a
 * folder-scoped twin check calls a by-design drop an orphan (#1479). A path
 * with no cache row or no such keeper is absent from the result.
 */
export function findSameAlbumKeepers(
  db: Database,
  unindexedRelPaths: readonly string[],
  /** Every audio path the caller's disk walk found. An indexed row whose file is
   *  not among them neither takes part in a fold nor serves as a keeper. */
  onDisk?: ReadonlySet<string>,
): Map<string, string> {
  const out = new Map<string, string>();
  if (unindexedRelPaths.length === 0) return out;
  const overrides = loadOverrides(db);
  const indexed = db
    .query<
      { album_id: string; title: string; track: number | null; disc: number | null; path: string },
      []
    >('SELECT album_id, title, track, disc, path FROM library_songs WHERE path IS NOT NULL')
    .all()
    .filter((r) => !onDisk || onDisk.has(r.path));
  /** Files on disk as the audit knows them: the indexed ones and the ones it found unindexed. */
  const live = new Set([...unindexedRelPaths, ...indexed.map((r) => r.path)]);
  const cache = loadScanCache(db, [...live]);
  // The album a full scan would put each file in: folds planned over the live
  // files' cached tags (a fold is relational; a cache row can outlive its file,
  // and a full scan never sees it), then aliases and corrections, as
  // `buildLibrary` applies them.
  const { folds, aliasOf } = planLibraryFolds(
    [...cache.values()].map((e) => e.track),
    overrides,
    loadSplitAuthority(db),
    loadGenreOverrides(db),
  );
  const resolvedAlbum = (t: ScannedTrack): string => {
    const { albumArtist, album } = resolveTags(t, overrides, folds);
    return albumIdFor(aliasOf(albumArtist), album);
  };
  // Indexed songs go in under that album too, not the id stored by an earlier
  // scan: a fold the current plan blocks must not leave a keeper behind.
  const byAlbum = new Map<string, Map<string, string>>();
  for (const r of indexed) {
    const t = cache.get(r.path)?.track;
    const albumId = t ? resolvedAlbum(t) : r.album_id;
    const keys = byAlbum.get(albumId) ?? new Map<string, string>();
    const k = trackIdentityKey(r.title, r.track, r.disc);
    if (!keys.has(k)) keys.set(k, r.path);
    byAlbum.set(albumId, keys);
  }
  for (const p of unindexedRelPaths) {
    const t = cache.get(p)?.track;
    if (!t) continue;
    const { title } = resolveTags(t, overrides, folds);
    const keeper = byAlbum.get(resolvedAlbum(t))?.get(trackIdentityKey(title, t.track, t.disc));
    if (keeper && keeper !== p) out.set(p, keeper);
  }
  return out;
}

/**
 * Pure aggregation: turn a flat list of scanned tracks into canonical album /
 * song / artist / genre rows. No IO — directly unit-testable. Tracks are first
 * passed through `selectLibraryTracks` so the built library is always a clean
 * one-best-file-per-track view (see that helper + `selectAlbumTracks`).
 */
/** What a scoped re-bucket rebuilt; the caller reclassifies `albumIds`. */
export interface RebucketResult {
  songs: number;
  albumIds: string[];
  /**
   * False when a folder went unread: the fix applied to every track it could
   * place, while tracks whose album was already decided otherwise kept their rows.
   * The stored decision reaches those at the next complete scan.
   */
  complete: boolean;
}

export function buildLibrary(
  tracks: ScannedTrack[],
  canonicalByAlbum?: Map<string, string[]>,
  overrides?: ReadonlyMap<string, MetadataOverrideValue>,
  authority: SplitAuthority = emptyAuthority(),
  genreCtx: GenreContext = emptyGenreContext(),
  genreOverrides: OverrideIndex = emptyOverrideIndex(),
  knownRelPaths?: ReadonlySet<string>,
  /** `foldsOnly` limits folds to those already in effect: a scan whose walk
   *  missed folders cannot see every owner, and a new fold decided on partial
   *  evidence would delete the fragment's row. See `LibraryScanner.pinnedTracks`.
   *  `curatedRows` keeps those stored album rows from being folded away: a partial
   *  scan cannot see an owner no scan has indexed yet. */
  options: { foldsOnly?: ReadonlySet<string>; curatedRows?: ReadonlySet<string> } = {},
): BuiltLibrary {
  // Planned over every file read, before selection: which albums are a fragment
  // of another is a fact about the tags, and selection must already group a
  // fragment's tracks with the album they belong to.
  const { folds, albumFolds, blockedFolds, aliasOf, filesOf } = planLibraryFolds(
    tracks,
    overrides,
    authority,
    genreOverrides,
    {
      foldsOnly: options.foldsOnly,
      canonicalByAlbum,
      knownRelPaths,
      curatedRows: options.curatedRows,
    },
  );
  /** Raw fragment id → the album its tracks were built into. */
  const landed = new Map<string, { albumId: string; artist: string; album: string }>();
  const selection = selectLibraryTracksDetailed(
    tracks,
    canonicalByAlbum,
    overrides,
    knownRelPaths,
    folds,
  );
  tracks = selection.kept;

  // Genre context: the caller's loaded vocabulary/aliases (db-settled display
  // casing wins) merged over the in-batch vocabulary, so the `/` rule and
  // casing normalization work on a fresh db and on incremental batches alike.
  const gctx: GenreContext = {
    aliases: genreCtx.aliases,
    known: new Map([...buildKnownFromRaw(tracks.map((t) => t.genre)), ...genreCtx.known]),
  };

  // Pass 1: assemble the split authority. A compound like "Bob Marley, Peter Tosh" is
  // split into individual artists ONLY when every part is confirmed; otherwise it is
  // kept whole (never mangle a band name). Confirmations come from (a) the caller's
  // DB-loaded authority (whole-library atomic names + Lidarr/MB decisions) and (b) any
  // *atomic* artist string in this batch — a compound never confirms itself. This is
  // the fix for the old self-defeating guard that added the compound strings verbatim
  // to the known set, so nothing ever split.
  // MBID-derived alias map: a spelling variant is rewritten to its canonical spelling
  // BEFORE any id is minted, so "Snoop Dog" and "Snoop Dogg" collapse into one entity
  // (artistIdFor is a pure string hash and would otherwise mint two). See
  // deriveMbidAliases — aliases exist only on MBID equality, never fuzzy matching.
  const aliasFix = (name: string): string =>
    authority.aliases.get(normalizeArtistForGrouping(name)) ?? name;
  // Split, then canonicalize each credit's spelling too (a member can be a variant).
  const splitCredits = (raw: string): ArtistCredit[] =>
    splitArtists(raw, known).map((c) => ({ ...c, name: aliasFix(c.name) }));
  // What the file lists outranks a guess from the credit's text, but never a decision.
  const creditsOf = (t: ScannedTrack, credit: string): ArtistCredit[] => {
    const fromText = splitCredits(credit);
    const key = normalizeArtistForGrouping(primaryCredit(credit));
    const decided = canonicalWhole.has(key) || authority.explicitSplits?.has(key);
    if (!t.artistList || t.artistList.length < 2 || decided) return fromText;
    const guests = new Set(
      fromText.filter((c) => c.role === 'featuring').map((c) => artistIdFor(c.name)),
    );
    const seen = new Set<string>();
    return t.artistList.flatMap((listed) => {
      const name = aliasFix(listed);
      const id = artistIdFor(name);
      if (seen.has(id)) return [];
      seen.add(id);
      return [{ name, role: guests.has(id) ? ('featuring' as const) : ('primary' as const) }];
    });
  };

  const confirmedArtists = new Set<string>(authority.confirmedArtists);
  const canonicalWhole = authority.canonicalWhole;
  // Every alias pair is a confirmed real artist by construction (MBID-matched), so a
  // compound part written in a variant spelling still passes the split gate.
  for (const [aliasNorm, canonical] of authority.aliases) {
    confirmedArtists.add(aliasNorm);
    confirmedArtists.add(normalizeArtistForGrouping(canonical));
  }
  // The OWNER, not the credit: a compound credit ("A, B") must never be
  // confirmed as an artist in its own right, or it becomes the authority that
  // lets the next compound through the split gate (issue #817).
  confirmAtomicNames(
    tracks.flatMap((t) => {
      const { albumArtist, trackArtistOwner } = resolveTags(t, overrides, folds);
      return [aliasFix(albumArtist), aliasFix(trackArtistOwner)];
    }),
    confirmedArtists,
  );
  for (const t of tracks) {
    for (const name of t.artistList ?? []) confirmedArtists.add(normalizeArtistForGrouping(name));
  }
  const known = { confirmedArtists, canonicalWhole, explicitSplits: authority.explicitSplits };
  // An album credited to a list owns under its first known member, so the compound row
  // owns nothing and the album floor hides it; null when the credit does not split (#1804).
  const listOwner = (credit: string): string | null => {
    const primaries = splitCredits(credit).filter((c) => c.role === 'primary');
    if (primaries.length < 2) return null;
    return (primaries.find((c) => isKnownMember(c.name, known)) ?? primaries[0]!).name;
  };

  // Pass 2: build songs, albums, artists, and artist-link join rows.
  const songs: SongRow[] = [];
  const songArtistLinks: ArtistLink[] = [];
  /** First spelling of each credited artist, so a credit-only artist gets a row. */
  const creditedNames = new Map<string, string>();
  const albumArtistLinks: ArtistLink[] = [];
  const songGenreLinks: SongGenreLink[] = [];
  const genreAcc = new Map<string, { display: string; songs: number; albums: Set<string> }>();
  const albumAcc = new Map<
    string,
    {
      id: string;
      /** Every album-artist spelling seen, reduced by `pickDisplayName` (#958).
       *  Its sibling `names` has always been reduced; `artist` was not. */
      artists: string[];
      artistId: string;
      /** The member a list credit is owned under, which names its row (#1804). */
      ownerName: string | null;
      names: string[];
      songCount: number;
      duration: number;
      years: number[];
      genres: string[];
      /** Each track's *primary* genre (position 0), reduced to the album's
       *  most-common one — a stable label, unlike first-seen (issue #222). */
      primaryGenres: (string | null)[];
      createdMs: number;
      coverArt: string;
      splitCredits: ArtistCredit[];
    }
  >();

  for (const t of tracks) {
    const { album, title, year, ...rawArtists } = resolveTags(t, overrides, folds);
    const albumArtist = aliasFix(rawArtists.albumArtist);
    const trackArtist = aliasFix(rawArtists.trackArtist);
    const trackArtistOwner = aliasFix(rawArtists.trackArtistOwner);
    const albumArtistId = artistIdFor(albumArtist);
    const albumOwner = listOwner(albumArtist);
    // `artist` carries the credit, `artist_id` the ownership key — the whole
    // point of #817. On a non-VA album the owner IS the album artist, so this
    // resolves to `albumArtistId`; on a compilation it is the real performer.
    const trackArtistId = artistIdFor(trackArtistOwner);
    const albId = albumIdFor(albumArtist, album);
    if (folds.size > 0) {
      const raw = resolveTags(t);
      const rawId = albumIdFor(raw.albumArtist, raw.album);
      if (folds.has(rawId)) {
        if (!landed.has(rawId)) landed.set(rawId, { albumId: albId, artist: albumArtist, album });
      }
    }
    const id = songId(t.relPath);
    const created = new Date(t.mtimeMs).toISOString();
    // Tag-derived set first, then any override REPLACES its primary (the tag
    // genres it doesn't already carry are kept after it). Overrides are keyed
    // on the same strings the ids above are minted from, so nothing extra has
    // to be threaded through here.
    // The override's own genres go back through the alias table too (#1078):
    // otherwise an override carrying an aliased value re-inserts it verbatim.
    const genres = splitGenres(
      applyGenreOverride(
        genreOverrides,
        {
          songId: id,
          albumKey: albumGroupKey(albumArtist, album),
          artistKey: normalizeArtistForGrouping(albumArtist),
        },
        splitGenres(t.genre, gctx),
      ),
      gctx,
    );
    for (let i = 0; i < genres.length; i++) {
      songGenreLinks.push({ songId: id, genre: genres[i]!, position: i });
      const key = genreKey(genres[i]!);
      const g = genreAcc.get(key) ?? { display: genres[i]!, songs: 0, albums: new Set<string>() };
      g.songs += 1;
      g.albums.add(albId);
      genreAcc.set(key, g);
    }

    // A compound owner that split keeps no artist row of its own, and radio counts
    // a song under this id, so the song belongs to the compound's first artist (#1526).
    const ownerCredits = splitCredits(trackArtistOwner);

    songs.push({
      id,
      albumId: albId,
      title,
      artist: trackArtist,
      artistId: ownerCredits.length > 1 ? artistIdFor(ownerCredits[0]!.name) : trackArtistId,
      albumArtist,
      albumArtistId,
      track: t.track ?? null,
      disc: t.disc ?? null,
      duration: t.duration,
      year: year ?? null,
      genre: genres[0] ?? null,
      composer: t.composer ?? null,
      conductor: t.conductor ?? null,
      work: t.work ?? null,
      movement: t.movement ?? null,
      movementNumber: t.movementNumber ?? null,
      bpm: t.bpm ?? null,
      key: t.key ?? null,
      energy: t.energy ?? null,
      loudness: t.loudness ?? null,
      danceability: t.danceability ?? null,
      valence: t.valence ?? null,
      acousticness: t.acousticness ?? null,
      instrumental: t.instrumental ?? null,
      mood: t.mood ?? null,
      coverArt: id,
      path: t.relPath,
      size: t.size,
      bitRate: t.bitRate,
      sampleRate: t.sampleRate ?? null,
      bitDepth: t.bitDepth ?? null,
      channels: t.channels ?? null,
      suffix: t.suffix,
      contentType: t.contentType,
      hasEmbeddedArt: t.hasEmbeddedArt == null ? null : t.hasEmbeddedArt ? 1 : 0,
      created,
    });

    // `library_song_artists` means *confirmed performers*, so it must never be
    // the door a compound sneaks an artist row in through. `splitCredits` is
    // confirmation-gated: an unknown collaborator leaves the credit whole, and
    // linking that whole string would mint an `album_count = 0` artist named
    // "Green Velvet, Riva Starr", a phantom that search and links would surface.
    // *Unshakable* alone has 13 collaborators, i.e. up to 13 of them (issue #817).
    //
    // So an unsplit credit that is not already the owner falls back to the owner.
    // Nothing is lost: the verbatim credit still lives in `library_songs.artist`,
    // and once the collaborator is independently in the library the gate opens
    // and the real split lands on the next scan.
    const trackCredits = creditsOf(t, trackArtist);
    const credited =
      trackCredits.length === 1 && artistIdFor(trackCredits[0]!.name) !== trackArtistId
        ? [{ name: trackArtistOwner, role: trackCredits[0]!.role }]
        : trackCredits;
    for (let i = 0; i < credited.length; i++) {
      if (!creditedNames.has(artistIdFor(credited[i]!.name))) {
        creditedNames.set(artistIdFor(credited[i]!.name), credited[i]!.name);
      }
      songArtistLinks.push({
        parentId: id,
        artistId: artistIdFor(credited[i]!.name),
        role: credited[i]!.role,
        position: i,
      });
    }

    const acc = albumAcc.get(albId);
    if (acc) {
      // Collected, not pinned: `artist` used to be seeded from the first-walked
      // track and never revisited, while every sibling field was reconciled
      // (issue #958). `readdir` imposes no order, so the displayed spelling was
      // arbitrary — and unstable, because a one-file incremental scan re-elected
      // it from that batch alone.
      acc.artists.push(albumArtist);
      acc.names.push(album);
      acc.songCount += 1;
      acc.duration += t.duration;
      if (year != null) acc.years.push(year);
      acc.genres.push(...genres);
      acc.primaryGenres.push(genres[0] ?? null);
      if (t.mtimeMs > acc.createdMs) acc.createdMs = t.mtimeMs;
    } else {
      albumAcc.set(albId, {
        id: albId,
        artists: [albumArtist],
        artistId: albumOwner ? artistIdFor(albumOwner) : albumArtistId,
        ownerName: albumOwner,
        names: [album],
        songCount: 1,
        duration: t.duration,
        years: year != null ? [year] : [],
        genres: [...genres],
        primaryGenres: [genres[0] ?? null],
        createdMs: t.mtimeMs,
        coverArt: albId,
        splitCredits: splitCredits(albumArtist),
      });
    }
  }

  const albums: AlbumRow[] = [];
  const artistAcc = new Map<
    string,
    {
      id: string;
      /** Every spelling seen at this rank, resolved by `pickDisplayName`. */
      names: string[];
      /** Highest provenance rank contributing to `names` (higher wins). */
      rank: number;
      albums: Set<string>;
      coverArt: string | null;
    }
  >();

  /**
   * `name` used to be written only when the row was CREATED, so a collaboration
   * credit walked early could name an artist for the whole library (#958).
   * Spellings are collected instead, and a higher-ranked provenance discards the
   * lower-ranked ones outright rather than voting against them.
   */
  function ensureArtist(artistId: string, name: string, albumId?: string, rank = 0) {
    const ar = artistAcc.get(artistId);
    if (!ar) {
      artistAcc.set(artistId, {
        id: artistId,
        names: [name],
        rank,
        albums: albumId ? new Set([albumId]) : new Set(),
        coverArt: artistId,
      });
      return;
    }
    if (albumId) ar.albums.add(albumId);
    if (rank > ar.rank) {
      ar.rank = rank;
      ar.names = [name];
    } else if (rank === ar.rank) {
      ar.names.push(name);
    }
  }

  for (const a of albumAcc.values()) {
    const name = a.names.reduce((x, y) => (y.length < x.length ? y : x));
    albums.push({
      id: a.id,
      name,
      // `artistId` is unaffected: every candidate mints the same id by
      // construction (`normalizeArtistForGrouping` folds case and accents), so
      // this is purely which spelling is DISPLAYED. Measured 0/294 id divergence.
      artist: pickDisplayName(a.artists),
      artistId: a.artistId,
      coverArt: a.coverArt,
      songCount: a.songCount,
      duration: a.duration,
      year: a.years.length ? Math.min(...a.years) : null,
      // Most-common primary genre across the album's tracks (issue #222): a
      // stable label, unlike the previous `genres[0]` which was whichever genre
      // the first-processed track happened to carry first.
      genre: mostCommonGenre(a.primaryGenres),
      created: new Date(a.createdMs).toISOString(),
    });

    // Primary album artist (backward-compat single column). Rank 1: an
    // album-primary credit outranks a split credit off a compound string, which
    // is what mis-named Cultura Profética — 126 of its 126 song tags are
    // accented, and the row was named from a split of
    // "Flor De Toloache; John Legend; Cultura Profetica".
    ensureArtist(a.artistId, a.ownerName ?? pickDisplayName(a.artists), a.id, 1);
    if (a.ownerName) ensureArtist(artistIdFor(a.artists[0]!), pickDisplayName(a.artists));

    // Multi-artist join rows for this album
    for (let i = 0; i < a.splitCredits.length; i++) {
      const credit = a.splitCredits[i];
      const creditId = artistIdFor(credit.name);
      albumArtistLinks.push({
        parentId: a.id,
        artistId: creditId,
        role: credit.role,
        position: i,
      });
      ensureArtist(creditId, credit.name, a.id);
    }
  }

  // Ensure all song-level split artists have rows too.
  for (const [artistId, name] of creditedNames) {
    if (!artistAcc.has(artistId)) ensureArtist(artistId, name);
  }

  const artists: ArtistRow[] = [...artistAcc.values()].map((a) => {
    const name = pickDisplayName(a.names);
    return {
      id: a.id,
      name,
      albumCount: a.albums.size,
      coverArt: a.coverArt,
      // A compound that splits keeps its row (songs/albums key its id) but is
      // flagged so the grid shows only the member artists as tiles.
      splitCompound: splitCredits(name).filter((c) => c.role === 'primary').length > 1,
    };
  });

  // Genre aggregate over the FULL set (a song counts under every genre it
  // has), accumulated in the track loop above.
  const genres: GenreRow[] = [...genreAcc.values()].map((g) => ({
    name: g.display,
    songCount: g.songs,
    albumCount: g.albums.size,
  }));

  return {
    songs,
    albums,
    artists,
    genres,
    songArtists: songArtistLinks,
    albumArtists: albumArtistLinks,
    songGenres: songGenreLinks,
    sameTrackDuplicates: selection.sameTrackDuplicates,
    albumFolds: albumFolds.map((f) => ({
      ...f,
      fromRowId: albumIdFor(aliasOf(f.fromArtist), f.album),
      landsIn: landed.get(f.fromAlbumId) ?? null,
      // Every file, the duplicates selection drops included: each may hold a row.
      songIds: (filesOf.get(f.fromAlbumId) ?? []).map(songId),
    })),
    blockedFolds,
  };
}

export interface ScanResult {
  durationMs: number;
  albums: number;
  songs: number;
  artists: number;
  genres: number;
  removedAlbums: number;
  removedSongs: number;
  /** Songs whose row already held what the scan read — stamped, not rewritten (#1309). */
  unchangedSongs: number;
}

/**
 * `buildLibrary` on a worker thread, for the whole-library build a full scan
 * does (#1313). A worker that fails falls back to the same call inline: a slow
 * boot beats a scan that never completes.
 */
export async function buildLibraryOffThread(
  args: Parameters<typeof buildLibrary>,
  workerUrl = new URL('./build-library-worker.ts', import.meta.url).href,
): Promise<BuiltLibrary> {
  const worker = new Worker(workerUrl);
  try {
    return await new Promise<BuiltLibrary>((resolve, reject) => {
      worker.onmessage = (
        e: MessageEvent<{ ok: boolean; built?: BuiltLibrary; error?: string }>,
      ) => (e.data.ok ? resolve(e.data.built!) : reject(new Error(e.data.error ?? 'build failed')));
      worker.onerror = (e) => reject(new Error(e.message));
      worker.postMessage(args);
    });
  } catch (err) {
    log.warn({ err }, 'buildLibrary worker failed — building on the main thread');
    return buildLibrary(...args);
  } finally {
    worker.terminate();
  }
}

/**
 * What a write path read, and therefore what it may decide (issue #2123). Every
 * scanner write path — `scanFullNow`, `scanPaths`, `reconcileAlbums`,
 * `rebucketArtists` — builds from `tracks` and `buildOptions` alone and persists
 * through `persistEvidence`, so the incomplete-evidence rules live here and in
 * those two methods, not in four call sites that each have to remember them.
 * `library-scanner.evidence.test.ts` runs every rule against every path.
 */
interface Evidence {
  /** `full` walked the whole music dir; `partial` read a batch and its fold siblings. */
  scope: 'full' | 'partial';
  /** What to build from: everything read, less the pinned tracks on incomplete evidence. */
  tracks: ScannedTrack[];
  /** `foldsOnly` (none new) on incomplete evidence; `curatedRows` on any partial scan. */
  buildOptions: { foldsOnly?: ReadonlySet<string>; curatedRows?: ReadonlySet<string> };
  /** Every folder listed and every listed file stat'd (a vanished one counts as gone). */
  complete: boolean;
  /** The stored tracks left out of the build, by path: they keep their rows as stored. */
  pinned: ReadonlySet<string>;
  /** Whether a row may be deleted for a file missing from disk. */
  mayPrune: boolean;
}

/**
 * Native library scanner — replaces NavidromeSyncer. Walks the music dir,
 * reads tags with music-metadata, and writes the canonical library_* tables
 * directly. Synchronous-from-the-caller's-view (no async external scanner), so
 * the whole class of Navidrome scan-timing races disappears.
 *
 * The UI reads only from these tables, so curation columns (hidden,
 * classification, manual_override, starred) are keyed on the stable id and
 * preserved across rescans.
 */
export class LibraryScanner {
  constructor(
    private musicDir: string,
    private db: Database,
    /** Reserved top-level names. Derived from config by the caller so the dir
     *  the organizer writes to is the dir the walk skips. */
    private reserved: ReadonlySet<string> = reservedDirsFor(),
    /** Directory reader, injectable for testing (issue #1532). */
    private readdirFn: typeof readdir = readdir,
    /** File stat, injectable for testing: tests run as root, which no mode bit stops. */
    private statFn: typeof stat = stat,
  ) {}

  /** Full scans and scoped re-buckets take turns: a scan builds from authority
   *  it loaded up front, so a fix persisted mid-build would be overwritten. */
  private queue: Promise<unknown> = Promise.resolve();

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Full rescan: walk the whole music dir and reconcile the library tables. */
  async scanFull(): Promise<ScanResult> {
    return this.exclusive(() => this.scanFullNow());
  }

  private async scanFullNow(): Promise<ScanResult> {
    const startedAt = Date.now();
    const files = await this.walk(this.musicDir, true);
    const unstatable: string[] = [];
    const read = await this.readTracks(files, 'all', unstatable);
    // A file listed but not stat-able is as unread as a folder that would not list.
    const evidence = this.assessEvidence(
      read,
      [...this.unreadableDirs, ...unstatable],
      'full',
      'full scan',
    );
    const { pinned } = evidence;
    const built = await buildLibraryOffThread([
      evidence.tracks,
      this.canonicalByAlbum(),
      loadOverrides(this.db),
      loadSplitAuthority(this.db),
      loadGenreContext(this.db),
      loadGenreOverrides(this.db),
      this.knownRelPaths(),
      evidence.buildOptions,
    ]);
    // Counted before the prune removes them: indexed songs this scan drops
    // because a same-track keeper now serves their file (#2061).
    const notSelectedRows = evidence.mayPrune ? this.countIndexedSameTrackDuplicates(built) : 0;
    const result = this.persistEvidence(built, startedAt, evidence);
    await this.restampArt(built.albums.map((a) => a.id));
    const recovered = this.recoverPresentOrphanedCacheRows(files);
    if (recovered > 0)
      log.info({ recovered }, 'cleared orphaned_at on scan-cache rows still on disk');
    this.recordUnindexedFiles(
      pinned.size === 0
        ? files
        : files.filter((f) => !pinned.has(relative(this.musicDir, f).split(sep).join('/'))),
      built,
    );
    this.recordSameTrackDuplicates(built, notSelectedRows);
    log.info({ ...result, walkIncomplete: !evidence.complete }, 'Full scan complete');
    optimizeDatabase(this.db);
    return result;
  }

  /**
   * Map album id → canonical Lidarr track titles, drawn from recorded album jobs.
   * Lets the scanner present exactly the album Lidarr proposes: one best file per
   * canonical track, foreign/mislabeled rips excluded. Prefers the fullest list
   * when an album has multiple jobs.
   */
  private canonicalByAlbum(): Map<string, string[]> {
    const map = new Map<string, string[]>();
    // `album_jobs` UNION the unified `acquisition_jobs` (also carries canonical
    // tracklists for track-search grabs) via the shared job-store helper — it
    // parses the JSON and degrades to [] when the tables are absent.
    for (const { artistName, albumTitle, canonicalTracks } of jobCanonicalTracklists(this.db)) {
      const id = albumIdFor(artistName, albumTitle);
      const prev = map.get(id);
      if (!prev || canonicalTracks.length > prev.length) map.set(id, canonicalTracks);
    }
    return map;
  }

  /**
   * What a full scan would build from the cached tags, without touching anything.
   * `keep` drops cache rows a live scan would not see (a file deleted since the
   * last scan): a full scan plans only from what its walk finds.
   */
  previewFullBuild(keep?: (relPath: string) => boolean): BuiltLibrary {
    const tracks = [...loadScanCache(this.db).values()]
      .map((e) => e.track)
      .filter((t) => !keep || keep(t.relPath));
    return buildLibrary(
      tracks,
      this.canonicalByAlbum(),
      loadOverrides(this.db),
      loadSplitAuthority(this.db),
      loadGenreContext(this.db),
      loadGenreOverrides(this.db),
      this.knownRelPaths(),
    );
  }

  /**
   * Relative paths the library already holds. Passed to `buildLibrary` so a
   * pinned canonical tracklist only governs which NEW files are admitted — a
   * file we already own is never dropped as "foreign" just because a curator
   * corrected its title out of `titlesOverlap` range (issue #776).
   */
  private knownRelPaths(among?: readonly ScannedTrack[]): Set<string> {
    const out = new Set<string>();
    if (!among) {
      for (const r of this.db
        .query<{ path: string }, []>('SELECT path FROM library_songs WHERE path IS NOT NULL')
        .all())
        out.add(r.path);
      return out;
    }
    // buildLibrary only asks about the tracks it was given (#1309).
    const paths = among.map((t) => t.relPath);
    for (let i = 0; i < paths.length; i += 400) {
      const chunk = paths.slice(i, i + 400);
      for (const r of this.db
        .query<{ path: string }, string[]>(
          `SELECT path FROM library_songs WHERE path IN (${chunk.map(() => '?').join(',')})`,
        )
        .all(...chunk))
        out.add(r.path);
    }
    return out;
  }

  /**
   * The tracks a scan that could not read every folder must leave exactly as
   * stored: those whose stored album differs from the one their tags alone make
   * (after aliases). That is a fold in effect, a correction, or a retag; on partial
   * evidence none of them is re-decided, so each keeps its row and destination.
   */
  private pinnedTracks(tracks: readonly ScannedTrack[]): Set<string> {
    const out = new Set<string>();
    if (tracks.length === 0) return out;
    const aliases = loadSplitAuthority(this.db).aliases;
    const stored = new Map<string, string>();
    const ids = tracks.map((t) => songId(t.relPath));
    for (let i = 0; i < ids.length; i += 400) {
      const chunk = ids.slice(i, i + 400);
      for (const r of this.db
        .query<{ id: string; album_id: string }, string[]>(
          `SELECT id, album_id FROM library_songs WHERE id IN (${chunk.map(() => '?').join(',')})`,
        )
        .all(...chunk))
        stored.set(r.id, r.album_id);
    }
    for (const t of tracks) {
      const was = stored.get(songId(t.relPath));
      if (!was) continue;
      const raw = resolveTags(t);
      const artist = aliases.get(normalizeArtistForGrouping(raw.albumArtist)) ?? raw.albumArtist;
      if (was !== albumIdFor(artist, raw.album)) out.add(t.relPath);
    }
    return out;
  }

  /**
   * Album rows a person has curated: a star, a manual classification, artwork,
   * a user's star, or an open curation flag. The same criteria the joint-credits
   * dry run reports as a fold's loss.
   */
  private curatedAlbumIds(): Set<string> {
    return new Set(
      this.db
        .query<{ id: string }, []>(
          `SELECT a.id FROM library_albums a
            WHERE a.starred IS NOT NULL OR a.manual_override != 0
               OR EXISTS (SELECT 1 FROM library_artwork w WHERE w.id = a.id)
               OR EXISTS (SELECT 1 FROM user_starred_items u
                           WHERE u.item_type = 'album' AND u.item_id = a.id)
               OR EXISTS (SELECT 1 FROM curation_flags f
                           WHERE f.target_kind = 'album' AND f.target_id = a.id
                             AND f.resolved_at IS NULL)`,
        )
        .all()
        .map((r) => r.id),
    );
  }

  /** Of `albumIds`, those still holding a stored song `tracks` did not rebuild. */
  private albumsHoldingUnrebuilt(
    albumIds: readonly string[],
    tracks: readonly ScannedTrack[],
  ): Set<string> {
    const rebuilt = new Set(tracks.map((t) => t.relPath));
    return new Set(
      this.db
        .query<{ album_id: string; path: string | null }, [string]>(
          `SELECT album_id, path FROM library_songs
            WHERE album_id IN (SELECT value FROM json_each(?))`,
        )
        .all(JSON.stringify(albumIds))
        .filter((r) => r.path === null || !rebuilt.has(r.path))
        .map((r) => r.album_id),
    );
  }

  /**
   * What a write path may build from what it read (`read`), given the folders and
   * files it could not read (`failures`). The one place the incomplete-evidence
   * rules are decided (issue #2123):
   *
   * - On incomplete evidence it decides no new fold (`foldsOnly`) and leaves out
   *   every stored track whose album was already decided otherwise — folded,
   *   corrected, retagged (`pinnedTracks`) — so its row stays exactly as stored,
   *   and nothing may be pruned. Files nothing has decided yet, a just-landed
   *   download included, are still indexed: deferring them would leave the paths
   *   the acquisition seam just landed without catalog rows (#968).
   * - A partial scan, even on complete evidence, sees only stored owners: one on
   *   disk no scan has indexed is invisible to it. So it never folds away a
   *   fragment album row a person curated (`curatedRows`); a full scan decides that.
   */
  private assessEvidence(
    read: ScannedTrack[],
    failures: readonly string[],
    scope: Evidence['scope'],
    what: string,
  ): Evidence {
    const curatedRows = scope === 'partial' ? this.curatedAlbumIds() : undefined;
    const withCurated = curatedRows ? { curatedRows } : {};
    if (failures.length === 0) {
      return {
        scope,
        tracks: read,
        buildOptions: withCurated,
        complete: true,
        pinned: new Set(),
        mayPrune: true,
      };
    }
    log.warn(
      { unreadableDirs: failures.slice(0, 10), count: failures.length },
      `${what} could not read every folder — no fold is decided and nothing is pruned; already-decided tracks left as stored (#968)`,
    );
    const pinned = this.pinnedTracks(read);
    return {
      scope,
      tracks: pinned.size === 0 ? read : read.filter((t) => !pinned.has(t.relPath)),
      buildOptions: { foldsOnly: new Set<string>(), ...withCurated },
      complete: false,
      pinned,
      mayPrune: false,
    };
  }

  /**
   * `persist`, with every flag derived from the evidence. `prune` selects the
   * whole-table mode as well as the prune, so it is a complete full scan only; an
   * incomplete full scan persists like an incremental one. On incomplete evidence
   * a built album still holding a song the build left as stored (unread,
   * unstatable, pinned) merges its links instead of replacing them, or a credit
   * only that song carried would be dropped; a complete build replaces them, so a
   * retag still clears a stale credit.
   */
  private persistEvidence(built: BuiltLibrary, syncedAt: number, evidence: Evidence): ScanResult {
    const mergeAlbumLinks = evidence.complete
      ? new Set<string>()
      : this.albumsHoldingUnrebuilt(
          built.albums.map((a) => a.id),
          evidence.tracks,
        );
    return this.persist(
      built,
      syncedAt,
      evidence.scope === 'full' && evidence.mayPrune,
      mergeAlbumLinks,
    );
  }

  /**
   * Widen a partial batch to the albums a fold decision depends on, so it is
   * decided exactly as a full scan would decide it.
   *
   * A fold is relational: a fragment folds because a base exists. A batch that
   * holds only the fragment's folder would see no base and un-fold it, and one
   * that holds only a newly landed base would leave a stored fragment split until
   * the next full scan. So this adds, read from the scan cache:
   *
   * - the stored album each member of a batch album's credit would own under the
   *   same title, found by its raw id (through aliases) or by the correction that
   *   moved it, so the batch album itself is included too;
   * - each stored album of that title whose artist, or one of whose song
   *   credits, names a batch artist: a fragment already folded into another
   *   owner's album has no row of its own, only its credit.
   *
   * It repeats on what it added, so every possible owner of a fragment is in the
   * batch and the unique-owner guard decides as a full scan would.
   */
  private async withFoldSiblings(
    tracks: ScannedTrack[],
    /** The calling operation's own record of folders it could not read. */
    failures: string[],
  ): Promise<ScannedTrack[]> {
    if (tracks.length === 0) return tracks;
    const stored = this.db
      .query<{ id: string; name: string; artist: string }, []>(
        'SELECT id, name, artist FROM library_albums',
      )
      .all();
    /** Raw album id → what a correction changed its artist or title to. */
    const corrections = new Map(
      this.db
        .query<{ raw: string; artist: string | null; album: string | null }, []>(
          `SELECT raw_album_id AS raw, artist, album FROM library_metadata_overrides`,
        )
        .all()
        .map((r) => [r.raw, r]),
    );
    const storedIds = new Set(stored.map((r) => r.id));
    const aliases = new Map(
      this.db
        .query<{ alias_norm: string; canonical_name: string }, []>(
          'SELECT alias_norm, canonical_name FROM library_artist_aliases',
        )
        .all()
        .map((r) => [r.alias_norm, r.canonical_name]),
    );

    const have = new Set(tracks.map((t) => t.relPath));
    let batch = tracks;
    let fresh = tracks;
    // To a fixed point: an added album's own credits can name another owner, and
    // the unique-owner guard has to see it however long the chain is. It ends,
    // because each round adds only files the batch does not hold yet.
    while (fresh.length > 0) {
      const ids = new Set<string>();
      const wanted = new Map<string, Set<string>>();
      for (const t of fresh) {
        // Raw tags, never the stored names: a correction to the base album
        // (`Vicentico 5` → `Cinco`) must not hide it from its fragment.
        const { albumArtist, album, loose } = resolveTags(t);
        if (loose) continue;
        for (const member of creditMembers(albumArtist)) {
          const raw = albumIdFor(member, album);
          const aliased = aliases.get(normalizeArtistForGrouping(member));
          for (const id of aliased ? [raw, albumIdFor(aliased, album)] : [raw]) {
            if (storedIds.has(id)) ids.add(id);
          }
          // As `resolveTags` applies it: either name may be left as tagged.
          const fix = corrections.get(raw);
          if (fix) {
            // Then the alias, as `buildLibrary` mints the stored id from it.
            const artist = fix.artist ?? member;
            ids.add(
              albumIdFor(
                aliases.get(normalizeArtistForGrouping(artist)) ?? artist,
                fix.album ?? album,
              ),
            );
          }
        }
        const key = normalizeForGrouping(album);
        const artists = wanted.get(key);
        if (artists) artists.add(albumArtist);
        else wanted.set(key, new Set([albumArtist]));
      }
      // The other direction: a stored album of the same title whose own artist, or
      // one of whose song credits, names a batch artist. The credit is what finds
      // a compound already folded into another owner's album: it has no row.
      const sameTitle = new Map<string, Set<string>>();
      for (const row of stored) {
        const artists = wanted.get(normalizeForGrouping(row.name));
        if (!artists) continue;
        sameTitle.set(row.id, artists);
        for (const artist of artists) {
          if (memberOfCredit(row.artist, artist)) {
            ids.add(row.id);
            break;
          }
        }
      }
      if (sameTitle.size > 0) {
        for (const song of this.db
          .query<{ album_id: string; artist: string }, [string]>(
            `SELECT DISTINCT album_id, artist FROM library_songs
              WHERE album_id IN (SELECT value FROM json_each(?))`,
          )
          .all(JSON.stringify([...sameTitle.keys()]))) {
          for (const artist of sameTitle.get(song.album_id) ?? []) {
            if (memberOfCredit(song.artist, artist)) {
              ids.add(song.album_id);
              break;
            }
          }
        }
      }
      if (ids.size === 0) break;

      // Every live file in those albums' folders, not only the indexed ones: a
      // duplicate selection dropped still holds a track number the planner has to
      // see, or a partial scan folds what a full scan blocks.
      const dirs = new Set(
        this.db
          .query<{ path: string }, [string]>(
            `SELECT path FROM library_songs
              WHERE path IS NOT NULL AND album_id IN (SELECT value FROM json_each(?))`,
          )
          .all(JSON.stringify([...ids]))
          .filter((r) => !isReservedPath(r.path, this.reserved))
          .map((r) => dirname(join(this.musicDir, r.path))),
      );
      const paths: string[] = [];
      for (const dir of dirs) {
        for (const abs of await this.walk(dir, false, failures)) {
          const rel = relative(this.musicDir, abs).split(sep).join('/');
          if (!have.has(rel) && !isReservedPath(rel, this.reserved)) paths.push(rel);
        }
      }
      for (const p of paths) have.add(p);
      fresh =
        paths.length === 0
          ? []
          : await this.readTracks(
              paths.map((p) => join(this.musicDir, p)),
              'paths',
              failures,
            );
      batch = [...batch, ...fresh];
    }
    return batch;
  }

  /**
   * Incremental scan of specific just-organized files (relative paths). Adds /
   * updates only those songs and recomputes the albums they touch. Does not
   * prune — used right after a download batch lands.
   */
  async scanPaths(relPaths: string[]): Promise<void> {
    // Filter here too: a walk-only guard is one forgotten call site away from
    // the bug it exists to prevent.
    const abs = relPaths
      .filter((p) => !isReservedPath(p, this.reserved))
      .map((p) => join(this.musicDir, p));
    const failures: string[] = [];
    const read = await this.withFoldSiblings(
      await this.readTracks(abs, 'paths', failures),
      failures,
    );
    const evidence = this.assessEvidence(read, failures, 'partial', 'incremental scan');
    const { tracks } = evidence;
    if (tracks.length === 0) return;
    const built = buildLibrary(
      tracks,
      this.canonicalByAlbum(),
      loadOverrides(this.db),
      loadSplitAuthority(this.db),
      loadGenreContext(this.db),
      loadGenreOverrides(this.db),
      this.knownRelPaths(tracks),
      evidence.buildOptions,
    );
    this.persistEvidence(built, Date.now(), evidence);
    await this.restampArt(built.albums.map((a) => a.id));
    log.info({ files: tracks.length, albums: built.albums.length }, 'Incremental scan complete');
  }

  /**
   * Re-stamp these albums' on-disk art; a changed stamp bumps `cover_rev` (#1752).
   * Never fails a scan: a stamping error leaves the old stamp, so the next scan
   * retries it.
   */
  private async restampArt(albumIds: string[]): Promise<void> {
    if (albumIds.length === 0) return;
    try {
      await refreshAlbumArtStamps(this.db, this.musicDir, albumIds);
    } catch (err) {
      log.warn({ err }, 'album art stamp refresh failed');
    }
  }

  /**
   * Directories whose `readdir` failed during the CURRENT walk. Reset per walk.
   *
   * A swallowed `readdir` error used to be indistinguishable from an empty
   * directory, and the full scan's prune deletes every row whose `synced_at` is
   * stale — so one unreadable directory silently deleted every song beneath it
   * (issue #968: 496 files on disk with no library row, whole albums gone, and
   * ~150-170 more per firing of the automated pass). Orphaning is destructive to
   * visibility, so it must rest on positive evidence a file is gone; a walk that
   * did not complete has no such evidence for the paths it never reached.
   */
  private unreadableDirs: string[] = [];

  /**
   * Record how many walked files this scan left without a song row, excluding
   * exact duplicates a same-album keeper serves — the health report's
   * `disk.wronglyOrphaned` (#1479). A level computed from this scan alone, so
   * every full scan of the same state reads the same number; the old count of
   * prune-stamped rows read N on the first scan after the nightly prune and 0
   * on the next, and counted by-design duplicate drops as losses. What remains
   * is real: a fuzzy canonical binding (#1034), a title collision (#1089).
   */
  private recordUnindexedFiles(walkedAbsPaths: string[], built: BuiltLibrary): number {
    const indexed = new Set(built.songs.map((s) => s.path));
    const served = new Set(built.sameTrackDuplicates.map((d) => d.relPath));
    const unindexed = walkedAbsPaths
      .map((p) => relative(this.musicDir, p))
      .filter((p) => !indexed.has(p) && !served.has(p));
    this.db.run(
      `INSERT INTO library_sync_state (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      ['scan_cache_wrongly_orphaned', String(unindexed.length), Date.now()],
    );
    if (unindexed.length > 0)
      log.warn(
        { count: unindexed.length, sample: unindexed.slice(0, 10) },
        'files on disk with no library row and no same-track keeper',
      );
    return unindexed.length;
  }

  /** Songs with a row now whose file the selector just ruled a same-track duplicate. */
  private countIndexedSameTrackDuplicates(built: BuiltLibrary): number {
    const has = this.db.query('SELECT 1 FROM library_songs WHERE id = ?');
    return built.sameTrackDuplicates.filter((d) => has.get(songId(d.relPath))).length;
  }

  /**
   * Record, for the health report's `disk` dimension, how many walked files the
   * selector served through a same-track keeper and how many indexed songs this
   * scan pruned for that reason (#2061). Such a prune carries nothing but the
   * playlist and genre re-match, so the second number is how often a song's
   * history is dropped this way, which decides whether that path earns a carry.
   */
  private recordSameTrackDuplicates(built: BuiltLibrary, notSelectedRowsPruned: number): void {
    this.db.run(
      `INSERT INTO library_sync_state (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [
        'scan_same_track_duplicates',
        JSON.stringify({ files: built.sameTrackDuplicates.length, notSelectedRowsPruned }),
        Date.now(),
      ],
    );
  }

  /**
   * Clear `orphaned_at` on every `scan_cache` row whose file the walk just
   * found (issue #968). The nightly prune stamps any path with no song row,
   * which includes a live file the selector dropped as a duplicate; the walk
   * is the proof it is present, and clearing keeps its cached tags. Not a
   * measurement — see `recordUnindexedFiles` (#1479).
   */
  private recoverPresentOrphanedCacheRows(walkedAbsPaths: string[]): number {
    const present = new Set(walkedAbsPaths.map((p) => relative(this.musicDir, p)));
    if (present.size === 0) return 0;
    const stamped = this.db
      .query<{ path: string }, []>('SELECT path FROM scan_cache WHERE orphaned_at IS NOT NULL')
      .all()
      .filter((r) => present.has(r.path));
    if (stamped.length === 0) return 0;
    const clear = this.db.prepare('UPDATE scan_cache SET orphaned_at = NULL WHERE path = ?');
    this.db.transaction(() => {
      for (const r of stamped) clear.run(r.path);
    })();
    return stamped.length;
  }

  private async walk(
    dir: string,
    isRoot: boolean,
    /** Where an unreadable folder is recorded. A partial scan passes its own, so a
     *  full scan resetting `unreadableDirs` meanwhile cannot hide its failures. */
    failures?: string[],
  ): Promise<string[]> {
    const out: string[] = [];
    if (isRoot && !failures) this.unreadableDirs = [];
    const record = failures ?? this.unreadableDirs;
    let entries;
    try {
      entries = await this.readdirFn(dir, { withFileTypes: true });
    } catch (err) {
      // A folder that no longer exists holds nothing: its files are gone, not
      // unread, as `statFile` treats a vanished file. A stale stored folder must not
      // block every later reconcile of its album. The root is the exception: a
      // missing music dir is an unmounted share, and reading it as empty would
      // prune the whole library; a partial scan's folder under it counts as unread.
      const code = (err as NodeJS.ErrnoException).code;
      if (!isRoot && (code === 'ENOENT' || code === 'ENOTDIR') && existsSync(this.musicDir)) {
        return out;
      }
      log.warn({ err, dir }, 'walk: readdir failed');
      record.push(dir);
      return out;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        // Staging/junk is a top-level concept only: below the root, a leading
        // dot is an ordinary album title ("...And Then There Was X").
        if (isRoot && isReservedTopLevel(entry.name, this.reserved)) {
          await this.warnIfSkippedDirHoldsAudio(full, entry.name);
          continue;
        }
        out.push(...(await this.walk(full, false, record)));
      } else if (
        entry.isFile() &&
        !isHiddenFile(entry.name) &&
        AUDIO_EXTENSIONS.has(extname(entry.name).toLowerCase())
      ) {
        out.push(full);
      }
    }
    return out;
  }

  /**
   * Skipping is never silent. A dot-prefixed *artist* folder is rare but real
   * ("...And You Will Know Us by the Trail of Dead"), so a skipped directory we
   * did not name is reported with a count rather than vanishing.
   */
  private async warnIfSkippedDirHoldsAudio(full: string, name: string): Promise<void> {
    if (this.reserved.has(name)) return; // ours, expected to hold audio
    const found = await this.walk(full, false, []);
    if (found.length > 0) {
      log.warn(
        { dir: name, audioFiles: found.length },
        'skipped a dot-prefixed top-level directory that contains audio — ' +
          'rename it if this is an artist folder',
      );
    }
  }

  /**
   * Resolve a flat list of files into scanned tracks. Files whose size + mtime
   * match the scan cache reuse their stored raw tags (no parseFile); the rest
   * are tag-parsed with bounded concurrency. Order is preserved (walk order) so
   * downstream aggregation is deterministic. Newly parsed tracks are written
   * back to the cache so the next scan skips them.
   */
  private async readTracks(
    absPaths: string[],
    cacheScope: 'all' | 'paths',
    /** The caller's record of files it could not read: each one that failed `stat`. */
    failures?: string[],
  ): Promise<ScannedTrack[]> {
    const files: FileStat[] = [];
    for (const abs of absPaths) {
      const f = await this.statFile(abs);
      if (f === 'failed') failures?.push(relative(this.musicDir, abs).split(sep).join('/'));
      else if (f) files.push(f);
    }

    const cache =
      cacheScope === 'all'
        ? loadScanCache(this.db)
        : loadScanCache(
            this.db,
            files.map((f) => f.relPath),
          );
    const { hits, misses } = partitionByCache(files, cache);
    const parsed = await mapPool(misses, TAG_READ_CONCURRENCY, (f) => this.parseTrack(f));
    if (parsed.length > 0) saveScanCache(this.db, parsed);

    // Re-emit in walk order (hits + parsed merged by path) for deterministic aggregation.
    const byPath = new Map<string, ScannedTrack>();
    for (const t of hits) byPath.set(t.relPath, t);
    for (const t of parsed) byPath.set(t.relPath, t);
    return files.map((f) => byPath.get(f.relPath)).filter((t): t is ScannedTrack => t != null);
  }

  /**
   * Stat one file and compute its normalized relative path. Null when it is
   * outside the music dir or gone (a file that vanished is simply not there);
   * `'failed'` for any other error, which leaves the file unread: the caller has
   * to treat its evidence as incomplete, or a prune or a fold acts on a file it
   * never saw.
   */
  private async statFile(abs: string): Promise<FileStat | 'failed' | null> {
    let relPath = relative(this.musicDir, abs);
    if (sep !== '/') relPath = relPath.split(sep).join('/');
    if (relPath.startsWith('..')) return null;
    try {
      const st = await this.statFn(abs);
      return { abs, relPath, size: st.size, mtimeMs: st.mtimeMs };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      // Gone only while the root is there: with the share unmounted every path
      // is ENOENT, and reading that as "all deleted" would decide on nothing.
      if ((code === 'ENOENT' || code === 'ENOTDIR') && existsSync(this.musicDir)) return null;
      log.warn({ err, abs }, 'stat failed; the file counts as unread');
      return 'failed';
    }
  }

  /** Parse tags for one already-stat'd file into a raw ScannedTrack (never re-stats). */
  private async parseTrack(f: FileStat): Promise<ScannedTrack> {
    const { abs, relPath } = f;
    const suffix = extname(abs).slice(1).toLowerCase();
    const mm = await getMusicMetadata();
    let meta;
    try {
      // `skipCovers: false` so `common.picture` is populated. This runs on a
      // scan-cache MISS only — an unchanged file replays its stored tags and
      // never reaches here — so the cost is one decode per new or edited file,
      // not per scan.
      meta = mm ? await mm.parseFile(abs, { duration: true, skipCovers: false }) : undefined;
    } catch (err) {
      log.debug({ err, abs }, 'readTrack: parseFile failed; indexing with path inference only');
      meta = undefined;
    }
    const common = meta?.common;
    const format = meta?.format;
    const artists = artistFieldsFromParse(common, format);
    return {
      artistListRead: true,
      ...(artists.artistList
        ? { artistList: artists.artistList.map((a) => a.normalize('NFC')) }
        : {}),
      relPath,
      size: f.size,
      mtimeMs: f.mtimeMs,
      suffix,
      contentType: contentTypeFor(suffix),
      duration: format?.duration ? Math.round(format.duration) : 0,
      bitRate: format?.bitrate ? Math.round(format.bitrate / 1000) : 0,
      // Container technical details (no DSP — straight off the format header).
      // Some lossy formats report no bitsPerSample; a 0/absent value stores NULL.
      sampleRate:
        format?.sampleRate && format.sampleRate > 0 ? Math.round(format.sampleRate) : undefined,
      bitDepth:
        format?.bitsPerSample && format.bitsPerSample > 0 ? format.bitsPerSample : undefined,
      hasEmbeddedArt: meta ? (common?.picture?.length ?? 0) > 0 : undefined,
      channels:
        format?.numberOfChannels && format.numberOfChannels > 0
          ? format.numberOfChannels
          : undefined,
      // Every tag string is NFC-normalised HERE, at the one boundary where text
      // enters the library, so nothing downstream has to think about it (#961).
      title: nfc(common?.title),
      artist: nfc(artists.artist),
      albumArtist: nfc(common?.albumArtist),
      album: nfc(common?.album),
      track: trackNoFromParse(meta),
      disc: common?.discNumber ?? undefined,
      year: common?.year ?? undefined,
      // FULL frame array — buildLibrary's splitGenres derives the set/primary.
      genre: common?.genres?.length ? common.genres.map((g) => nfc(g) ?? g) : undefined,
      composer: nfc(joinCredits(common?.composers)),
      conductor: nfc(joinCredits(common?.conductors)),
      ...nfcWork(workTagsFromParse(common, meta?.native)),
      bpm: typeof common?.bpm === 'number' && common.bpm > 0 ? Math.round(common.bpm) : undefined,
      key: keyFromParse(common?.key, meta?.native),
      // Perceptual features live in custom Vorbis/TXXX frames — parse them from
      // the native tag map so pre-tagged files are dense from the first scan.
      ...featureTagsFromNative(meta?.native, common?.mood),
    };
  }

  /**
   * Write the built library to sqlite. On a full scan, prune rows whose paths
   * no longer exist. Curation columns are preserved by ON CONFLICT updates that
   * never touch hidden/classification/manual_override/starred.
   */
  persist(
    built: BuiltLibrary,
    syncedAt: number,
    prune: boolean,
    /** Albums whose links are merged, not replaced: a build on incomplete evidence
     *  that left some of their songs as stored, whose credits it never saw. */
    mergeAlbumLinks: ReadonlySet<string> = new Set(),
  ): ScanResult {
    const albumStmt = this.db.prepare(`
      INSERT INTO library_albums (
        id, name, artist, artist_id, cover_art, song_count, duration,
        year, genre, created, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        artist = excluded.artist,
        artist_id = excluded.artist_id,
        cover_art = excluded.cover_art,
        song_count = excluded.song_count,
        duration = excluded.duration,
        year = excluded.year,
        genre = excluded.genre,
        created = excluded.created,
        synced_at = excluded.synced_at
    `);
    const songStmt = this.db.prepare(`
      INSERT INTO library_songs (
        id, album_id, title, artist, artist_id, album_artist, album_artist_id,
        track, disc, duration,
        year, genre, composer, conductor, work, movement, movement_number, bpm, key,
        energy, loudness, danceability, valence, acousticness, instrumental, mood,
        cover_art, path, size, bit_rate, sample_rate, bit_depth, channels, suffix, content_type,
        has_embedded_art, created, synced_at, landed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        album_id = excluded.album_id,
        title = excluded.title,
        artist = excluded.artist,
        artist_id = excluded.artist_id,
        album_artist = excluded.album_artist,
        album_artist_id = excluded.album_artist_id,
        track = excluded.track,
        disc = excluded.disc,
        duration = excluded.duration,
        year = excluded.year,
        -- Keep an enriched genre when a rescan reads no genre tag. Windowed/Lidarr
        -- genre fills write the DB immediately but the file-tag write can lag; a
        -- plain genre=excluded.genre would let the frequent full scans revert the
        -- enrichment before the tag lands. A tag that DOES carry a genre still
        -- overrides. (Same durability contract as bpm/key.)
        genre = COALESCE(excluded.genre, library_songs.genre),
        -- File-derived and written only through the file tag, so the tag wins.
        composer = excluded.composer,
        conductor = excluded.conductor,
        work = excluded.work,
        movement = excluded.movement,
        movement_number = excluded.movement_number,
        -- Keep an existing (e.g. analyzed) bpm when a rescan reads no tag value.
        bpm = COALESCE(excluded.bpm, library_songs.bpm),
        -- Likewise keep an analyzed key when a rescan reads no tag value.
        key = COALESCE(excluded.key, library_songs.key),
        -- Perceptual features: same durability contract — enrichment writes the
        -- DB immediately, the file-tag write may lag or fail; never let a
        -- tag-less rescan revert them.
        energy = COALESCE(excluded.energy, library_songs.energy),
        loudness = COALESCE(excluded.loudness, library_songs.loudness),
        danceability = COALESCE(excluded.danceability, library_songs.danceability),
        valence = COALESCE(excluded.valence, library_songs.valence),
        acousticness = COALESCE(excluded.acousticness, library_songs.acousticness),
        instrumental = COALESCE(excluded.instrumental, library_songs.instrumental),
        mood = COALESCE(excluded.mood, library_songs.mood),
        cover_art = excluded.cover_art,
        path = excluded.path,
        size = excluded.size,
        bit_rate = excluded.bit_rate,
        -- Purely file-derived technical details — always re-read from the parse,
        -- no COALESCE preservation needed (unlike bpm/key/perceptual features).
        sample_rate = excluded.sample_rate,
        bit_depth = excluded.bit_depth,
        channels = excluded.channels,
        suffix = excluded.suffix,
        content_type = excluded.content_type,
        -- COALESCE, unlike its file-derived neighbours above: a cache row written
        -- before the v3 flush replays with NULL here, and overwriting a known
        -- answer with "unknown" would put the #952 metric back on a partial
        -- denominator — the exact failure it exists to fix.
        has_embedded_art = COALESCE(excluded.has_embedded_art, library_songs.has_embedded_art),
        created = excluded.created,
        synced_at = excluded.synced_at
        -- landed_at is stamped on INSERT (landing is instant: a scanned song is
        -- library-visible at once) and deliberately absent from this UPDATE SET,
        -- so the column records the FIRST scan and a rescan preserves it. It is
        -- the fillNewAlbumMetadata watermark and the recent-songs ORDER BY key.
    `);
    const artistStmt = this.db.prepare(`
      INSERT INTO library_artists (id, name, album_count, cover_art, split_compound, synced_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        album_count = excluded.album_count,
        cover_art = excluded.cover_art,
        split_compound = excluded.split_compound,
        synced_at = excluded.synced_at
    `);
    const genreStmt = this.db.prepare(`
      INSERT INTO library_genres (name, song_count, album_count, synced_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(name) DO UPDATE SET
        song_count = excluded.song_count,
        album_count = excluded.album_count,
        synced_at = excluded.synced_at
    `);
    const songArtistStmt = this.db.prepare(`
      INSERT INTO library_song_artists (song_id, artist_id, role, position)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(song_id, artist_id, role) DO UPDATE SET
        position = excluded.position
    `);
    const songArtistDeleteStmt = this.db.prepare(
      `DELETE FROM library_song_artists WHERE song_id = ?`,
    );
    const albumArtistDeleteStmt = this.db.prepare(
      `DELETE FROM library_album_artists WHERE album_id = ?`,
    );
    const albumArtistStmt = this.db.prepare(`
      INSERT INTO library_album_artists (album_id, artist_id, role, position)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(album_id, artist_id, role) DO UPDATE SET
        position = excluded.position
    `);
    const songGenreDeleteStmt = this.db.prepare(
      `DELETE FROM library_song_genres WHERE song_id = ?`,
    );
    const songGenreStmt = this.db.prepare(`
      INSERT INTO library_song_genres (song_id, genre, position)
      VALUES (?, ?, ?)
      ON CONFLICT(song_id, genre) DO UPDATE SET
        position = excluded.position
    `);
    let unchangedSongs = 0;

    // Incremental only (#874): a retag (e.g. ALBUMARTIST) re-mints a song's
    // album_id while its own id (path-derived) stays put, moving it out from
    // under its old album via the upsert below. The incremental branch only
    // refreshes the albums THIS BATCH touched (built.albums), so the album a
    // song left behind — if this batch didn't independently touch it too —
    // would otherwise keep a stale song_count with zero real songs forever.
    // Must run BEFORE the upsert changes album_id underneath these ids. A full
    // scan needs none of this: its prune drops any album whose synced_at goes
    // untouched, which a genuinely vacated album's is.
    let priorAlbumIdsToCheck: string[] = [];
    if (!prune && built.songs.length > 0) {
      const placeholders = built.songs.map(() => '?').join(',');
      const priorRows = this.db
        .query<{ id: string; album_id: string }, string[]>(
          `SELECT id, album_id FROM library_songs WHERE id IN (${placeholders})`,
        )
        .all(...built.songs.map((s) => s.id));
      const nextAlbumIdBySongId = new Map(built.songs.map((s) => [s.id, s.albumId]));
      const touchedAlbumIds = new Set(built.albums.map((a) => a.id));
      const candidates = new Set<string>();
      for (const row of priorRows) {
        if (
          row.album_id !== nextAlbumIdBySongId.get(row.id) &&
          !touchedAlbumIds.has(row.album_id)
        ) {
          candidates.add(row.album_id);
        }
      }
      priorAlbumIdsToCheck = [...candidates];
    }

    this.db.transaction(() => {
      for (const a of built.albums) {
        albumStmt.run(
          a.id,
          a.name,
          a.artist,
          a.artistId,
          a.coverArt,
          a.songCount,
          a.duration,
          a.year,
          a.genre,
          a.created,
          syncedAt,
        );
      }
      // The stored rows, read once: which songs are NEW (an open client learns
      // about them over /api/library/events, songs.landed — a rescan of
      // existing rows announces nothing), and which would be rewritten with the
      // values they already hold. Those skip the upsert (#1309): on a full scan
      // of an unchanged library that was every row, with every index on
      // library_songs maintained for nothing. A full scan still stamps them,
      // narrowly, because its prune — and the repoint helpers before it — tell
      // a surviving row from a vanished one by `synced_at`.
      const songIds = built.songs.map((x) => x.id);
      const scope = prune ? null : songIds;
      const stored = loadStoredSongs(this.db, scope);
      for (const s of built.songs) {
        const prev = stored.get(s.id);
        if (prev && songUnchanged(prev, s)) {
          unchangedSongs++;
          continue;
        }
        songStmt.run(
          s.id,
          s.albumId,
          s.title,
          s.artist,
          s.artistId,
          s.albumArtist,
          s.albumArtistId,
          s.track,
          s.disc,
          s.duration,
          s.year,
          s.genre,
          s.composer,
          s.conductor,
          s.work,
          s.movement,
          s.movementNumber,
          s.bpm,
          s.key,
          s.energy,
          s.loudness,
          s.danceability,
          s.valence,
          s.acousticness,
          s.instrumental,
          s.mood,
          s.coverArt,
          s.path,
          s.size,
          s.bitRate,
          s.sampleRate,
          s.bitDepth,
          s.channels,
          s.suffix,
          s.contentType,
          s.hasEmbeddedArt,
          s.created,
          syncedAt,
          syncedAt,
        );
      }
      if (prune) {
        // One statement stamps every row the walk found; only the rows it did
        // not find keep their old synced_at for the prune below to take.
        const found = new Set(songIds);
        const vanished = [...stored.keys()].filter((id) => !found.has(id));
        this.db.run(
          `UPDATE library_songs SET synced_at = ?
            WHERE synced_at <> ? AND id NOT IN (SELECT value FROM json_each(?))`,
          [syncedAt, syncedAt, JSON.stringify(vanished)],
        );
      }
      const landed = built.songs.filter((x) => !stored.has(x.id));
      if (landed.length > 0) {
        libraryEvents.emit({
          type: 'songs.landed',
          songIds: landed.map((x) => x.id),
          albumIds: [...new Set(landed.map((x) => x.albumId))],
        });
      }
      for (const a of built.artists) {
        artistStmt.run(a.id, a.name, a.albumCount, a.coverArt, a.splitCompound ? 1 : 0, syncedAt);
      }
      for (const g of built.genres) {
        genreStmt.run(g.name, g.songCount, g.albumCount, syncedAt);
      }
      // Replace, not merge (#1073): buildLibrary derives every rescanned song's
      // complete credit set, so an upsert-only write kept a retag's superseded
      // artist beside its successor in browse until the next full scan. Only a
      // song whose set actually differs is rewritten (#1309) — compared as a
      // set, not inferred from the song row, since an alias or split decision
      // can move credits while the file stays the same.
      const storedCredits = loadLinkKeys(this.db, 'library_song_artists', scope);
      const builtCredits = linkKeysOf(
        built.songArtists,
        (l) => l.parentId,
        (l) => `${l.artistId}\u0000${l.role}`,
        (l) => linkTuple(l.artistId, l.role, l.position),
      );
      const creditsChanged = new Set(
        built.songs
          .filter((x) => (storedCredits.get(x.id) ?? '') !== (builtCredits.get(x.id) ?? ''))
          .map((x) => x.id),
      );
      for (const id of creditsChanged) songArtistDeleteStmt.run(id);
      for (const link of built.songArtists) {
        if (!creditsChanged.has(link.parentId)) continue;
        songArtistStmt.run(link.parentId, link.artistId, link.role, link.position);
      }
      const storedAlbumCredits = loadLinkKeys(
        this.db,
        'library_album_artists',
        prune ? null : built.albums.map((a) => a.id),
      );
      const builtAlbumCredits = linkKeysOf(
        built.albumArtists,
        (l) => l.parentId,
        (l) => `${l.artistId}\u0000${l.role}`,
        (l) => linkTuple(l.artistId, l.role, l.position),
      );
      const albumCreditsChanged = new Set(
        built.albums
          .filter(
            (a) => (storedAlbumCredits.get(a.id) ?? '') !== (builtAlbumCredits.get(a.id) ?? ''),
          )
          .map((a) => a.id),
      );
      for (const id of albumCreditsChanged) {
        if (!mergeAlbumLinks.has(id)) albumArtistDeleteStmt.run(id);
      }
      for (const link of built.albumArtists) {
        if (!albumCreditsChanged.has(link.parentId)) continue;
        albumArtistStmt.run(link.parentId, link.artistId, link.role, link.position);
      }
      // Replace (not merge) each rescanned song's genre set so a changed tag
      // leaves no stale rows behind — but only where this build actually
      // resolved a genre. A tag that is missing, junk, or dropped by the alias
      // table carries no genre information, and `library_songs.genre` above is
      // COALESCE-preserved in exactly that case; deleting here unconditionally
      // gave the set the opposite durability contract, so an enrichment- or
      // curator-written genre whose file-tag write had not landed survived in
      // the mirror and vanished from the set (#770). Applying a newly-reviewed
      // alias to stored rows is `backfillGenresFromAliases`, not a scan.
      const storedGenres = loadLinkKeys(this.db, 'library_song_genres', scope);
      const builtGenres = linkKeysOf(
        built.songGenres,
        (l) => l.songId,
        (l) => l.genre,
        (l) => linkTuple(l.genre, '', l.position),
      );
      const genresChanged = new Set<string>();
      for (const [id, key] of builtGenres) {
        if ((storedGenres.get(id) ?? '') !== key) genresChanged.add(id);
      }
      for (const id of genresChanged) songGenreDeleteStmt.run(id);
      for (const link of built.songGenres) {
        if (!genresChanged.has(link.songId)) continue;
        songGenreStmt.run(link.songId, link.genre, link.position);
      }
    })();

    let removedAlbums = 0;
    let removedSongs = 0;
    if (prune) {
      // Song ids are sha1(path), so any move re-mints the id and the row below
      // is deleted out from under every playlist referencing it — silently,
      // because playlist reads INNER JOIN library_songs. Carry membership over
      // to the surviving row FIRST: playlist_songs stores only song_id, so once
      // the delete lands there is nothing left to identify the entry.
      const repointed = repointPlaylistsBeforePrune(this.db, syncedAt);
      if (repointed.repointed > 0 || repointed.unmatched > 0) {
        log.info(repointed, 'playlist references carried across a song-id change');
      }
      // Same hazard, one table over (#856): a curator's song-scope genre
      // override is keyed on the same doomed id and must move before the
      // delete or the decision — not just the tag mirror — is gone for good.
      const genreOverridesRepointed = repointGenreOverridesBeforePrune(this.db, syncedAt);
      if (genreOverridesRepointed.repointed > 0 || genreOverridesRepointed.unmatched > 0) {
        log.info(genreOverridesRepointed, 'genre overrides carried across a song-id change');
      }
      const doomed = this.db
        .query<{ id: string; album_id: string }, [number]>(
          'SELECT id, album_id FROM library_songs WHERE synced_at < ?',
        )
        .all(syncedAt);
      removedSongs = Number(
        this.db.run('DELETE FROM library_songs WHERE synced_at < ?', [syncedAt]).changes ?? 0,
      );
      if (doomed.length > 0) {
        libraryEvents.emit({
          type: 'songs.deleted',
          songIds: doomed.map((r) => r.id),
          albumIds: [...new Set(doomed.map((r) => r.album_id))],
        });
      }
      removedAlbums = Number(
        this.db.run('DELETE FROM library_albums WHERE synced_at < ?', [syncedAt]).changes ?? 0,
      );
      this.db.run('DELETE FROM library_artists WHERE synced_at < ?', [syncedAt]);
      this.db.run('DELETE FROM library_genres WHERE synced_at < ?', [syncedAt]);
      this.db.run(
        'DELETE FROM library_song_artists WHERE song_id NOT IN (SELECT id FROM library_songs)',
      );
      this.db.run(
        'DELETE FROM library_album_artists WHERE album_id NOT IN (SELECT id FROM library_albums)',
      );
      this.db.run(
        'DELETE FROM library_song_genres WHERE song_id NOT IN (SELECT id FROM library_songs)',
      );
    } else {
      // Incremental: an album we just touched may have gained songs; recompute
      // its aggregate counts from all of its current songs so the card is right.
      for (const a of built.albums) {
        refreshAlbumAggregate(this.db, a.id);
        // Re-derive the DISPLAYED artist from every song, not just this batch:
        // `scanPaths` passes only the touched files, so the reduction inside
        // `buildLibrary` is a reduction over the batch and a one-track
        // incremental would still write a one-sample answer (issue #958).
        refreshAlbumArtistDisplay(this.db, a.id);
      }
      // #874: an album a retagged song just LEFT is otherwise never revisited —
      // refresh it from its surviving songs, dropping it (and any artist it
      // orphans) if none are left, exactly like a single-song delete does.
      for (const albumId of priorAlbumIdsToCheck) pruneOrphanAlbum(this.db, albumId);
    }

    this.refreshFragmentFlags();

    this.db.run(
      `INSERT INTO library_sync_state (key, value, updated_at)
       VALUES ('last_full_sync_at', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [String(syncedAt), syncedAt],
    );

    return {
      durationMs: Date.now() - syncedAt,
      albums: built.albums.length,
      songs: built.songs.length,
      artists: built.artists.length,
      genres: built.genres.length,
      removedAlbums,
      removedSongs,
      unchangedSongs,
    };
  }

  /**
   * Recompute `library_artists.fragment_of` over the WHOLE table (issue #864):
   * a compound the splitter could not resolve, whose base row owns an album with
   * the same title key, is already represented and the grid drops its tile.
   *
   * Relational, so it cannot be a per-batch `buildLibrary` value the way
   * `split_compound` is: an incremental scan sees only the touched tracks and
   * would clear the flag for every fragment whose base is not in the batch.
   * → [library-scanner.md](../../../../docs/library-scanner.md)
   */
  private refreshFragmentFlags(): void {
    const rows = this.db
      .query<{ id: string; name: string; fragment_of: string | null }, []>(
        'SELECT id, name, fragment_of FROM library_artists',
      )
      .all();
    if (rows.length === 0) return;

    const owns = new Map<string, string[]>();
    const appearsOn = new Map<string, string[]>();
    const add = (m: Map<string, string[]>, id: string, name: string) => {
      const cur = m.get(id);
      if (cur) cur.push(normalizeForGrouping(name));
      else m.set(id, [normalizeForGrouping(name)]);
    };
    for (const r of this.db
      .query<{ artist_id: string; name: string }, []>('SELECT artist_id, name FROM library_albums')
      .all()) {
      add(owns, r.artist_id, r.name);
      add(appearsOn, r.artist_id, r.name);
    }
    // Only a compound can be a fragment, so the per-track credit join — the one
    // read here that scales with the song count — is scoped to compound names.
    for (const r of this.db
      .query<{ artist_id: string; name: string }, []>(
        `SELECT sa.artist_id AS artist_id, al.name AS name
         FROM library_song_artists sa
         JOIN library_artists ar ON ar.id = sa.artist_id AND ar.name LIKE '%, %'
         JOIN library_songs s ON s.id = sa.song_id
         JOIN library_albums al ON al.id = s.album_id`,
      )
      .all()) {
      add(appearsOn, r.artist_id, r.name);
    }

    const scopes: ArtistAlbumScope[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      owns: owns.get(r.id) ?? [],
      appearsOn: appearsOn.get(r.id) ?? [],
    }));
    const next = new Map(
      findRepresentedFragments(scopes).map((f) => [f.fragmentId, f.baseId] as const),
    );
    const stmt = this.db.prepare('UPDATE library_artists SET fragment_of = ? WHERE id = ?');
    this.db.transaction(() => {
      for (const r of rows) {
        const want = next.get(r.id) ?? null;
        if (want !== r.fragment_of) stmt.run(want, r.id);
      }
    })();
  }

  /**
   * Album-scoped reconcile: rescan the WHOLE of each affected album folder (so
   * every surviving on-disk file is re-indexed with a fresh synced_at), then
   * prune any library_songs row for those albums whose file no longer exists on
   * disk. This is the incremental analogue of scanFull's global prune — it kills
   * cross-wave orphan rows (files the organizer just deleted) without a full walk.
   */
  async reconcileAlbums(albumDirs: string[]): Promise<string[]> {
    const dirs = [...new Set(albumDirs)];
    if (dirs.length === 0) return [];
    const failures: string[] = [];
    const abs: string[] = [];
    // Album dirs are already below the top level, so the root rule cannot apply.
    for (const d of dirs) abs.push(...(await this.walk(d, false, failures)));
    const syncedAt = Date.now();
    const read = await this.withFoldSiblings(
      await this.readTracks(abs, 'paths', failures),
      failures,
    );
    const evidence = this.assessEvidence(read, failures, 'partial', 'album reconcile');
    const { tracks } = evidence;
    const requested = new Set(abs.map((p) => relative(this.musicDir, p).split(sep).join('/')));
    let touchedAlbumIds: string[] = [];
    if (tracks.length > 0) {
      const overrides = loadOverrides(this.db);
      const authority = loadSplitAuthority(this.db);
      const built = buildLibrary(
        tracks,
        this.canonicalByAlbum(),
        overrides,
        authority,
        // Both were previously omitted here, so an album reconcile rebuilt genre
        // sets from raw tags — reverting reviewed aliases AND genre overrides for
        // the touched albums until the next full scan.
        loadGenreContext(this.db),
        loadGenreOverrides(this.db),
        this.knownRelPaths(tracks),
        evidence.buildOptions,
      );
      this.persistEvidence(built, syncedAt, evidence);
      // The ids the rebuild actually produced — the right set to reclassify.
      // Deriving them from the caller's relPaths instead would miss an album
      // whose song_count just shrank because the prune below removed rows.
      touchedAlbumIds = built.albums.map((a) => a.id);
      // An unread folder can hide the file a prune would call missing.
      if (evidence.mayPrune)
        this.pruneRequestedOrphans(tracks, requested, dirs, built, overrides, authority, syncedAt);
    }
    log.info(
      { dirs: dirs.length, files: abs.length, albums: touchedAlbumIds.length },
      'Album-scoped reconcile complete',
    );
    // A pruned-away album stays in this list; reclassifying a missing row is a
    // no-op, so callers need not filter.
    await this.restampArt(touchedAlbumIds);
    return touchedAlbumIds;
  }

  /**
   * Re-bucket what a curation fix touches (#1521) — the songs credited to,
   * owned by, or naming any of `names`, widened to their whole albums — from
   * cached tags, instead of a whole-library scan (15.4 s on prod to write 3
   * songs). Then repair the artist rows and genre counts the move touched,
   * which an incremental `persist` leaves as batch-only snapshots.
   */
  async rebucketArtists(names: string[]): Promise<RebucketResult> {
    return this.exclusive(async () => {
      const startedAt = Date.now();
      const wanted = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
      if (wanted.length === 0) return { songs: 0, albumIds: [], complete: true };
      const ids = wanted.map((n) => artistIdFor(n));
      const idList = ids.map(() => '?').join(',');
      // The text arm catches a compound credit that fell back to its owner (#817).
      const textArm = wanted
        .map(() => `instr(lower(s.artist), ?) > 0 OR instr(lower(s.album_artist), ?) > 0`)
        .join(' OR ');
      const albumIds = this.db
        .query<{ album_id: string }, string[]>(
          `SELECT DISTINCT s.album_id FROM library_songs s
            WHERE s.artist_id IN (${idList}) OR s.album_artist_id IN (${idList})
               OR s.id IN (SELECT song_id FROM library_song_artists WHERE artist_id IN (${idList}))
               OR ${textArm}`,
        )
        .all(...ids, ...ids, ...ids, ...wanted.flatMap((n) => [n.toLowerCase(), n.toLowerCase()]))
        .map((r) => r.album_id);
      if (albumIds.length === 0) return { songs: 0, albumIds: [], complete: true };

      // One JSON parameter, not one placeholder per album: a wide scope (a short
      // name hits the text arm across most of the library) passes Bun's
      // 65,535-binding ceiling at five lists, and the count wraps silently.
      const albumJson = JSON.stringify(albumIds);
      const albumSet = `SELECT value FROM json_each(?)`;
      const inScope = `SELECT id FROM library_songs WHERE album_id IN (${albumSet})`;
      const paths = this.db
        .query<{ path: string }, [string]>(
          `SELECT path FROM library_songs WHERE album_id IN (${albumSet})`,
        )
        .all(albumJson)
        .map((r) => r.path);
      const artistsBefore = this.db
        .query<{ id: string }, string[]>(
          `SELECT artist_id AS id FROM library_songs WHERE album_id IN (${albumSet})
           UNION SELECT album_artist_id FROM library_songs WHERE album_id IN (${albumSet})
           UNION SELECT artist_id FROM library_song_artists WHERE song_id IN (${inScope})
           UNION SELECT artist_id FROM library_albums WHERE id IN (${albumSet})
           UNION SELECT artist_id FROM library_album_artists WHERE album_id IN (${albumSet})`,
        )
        .all(albumJson, albumJson, albumJson, albumJson, albumJson)
        .map((r) => r.id);
      const genresBefore = this.db
        .query<{ genre: string }, [string]>(
          `SELECT DISTINCT genre FROM library_song_genres WHERE song_id IN (${inScope})`,
        )
        .all(albumJson)
        .map((r) => r.genre);

      const failures: string[] = [];
      const read = await this.withFoldSiblings(
        await this.readTracks(
          paths.map((p) => join(this.musicDir, p)),
          'paths',
          failures,
        ),
        failures,
      );
      // Like the other partial scans: apply the fix to every track it can place,
      // and leave a track whose album was already decided otherwise as stored.
      const evidence = this.assessEvidence(read, failures, 'partial', 'scoped re-bucket');
      const { tracks } = evidence;
      const built = buildLibrary(
        tracks,
        this.canonicalByAlbum(),
        loadOverrides(this.db),
        loadSplitAuthority(this.db),
        loadGenreContext(this.db),
        loadGenreOverrides(this.db),
        this.knownRelPaths(tracks),
        evidence.buildOptions,
      );
      // An album this re-bucket emptied gets no build row, so persist cannot clear
      // it. Any album still holding a stored song this build did not rebuild (unread,
      // unstatable, or pinned) is not emptied: it keeps its links, which persist only
      // writes for built albums.
      const keep = [...this.albumsHoldingUnrebuilt(albumIds, tracks)];
      this.db.run(
        `DELETE FROM library_album_artists WHERE album_id IN (${albumSet})
           AND album_id NOT IN (SELECT value FROM json_each(?))`,
        [albumJson, JSON.stringify(keep)],
      );
      this.persistEvidence(built, Date.now(), evidence);
      for (const id of new Set([...artistsBefore, ...built.artists.map((a) => a.id)])) {
        if (id) refreshArtistRow(this.db, id);
      }
      refreshGenreCounts(this.db, [...genresBefore, ...built.songGenres.map((g) => g.genre)]);

      const touched = [...new Set([...albumIds, ...built.albums.map((a) => a.id)])];
      log.info(
        { names: wanted, songs: tracks.length, albums: touched.length, ms: Date.now() - startedAt },
        'Scoped re-bucket complete',
      );
      return { songs: tracks.length, albumIds: touched, complete: evidence.complete };
    });
  }

  /**
   * The prune a scoped reconcile is entitled to: rows in the albums the requested
   * files resolve to, read before selection, so an album whose every requested
   * file lost to a sibling-folder copy is still checked. A row outside the
   * requested folders is checked only in an album those files own on their own:
   * folding a requested fragment into its base must not hand this reconcile the
   * base's other folders, which it never walked. Albums pulled in only to plan
   * folds are never targets.
   */
  private pruneRequestedOrphans(
    tracks: readonly ScannedTrack[],
    requested: ReadonlySet<string>,
    dirs: readonly string[],
    built: BuiltLibrary,
    overrides: ReadonlyMap<string, MetadataOverrideValue>,
    authority: SplitAuthority,
    syncedAt: number,
  ): void {
    const folds: AlbumFoldMap = new Map(built.albumFolds.map((f) => [f.fromAlbumId, f.toArtist]));
    const idOf = (r: { albumArtist: string; album: string }): string =>
      albumIdFor(
        authority.aliases.get(normalizeArtistForGrouping(r.albumArtist)) ?? r.albumArtist,
        r.album,
      );
    const targets = new Set<string>();
    const own = new Set<string>();
    for (const t of tracks) {
      if (!requested.has(t.relPath)) continue;
      const unfolded = idOf(resolveTags(t, overrides));
      own.add(unfolded);
      // Both: a fragment folded away can leave rows of its own album behind.
      targets.add(unfolded);
      targets.add(idOf(resolveTags(t, overrides, folds)));
    }
    const roots = dirs.map((d) => resolve(d) + sep);
    const inRequested = (path: string): boolean =>
      roots.some((r) => resolve(this.musicDir, path).startsWith(r));
    this.pruneAlbumOrphans(
      [...targets],
      syncedAt,
      (row) => own.has(row.albumId) || inRequested(row.path),
    );
  }

  /** Delete library_songs rows for the given albums whose file is gone from disk. */
  private pruneAlbumOrphans(
    albumIds: string[],
    syncedAt: number,
    /** Which missing rows this caller may delete; every one when omitted. */
    may: (row: { albumId: string; path: string }) => boolean = () => true,
  ): void {
    const carried: GenreOverrideRepointResult = { repointed: 0, unmatched: 0 };
    for (const albumId of [...new Set(albumIds)]) {
      const rows = this.db
        .query<
          { id: string; path: string; title: string; artist: string; duration: number },
          [string]
        >('SELECT id, path, title, artist, duration FROM library_songs WHERE album_id = ?')
        .all(albumId);
      let removed = 0;
      for (const r of rows) {
        if (r.path && existsSync(join(this.musicDir, r.path))) continue;
        if (!may({ albumId, path: r.path ?? '' })) continue;
        // Same hazard as the full-scan prune, and this is the path that
        // actually runs at the download seam (#856) — it deletes the doomed row
        // immediately, so a later scanFull repoint can never see it.
        const moved = repointGenreOverrideForSong(this.db, r, syncedAt);
        carried.repointed += moved.repointed;
        carried.unmatched += moved.unmatched;
        this.db.run('DELETE FROM library_songs WHERE id = ?', [r.id]);
        this.db.run('DELETE FROM library_song_artists WHERE song_id = ?', [r.id]);
        this.db.run('DELETE FROM library_song_genres WHERE song_id = ?', [r.id]);
        libraryEvents.emit({ type: 'songs.deleted', songIds: [r.id], albumIds: [albumId] });
        removed++;
      }
      // Recompute the album aggregate from its surviving songs, dropping the
      // album (and any artist it orphans) when nothing is left.
      if (removed > 0) pruneOrphanAlbum(this.db, albumId);
    }
    if (carried.repointed > 0 || carried.unmatched > 0) {
      log.info(carried, 'genre overrides carried across a song-id change');
    }
  }
}
