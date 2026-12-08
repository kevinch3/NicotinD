import { Hono } from 'hono';
import { basename, join, relative } from 'node:path';
import { existsSync } from 'node:fs';
import {
  createLogger,
  isTasteOnly,
  isTrackReportReason,
  trackReportReasonText,
  TRACK_REPORT_REASONS,
} from '@nicotind/core';
import type { Song, Album, Artist, LyricsNextDto } from '@nicotind/core';
import type { Lidarr } from '../lidarr/index.js';
import type { AuthEnv } from '../middleware/auth.js';
import { requireAdmin, requireCurator } from '../middleware/current-user.js';
import { jobAlbumPairs } from '../services/acquisition-job-store.js';
import { errorHandler } from '../middleware/error-handler.js';
import type { Database } from 'bun:sqlite';
import { getDatabase } from '../db.js';
import type { MaintenanceService } from '../services/maintenance/maintenance.service.js';
import { VALID_CLASSIFICATIONS, type LibraryCurator } from '../services/library-curator.js';
import { normalizeArtistForGrouping, normalizeForGrouping } from '../services/album-grouping.js';
import { ShareRescanScheduler } from '../services/share-rescan-scheduler.js';
import { deleteAlbum, deleteOne } from '../services/library-deletion.js';
import { getAcquisitionByPath } from '../services/acquisition-store.js';
import { recordingKey } from '../services/recording-identity.js';
import { PlaylistService } from '../services/playlist.service.js';
import { analyzeBpm, verifyGenre } from '../services/track-analysis.js';
import type { AudioFeaturesClient } from '../services/audio-features-client.js';
import { readAudioTags, writeAudioTags, type AudioTags } from '../services/audio-tags.js';
import {
  deleteLyrics,
  getLyrics,
  getLyricsExport,
  lyricsEditKind,
  setLyrics,
  setLyricsOffset,
  undoLyrics,
} from '../services/lyrics-store.js';
import { fetchSongLyrics } from '../services/lyrics-fetch.js';
import { nextSongLyrics } from '../services/lyrics-next.js';
import { clusterDuplicateSongs, markSameRelease } from '../services/duplicate-songs.js';
import { getArtistMeta, upsertArtistMeta } from '../services/artist-meta-store.js';
import {
  getMbid,
  isMbidTombstoned,
  libraryAlbumTitles,
  upsertMbid,
  usableMbid,
} from '../services/mbid-store.js';
import { fillArtistImages } from '../services/artist-image-fill.js';
import { completeArtist } from '../services/artist-complete.js';
import { BIO_MIN_MBID_CONFIDENCE, resolveMbidViaLidarr } from '../services/enrichment/tasks.js';
import type { PluginRegistry } from '../services/plugins/registry.js';
import { optimizeAlbum } from '../services/metadata-optimize.js';
import { rankCandidates, DEFAULT_WEIGHTS, type SongFeatures } from '../services/radio.service.js';
import { feedEligibilitySql, type ReadinessTier } from '../services/recommendation/eligibility.js';
import { excludedSongIds } from '../services/recommendation/feedback-store.js';
import { embeddingModelFor, loadEmbeddings } from '../services/embedding-store.js';
import { loadDescriptors } from '../services/descriptor-store.js';
import { descriptorBlocks } from '../services/descriptor-axes.js';
import { searchCandidates, applyMetadataFix } from '../services/metadata-fix.js';
import { gatherCandidates, gatherSongCandidates } from '../services/candidate-sources.js';
import {
  mutateSongMetadata,
  type SongMetadataMutateBody,
} from '../services/song-metadata-mutate.js';
import {
  purgeDiskArtCache,
  purgeCanonicalCache,
  resolveArtwork,
} from '../services/artwork-store.js';
import {
  writeArtistImageOverride,
  deleteArtistImageOverride,
  ALLOWED_OVERRIDE_TYPES,
} from '../services/artist-image-override.js';
import { clearCoverNegativeCache, extractCover, fetchRemoteCover } from './streaming.js';
import { albumGenreDistribution, artistGenreDistribution } from '../services/genre-distribution.js';
import {
  RELATED_LIMIT_DEFAULT,
  RELATED_LIMIT_MAX,
  relatedArtists,
} from '../services/related-artists.js';
import {
  artistTopSongIds,
  TOP_SONGS_DEFAULT,
  TOP_SONGS_MAX,
} from '../services/artist-top-songs.js';
import { mutateArtistIdentity, verifyIdentityApplied } from '../services/artist-identity-mutate.js';
import type { RebucketResult } from '../services/library-scanner.js';
import { mutateSongGenre, parseGenreList } from '../services/song-genre-mutate.js';
import {
  createCurationFlag,
  isFlagTargetKind,
  resolveCurationFlag,
  recordListenerReport,
} from '../services/curation-flags.js';
import { parseTypedCaseInput } from '../services/curation/case-sources.js';
import { recordAudit } from '../services/audit-log.js';
import { loadGenreAffinity } from '../services/genre-centroids.js';
import type { GenreAffinityFn } from '../services/genre-affinity.js';
import { getRadioSettings } from '../services/radio-settings.js';
import { loadGenreSets, setSongGenres } from '../services/genre-split.js';
import {
  backfillGenreOverrides,
  deleteGenreOverride,
  getGenreOverride,
  upsertGenreOverride,
} from '../services/genre-overrides.js';
import {
  dedupeCoverUrls,
  selectDistinctEmbeddedCovers,
  extractEmbeddedPicture,
} from '../services/cover-sources.js';
import { checkFragments } from '../services/library-fragments.js';
import {
  albumConfirmedIncomplete,
  incompleteAlbums,
  libraryHealthWithLidarr,
} from '../services/library-health.js';
import { completeAlbum, type CompleteAlbumDeps } from '../services/album-complete.js';
import { requestBetterCopy } from '../services/song-improve.js';
import type { TrackGetAnswer, TrackGetRequest } from '../services/track-get.service.js';
import { applyAlbumCover } from '../services/album-cover-mutate.js';
import { coverRoutePath } from '../services/cover-rev.js';
import {
  applyMissplitMerge,
  missplitClusterMembers,
  suggestAlbumArtist,
} from '../services/fragment-remediation.js';
import { songOrderBy } from '../services/song-sort.js';
import { attachSongArtists, attachAlbumArtists } from '../services/artist-attach.js';
import { tokenize, matchesAllTokens, rankBy } from '../services/search-tokens.js';
import type {
  ApplyMetadataRequest,
  AlbumCoverCandidate,
  CoverCandidatesResponse,
  ApplyCoverRequest,
} from '@nicotind/core';
import { parseLibraryFilter } from '@nicotind/core';
import { getArtistOrigin, listOriginFacets } from '../services/artist-origins.js';
import { mutateArtistMbid } from '../services/artist-mbid-mutate.js';
import { mutateArtistOrigin } from '../services/artist-origin-mutate.js';
import {
  albumFilterWheres,
  artistFilterWheres,
  songFilterWheres,
} from '../services/library-filter-sql.js';
import { MusicBrainzClient, MB_USER_AGENT } from '../services/musicbrainz-client.js';
import { expandDir, resolveSongPath, isUnderMusicDir } from '../services/song-path.js';
import {
  buildIdentifyApplyTags,
  computeIdentifyAvailable,
  identifySongById,
  type IdentifyApplyBody,
  type IdentifySongRefusal,
} from '../services/identify.js';
import { clampQueryInt } from './query-params.js';

const log = createLogger('library');

/** Refusal → (message, status) for POST /songs/:id/identify. The messages are
 *  the route's long-standing contract; `identifySongById` owns the decision. */
const IDENTIFY_REFUSALS: Record<IdentifySongRefusal, [string, 404 | 503]> = {
  'song-not-found': ['Song not found', 404],
  'identify-unavailable': ['AcoustID not available', 503],
  'music-dir-unset': ['Music directory not configured', 503],
  'file-not-found': ['Song file not found', 404],
};

// Lazily-built, per-dataDir MusicBrainz client for on-demand lookups (artist
// MBID resolution). Reuses the on-disk cache file so repeats don't re-hit MB.
let mbClient: { key: string; client: MusicBrainzClient } | null = null;
function getMbClient(dataDir?: string): MusicBrainzClient | null {
  if (!dataDir) return null;
  const cacheFile = join(dataDir, 'musicbrainz-cache.json');
  if (mbClient?.key !== cacheFile) {
    mbClient = { key: cacheFile, client: new MusicBrainzClient(cacheFile, MB_USER_AGENT) };
  }
  return mbClient.client;
}

/**
 * Shared core of the curator `refresh-info` and the silent `auto-fetch-info`
 * routes (issue #213). Resolves the artist's MBID (Lidarr fallback included —
 * issue #207), calls the artist-info provider, and persists the result. A
 * transient provider error is reported as `{ kind: 'error' }` so the caller
 * can decide between surfacing 502 (explicit refresh) and silent-degrade
 * (auto-fetch). A confident miss is always tombstoned so a repeat visit
 * never re-queries.
 */
/**
 * Where each artist-page header value came from (#1855). Only what is recorded:
 * a bio's and an origin's `source`, a portrait a curator set (which locks the
 * row), and otherwise the provider its `library_artwork` row names (#1860).
 */
function artistSources(
  db: Database,
  artistId: string,
): { bio: string | null; origin: string | null; portrait: string | null } {
  const meta = getArtistMeta(db, artistId);
  const origin = getArtistOrigin(db, artistId);
  const row = db
    .query<{ cover_art: string | null; manual_override: number }, [string]>(
      `SELECT cover_art, manual_override FROM library_artists WHERE id = ?`,
    )
    .get(artistId);
  return {
    bio: meta?.bio ? meta.source : null,
    origin: origin?.country ? origin.source : null,
    portrait: row?.cover_art && row.manual_override === 1 ? 'user' : artworkSource(db, artistId),
  };
}

function artworkSource(db: Database, artistId: string): string | null {
  return (
    db
      .query<{ source: string | null }, [string]>(
        `SELECT source FROM library_artwork WHERE id = ? AND kind = 'artist'`,
      )
      .get(artistId)?.source ?? null
  );
}

async function fetchAndStoreArtistInfo(
  db: Database,
  lidarr: Lidarr | null | undefined,
  pluginRegistry: PluginRegistry | undefined,
  artist: { id: string; name: string },
  dataDir?: string,
): Promise<
  { kind: 'ok'; bio: string | null; urls: string[] } | { kind: 'error'; message: string }
> {
  const mbidRow = getMbid(db, 'artist', normalizeArtistForGrouping(artist.name));
  // Refresh must respect a curator's tombstone, and must not fall through to the
  // live lookup below: re-resolving is precisely how the detached homonym comes
  // back, which would make the button that looks like a fix the thing that undoes
  // it (#1112, #1114).
  if (isMbidTombstoned(mbidRow)) {
    upsertArtistMeta(db, { artistId: artist.id, bio: null, urls: [], source: 'discogs' });
    return { kind: 'ok', bio: null, urls: [] };
  }
  let mbid = usableMbid(mbidRow);
  let mbidConfidence: number | null = mbidRow?.confidence ?? null;
  // Fallback (issue #207): library_mbids is never populated for artists
  // automatically in production, so a cache miss is resolved live via a single
  // Lidarr lookup and persisted — mirroring artistInfoTask. Without this the
  // interactive refresh always tombstoned + returned null, so a bio could
  // never be fetched for the (vast majority of) artists lacking a cached id.
  // The lookup widens (issue #211) past a strict exact match when Lidarr's
  // canonical name contains the library name as a whole-token subsequence AND
  // the hit's `albumCount > 0` (corroboration that this is a real
  // MusicBrainz-established artist, not a stub the same-name hazard could
  // match). The widened path reports a lower confidence (0.5 vs 0.8).
  if (!mbid && lidarr) {
    // A homonym ("Emilia") makes the exact-name match ambiguous; corroborate
    // against the discography we hold rather than taking Lidarr's first hit
    // (issue #610).
    const mb = getMbClient(dataDir);
    const resolved = await resolveMbidViaLidarr(
      lidarr,
      artist.name,
      mb
        ? {
            libraryAlbums: libraryAlbumTitles(db, artist.id),
            releaseGroupsFor: async (mbid) =>
              (await mb.getArtistReleaseGroups(mbid)).map((rg) => rg.title),
          }
        : undefined,
    );
    if (resolved.status === 'unavailable') {
      return { kind: 'error', message: 'Artist identity source unavailable' };
    }
    if (resolved.status === 'resolved') {
      mbid = resolved.mbid;
      mbidConfidence = resolved.confidence;
      upsertMbid(db, {
        scope: 'artist',
        key: normalizeArtistForGrouping(artist.name),
        mbid,
        source: 'lidarr',
        confidence: resolved.confidence,
      });
    }
  }
  if (!mbid) {
    upsertArtistMeta(db, { artistId: artist.id, bio: null, urls: [], source: 'discogs' });
    return { kind: 'ok', bio: null, urls: [] };
  }
  // The background task's bar, imported rather than restated: a widened match is
  // good enough to pool candidates, not to publish biographical claims about a
  // real person (#1114). Refreshing an artist whose id is only a widened match
  // would otherwise be the one path that still writes a stranger's bio — and it
  // is the button a curator presses right after fixing an identity, so a second
  // copy of the threshold here is a copy that would drift unnoticed.
  if ((mbidConfidence ?? 0) < BIO_MIN_MBID_CONFIDENCE) {
    upsertArtistMeta(db, { artistId: artist.id, bio: null, urls: [], source: 'discogs' });
    return { kind: 'ok', bio: null, urls: [] };
  }

  const [provider] = pluginRegistry?.getEnabledWithCapability('artist-info') ?? [];
  // Track whether the source *failed* (threw) vs cleanly reported "no info", so
  // a transient Discogs error (network blip / 5xx / timeout) doesn't masquerade
  // as a confident miss — a thrown error must NOT write a tombstone, since the
  // artist should stay re-triable (mirrors the lyrics-fetch route's convention).
  let sourceErrored = false;
  const info = provider?.artistInfo
    ? await provider.artistInfo.fetchArtistInfo({ mbid }).catch(() => {
        sourceErrored = true;
        return null;
      })
    : null;
  if (sourceErrored) {
    return { kind: 'error', message: 'Artist-info source unavailable' };
  }
  if (!info) {
    upsertArtistMeta(db, {
      artistId: artist.id,
      bio: null,
      urls: [],
      source: 'discogs',
    });
    return { kind: 'ok', bio: null, urls: [] };
  }
  upsertArtistMeta(db, {
    artistId: artist.id,
    bio: info.bio,
    urls: info.urls,
    source: info.source,
    mbid, // provenance (#1114) — lets a later mbid correction invalidate this bio
  });
  return { kind: 'ok', bio: info.bio, urls: info.urls };
}

// The only release types shown in the main Albums grid. Singles & EPs are
// surfaced on the artist page and the dedicated /singles view instead, so the
// grid stays album-only. Defined once here so no album-listing endpoint can
// re-pollute the grid by forgetting the filter.
const GRID_CLASSIFICATION_SQL = `classification = 'album'`;
const SINGLE_EP_CLASSIFICATION_SQL = `classification IN ('single','ep')`;

/** Row ceiling for the artists grid, which its caller reads unpaginated (#1058). */
export const ARTISTS_PAGE_MAX = 5000;

/**
 * Returns a Set of "artist album" group keys for every album that is actively
 * downloading: active `album_jobs` rows, unioned with `extraKeys` derived from
 * in-flight slskd transfers (so raw folder-browser/per-track grabs that never
 * create a job row are suppressed too). Used to hide partially-downloaded albums
 * from library listings so the user never sees an incomplete album.
 */
function getDownloadingGroupKeys(db: Database): Set<string> {
  const keys = new Set<string>();
  // `album_jobs` UNION the unified `acquisition_jobs` (active only) via the shared
  // job-store helper — the latter also covers track-search/direct jobs.
  for (const { artistName, albumTitle } of jobAlbumPairs(db, { activeOnly: true })) {
    keys.add(`${normalizeArtistForGrouping(artistName)} ${normalizeForGrouping(albumTitle)}`);
  }
  return keys;
}

/** Cache the album id→group-key mapping so a burst of listing requests during an
 * active download doesn't re-scan library_albums each time. Short TTL (like the
 * transfer cache): a stale rename for a few seconds is harmless — downloading
 * albums are excluded regardless — and avoids wiring invalidation into every
 * album mutation. Only consulted when a download is actually active. Keyed by db
 * instance so it's correct in production (one db) and never leaks across the
 * many throwaway databases a test suite spins up. */
let albumKeyCache = new WeakMap<Database, { at: number; byGroupKey: Map<string, string[]> }>();
// Bounds on a BPM a curator may apply by hand. Deliberately wider than the
// sidecar's candidate window (40-220): that one filters machine guesses, this
// one only has to reject nonsense, and a human tagging a drum & bass track at
// its written 174 or a half-time 87 is making a real call either way.
/** Most ids one `/songs/resolve` answers (the hub's own queue cap). */
const MAX_RESOLVE_IDS = 2000;
/** Ids per `IN (…)` statement, well under SQLite's bound-variable limit. */
const RESOLVE_CHUNK = 500;

const MIN_APPLIABLE_BPM = 20;
const MAX_APPLIABLE_BPM = 400;

const ALBUM_KEY_TTL_MS = 4000;

/** Test hook: clear the cached album map so a test can change state. */
export function __resetDownloadSuppressionCache(): void {
  albumKeyCache = new WeakMap();
}

/**
 * Map every album's normalized `"artist album"` group key → its id(s), memoized
 * for {@link ALBUM_KEY_TTL_MS}. Replaces a per-request full-table scan +
 * per-row normalization with an O(active-keys) lookup during downloads.
 */
export function albumIdsByGroupKey(db: Database): Map<string, string[]> {
  const now = Date.now();
  const cached = albumKeyCache.get(db);
  if (cached && now - cached.at < ALBUM_KEY_TTL_MS) return cached.byGroupKey;
  const rows = db
    .query<{ id: string; artist: string; name: string }, []>(
      `SELECT id, artist, name FROM library_albums`,
    )
    .all();
  const byGroupKey = new Map<string, string[]>();
  for (const r of rows) {
    const key = `${normalizeArtistForGrouping(r.artist)} ${normalizeForGrouping(r.name)}`;
    const arr = byGroupKey.get(key);
    if (arr) arr.push(r.id);
    else byGroupKey.set(key, [r.id]);
  }
  albumKeyCache.set(db, { at: now, byGroupKey });
  return byGroupKey;
}

/**
 * Returns a SQL WHERE fragment (+ params) excluding actively-downloading albums
 * by id. This must be applied *inside* the query — pushing the exclusion down to
 * SQL keeps LIMIT/OFFSET pagination honest. Filtering post-LIMIT (the old way)
 * shrank each page below its requested size, so paginating callers re-fetched
 * already-shown rows and rendered duplicates.
 *
 * Fast path: no active downloads → empty fragment, no extra query, no change.
 */
function downloadingExclusion(db: Database): { sql: string; params: string[] } {
  const keys = getDownloadingGroupKeys(db);
  if (keys.size === 0) return { sql: '', params: [] };
  const byGroupKey = albumIdsByGroupKey(db);
  const excluded: string[] = [];
  for (const key of keys) {
    const ids = byGroupKey.get(key);
    if (ids) excluded.push(...ids);
  }
  if (excluded.length === 0) return { sql: '', params: [] };
  return { sql: `id NOT IN (${excluded.map(() => '?').join(',')})`, params: excluded };
}

export interface LibraryRoutesOptions {
  curator?: LibraryCurator;
  runSync?: () => Promise<void>;
  /** Re-bucket only what a curation fix touched (#1521); absent → `runSync`. */
  rebucket?: (names: string[]) => Promise<RebucketResult>;
  /** Shared maintenance runner (issue #622); absent → /sync runs inline. */
  maintenance?: MaintenanceService | null;
  /** Lidarr client for genre verification + metadata optimization; null when unconfigured. */
  lidarr?: Lidarr | null;
  /** Cover-cache dir, purged when an optimized album's canonical URL changes. */
  coverCacheDir?: string;
  /** Data dir root — used to persist manual artist-image overrides. */
  dataDir?: string;
  /** Plugin registry, used to resolve lyrics-capable sources on demand. */
  pluginRegistry?: PluginRegistry;
  /** Cross-protocol share-rescan notify (the slskd addon since phase 3). */
  notifyLibraryChanged?: () => Promise<void>;
  /** slskd handle, used to suppress albums with an in-flight (non-job) transfer. */
  /** Spotify portrait lookup, when the spotify plugin is configured. Lets the
   *  on-demand artist-image fill reuse the same provider chain as the windowed
   *  enrichment task instead of a Lidarr-only shortcut (issue #250). */
  lookupArtistImageSpotify?: ((name: string) => Promise<string | null>) | null;
  /** Plugin-backed portrait lookup (Discogs today — issue #422): third seat of
   *  the provider chain the on-demand fill walks. */
  lookupArtistImageDiscogs?:
    ((artist: { id: string; name: string }) => Promise<string | null>) | null;
  /** Analysis-sidecar client: preferred BPM detector for on-demand analysis
   *  (Essentia — the local music-tempo fallback makes frequent octave errors).
   *  Null when no sidecar is configured. */
  audioFeaturesClient?: AudioFeaturesClient | null;
  /** MusicBrainz client for the multi-source metadata-candidates gatherer
   *  (issue #411) — null/absent omits the musicbrainz source rather than
   *  failing the request. */
  mbClient?: MusicBrainzClient | null;
  /** Incremental rescan hook, run after an identify apply retags a file
   *  (mirrors DownloadReviewDeps.scanIncremental). */
  scanIncremental?: (relPaths: string[]) => Promise<void>;
  /** Overridable for tests; defaults to services/audio-tags.js `writeAudioTags`. */
  writeTags?: (abs: string, tags: AudioTags) => Promise<boolean>;
  /** Overridable for tests; defaults to services/audio-tags.js `readAudioTags`. */
  readTags?: (abs: string) => Promise<AudioTags>;
  /** The MCP `complete_album` seams, for the album page's Complete action
   *  (issue #737). Absent → the action answers 503. */
  acquisition?: Omit<CompleteAlbumDeps, 'db' | 'lidarr'>;
  /** The one-click track Get (#1885), for "get a better copy" of a song (#2032). */
  requestTrackGet?: (req: TrackGetRequest) => TrackGetAnswer;
}

interface AlbumRow {
  id: string;
  name: string;
  artist: string;
  artist_id: string;
  cover_art: string | null;
  song_count: number;
  duration: number;
  year: number | null;
  genre: string | null;
  created: string | null;
  starred: string | null;
  classification: string;
  hidden: number;
  manual_override: number;
  cover_rev: number;
}

export interface SongRow {
  id: string;
  album_id: string;
  album_name: string;
  album_cover_art: string | null;
  album_cover_rev: number | null;
  title: string;
  artist: string;
  artist_id: string;
  album_artist: string;
  album_artist_id: string;
  track: number | null;
  disc: number | null;
  duration: number;
  year: number | null;
  genre: string | null;
  composer: string | null;
  conductor: string | null;
  work: string | null;
  movement: string | null;
  movement_number: number | null;
  cover_art: string | null;
  path: string;
  size: number | null;
  bit_rate: number | null;
  sample_rate: number | null;
  bit_depth: number | null;
  channels: number | null;
  suffix: string | null;
  content_type: string | null;
  created: string | null;
  starred: string | null;
  bpm: number | null;
  key: string | null;
  energy: number | null;
  loudness: number | null;
  valence: number | null;
  danceability: number | null;
  acousticness: number | null;
  instrumental: number | null;
  mood: string | null;
  popularity: number | null;
}

interface ArtistRow {
  id: string;
  name: string;
  album_count: number;
  cover_art: string | null;
  starred: string | null;
  cover_rev: number;
}

const ALBUM_SELECT = `
  SELECT id, name, artist, artist_id, cover_art, song_count, duration,
         year, genre, created, starred, classification, hidden, manual_override, cover_rev
  FROM library_albums
`;

export const SONG_SELECT = `
  SELECT s.id, s.album_id, a.name AS album_name, a.cover_art AS album_cover_art,
         a.cover_rev AS album_cover_rev,
         s.title, s.artist, s.artist_id, s.album_artist, s.album_artist_id,
         s.track, s.disc, s.duration, s.year, s.genre, s.composer, s.conductor,
         s.work, s.movement, s.movement_number,
         s.cover_art, s.path, s.size, s.bit_rate, s.sample_rate, s.bit_depth, s.channels,
         s.suffix, s.content_type,
         s.created, s.starred, s.bpm, s.key,
         s.energy, s.loudness, s.valence, s.danceability, s.acousticness,
         s.instrumental, s.mood, s.popularity
  FROM library_songs s
  LEFT JOIN library_albums a ON a.id = s.album_id
`;

function rowToAlbum(r: AlbumRow): Album & { classification: string; hidden: boolean } {
  return {
    id: r.id,
    name: r.name,
    artist: r.artist,
    artistId: r.artist_id,
    // Cover is keyed on the album id: the cover route checks canonical artwork
    // (library_artwork) by this id, falling back to a representative song's
    // on-disk art. Using the id directly (not the stored cover_art, which is a
    // legacy song id on rows scanned before this change) makes canonical art
    // resolve without waiting for a rescan.
    coverArt: r.id,
    // The cover's identity: bumped whenever its bytes change (#1666), so a URL
    // built from coverArt + coverRev changes with the image.
    coverRev: r.cover_rev ?? 0,
    songCount: r.song_count,
    duration: r.duration,
    year: r.year ?? undefined,
    genre: r.genre ?? undefined,
    created: r.created ?? '',
    starred: r.starred ?? undefined,
    classification: r.classification,
    hidden: r.hidden === 1,
  };
}

export function rowToSong(r: SongRow): Song {
  return {
    id: r.id,
    title: r.title,
    album: r.album_name ?? '',
    albumId: r.album_id,
    artist: r.artist,
    artistId: r.artist_id,
    albumArtist: r.album_artist || undefined,
    albumArtistId: r.album_artist_id || undefined,
    track: r.track ?? undefined,
    disc: r.disc ?? undefined,
    year: r.year ?? undefined,
    genre: r.genre ?? undefined,
    composer: r.composer ?? undefined,
    conductor: r.conductor ?? undefined,
    work: r.work ?? undefined,
    movement: r.movement ?? undefined,
    movementNumber: r.movement_number ?? undefined,
    coverArt: r.cover_art ?? r.album_cover_art ?? r.album_id,
    // A song's cover resolves to its album's (canonical, then folder art), so it
    // carries the album's revision.
    coverRev: r.album_cover_rev ?? 0,
    size: r.size ?? 0,
    contentType: r.content_type ?? '',
    suffix: r.suffix ?? '',
    duration: r.duration,
    bitRate: r.bit_rate ?? 0,
    sampleRate: r.sample_rate ?? undefined,
    bitDepth: r.bit_depth ?? undefined,
    channels: r.channels ?? undefined,
    path: r.path,
    created: r.created ?? '',
    starred: r.starred ?? undefined,
    bpm: r.bpm ?? undefined,
    key: r.key ?? undefined,
    energy: r.energy ?? undefined,
    loudness: r.loudness ?? undefined,
    valence: r.valence ?? undefined,
    danceability: r.danceability ?? undefined,
    acousticness: r.acousticness ?? undefined,
    instrumental: r.instrumental ?? undefined,
    mood: r.mood ?? undefined,
    popularity: r.popularity ?? undefined,
  };
}

/** SongRow → the scorer's SongFeatures (incl. the perceptual axes). */
function songRowFeatures(r: SongRow): SongFeatures {
  return {
    bpm: r.bpm ?? undefined,
    key: r.key ?? undefined,
    genre: r.genre ?? undefined,
    duration: r.duration,
    year: r.year ?? undefined,
    artistId: r.artist_id,
    recordingKey: recordingKey(r.artist_id, r.title, r.duration) ?? undefined,
    energy: r.energy ?? undefined,
    valence: r.valence ?? undefined,
    danceability: r.danceability ?? undefined,
    instrumental: r.instrumental ?? undefined,
    acousticness: r.acousticness ?? undefined,
  };
}

function rowToArtist(r: ArtistRow): Artist {
  return {
    id: r.id,
    name: r.name,
    albumCount: r.album_count,
    // Keyed on the artist id so the cover route serves the canonical Lidarr
    // poster (audio files carry none); disk fallback finds a representative song.
    coverArt: r.id,
    coverRev: r.cover_rev ?? 0,
    starred: r.starred ?? undefined,
  };
}

function albumOrderBy(type: string): string {
  switch (type) {
    case 'newest':
      return 'created DESC, name COLLATE NOCASE ASC';
    case 'random':
      return 'RANDOM()';
    case 'recent':
      return 'created DESC';
    case 'frequent':
      // Navidrome's "frequent" requires play-count data we don't sync yet.
      return 'created DESC';
    case 'starred':
      return 'starred DESC, name COLLATE NOCASE ASC';
    case 'alphabeticalByArtist':
      return 'artist COLLATE NOCASE ASC, year ASC NULLS LAST, name COLLATE NOCASE ASC';
    case 'byYear':
      return 'year ASC NULLS LAST, name COLLATE NOCASE ASC';
    case 'alphabeticalByName':
    default:
      return 'name COLLATE NOCASE ASC';
  }
}

export function libraryRoutes(musicDir?: string, options: LibraryRoutesOptions = {}) {
  const app = new Hono<AuthEnv>();
  // Self-contained error mapping so typed throws (e.g. requireAdmin's
  // ForbiddenError) become the standard { error, code } + status even when this
  // router is mounted on a bare app (as the route tests do) without the global
  // onError. Mirrors the app-level handler.
  app.onError(errorHandler);
  const {
    curator,
    runSync,
    rebucket,
    maintenance,
    lidarr,
    coverCacheDir,
    dataDir,
    pluginRegistry,
    audioFeaturesClient,
    lookupArtistImageSpotify,
    lookupArtistImageDiscogs,
    mbClient,
    scanIncremental,
    writeTags,
    readTags,
    acquisition,
    requestTrackGet,
  } = options;
  // A deleted file's slskd share entry doesn't go away on its own — see
  // ShareRescanScheduler. Debounced so an album/bulk delete triggers one
  // rescan, not one per file; a no-op (never scheduled) when slskd isn't
  // configured.
  const shareRescan = new ShareRescanScheduler(async () => {
    await options.notifyLibraryChanged?.();
  });

  app.get('/artists', (c) => {
    const db = getDatabase();
    // Metadata filters use any-track semantics: an artist matches when at
    // least one of their songs does (see library-filter-sql.ts). With no
    // filter params this stays byte-identical to the historical query.
    const filter = parseLibraryFilter(c.req.queries());
    const frag = artistFilterWheres(filter);
    const filterClause = frag.wheres.length ? ` AND ${frag.wheres.join(' AND ')}` : '';
    const size = clampQueryInt(c, 'size', { fallback: ARTISTS_PAGE_MAX, max: ARTISTS_PAGE_MAX });
    const offsetRaw = Number(c.req.query('offset') ?? 0);
    const offset = Number.isFinite(offsetRaw) ? Math.max(Math.trunc(offsetRaw), 0) : 0;
    const rows = db
      .query<ArtistRow, (string | number)[]>(
        // split_compound = 0: a compound that split ("Charly García y Luis
        // Alberto Spinetta") is represented by its member tiles, not its own —
        // the row stays reachable via direct links/search. fragment_of IS NULL is
        // the other direction (#864): a compound that did NOT split, whose base
        // row already represents the same album. album_count > 0: a guest credited
        // on someone else's song stays reachable by link and search, not as a tile.
        `SELECT id, name, album_count, cover_art, starred, cover_rev
         FROM library_artists
         WHERE hidden = 0 AND split_compound = 0 AND fragment_of IS NULL AND album_count > 0 AND name != 'Various Artists' COLLATE NOCASE${filterClause}
         ORDER BY name COLLATE NOCASE ASC LIMIT ? OFFSET ?`,
      )
      // One row past the page is what proves there is a next one, so the cap
      // announces itself instead of silently dropping artists (#1058).
      .all(...frag.params, size + 1, offset);
    if (rows.length > size) c.header('X-Truncated', 'true');
    return c.json(rows.slice(0, size).map(rowToArtist));
  });

  // Resolve an artist *name* to its canonical id so the player/search can link a
  // track with no known `artistId` (e.g. a Soulseek network hit) to the real
  // artist page when that artist exists locally. Diacritic-insensitive; 404 when
  // the artist isn't in the library (caller falls back to /library).
  app.get('/artists/by-name', (c) => {
    const name = (c.req.query('name') ?? '').trim();
    if (!name) return c.json({ error: 'Missing name' }, 400);
    const db = getDatabase();
    // Fast path: exact case-insensitive match.
    const exact = db
      .query<{ id: string }, [string]>(
        `SELECT id FROM library_artists WHERE name = ? COLLATE NOCASE AND hidden = 0 LIMIT 1`,
      )
      .get(name);
    if (exact) return c.json({ id: exact.id });
    // Fallback: diacritic-folded scan ("La Portuária" ↔ "La Portuaria").
    const target = normalizeArtistForGrouping(name);
    const rows = db
      .query<{ id: string; name: string }, []>(
        `SELECT id, name FROM library_artists WHERE hidden = 0`,
      )
      .all();
    const match = rows.find((r) => normalizeArtistForGrouping(r.name) === target);
    if (!match) return c.json({ error: 'Artist not found' }, 404);
    return c.json({ id: match.id });
  });

  app.get('/artists/:id', async (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const artistRow = db
      .query<ArtistRow, [string]>(
        `SELECT id, name, album_count, cover_art, starred, cover_rev
         FROM library_artists WHERE id = ?`,
      )
      .get(id);
    if (!artistRow) {
      return c.json({ error: 'Artist not found' }, 404);
    }
    const allRows = db
      .query<AlbumRow, [string, string]>(
        `${ALBUM_SELECT} WHERE (artist_id = ? OR id IN (SELECT album_id FROM library_album_artists WHERE artist_id = ?)) AND hidden = 0
         ORDER BY year DESC NULLS LAST, name COLLATE NOCASE ASC`,
      )
      .all(id, id);
    const downloadingKeys = getDownloadingGroupKeys(db);
    const visible = allRows.filter(
      (r) =>
        !downloadingKeys.has(
          `${normalizeArtistForGrouping(r.artist)} ${normalizeForGrouping(r.name)}`,
        ),
    );
    // Split full-lengths (the grid) from singles & EPs (their own section).
    const albums = visible
      .filter((r) => r.classification !== 'single' && r.classification !== 'ep')
      .map(rowToAlbum);
    const singlesAndEps = visible
      .filter((r) => r.classification === 'single' || r.classification === 'ep')
      .map(rowToAlbum);
    attachAlbumArtists(db, albums);
    attachAlbumArtists(db, singlesAndEps);
    const meta = getArtistMeta(db, id);
    const origin = getArtistOrigin(db, id);
    return c.json({
      artist: {
        ...rowToArtist(artistRow),
        bio: meta?.bio ?? null,
        urls: meta?.urls ?? [],
        origin: origin ? { country: origin.country, source: origin.source } : null,
        // Issue #213: tell the web whether a library_artist_meta row exists
        // at all. `metaExists=false` means *never fetched* (different from a
        // tombstoned row, which is `metaExists=true && bio=null`) — the
        // client uses this to fire a one-shot auto-fetch on first visit.
        metaExists: meta !== null,
        manualOverride: meta?.manualOverride ?? false,
        // Where each header value came from (#1855), so a wrong one can be reported
        // to the right place. Only what is recorded: a portrait's provider is not.
        sources: artistSources(db, id),
      },
      albums,
      singlesAndEps,
    });
  });

  /**
   * Curator origin correction (docs/artist-origin.md). `country: null` writes a
   * permanent **user tombstone** ("no origin", e.g. MB was wrong) — distinct
   * from deleting the row, which would reopen the artist to the enrichment
   * task. A `source='user'` row is never overwritten by the background fill.
   */
  app.put('/artists/:id/origin', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const db = getDatabase();
    const body = await c.req.json<{ country?: string | null }>().catch(() => null);
    // Shared with MCP's `set_artist_origin` (#759) — one tested write, not two.
    const result = mutateArtistOrigin(db, id, body && 'country' in body ? body.country : undefined);
    if (!result.ok) {
      const code = result.status === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR';
      return c.json({ error: result.error, code }, result.status);
    }
    return c.json({ origin: result.origin });
  });

  /**
   * Curator MBID correction (issue #610). Lidarr's `/artist/lookup` returns
   * every artist sharing a name, so a homonym ("Emilia" → ten exact hits) can
   * cache the wrong id, and everything MBID-first — bio, origin, Discogs
   * genres, artist image — then resolves the wrong artist *correctly*. Fixing
   * the derived rows one by one leaves the cause in place, so this writes the
   * `source='user'` tier (rank 4, above `tag`) that nothing else ever wrote,
   * and evicts the rows the wrong id produced so they re-derive.
   *
   * `mbid: null` deletes the override instead of tombstoning it: an ambiguous
   * name now resolves to null rather than to a guess, so reopening the artist
   * to automatic resolution is safe.
   */
  app.put('/artists/:id/mbid', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const db = getDatabase();
    const artist = db
      .query<{ id: string; name: string }, [string]>(
        `SELECT id, name FROM library_artists WHERE id = ?`,
      )
      .get(id);
    if (!artist) return c.json({ error: 'Artist not found', code: 'NOT_FOUND' }, 404);

    const body = await c.req.json<{ mbid?: string | null }>().catch(() => null);
    if (!body || !('mbid' in body)) {
      return c.json({ error: 'mbid required', code: 'VALIDATION_ERROR' }, 400);
    }
    // One tested write, shared with MCP's `set_artist_mbid` (#1112) — this route
    // held the only copy, and its clear branch was a plain `deleteMbid`, which the
    // next automatic pass simply undoes by re-resolving the same homonym.
    const result = mutateArtistMbid(db, id, body.mbid ?? null);
    if (!result.ok) {
      return c.json(
        { error: result.error, code: result.status === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR' },
        result.status,
      );
    }
    recordAudit(db, c.get('user'), 'artist.mbid', {
      targetKind: 'artist',
      targetId: id,
      detail:
        result.mbid.id === null
          ? `${artist.name} — MBID tombstoned as wrong/unknown`
          : `${artist.name} → ${result.mbid.id}`,
    });
    return c.json({ mbid: result.mbid.id, source: result.mbid.id === null ? null : 'user' });
  });

  /** Origin facets: countries present in the library + the unknown count. */
  app.get('/origin-countries', (c) => {
    return c.json(listOriginFacets(getDatabase()));
  });

  /**
   * Force a re-fetch of this artist's bio/links from an artist-info-capable
   * source (Discogs), even if a row already exists — unless it's a curator's
   * manual override, which this never touches (issue #195).
   */
  app.post('/artists/:id/refresh-info', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const db = getDatabase();
    const artist = db
      .query<{ id: string; name: string }, [string]>(
        `SELECT id, name FROM library_artists WHERE id = ?`,
      )
      .get(id);
    if (!artist) return c.json({ error: 'Artist not found' }, 404);

    const existing = getArtistMeta(db, id);
    if (existing?.manualOverride) {
      return c.json(
        { error: 'This artist has a manual bio/links override — clear it before refreshing.' },
        409,
      );
    }

    const result = await fetchAndStoreArtistInfo(db, lidarr, pluginRegistry, artist, dataDir);
    if (result.kind === 'error') return c.json({ error: result.message }, 502);
    return c.json({ bio: result.bio, urls: result.urls });
  });

  /**
   * Silent one-shot auto-fetch (issue #213). Mirrors the curator
   * `refresh-info` route but:
   *  - is available to any authenticated user (not curator-gated) so a non-curator
   *    who hits the artist page benefits too;
   *  - never surfaces a 409/502 — a manual-override row is a no-op (returns the
   *    current values), and a transient source error returns the existing row
   *    rather than failing the request;
   *  - the client only fires this when `metaExists=false`, so the post-fetch
   *    "did the row exist yet?" check is the tombstone guard the issue calls
   *    out: a confident miss is written once, never re-fetched on every load.
   */
  app.post('/artists/:id/auto-fetch-info', async (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const artist = db
      .query<{ id: string; name: string }, [string]>(
        `SELECT id, name FROM library_artists WHERE id = ?`,
      )
      .get(id);
    if (!artist) return c.json({ bio: null, urls: [] });
    const existing = getArtistMeta(db, id);
    if (existing?.manualOverride) {
      // Curator edit wins — the auto path never overwrites it. Return the
      // current values so the client has something to display.
      return c.json({ bio: existing.bio, urls: existing.urls });
    }
    const result = await fetchAndStoreArtistInfo(db, lidarr, pluginRegistry, artist, dataDir);
    if (result.kind === 'error') {
      // Silent degrade — return whatever we already have (likely null/[]), no
      // 5xx surfaced to the client. The auto-trigger must never toa­st on
      // failure; that's the explicit user Refresh's job.
      return c.json({ bio: existing?.bio ?? null, urls: existing?.urls ?? [] });
    }
    return c.json({ bio: result.bio, urls: result.urls });
  });

  /**
   * On-visit completion (#1855): fill whatever of bio, origin and portrait is
   * still missing and due, in one call, then answer the header fields so the
   * page patches in place. Silent like `auto-fetch-info`: never a 5xx.
   */
  app.post('/artists/:id/complete', async (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const artist = db
      .query<{ id: string; name: string }, [string]>(
        `SELECT id, name FROM library_artists WHERE id = ? AND hidden = 0`,
      )
      .get(id);
    if (!artist) return c.json({ error: 'Artist not found' }, 404);
    const mb = getMbClient(dataDir);
    const { filled } = await completeArtist(
      db,
      {
        fetchInfo: (a) => fetchAndStoreArtistInfo(db, lidarr, pluginRegistry, a, dataDir),
        origin: mb
          ? {
              lidarr,
              lookupArtistOrigin: (mbid) => mb.getArtistOrigin(mbid),
              corroboration: {
                libraryAlbums: libraryAlbumTitles(db, artist.id),
                releaseGroupsFor: async (mbid) =>
                  (await mb.getArtistReleaseGroups(mbid)).map((rg) => rg.title),
              },
            }
          : null,
        portrait: coverCacheDir
          ? {
              lidarr,
              spotifyLookup: lookupArtistImageSpotify ?? null,
              discogsLookup: lookupArtistImageDiscogs ?? null,
              coverCacheDir,
            }
          : null,
      },
      artist,
    );
    const meta = getArtistMeta(db, id);
    const origin = getArtistOrigin(db, id);
    const row = db
      .query<{ cover_art: string | null }, [string]>(
        `SELECT cover_art FROM library_artists WHERE id = ?`,
      )
      .get(id);
    return c.json({
      filled,
      bio: meta?.bio ?? null,
      urls: meta?.urls ?? [],
      metaExists: meta !== null,
      origin: origin ? { country: origin.country, source: origin.source } : null,
      coverArt: row?.cover_art ?? null,
      coverRev: artistCoverRev(db, id),
      sources: artistSources(db, id),
    });
  });

  /** Curator hand-edit of an artist's bio/links — locks out the background task. */
  app.put('/artists/:id/info', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const db = getDatabase();
    const artist = db
      .query<{ id: string }, [string]>(`SELECT id FROM library_artists WHERE id = ?`)
      .get(id);
    if (!artist) return c.json({ error: 'Artist not found' }, 404);

    const body = await c.req.json<{ bio?: string | null; urls?: string[] }>().catch(() => null);
    if (!body) return c.json({ error: 'Invalid body' }, 400);
    const bio = body.bio?.trim() || null;
    const urls = (body.urls ?? []).map((u) => u.trim()).filter(Boolean);

    upsertArtistMeta(db, { artistId: id, bio, urls, source: 'user', manualOverride: true });
    return c.json({ bio, urls });
  });

  // Paginated individual songs for one artist (the artist page's "Songs" tab —
  // lazy-loaded, sortable, starred-filterable). Separate from /artists/:id so the
  // potentially-large track list loads on demand, not with the album shell.
  app.get('/artists/:id/songs', (c) => {
    const id = c.req.param('id');
    const size = clampQueryInt(c, 'size', { fallback: 60, max: 200 });
    const offset = Math.max(Number(c.req.query('offset') ?? 0), 0);
    const sort = c.req.query('sort') ?? 'newest';
    const db = getDatabase();
    const wheres = [
      '(s.artist_id = ? OR s.id IN (SELECT song_id FROM library_song_artists WHERE artist_id = ?))',
      's.hidden = 0',
    ];
    const params: Array<string | number> = [id, id];
    // Standardized metadata filters (bpm/key/mood/…); `starred=true` is part of
    // the same grammar and keeps its historical meaning here (song-level).
    const frag = songFilterWheres(parseLibraryFilter(c.req.queries()), 's');
    wheres.push(...frag.wheres);
    params.push(...frag.params);
    const rows = db
      .query<SongRow, (string | number)[]>(
        `${SONG_SELECT} WHERE ${wheres.join(' AND ')}
         ORDER BY ${songOrderBy(sort)} LIMIT ? OFFSET ?`,
      )
      .all(...params, size, offset);
    const songs = rows.map(rowToSong);
    attachSongArtists(db, songs);
    return c.json(songs);
  });

  app.get('/artists/:id/appears-on', (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const rows = db
      .query<AlbumRow, [string, string]>(
        `${ALBUM_SELECT} WHERE id IN (
           SELECT DISTINCT ls.album_id FROM library_songs ls
           JOIN library_albums la ON la.id = ls.album_id
           WHERE (ls.artist_id = ? OR ls.id IN (SELECT song_id FROM library_song_artists WHERE artist_id = ?))
             AND la.classification = 'compilation' AND la.hidden = 0
         )
         ORDER BY year DESC NULLS LAST, name COLLATE NOCASE ASC`,
      )
      .all(id, id);
    const albums = rows.map(rowToAlbum);
    attachAlbumArtists(db, albums);
    return c.json(albums);
  });

  // Dedicated singles & EPs listing (the /library/singles view). Mirrors /albums
  // but inverts the grid filter: only single + ep releases.
  app.get('/singles', async (c) => {
    const type = c.req.query('type') ?? 'newest';
    const size = clampQueryInt(c, 'size', { fallback: 60, max: 500 });
    const offset = Math.max(Number(c.req.query('offset') ?? 0), 0);
    const order = albumOrderBy(type);
    const db = getDatabase();
    // Exclude actively-downloading albums in SQL (pre-LIMIT) to keep pagination
    // correct — see downloadingExclusion(). Also keys on in-flight slskd transfers.
    const excl = downloadingExclusion(db);
    const wheres = ['hidden = 0', SINGLE_EP_CLASSIFICATION_SQL];
    const params: Array<string | number> = [];
    if (excl.sql) {
      wheres.push(excl.sql);
      params.push(...excl.params);
    }
    const frag = albumFilterWheres(parseLibraryFilter(c.req.queries()));
    wheres.push(...frag.wheres);
    params.push(...frag.params);
    const rows = db
      .query<AlbumRow, (string | number)[]>(
        `${ALBUM_SELECT} WHERE ${wheres.join(' AND ')}
         ORDER BY ${order} LIMIT ? OFFSET ?`,
      )
      .all(...params, size, offset);
    const singles = rows.map(rowToAlbum);
    attachAlbumArtists(db, singles);
    return c.json(singles);
  });

  app.get('/albums', async (c) => {
    const type = c.req.query('type') ?? 'newest';
    const size = clampQueryInt(c, 'size', { fallback: 20, max: 500 });
    const offset = Math.max(Number(c.req.query('offset') ?? 0), 0);
    const includeHidden = c.req.query('includeHidden') === 'true';
    const classification = c.req.query('classification');

    const db = getDatabase();
    const wheres: string[] = [];
    const params: Array<string | number> = [];
    if (!includeHidden) wheres.push('hidden = 0');
    if (classification === 'any') {
      // Every release type in one ordered page — the OpenSubsonic album lists
      // (docs/opensubsonic.md), which have no album/single split to honour.
    } else if (classification && VALID_CLASSIFICATIONS.has(classification)) {
      // Explicit classification filter (power users / internal callers).
      wheres.push('classification = ?');
      params.push(classification);
    } else {
      // Default grid: album-only (singles & EPs live on the artist page / the
      // /singles view).
      wheres.push(GRID_CLASSIFICATION_SQL);
    }
    // Exclude actively-downloading albums in SQL (not post-LIMIT) so pagination
    // stays correct — see downloadingExclusion(). Also keys on in-flight transfers.
    const excl = downloadingExclusion(db);
    if (excl.sql) {
      wheres.push(excl.sql);
      params.push(...excl.params);
    }
    // Standardized metadata filters: song-level properties match any-track via
    // EXISTS, starred filters the album row itself (library-filter-sql.ts).
    const filterFrag = albumFilterWheres(parseLibraryFilter(c.req.queries()));
    wheres.push(...filterFrag.wheres);
    params.push(...filterFrag.params);

    const whereClause = wheres.length > 0 ? `WHERE ${wheres.join(' AND ')}` : '';
    const order = albumOrderBy(type);

    const rows = db
      .query<AlbumRow, (string | number)[]>(
        `${ALBUM_SELECT} ${whereClause} ORDER BY ${order} LIMIT ? OFFSET ?`,
      )
      .all(...params, size, offset);
    const albums = rows.map(rowToAlbum);
    attachAlbumArtists(db, albums);
    return c.json(albums);
  });

  app.get('/compilations', async (c) => {
    const type = c.req.query('type') ?? 'newest';
    const size = clampQueryInt(c, 'size', { fallback: 20, max: 500 });
    const offset = Math.max(Number(c.req.query('offset') ?? 0), 0);
    const db = getDatabase();
    const order = albumOrderBy(type);
    const wheres = ['hidden = 0', `classification = 'compilation'`];
    const params: Array<string | number> = [];
    const frag = albumFilterWheres(parseLibraryFilter(c.req.queries()));
    wheres.push(...frag.wheres);
    params.push(...frag.params);
    const rows = db
      .query<AlbumRow, (string | number)[]>(
        `${ALBUM_SELECT} WHERE ${wheres.join(' AND ')}
         ORDER BY ${order} LIMIT ? OFFSET ?`,
      )
      .all(...params, size, offset);
    const compilations = rows.map(rowToAlbum);
    attachAlbumArtists(db, compilations);
    return c.json(compilations);
  });

  app.get('/albums/:id', (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const albumRow = db.query<AlbumRow, [string]>(`${ALBUM_SELECT} WHERE id = ?`).get(id);
    if (!albumRow) {
      return c.json({ error: 'Album not found', code: 'ALBUM_NOT_FOUND' }, 404);
    }
    const songRows = db
      .query<SongRow, [string]>(
        `${SONG_SELECT} WHERE s.album_id = ? AND s.hidden = 0
         ORDER BY COALESCE(s.disc, 1) ASC, s.track ASC NULLS LAST, s.title COLLATE NOCASE ASC`,
      )
      .all(id);
    const album = rowToAlbum(albumRow);
    const songs = songRows.map(rowToSong);
    attachAlbumArtists(db, [album]);
    attachSongArtists(db, songs);
    return c.json({ ...album, song: songs });
  });

  // Confirmed-incomplete only (issue #737) — the album-scoped slice of the
  // health report's completeness dimension, cheap enough for every page view.
  app.get('/albums/:id/completeness', (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    if (!db.query('SELECT 1 FROM library_albums WHERE id = ?').get(id)) {
      return c.json({ error: 'Album not found', code: 'ALBUM_NOT_FOUND' }, 404);
    }
    const row = albumConfirmedIncomplete(db, id);
    return c.json({
      albumId: id,
      confirmed: row ? { expected: row.expected, owned: row.owned, missing: row.missing } : null,
    });
  });

  // "Complete this album" — hunts only the missing tracks; the web twin of the
  // MCP `complete_album` tool, through the same `completeAlbum`.
  app.post('/albums/:id/complete', async (c) => {
    requireCurator(c);
    if (!acquisition) return c.json({ error: 'Acquisition not available' }, 503);
    const user = c.get('user');
    const res = await completeAlbum(
      { db: getDatabase(), lidarr, ...acquisition },
      { albumId: c.req.param('id') },
      { actor: user },
    );
    if (res.ok) return c.json(res);
    const status = {
      'album-not-found': 404,
      'no-target': 400,
      'acquisition-disabled': 403,
      'lidarr-unconfigured': 503,
      unresolvable: 422,
    } as const;
    return c.json({ error: res.error, reason: res.reason }, status[res.reason]);
  });

  // "Get a better copy" (#2032): a track Get for the song's own artist, title
  // and album; the folder reconcile keeps the better file and the poller
  // carries the song's history onto it. The MCP `improve_song` tool's twin.
  app.post('/songs/:id/improve', (c) => {
    requireCurator(c);
    if (!acquisition || !requestTrackGet) {
      return c.json({ error: 'Acquisition not available' }, 503);
    }
    const res = requestBetterCopy(
      {
        db: getDatabase(),
        isAcquisitionEnabled: acquisition.isAcquisitionEnabled,
        requestTrackGet,
      },
      c.req.param('id'),
      { actor: c.get('user') },
    );
    if (res.ok) return c.json(res, res.outcome === 'started' ? 202 : 200);
    const status = {
      'song-not-found': 404,
      'not-in-album-folder': 422,
      'acquisition-disabled': 403,
      'source-unavailable': 503,
    } as const;
    return c.json({ error: res.error, reason: res.reason }, status[res.reason]);
  });

  app.delete('/albums/:id', async (c) => {
    requireCurator(c);

    const albumId = c.req.param('id');
    const db = getDatabase();

    const result = await deleteAlbum(db, albumId, { musicDir, shareRescan });
    if (!result) {
      return c.json({ error: 'Album not found' }, 404);
    }

    recordAudit(db, c.get('user'), 'album.delete', {
      targetKind: 'album',
      targetId: albumId,
      detail: `${result.albumRow ? `${result.albumRow.artist} — ${result.albumRow.name}, ` : ''}${result.deletedCount} song(s) deleted`,
    });
    return c.json({
      ok: result.ok,
      deletedCount: result.deletedCount,
      failedCount: result.failedCount,
      failed: result.failed,
    });
  });

  // Curation review queue (issue #682). Listing rides the shared ServiceReview
  // snapshot rather than adding a poller here; these two are the write half —
  // a curator raising a flag from the UI, and clearing one they have handled.
  app.post('/review-flags', async (c) => {
    requireCurator(c);
    type Body = {
      targetKind?: string;
      targetId?: string;
      reason?: string;
      question?: unknown;
      caseKind?: unknown;
      options?: unknown;
    };
    const body = await c.req.json<Body>().catch(() => ({}) as Body);
    if (!isFlagTargetKind(body.targetKind)) {
      return c.json({ error: 'targetKind must be artist, album, or song' }, 400);
    }
    const targetId = (body.targetId ?? '').trim();
    const reason = (body.reason ?? '').trim();
    if (!targetId || !reason) return c.json({ error: 'targetId and reason are required' }, 400);
    // A curator over HTTP is the same trust as an agent over MCP, and files
    // through the same parser: the UI's report button sends prose, a script
    // may send a full card, and both are refused for the same bad shapes.
    const typed = parseTypedCaseInput(body);
    if (!typed.ok) return c.json({ error: typed.error }, 400);

    const db = getDatabase();
    const user = c.get('user');
    const { flag, created } = createCurationFlag(db, {
      targetKind: body.targetKind,
      targetId,
      reason,
      createdBy: user?.username ?? user?.sub ?? 'unknown',
      caseKind: typed.caseKind,
      question: typed.question,
      optionsJson: typed.optionsJson,
    });
    recordAudit(db, user, 'curation.flag', {
      targetKind: body.targetKind,
      targetId,
      detail: `${created ? 'flagged' : 'updated'}: ${typed.question ?? reason}`,
    });
    return c.json({
      ok: true,
      id: flag.id,
      created,
      servedToHuman: typed.optionsJson !== undefined,
    });
  });

  app.post('/review-flags/:id/resolve', (c) => {
    requireCurator(c);
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id)) return c.json({ error: 'invalid flag id' }, 400);
    const db = getDatabase();
    const user = c.get('user');
    // Already-resolved and unknown are the same answer to the caller: there is
    // nothing left open under that id.
    if (!resolveCurationFlag(db, id, user?.username ?? user?.sub ?? 'unknown')) {
      return c.json({ error: 'Flag not found or already resolved' }, 404);
    }
    recordAudit(db, user, 'curation.flag', {
      targetKind: 'flag',
      targetId: String(id),
      detail: 'resolved',
    });
    return c.json({ ok: true });
  });

  // GET /api/library/untracked  (admin)
  // Completed downloads with no relative_path — files that predate the library
  // organizer and are otherwise invisible to playlist/deletion logic. Run the
  // backfill-untracked script to resolve the ones still on disk.
  app.get('/untracked', (c) => {
    requireAdmin(c);
    const db = getDatabase();
    const limit = clampQueryInt(c, 'limit', { fallback: 200, max: 1000 });
    const total = (
      db
        .query('SELECT COUNT(*) AS c FROM completed_downloads WHERE relative_path IS NULL')
        .get() as {
        c: number;
      }
    ).c;
    const rows = db
      .query(
        `SELECT transfer_key AS transferKey, username, directory, filename, basename,
                completed_at AS completedAt
         FROM completed_downloads
         WHERE relative_path IS NULL
         ORDER BY completed_at DESC
         LIMIT ?`,
      )
      .all(limit);
    return c.json({ total, rows });
  });

  // --- Curation admin endpoints -------------------------------------------------
  app.post('/albums/:id/hide', (c) => {
    requireCurator(c);
    if (!curator) return c.json({ error: 'Curator not available' }, 503);
    const ok = curator.setManualOverride(c.req.param('id'), { hidden: true });
    if (ok) {
      recordAudit(getDatabase(), c.get('user'), 'album.classify', {
        targetKind: 'album',
        targetId: c.req.param('id'),
        detail: 'hidden',
      });
    }
    return c.json({ ok });
  });

  app.post('/albums/:id/unhide', (c) => {
    requireCurator(c);
    if (!curator) return c.json({ error: 'Curator not available' }, 503);
    const ok = curator.setManualOverride(c.req.param('id'), { hidden: false });
    if (ok) {
      recordAudit(getDatabase(), c.get('user'), 'album.classify', {
        targetKind: 'album',
        targetId: c.req.param('id'),
        detail: 'unhidden',
      });
    }
    return c.json({ ok });
  });

  app.post('/albums/:id/reclassify', async (c) => {
    requireCurator(c);
    if (!curator) return c.json({ error: 'Curator not available' }, 503);
    const body = await c.req.json<{ classification?: string }>();
    const cls = body.classification;
    if (!cls || !VALID_CLASSIFICATIONS.has(cls)) {
      return c.json({ error: 'Invalid classification' }, 400);
    }
    const ok = curator.setManualOverride(c.req.param('id'), {
      classification: cls as 'album' | 'single' | 'compilation' | 'unknown',
    });
    if (ok) {
      recordAudit(getDatabase(), c.get('user'), 'album.classify', {
        targetKind: 'album',
        targetId: c.req.param('id'),
        detail: `classification → ${cls}`,
      });
    }
    return c.json({ ok });
  });

  app.post('/albums/:id/clear-override', (c) => {
    requireCurator(c);
    if (!curator) return c.json({ error: 'Curator not available' }, 503);
    const ok = curator.clearManualOverride(c.req.param('id'));
    return c.json({ ok });
  });

  // Re-fetch better cover/year/release-type for one album from Lidarr and
  // overwrite what's stored (the "fix a wrong/poor thumbnail" action). Admin
  // only; 503 when Lidarr is unconfigured, 404 when the album/match is absent.
  app.post('/albums/:id/optimize-metadata', async (c) => {
    requireCurator(c);
    if (!lidarr) return c.json({ error: 'Lidarr not configured' }, 503);
    const result = await optimizeAlbum(getDatabase(), lidarr, c.req.param('id'), {
      apply: true,
      coverCacheDir,
    });
    if (!result.matched) {
      return c.json({ ...result, error: 'No confident Lidarr match for this album' }, 404);
    }
    return c.json(result);
  });

  // User-driven metadata fix: search every configured source (Lidarr,
  // MusicBrainz, Discogs, the album's own file tags) with an *editable* query
  // (defaults to the album's current "<artist> <album>", which the user can
  // override when the stored artist is wrong — e.g. "<Desconocido>") and return
  // ranked, deduped candidates to confirm. Admin only. No longer 503s when a
  // source is unconfigured/down — `sources[]` reports each one's status so the
  // UI can degrade gracefully instead of blocking on Lidarr specifically
  // (issue #411).
  app.get('/albums/:id/metadata-candidates', async (c) => {
    requireCurator(c);
    const result = await gatherCandidates(
      { db: getDatabase(), lidarr, mb: mbClient, plugins: pluginRegistry, musicDir },
      c.req.param('id'),
      c.req.query('q'),
    );
    if (!result) return c.json({ error: 'Album not found' }, 404);
    return c.json(result);
  });

  /**
   * The canonical tracklist behind a MusicBrainz candidate (issue #413).
   *
   * Scoped to the release-group id the candidate already carries rather than
   * re-searching, so what a curator applies is exactly the release they picked
   * in the modal. MusicBrainz-only by nature: it is the one candidate source
   * that publishes a per-track tracklist, which is why this is its own route
   * instead of a field on the generic candidate contract.
   */
  app.get('/musicbrainz/release-groups/:rgid/tracklist', async (c) => {
    requireCurator(c);
    if (!mbClient) return c.json({ error: 'MusicBrainz not configured' }, 503);
    const tracks = await mbClient.getCanonicalTracklist(c.req.param('rgid'));
    return c.json({ tracks });
  });

  // Apply a confirmed correction (from a candidate or free-text). Persists an
  // override the scanner honors and re-buckets the canonical rows immediately.
  // Admin only. Does NOT require Lidarr (free-text fallback works offline).
  app.post('/albums/:id/metadata', async (c) => {
    requireCurator(c);
    const body = await c.req.json<ApplyMetadataRequest>().catch(() => ({}) as ApplyMetadataRequest);
    if (
      !body.artist?.trim() &&
      !body.album?.trim() &&
      body.year == null &&
      !body.coverUrl &&
      !body.releaseType
    ) {
      return c.json({ error: 'Nothing to apply' }, 400);
    }
    const db = getDatabase();
    const old = db
      .query<{ name: string; artist: string }, [string]>(
        'SELECT name, artist FROM library_albums WHERE id = ?',
      )
      .get(c.req.param('id'));
    const result = applyMetadataFix(db, c.req.param('id'), body, { coverCacheDir });
    if (!result) return c.json({ error: 'Album not found' }, 404);
    recordAudit(db, c.get('user'), 'album.metadata', {
      targetKind: 'album',
      targetId: result.albumId,
      detail: `"${old?.artist} — ${old?.name}" → "${result.artist} — ${result.album}"`,
    });
    return c.json(result);
  });

  // Cover picker: aggregate the covers a user can choose from to fix an album's
  // artwork — the current cover, deduped Lidarr alternatives (omitted when Lidarr
  // is unconfigured, not a 503), and one entry per *distinct* image embedded in
  // the album's own tracks. Admin only.
  app.get('/albums/:id/cover-candidates', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const db = getDatabase();
    const album = db
      .query<{ id: string; cover_rev: number }, [string]>(
        'SELECT id, cover_rev FROM library_albums WHERE id = ?',
      )
      .get(id);
    if (!album) return c.json({ error: 'Album not found' }, 404);

    // Rev'd, so the picker's Current thumbnail is not the day-cached old cover
    // after an apply (#1666).
    const current: AlbumCoverCandidate = {
      source: 'current',
      url: coverRoutePath(id, album.cover_rev),
      label: 'Current',
    };

    let lidarr_: AlbumCoverCandidate[] = [];
    if (lidarr) {
      const res = await searchCandidates(db, lidarr, id, c.req.query('q'));
      const cands = res?.candidates ?? [];
      const labelByUrl = new Map<string, string>();
      for (const cand of cands) {
        if (cand.coverUrl && !labelByUrl.has(cand.coverUrl)) {
          labelByUrl.set(cand.coverUrl, `${cand.title}${cand.year ? ` (${cand.year})` : ''}`);
        }
      }
      lidarr_ = dedupeCoverUrls(cands.map((x) => x.coverUrl)).map((url) => ({
        source: 'lidarr' as const,
        url,
        label: labelByUrl.get(url) ?? 'Lidarr cover',
      }));
    }

    let files: AlbumCoverCandidate[] = [];
    if (musicDir) {
      const md = expandDir(musicDir);
      const songs = db
        .query<{ id: string; path: string }, [string]>(
          `SELECT id, path FROM library_songs WHERE album_id = ?
           ORDER BY COALESCE(disc, 1), COALESCE(track, 999999), path`,
        )
        .all(id);
      const sources = songs
        .map((s) => ({ id: s.id, absPath: resolveSongPath(md, s.path) }))
        .filter((s) => isUnderMusicDir(md, s.absPath) && existsSync(s.absPath));
      const distinct = await selectDistinctEmbeddedCovers(sources, (p) =>
        extractEmbeddedPicture(p),
      );
      files = distinct.map((d) => ({
        source: 'file' as const,
        songId: d.songId,
        url: `/api/cover/${d.songId}?embedded=1`,
        label: "From this album's files",
      }));
    }

    const payload: CoverCandidatesResponse = { current, lidarr: lidarr_, files };
    return c.json(payload);
  });

  // Cover-only apply (admin): set just the album cover, leaving artist/album/year
  // untouched. A `coverUrl` (Lidarr alt / custom URL) becomes the canonical
  // artwork; a `songId` materializes that track's embedded image as the album's
  // folder cover and clears the canonical override so the file art is served.
  app.post('/albums/:id/cover', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const body = await c.req.json<ApplyCoverRequest>().catch(() => ({}) as ApplyCoverRequest);
    // Only the JSON modes: an upload's bytes come through PUT, never a JSON body.
    const result = await applyAlbumCover(getDatabase(), { musicDir, coverCacheDir }, id, {
      coverUrl: body.coverUrl,
      songId: body.songId,
    });
    if (!result.ok) return c.json({ error: result.error }, result.status);
    recordAudit(getDatabase(), c.get('user'), 'album.cover', {
      targetKind: 'album',
      targetId: id,
      detail:
        result.mode === 'canonical-url'
          ? `canonical URL: ${body.coverUrl?.trim()}`
          : `folder cover from track ${body.songId?.trim()}`,
    });
    return c.json({ ok: true, coverRev: result.coverRev });
  });

  // Upload a custom cover image (multipart form-data, field "image"). Converted to
  // a standardized square WebP (resizeCover, same treatment thumbnails get) before
  // being written as the album's folder cover, so an arbitrary upload ends up
  // looking/behaving like every other cover this route serves. Admin only. The
  // write is applyAlbumCover's upload mode, so it bumps cover_rev like the picker.
  app.put('/albums/:id/cover', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    if (!musicDir) return c.json({ error: 'Music directory not configured' }, 503);
    const db = getDatabase();
    const album = db
      .query<{ id: string }, [string]>('SELECT id FROM library_albums WHERE id = ?')
      .get(id);
    if (!album) return c.json({ error: 'Album not found' }, 404);

    let form: FormData;
    try {
      form = await c.req.formData();
    } catch {
      return c.json({ error: 'Expected multipart form-data' }, 400);
    }
    const file = form.get('image');
    if (!(file instanceof File)) return c.json({ error: 'Missing "image" file' }, 400);
    const contentType = file.type || '';
    if (!(ALLOWED_OVERRIDE_TYPES as readonly string[]).includes(contentType)) {
      return c.json({ error: 'Unsupported image type (use JPEG, PNG or WebP)' }, 415);
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      return c.json({ error: 'Image too large (max 8 MB)' }, 413);
    }
    const data = new Uint8Array(await file.arrayBuffer());
    if (data.length === 0) return c.json({ error: 'Empty image' }, 400);

    const result = await applyAlbumCover(db, { musicDir, coverCacheDir }, id, {
      upload: { data, contentType },
    });
    if (!result.ok) return c.json({ error: result.error }, result.status);
    recordAudit(db, c.get('user'), 'album.cover', {
      targetKind: 'album',
      targetId: id,
      detail: 'uploaded image as folder cover',
    });
    return c.json({ ok: true, coverRev: result.coverRev });
  });

  // ── Artist image override (admin) ──────────────────────────────────────────
  // Give an artist a proper portrait — uploaded, or copied from one of the
  // artist's album covers — overriding the auto (Lidarr/Spotify) artwork and the
  // neutral placeholder. Stored as bytes keyed on the artist id and flagged
  // manual_override=1 so the enrichment task leaves the choice alone.
  // Shared by the artist-image and album-cover upload routes.
  const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024;

  /**
   * Persist override bytes for an artist + flip the manual flag + bust caches.
   * Returns the artist's `cover_rev` after the write, which the route answers so
   * the acting client re-keys its portrait URL without waiting for the event (#1666).
   */
  function commitArtistImage(
    db: Database,
    artistId: string,
    data: Uint8Array,
    contentType: string,
  ): number {
    const rev = writeArtistImageOverride(db, dataDir!, artistId, data, contentType);
    db.run('UPDATE library_artists SET manual_override = 1 WHERE id = ?', [artistId]);
    // The override occupies the un-prefixed cache namespace for this id; drop any
    // sized variants and the negative 404 so the new portrait shows immediately.
    if (coverCacheDir) purgeDiskArtCache(coverCacheDir, artistId);
    clearCoverNegativeCache(artistId);
    return rev ?? artistCoverRev(db, artistId);
  }

  /** The artist's persisted `cover_rev` (0 when the row is gone). */
  function artistCoverRev(db: Database, id: string): number {
    return (
      db
        .query<{ cover_rev: number }, [string]>(
          'SELECT cover_rev FROM library_artists WHERE id = ?',
        )
        .get(id)?.cover_rev ?? 0
    );
  }

  function findArtist(db: Database, id: string): boolean {
    return !!db
      .query<{ id: string }, [string]>('SELECT id FROM library_artists WHERE id = ?')
      .get(id);
  }

  /**
   * On-demand portrait fill for one artist (issue #250). Mirrors the silent
   * one-shot `auto-fetch-info`: auth-gated but **never curator-gated**, so a
   * first visit to a portrait-less artist can resolve one without waiting for
   * the daily processing window (which is also default-off in the `gates` set,
   * so a fresh library could otherwise sit placeholder-only indefinitely).
   *
   * Gated on "no portrait and not a curator override" so it is one-shot per
   * artist and can never thrash the provider chain or overwrite a manual pick.
   * Degrades silently to `{ filled: false }` — an auto-trigger must not toast.
   */
  /**
   * Which artist-image sources could actually serve a portrait right now
   * (issue #422) — backs the web's "Fetch automatically" enable/disable state.
   *
   * Deliberately NOT derived from `configuredArtistImageSources`: the chain's
   * spotify/discogs closures are wired always-non-null (the enable check lives
   * inside them, at call time), so config presence would report every source
   * as available forever. This computes from the live truth instead: Lidarr
   * configured, spotify plugin enabled (the exact gate
   * `gatedSpotifyArtistImageLookup` applies), and each `artist-image`-capable
   * plugin both enabled and available (creds present).
   */
  app.get('/artist-image/sources', async (c) => {
    const sources: string[] = [];
    if (lidarr) sources.push('lidarr');
    if (pluginRegistry?.isEnabled('spotify')) sources.push('spotify');
    for (const p of pluginRegistry?.getEnabledWithCapability('artist-image') ?? []) {
      if (await p.isAvailable()) sources.push(p.manifest.id);
    }
    return c.json({ sources });
  });

  /**
   * "Fetch automatically" for one artist's portrait.
   *
   * Two things were wrong here and they compounded (#988). It **short-circuited
   * on an existing portrait**, so the menu item silently no-opped on exactly the
   * artists a user asks it about — the ones whose photo they want *replaced*.
   * That guard belonged to the bulk backfill (`NEEDS_PORTRAIT_SQL`), which is
   * fill-if-empty by design; this route is user-initiated and its only caller is
   * that menu item, so the honest reading of the click is "get me a new one".
   *
   * And it collapsed five distinct outcomes into one `{ filled: false }`, so the
   * client could not tell "no provider had a photo" from "Discogs timed out"
   * from "this artist is curator-locked" — which is why nothing could toast.
   * `reason` names them; `filled: true` carries the provider that answered.
   */
  app.post('/artists/:id/auto-fetch-image', async (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const artist = db
      .query<{ id: string; name: string; manual_override: number }, [string]>(
        `SELECT id, name, manual_override FROM library_artists WHERE id = ?`,
      )
      .get(id);
    // 200, not 404: the client distinguishes outcomes by `reason`, and an
    // error status would make HttpClient throw — losing the very distinction
    // this route was changed to provide.
    if (!artist) return c.json({ filled: false, reason: 'not-found' as const });
    // A curator-set portrait is a decision, not a gap — the one case where
    // declining is right, and now the one case that says so.
    if (artist.manual_override)
      return c.json({ filled: false, reason: 'manual-override' as const });
    if (!coverCacheDir) return c.json({ filled: false, reason: 'no-cache-dir' as const });

    try {
      const { applied, labels } = await fillArtistImages(
        db,
        {
          lidarr,
          spotifyLookup: lookupArtistImageSpotify ?? null,
          discogsLookup: lookupArtistImageDiscogs ?? null,
          coverCacheDir,
        },
        [{ id: artist.id, name: artist.name }],
      );
      // The fill bumped the artist's cover_rev (setArtwork → bumpCoverRev);
      // answering it lets the acting client re-key the portrait URL at once (#1666).
      if (applied > 0)
        return c.json({
          filled: true as const,
          source: labels[0] ?? null,
          coverRev: artistCoverRev(db, artist.id),
        });
      return c.json({ filled: false, reason: 'no-candidate' as const });
    } catch (err) {
      log.warn({ err, artistId: id }, 'artist portrait auto-fetch failed');
      return c.json({ filled: false, reason: 'error' as const });
    }
  });

  // Upload a custom portrait (multipart form-data, field "image"). Admin only.
  app.put('/artists/:id/image', async (c) => {
    requireCurator(c);
    if (!dataDir) return c.json({ error: 'Data directory not configured' }, 503);
    const id = c.req.param('id');
    const db = getDatabase();
    if (!findArtist(db, id)) return c.json({ error: 'Artist not found' }, 404);

    let form: FormData;
    try {
      form = await c.req.formData();
    } catch {
      return c.json({ error: 'Expected multipart form-data' }, 400);
    }
    const file = form.get('image');
    if (!(file instanceof File)) return c.json({ error: 'Missing "image" file' }, 400);
    const contentType = file.type || '';
    if (!(ALLOWED_OVERRIDE_TYPES as readonly string[]).includes(contentType)) {
      return c.json({ error: 'Unsupported image type (use JPEG, PNG or WebP)' }, 415);
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      return c.json({ error: 'Image too large (max 8 MB)' }, 413);
    }
    const data = new Uint8Array(await file.arrayBuffer());
    if (data.length === 0) return c.json({ error: 'Empty image' }, 400);

    return c.json({ ok: true, coverRev: commitArtistImage(db, id, data, contentType) });
  });

  // Copy one of the artist's album covers into the portrait slot. Admin only.
  app.post('/artists/:id/image/from-album', async (c) => {
    requireCurator(c);
    if (!dataDir) return c.json({ error: 'Data directory not configured' }, 503);
    const id = c.req.param('id');
    const db = getDatabase();
    if (!findArtist(db, id)) return c.json({ error: 'Artist not found' }, 404);

    const body = await c.req.json<{ albumId?: string }>().catch(() => ({}) as { albumId?: string });
    const albumId = body.albumId?.trim();
    if (!albumId) return c.json({ error: 'Provide albumId' }, 400);
    const album = db
      .query<{ id: string }, [string, string]>(
        'SELECT id FROM library_albums WHERE id = ? AND artist_id = ?',
      )
      .get(albumId, id);
    if (!album) return c.json({ error: 'Album not found for this artist' }, 404);

    // Resolve the album's cover bytes exactly as the cover route does: canonical
    // URL first, then on-disk folder/embedded art.
    let bytes = null;
    const canonical = resolveArtwork(db, albumId);
    if (canonical) bytes = await fetchRemoteCover(canonical.url);
    if (!bytes && musicDir) {
      const md = expandDir(musicDir);
      const song = db
        .query<{ path: string }, [string]>(
          `SELECT path FROM library_songs WHERE album_id = ?
           ORDER BY COALESCE(disc, 1), COALESCE(track, 999999), path LIMIT 1`,
        )
        .get(albumId);
      if (song) {
        const abs = resolveSongPath(md, song.path);
        if (isUnderMusicDir(md, abs) && existsSync(abs)) {
          bytes = await extractCover(abs, { db, relPath: song.path });
        }
      }
    }
    if (!bytes) return c.json({ error: 'That album has no cover to copy' }, 400);

    return c.json({
      ok: true,
      coverRev: commitArtistImage(db, id, bytes.data, bytes.contentType),
    });
  });

  // Remove the manual override → revert to auto (canonical) artwork or placeholder.
  app.delete('/artists/:id/image', async (c) => {
    requireCurator(c);
    if (!dataDir) return c.json({ error: 'Data directory not configured' }, 503);
    const id = c.req.param('id');
    const db = getDatabase();
    if (!findArtist(db, id)) return c.json({ error: 'Artist not found' }, 404);

    deleteArtistImageOverride(db, dataDir, id);
    db.run('UPDATE library_artists SET manual_override = 0 WHERE id = ?', [id]);
    if (coverCacheDir) {
      purgeDiskArtCache(coverCacheDir, id);
      purgeCanonicalCache(coverCacheDir, id); // also drop any stale auto-artwork cache
    }
    clearCoverNegativeCache(id);
    return c.json({ ok: true, coverRev: artistCoverRev(db, id) });
  });

  // User-corrected artist identity (admin). Writes the highest-authority
  // source='user' row — permanent: the background artist-identity task neither
  // re-resolves nor overwrites it (see upsertArtistIdentity / pendingArtistIdentityRows)
  // — then kicks a full rescan so the join tables re-bucket. Three shapes:
  //   { rawName, decision: 'single' }                  → keep the compound as one act
  //   { rawName, decision: 'split', members: [...] }   → split into the given artists
  //   { rawName, mergeInto }                           → spelling alias onto another artist
  //   { rawName, rename }                              → fix this artist's own spelling/name
  app.post('/artists/identity', async (c) => {
    requireCurator(c);
    const body = await c.req
      .json<{
        rawName?: string;
        decision?: 'single' | 'split';
        members?: string[];
        mergeInto?: string;
        rename?: string;
      }>()
      .catch(() => null);
    const db = getDatabase();

    // The artist the caller should land on after the resync, and what kind of
    // change happened — so the client can navigate deterministically instead of
    // blindly bouncing to the grid (a rename/merge lands on the resulting artist;
    // a split has no single destination). `artistId` is the deterministic id the
    // scanner will mint for the resulting name, since the web bundle can't run
    // `artistIdFor` itself. See docs/library-scanner.md "Admin identity fix".
    const result = mutateArtistIdentity(db, { dataDir }, body ?? {});
    if (!result.ok) return c.json({ error: result.error }, result.status);

    // Re-bucket only the artists this decision names, then read the library
    // back: a full scan took 15 s on prod to move 3 songs, and a 200 over an
    // unchanged library is how a split showed a green toast and did nothing
    // (#1520, #1521). The fallback full sync keeps its old, unverified reply.
    let notLanded: string | null = null;
    // Whether the catalog was rebuilt in full, not only the decision saved: a
    // re-bucket that could not read a folder leaves some rows for the next scan.
    let rebuilt = true;
    if (rebucket) {
      rebuilt = (
        await rebucket(
          [body?.rawName, body?.rename, body?.mergeInto, ...(body?.members ?? [])].filter(
            (n): n is string => typeof n === 'string' && n.trim() !== '',
          ),
        )
      ).complete;
      notLanded = verifyIdentityApplied(db, body ?? {}, result.kind);
    } else if (runSync) await runSync();
    recordAudit(db, c.get('user'), 'artist.identity', {
      targetKind: 'artist',
      targetId: body?.rawName?.trim() ?? '',
      // A split is the destructive shape — it rewrites identity/alias rows and
      // kicks a full rescan — and it was the only one recording no outcome, so
      // 36 of 45 identity actions (80%) had nothing recoverable in the log. The
      // alias table holds current STATE, not the decision, so "what did this
      // split produce, and was it right?" was unanswerable from stored data
      // (#946). Same arrow convention as the two branches that already do this.
      detail: body?.rename
        ? `rename → ${body.rename.trim()}`
        : body?.mergeInto
          ? `merge → ${body.mergeInto.trim()}`
          : body?.decision === 'split'
            ? `split → ${(body.members ?? []).map((m) => m.trim()).join(', ')}`
            : (body?.decision ?? ''),
    });
    if (notLanded) return c.json({ error: notLanded, applied: false }, 422);
    return c.json({
      ok: true,
      resynced: Boolean(rebucket ?? runSync),
      rebuilt,
      kind: result.kind,
      artistId: result.artistId,
    });
  });

  // Artist-level genre override (issue #187 A3). This is the highest-leverage
  // correction surface in the library: one row fixes every track by an artist,
  // including ones downloaded later, and it is the only thing that actually
  // resolves cases MusicBrainz has no data for — measured 2/25 artists, so the
  // manual path is the primary path here, not a fallback.
  app.get('/artists/:id/genre', (c) => {
    const db = getDatabase();
    const artist = db
      .query<{ name: string }, [string]>(`SELECT name FROM library_artists WHERE id = ?`)
      .get(c.req.param('id'));
    if (!artist) return c.json({ error: 'Artist not found' }, 404);
    const key = normalizeArtistForGrouping(artist.name);
    const row = getGenreOverride(db, 'artist', key);
    // The genres actually in effect right now, so the modal can show provenance
    // ("from file tags" vs "set by you") rather than an unexplained list.
    const current = db
      .query<{ genre: string }, [string, string]>(
        `SELECT DISTINCT sg.genre FROM library_song_genres sg
           JOIN library_songs s ON s.id = sg.song_id
          WHERE s.artist_id = ? OR s.album_artist_id = ?
          ORDER BY sg.position`,
      )
      .all(c.req.param('id'), c.req.param('id'))
      .map((r) => r.genre);
    return c.json({
      artist: artist.name,
      current,
      override: row
        ? { genres: row.genres, source: row.source, note: row.note, mode: row.mode ?? null }
        : null,
    });
  });

  // Genre weight distribution for the radar visualization (issue #222).
  app.get('/artists/:id/genre-distribution', (c) => {
    const db = getDatabase();
    const id = c.req.param('id');
    const artist = db
      .query<{ name: string }, [string]>(`SELECT name FROM library_artists WHERE id = ?`)
      .get(id);
    if (!artist) return c.json({ error: 'Artist not found' }, 404);
    return c.json({ artist: artist.name, ...artistGenreDistribution(db, id) });
  });

  app.get('/artists/:id/related', (c) => {
    const db = getDatabase();
    const id = c.req.param('id');
    const artist = db
      .query<{ id: string }, [string]>(`SELECT id FROM library_artists WHERE id = ?`)
      .get(id);
    if (!artist) return c.json({ error: 'Artist not found' }, 404);
    const raw = Number(c.req.query('limit') ?? RELATED_LIMIT_DEFAULT);
    const limit = Number.isFinite(raw)
      ? Math.min(RELATED_LIMIT_MAX, Math.max(1, Math.trunc(raw)))
      : RELATED_LIMIT_DEFAULT;
    return c.json(relatedArtists(db, id, limit));
  });

  // The artist page's "Popular" block: up to `limit` songs some signal ranks,
  // best first, or [] — the page then shows no block (docs/popularity.md).
  app.get('/artists/:id/top-songs', (c) => {
    const db = getDatabase();
    const id = c.req.param('id');
    const artist = db
      .query<{ id: string }, [string]>(`SELECT id FROM library_artists WHERE id = ?`)
      .get(id);
    if (!artist) return c.json({ error: 'Artist not found' }, 404);
    const limit = clampQueryInt(c, 'limit', { fallback: TOP_SONGS_DEFAULT, max: TOP_SONGS_MAX });
    const ids = artistTopSongIds(db, id, limit);
    if (ids.length === 0) return c.json([]);
    const rows = db
      .query<SongRow, string[]>(`${SONG_SELECT} WHERE s.id IN (${ids.map(() => '?').join(', ')})`)
      .all(...ids);
    const rank = new Map(ids.map((songId, i) => [songId, i]));
    const songs = rows.map(rowToSong).sort((x, y) => rank.get(x.id)! - rank.get(y.id)!);
    attachSongArtists(db, songs);
    return c.json(songs);
  });

  // Album-scoped counterpart of the above (issue #222 listener-facing strip).
  app.get('/albums/:id/genre-distribution', (c) => {
    const db = getDatabase();
    const id = c.req.param('id');
    const album = db
      .query<{ name: string }, [string]>(`SELECT name FROM library_albums WHERE id = ?`)
      .get(id);
    if (!album) return c.json({ error: 'Album not found' }, 404);
    return c.json({ album: album.name, ...albumGenreDistribution(db, id) });
  });

  app.post('/artists/:id/genre', async (c) => {
    requireCurator(c);
    const db = getDatabase();
    const artist = db
      .query<{ name: string }, [string]>(`SELECT name FROM library_artists WHERE id = ?`)
      .get(c.req.param('id'));
    if (!artist) return c.json({ error: 'Artist not found' }, 404);

    type Body = { genres?: string; note?: string; mode?: string };
    const body = await c.req.json<Body>().catch(() => ({}) as Body);
    // `parseGenreList`, not `splitStored`: the latter is the STORAGE decoder and
    // splits on ';' alone, so the artist scope accepted a comma-bearing genre
    // that the song scope refuses — and `applyGenreOverride` then emitted it
    // verbatim into library_song_genres. Caller input goes through the scanner's
    // own SEPARATORS so a curated genre is always a value a rescan reproduces
    // (#942). `splitStored` stays for reading rows back out.
    const genres = parseGenreList(body.genres ?? '');
    if (genres.length === 0) return c.json({ error: 'genres is required' }, 400);
    // Default append (issue #260): replacing destroys the per-song genre sets,
    // which for most artists are more specific than an artist-scope fix can be.
    // Replace stays available because for a broadly-mistagged artist it is the
    // only thing that works — see applyGenreOverride for both measurements.
    const mode = body.mode === 'replace' ? 'replace' : 'append';

    upsertGenreOverride(db, {
      scope: 'artist',
      key: normalizeArtistForGrouping(artist.name),
      genres,
      source: 'user',
      mbid: null,
      confidence: null,
      status: 'applied',
      note: body.note?.trim() || null,
      mode,
    });
    // Apply to the stored sets right away, then rescan synchronously — same
    // choice as the artist-identity route: the curator sees the corrected genre
    // immediately instead of wondering whether it took. The backfill matters on
    // its own because a scan of a large library takes minutes.
    backfillGenreOverrides(db, setSongGenres);
    let rebuilt = true;
    if (rebucket) rebuilt = (await rebucket([artist.name])).complete;
    else if (runSync) await runSync();
    recordAudit(db, c.get('user'), 'artist.genre', {
      targetKind: 'artist',
      targetId: artist.name,
      detail: genres.join(';'),
    });
    return c.json({ ok: true, genres, resynced: Boolean(rebucket ?? runSync), rebuilt });
  });

  app.delete('/artists/:id/genre', async (c) => {
    requireCurator(c);
    const db = getDatabase();
    const artist = db
      .query<{ name: string }, [string]>(`SELECT name FROM library_artists WHERE id = ?`)
      .get(c.req.param('id'));
    if (!artist) return c.json({ error: 'Artist not found' }, 404);

    const removed = deleteGenreOverride(db, 'artist', normalizeArtistForGrouping(artist.name));
    // A reset rebuilds the set from tags — the backfill can only add an
    // override's effect, never undo one. The artist's albums are enough.
    let rebuilt = true;
    if (rebucket) rebuilt = (await rebucket([artist.name])).complete;
    else if (runSync) await runSync();
    recordAudit(db, c.get('user'), 'artist.genre', {
      targetKind: 'artist',
      targetId: artist.name,
      detail: 'reset',
    });
    // `rebuilt: false`: the reset is saved, but rows a folder hid keep their old
    // genres until the next complete scan.
    return c.json({ ok: true, removed, rebuilt });
  });

  // A full rescan used to be awaited here, holding a request open for the whole
  // walk. It runs on the shared maintenance runner now (issue #622) — 202, with
  // progress on GET /api/admin/review. Falls back to the direct call only when
  // no runner is wired (tests, embedded callers).
  app.post('/sync', async (c) => {
    requireAdmin(c);
    if (!runSync) return c.json({ error: 'Sync not available' }, 503);
    if (!maintenance) {
      await runSync();
      return c.json({ ok: true });
    }
    const outcome = maintenance.start(
      'library-sync',
      new URLSearchParams(),
      c.get('user').username,
    );
    if (outcome === 'busy') {
      return c.json(
        { error: 'A maintenance pass is already running', code: 'MAINTENANCE_RUNNING' },
        409,
      );
    }
    if (outcome !== 'started') return c.json({ error: 'Sync not available' }, 503);
    return c.json({ ok: true, started: true }, 202);
  });

  // Library fragmentation diagnostic. The detector runs over `library_albums`
  // and surfaces three classes of defects that turn "all my tracks are present"
  // into "but I can't find the album": same-release rows split across artist
  // spellings, rows hidden from the grid by `hidden`/`classification`, and
  // one-track-per-release mis-splits. The web's Admin panel and the CLI
  // `scripts/check-fragments.ts` both consume this — see `docs/library-scanner.md`.
  // Library health report (issue #734) — the on-demand entry point of a
  // curation pass. Deliberately not part of the polled admin review snapshot:
  // the audit half issues per-row queries, fine once, poison in a poll loop.
  app.get('/health', async (c) => {
    requireCurator(c);
    const sample = Number(c.req.query('sample'));
    return c.json(
      await libraryHealthWithLidarr(
        getDatabase(),
        {
          ...(Number.isFinite(sample) ? { sampleSize: sample } : {}),
          ...(musicDir ? { musicDir: expandDir(musicDir) } : {}),
        },
        lidarr,
      ),
    );
  });

  // The Admin Incomplete Albums panel (#1444): the health report's confirmed
  // worklist alone. On demand for the same reason as /health — per-row queries.
  app.get('/incomplete-albums', async (c) => {
    requireAdmin(c);
    return c.json(await incompleteAlbums(getDatabase(), lidarr));
  });

  app.get('/fragments', (c) => {
    requireAdmin(c);
    return c.json(checkFragments(getDatabase()));
  });

  // Mis-split remediation (issue #314), preview → apply: the preview lists
  // every album sharing the cluster's title so the curator deselects
  // generic-title false positives before any file is touched.
  app.post('/fragments/missplit-preview', async (c) => {
    requireCurator(c);
    const body = await c.req.json<{ key?: string }>().catch(() => null);
    const key = body?.key?.trim();
    if (!key) return c.json({ error: 'key required' }, 400);
    const members = missplitClusterMembers(getDatabase(), key);
    return c.json({ members, suggestedAlbumArtist: suggestAlbumArtist(members) });
  });

  app.post('/fragments/missplit-merge', async (c) => {
    requireCurator(c);
    const body = await c.req
      .json<{ albumIds?: string[]; albumArtist?: string }>()
      .catch(() => null);
    const albumIds = (body?.albumIds ?? []).filter((id) => typeof id === 'string' && id);
    const albumArtist = body?.albumArtist?.trim();
    if (albumIds.length === 0 || !albumArtist) {
      return c.json({ error: 'albumIds and albumArtist required' }, 400);
    }
    if (!musicDir) return c.json({ error: 'musicDir not configured' }, 503);
    const db = getDatabase();
    // Captured before the retag: the files are what changed on disk.
    const paths = albumIds.flatMap((id) =>
      db
        .query<{ path: string }, [string]>('SELECT path FROM library_songs WHERE album_id = ?')
        .all(id)
        .map((r) => r.path),
    );
    const result = await applyMissplitMerge(db, musicDir, albumIds, albumArtist);
    recordAudit(db, c.get('user'), 'library.missplit_merge', {
      targetKind: 'album',
      targetId: albumIds.join(','),
      detail: `albumArtist="${albumArtist}" tagged=${result.tagged} failed=${result.failed}`,
    });
    // Reconcile just these albums' folders so the report the caller refreshes
    // reflects the merge, not the whole library (#1521).
    if (scanIncremental) await scanIncremental(paths);
    else if (runSync) await runSync();
    return c.json({ ...result, resynced: Boolean(scanIncremental ?? runSync) });
  });

  // --- Songs --------------------------------------------------------------------

  // Tokenized, accent-insensitive song autocomplete for pickers (e.g. the
  // playlist "add song" search box). Registered ahead of /songs/:id so the
  // literal "autocomplete" segment isn't ever shadowed by the param route.
  app.get('/songs/autocomplete', (c) => {
    const q = String(c.req.query('q') ?? '').trim();
    const limit = clampQueryInt(c, 'limit', { fallback: 8, max: 25 });
    if (!q) return c.json([]);
    const tokens = tokenize(q);
    if (!tokens.length) return c.json([]);
    const db = getDatabase();
    const rows = db.query<SongRow, []>(`${SONG_SELECT} WHERE s.hidden = 0`).all();
    const songs = rows
      .filter((r) => matchesAllTokens(`${r.title} ${r.artist} ${r.album_name ?? ''}`, tokens))
      .sort(rankBy(tokens, (r) => r.title))
      .slice(0, limit)
      .map(rowToSong);
    attachSongArtists(db, songs);
    return c.json(songs);
  });

  // Song ids → songs, in request order, unknown ids dropped. A remote-playback
  // session carries its queue as ids (#895): the device that plays it, or
  // mirrors it, resolves the ids it has no metadata for here, in one call.
  // POST, not GET: a long queue does not fit a URL.
  app.post('/songs/resolve', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { ids?: unknown } | null;
    const raw = body?.ids;
    if (!Array.isArray(raw) || !raw.every((id): id is string => typeof id === 'string')) {
      return c.json({ error: 'ids must be an array of song ids' }, 400);
    }
    const ids = raw.slice(0, MAX_RESOLVE_IDS);
    const unique = [...new Set(ids)];
    const db = getDatabase();
    const byId = new Map<string, Song>();
    for (let i = 0; i < unique.length; i += RESOLVE_CHUNK) {
      const chunk = unique.slice(i, i + RESOLVE_CHUNK);
      const rows = db
        .query<SongRow, string[]>(
          `${SONG_SELECT} WHERE s.id IN (${chunk.map(() => '?').join(',')})`,
        )
        .all(...chunk);
      const songs = rows.map(rowToSong);
      attachSongArtists(db, songs);
      for (const song of songs) byId.set(song.id, song);
    }
    return c.json(ids.flatMap((id) => byId.get(id) ?? []));
  });

  app.get('/songs/:id', (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const row = db.query<SongRow, [string]>(`${SONG_SELECT} WHERE s.id = ?`).get(id);
    if (row) {
      const song = rowToSong(row);
      attachSongArtists(db, [song]);
      // Full genre set for the track-info sheet's chips (listings show primary).
      const genres = loadGenreSets(db, [id]).get(id);
      if (genres) song.genres = genres;
      return c.json(song);
    }
    return c.json({ error: 'Song not found' }, 404);
  });

  // ─── Likes (per-user) → the auto-maintained "Liked Songs" playlist ──────
  // Like/unlike toggle a song's membership in the user's `kind='liked'`
  // playlist (see PlaylistService — the playlist itself is the store, no
  // separate table). `/liked-ids` hydrates the client's heart state in one call.
  app.get('/liked-ids', (c) => {
    return c.json({ ids: new PlaylistService(getDatabase()).likedSongIds(c.var.user.sub) });
  });

  app.post('/songs/:id/like', (c) => {
    const db = getDatabase();
    const id = c.req.param('id');
    const exists = db
      .query<{ id: string }, [string]>('SELECT id FROM library_songs WHERE id = ?')
      .get(id);
    if (!exists) return c.json({ error: 'Song not found' }, 404);
    new PlaylistService(db).likeSong(c.var.user.sub, id);
    return c.json({ liked: true });
  });

  /**
   * A listener reports what is wrong with a track (issue #987).
   *
   * Deliberately **not** curator-gated: the person best placed to notice that a
   * track is mistagged, misnamed or misplaced is the one listening to it, and
   * before this that observation had nowhere to go — curation reached the
   * backlog only through operator-side MCP tools and audit predicates.
   *
   * `not_for_me` is the one reason that must not land here. Nothing is wrong
   * with the track; the listener simply does not want it, which is a fact about
   * them. It is answered `{ routed: 'taste' }` so the client can send it to
   * `POST /api/recommendations/feedback` instead, where that signal is already
   * modelled and actually used.
   */
  app.post('/songs/:id/report', async (c) => {
    const db = getDatabase();
    const id = c.req.param('id');
    const exists = db
      .query<{ id: string }, [string]>('SELECT id FROM library_songs WHERE id = ?')
      .get(id);
    if (!exists) return c.json({ error: 'Song not found', code: 'NOT_FOUND' }, 404);

    const body = await c.req
      .json<{ reason?: unknown; note?: unknown }>()
      .catch(() => ({}) as { reason?: unknown; note?: unknown });
    if (!isTrackReportReason(body.reason)) {
      return c.json(
        {
          error: `reason must be one of ${TRACK_REPORT_REASONS.join(', ')}`,
          code: 'VALIDATION_ERROR',
        },
        400,
      );
    }
    if (isTasteOnly(body.reason)) return c.json({ routed: 'taste' as const, flagged: false });

    const note = typeof body.note === 'string' ? body.note.slice(0, 500) : null;
    const user = c.get('user');
    const result = recordListenerReport(db, {
      targetKind: 'song',
      targetId: id,
      reason: trackReportReasonText(body.reason, note),
      reasonId: body.reason,
      note,
      userId: user?.sub ?? 'unknown',
    });
    recordAudit(db, user, 'curation.flag', {
      targetKind: 'song',
      targetId: id,
      detail: `reported: ${body.reason}`,
    });
    return c.json({
      routed: 'curation' as const,
      flagged: true,
      flagId: result.flag.id,
      created: result.created,
      reportCount: result.flag.reportCount,
      /** False when this person had already reported this track. */
      counted: result.counted,
    });
  });

  app.delete('/songs/:id/like', (c) => {
    new PlaylistService(getDatabase()).unlikeSong(c.var.user.sub, c.req.param('id'));
    return c.json({ liked: false });
  });

  app.get('/songs/:id/provenance', async (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    interface ProvenanceRow {
      action: string;
      detail: string;
      applied_at: number;
    }
    const rows = db
      .query<ProvenanceRow, [string]>(
        `SELECT action, detail, applied_at
         FROM library_song_provenance
         WHERE navidrome_id = ?
         ORDER BY applied_at ASC`,
      )
      .all(id);
    return c.json(
      rows.map((r) => ({
        action: r.action,
        detail: JSON.parse(r.detail) as Record<string, unknown>,
        appliedAt: r.applied_at,
      })),
    );
  });

  // Acquisition provenance for a song (how/where-from/when it was acquired),
  // joined from the `acquisitions` side-table on the song's on-disk path. Returns
  // 404 for an unknown song and `null` for a song with no recorded provenance
  // (e.g. a legacy import the backfill couldn't resolve) so the UI degrades.
  app.get('/songs/:id/acquisition', (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const song = db
      .query<{ path: string }, [string]>(`SELECT path FROM library_songs WHERE id = ?`)
      .get(id);
    if (!song) return c.json({ error: 'Song not found' }, 404);
    return c.json(getAcquisitionByPath(db, song.path));
  });

  // On-demand BPM analysis. Returns an existing tag value immediately, otherwise
  // decodes + analyzes the audio, persists the result to library_songs.bpm AND
  // writes the tag back to the file so it survives rescans. 404 unknown song,
  // 503 when ffmpeg/analysis is unavailable.
  //
  // `{ force: true }` skips both short-circuits (stored value and file tag) and
  // re-runs detection. Without it the drawer's "Re-analyze" button was a no-op,
  // leaving a wrong BPM permanently unfixable (issue #876). The response always
  // carries `candidates` — the alternative metrical levels the curator picks
  // from, since half/double is a perceptual call detection cannot settle.
  app.post('/songs/:id/analyze', async (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const body = await c.req.json<{ force?: boolean }>().catch(() => ({}) as { force?: boolean });
    const force = body.force === true;
    const song = db
      .query<{ path: string; bpm: number | null }, [string]>(
        `SELECT path, bpm FROM library_songs WHERE id = ?`,
      )
      .get(id);
    if (!song) return c.json({ error: 'Song not found' }, 404);

    if (song.bpm && !force) {
      return c.json({ bpm: song.bpm, source: 'tag' as const, candidates: [song.bpm] });
    }
    if (!musicDir) return c.json({ error: 'Music directory not configured' }, 503);

    const abs = resolveSongPath(expandDir(musicDir), song.path);
    if (!isUnderMusicDir(expandDir(musicDir), abs) || !existsSync(abs)) {
      return c.json({ error: 'Song file not found' }, 404);
    }

    // The file's own BPM tag wins over re-analysis when present — but not on a
    // forced run, where re-reading the tag would hand back the very number the
    // curator is trying to replace.
    let bpm: number | null = null;
    let source: 'tag' | 'analyzed' = 'tag';
    let candidates: number[] = [];
    if (!force) {
      const tags = await readAudioTags(abs);
      bpm = tags.bpm ?? null;
    }
    if (!bpm) {
      source = 'analyzed';
      // Sidecar first (Essentia): the local music-tempo fallback makes frequent
      // octave errors. A null/throwing sidecar falls through to the local path.
      if (audioFeaturesClient) {
        const r = await audioFeaturesClient.rhythm(song.path).catch(() => null);
        if (r) {
          bpm = Math.round(r.bpm);
          if (r.candidates?.length) candidates = r.candidates;
        }
      }
      if (!bpm) bpm = await analyzeBpm(abs);
      if (bpm) {
        // Persist into the file so a future rescan reads it back.
        await writeAudioTags(abs, { bpm }).catch(() => false);
      }
    }
    if (!bpm) return c.json({ error: 'Could not determine BPM' }, 503);

    db.run('UPDATE library_songs SET bpm = ? WHERE id = ?', [bpm, id]);
    return c.json({ bpm, source, candidates: candidates.length > 0 ? candidates : [bpm] });
  });

  // Apply a curator-chosen BPM (curator). The counterpart to /analyze's
  // candidate list: detection ranks the metrical levels, a human picks one.
  // Writes the file tag too, so the choice survives the next rescan the same
  // way an analyzed value does.
  app.put('/songs/:id/bpm', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const db = getDatabase();
    const body = await c.req.json<{ bpm?: number }>().catch(() => ({}) as { bpm?: number });
    const bpm = typeof body.bpm === 'number' ? Math.round(body.bpm) : Number.NaN;
    if (!Number.isFinite(bpm) || bpm < MIN_APPLIABLE_BPM || bpm > MAX_APPLIABLE_BPM) {
      return c.json({ error: 'BPM out of range' }, 400);
    }
    const song = db
      .query<{ path: string }, [string]>(`SELECT path FROM library_songs WHERE id = ?`)
      .get(id);
    if (!song) return c.json({ error: 'Song not found' }, 404);

    let tagWritten = false;
    if (musicDir) {
      const abs = resolveSongPath(expandDir(musicDir), song.path);
      if (isUnderMusicDir(expandDir(musicDir), abs) && existsSync(abs)) {
        tagWritten = await writeAudioTags(abs, { bpm }).catch(() => false);
      }
    }
    db.run('UPDATE library_songs SET bpm = ? WHERE id = ?', [bpm, id]);
    recordAudit(db, c.get('user'), 'song.bpm', {
      targetKind: 'song',
      targetId: id,
      detail: String(bpm),
    });
    return c.json({ ok: true, bpm, tagWritten });
  });

  // Genre verification against Lidarr/MusicBrainz. Read-only: returns the current
  // tag value, a suggested genre, and all candidates. `suggested` is null when
  // Lidarr is unconfigured or has nothing.
  app.get('/songs/:id/genre-suggestion', async (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const song = db
      .query<{ artist: string; genre: string | null }, [string]>(
        `SELECT artist, genre FROM library_songs WHERE id = ?`,
      )
      .get(id);
    if (!song) return c.json({ error: 'Song not found' }, 404);
    const result = await verifyGenre(lidarr, {
      artist: song.artist,
      currentGenre: song.genre,
    });
    return c.json(result);
  });

  // Apply a genre (or a LIST separated by ';', ',' or '|', primary first) to a song
  // (admin): writes the full set to the file tag + library_song_genres, mirrors
  // the primary into library_songs, and refreshes library_genres counts so
  // search/grouping reflect it immediately.
  app.post('/songs/:id/genre', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const body = await c.req
      .json<{ genre?: string; mode?: 'append' | 'replace' }>()
      .catch(() => ({}) as { genre?: string; mode?: 'append' | 'replace' });

    const db = getDatabase();
    const result = await mutateSongGenre(db, { musicDir }, id, body);
    if (!result.ok) return c.json({ error: result.error }, result.status);
    // Issue #681: the artist-scoped sibling has always audited this; the
    // song-scoped one silently did not, so a curator's per-song genre edits
    // left no trace at all.
    recordAudit(db, c.get('user'), 'song.genre', {
      targetKind: 'song',
      targetId: id,
      detail: `${body.mode === 'replace' ? 'replace' : 'append'}: ${result.genres.join(';')}`,
    });
    return c.json({
      ok: true,
      genre: result.genres[0],
      genres: result.genres,
      tagWritten: result.tagWritten,
    });
  });

  // Cheap "can the user hit Identify" flag for the track-info sheet — see
  // computeIdentifyAvailable for why this never probes the fpcalc binary.
  app.get('/identify/available', (c) => {
    return c.json({ available: computeIdentifyAvailable(pluginRegistry) });
  });

  // Fingerprint one library song via the enabled `identify` plugin (AcoustID)
  // — the track-info rescue path for a file whose tags are garbage or missing.
  // Same contract as the review inbox's identify (routes/download-review.ts).
  app.post('/songs/:id/identify', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const res = await identifySongById(getDatabase(), { plugins: pluginRegistry, musicDir }, id);
    if (!res.ok) {
      const [message, status] = IDENTIFY_REFUSALS[res.reason];
      return c.json({ error: message }, status);
    }
    return c.json({ result: res.result, outcome: res.outcome });
  });

  // Write a curator-approved identify suggestion back to the file, then rescan
  // so library_songs reflects it. The body echoes the suggestion the curator
  // saw — deliberately not re-identified server-side, since a second
  // fingerprint round-trip could return a different match than the approved one.
  app.post('/songs/:id/identify/apply', async (c) => {
    const user = requireCurator(c);
    const db = getDatabase();
    const id = c.req.param('id');
    const body = await c.req.json<IdentifyApplyBody>().catch(() => ({}) as IdentifyApplyBody);
    const song = db
      .query<{ path: string }, [string]>(`SELECT path FROM library_songs WHERE id = ?`)
      .get(id);
    if (!song) return c.json({ error: 'Song not found' }, 404);
    if (!musicDir) return c.json({ error: 'Music directory not configured' }, 503);

    const md = expandDir(musicDir);
    const abs = resolveSongPath(md, song.path);
    if (!isUnderMusicDir(md, abs) || !existsSync(abs)) {
      return c.json({ error: 'Song file not found' }, 404);
    }

    const tags = buildIdentifyApplyTags(body);
    if (!tags) return c.json({ error: 'No applicable fields' }, 400);

    const ok = await (writeTags ?? writeAudioTags)(abs, tags);
    if (!ok) return c.json({ error: 'Failed to write tags' }, 500);
    if (scanIncremental) await scanIncremental([relative(md, abs)]);
    recordAudit(db, user, 'song.identify_apply', {
      targetKind: 'song',
      targetId: id,
      detail: [tags.artist, tags.title].filter(Boolean).join(' — ') || undefined,
    });
    return c.json({ ok: true, rescanned: Boolean(scanIncremental) });
  });

  // Song-scoped sibling of GET /albums/:id/metadata-candidates (issue #722):
  // "what is this track really called, and where does it belong?". Fingerprint
  // identify is opt-in here (`?fingerprint=1`) — the track-info drawer already
  // has a dedicated Identify button, so the default lookup stays fast.
  app.get('/songs/:id/metadata-candidates', async (c) => {
    requireCurator(c);
    const result = await gatherSongCandidates(
      { db: getDatabase(), lidarr, mb: mbClient, plugins: pluginRegistry, musicDir },
      c.req.param('id'),
      c.req.query('q'),
      { fingerprint: c.req.query('fingerprint') === '1' },
    );
    if (!result) return c.json({ error: 'Song not found' }, 404);
    return c.json(result);
  });

  // Curator fix for a song's own metadata (issue #722). A pure tag write +
  // incremental rescan — never a file move, so the path-derived songId (and
  // with it playlists/likes/history) survives; the name-derived album id
  // re-minting is the point (a fake YouTube single-album dissolves).
  app.patch('/songs/:id/metadata', async (c) => {
    const user = requireCurator(c);
    const db = getDatabase();
    const id = c.req.param('id');
    const body = await c.req
      .json<SongMetadataMutateBody>()
      .catch(() => ({}) as SongMetadataMutateBody);
    const result = await mutateSongMetadata(
      db,
      { musicDir, scanIncremental, writeTags, readTags },
      id,
      body,
    );
    if (!result.ok) {
      // A verification failure carries what the row actually holds (issue #776)
      // and, when the write is on disk, what the FILE holds (issue #964).
      return c.json(
        {
          error: result.error,
          ...(result.requested ? { requested: result.requested } : {}),
          ...(result.actual ? { actual: result.actual } : {}),
          ...(result.onDisk ? { onDisk: result.onDisk } : {}),
        },
        result.status,
      );
    }
    const changes = (
      [
        'title',
        'artist',
        'albumArtist',
        'album',
        'year',
        'composer',
        'conductor',
        'work',
        'movement',
      ] as const
    )
      .filter((k) => result.applied[k] !== undefined)
      .map(
        (k) =>
          `${k}: ${k in result.old ? `"${result.old[k as keyof typeof result.old]}" → ` : ''}"${result.applied[k]}"`,
      )
      .join('; ');
    recordAudit(db, user, 'song.metadata', {
      targetKind: 'song',
      targetId: id,
      detail: changes || undefined,
    });
    return c.json({
      ok: true,
      applied: result.applied,
      rescanned: result.rescanned,
      verified: result.verified,
    });
  });

  // Stored lyrics for a song (any user — the library is shared). Returns the
  // LyricsDto or `null` when none have been fetched yet; 404 for an unknown song.
  app.get('/songs/:id/lyrics', (c) => {
    const id = c.req.param('id');
    const db = getDatabase();
    const song = db
      .query<{ id: string }, [string]>(`SELECT id FROM library_songs WHERE id = ?`)
      .get(id);
    if (!song) return c.json({ error: 'Song not found' }, 404);
    return c.json(getLyrics(db, id));
  });

  // On-demand lyrics fetch (any user — LRCLIB is keyless/benign). Returns a
  // non-customized cached row immediately; otherwise queries each enabled
  // lyrics-capable plugin, persists the first hit, mirrors the plain text into the
  // file tag once nobody is streaming the file, and returns it. A user-edited row (customized=1) is left
  // untouched unless `force:true` AND `confirmReplaceEdit:true`; a forced fetch
  // on it without the confirmation answers 409 `lyrics-customized` (#1786).
  // `force` also skips the file-tag recovery (see `fetchSongLyrics`). 503 when
  // no lyrics source is enabled.
  app.post('/songs/:id/lyrics/fetch', async (c) => {
    const body = await c.req
      .json<{ force?: boolean; confirmReplaceEdit?: boolean }>()
      .catch(() => ({}) as { force?: boolean; confirmReplaceEdit?: boolean });
    const r = await fetchSongLyrics(
      getDatabase(),
      { plugins: pluginRegistry, musicDir },
      c.req.param('id'),
      { force: body.force, confirmReplaceEdit: body.confirmReplaceEdit },
    );
    switch (r.kind) {
      // A user's edit is replaced only after the listener confirms (#1786).
      case 'customized':
        return c.json(
          { error: 'These lyrics were edited; confirm to replace them', code: 'lyrics-customized' },
          409,
        );
      case 'song-not-found':
        return c.json({ error: 'Song not found' }, 404);
      case 'no-source':
        return c.json({ error: 'No lyrics source enabled' }, 503);
      // Distinct from a clean miss so the UI can offer "try again" rather
      // than "no lyrics".
      case 'source-error':
        return c.json({ error: 'Lyrics source unavailable' }, 502);
      case 'no-match':
        return c.json(null);
      default:
        return c.json(r.lyrics);
    }
  });

  // "Try another source" (curator, #1674): apply the candidate after the stored
  // one from the ranked, de-duplicated list every enabled source offers, wrapping
  // at the end. Curator-only because it replaces the shared row for every
  // listener. A user-edited row answers 409 `lyrics-customized` without
  // `confirmReplaceEdit`. `only-one` and `no-match` leave the row unchanged.
  app.post('/songs/:id/lyrics/next', async (c) => {
    requireCurator(c);
    const body = await c.req
      .json<{ confirmReplaceEdit?: boolean }>()
      .catch(() => ({}) as { confirmReplaceEdit?: boolean });
    const r = await nextSongLyrics(
      getDatabase(),
      { plugins: pluginRegistry, musicDir },
      c.req.param('id'),
      { confirmReplaceEdit: body.confirmReplaceEdit },
    );
    switch (r.kind) {
      case 'customized':
        return c.json(
          { error: 'These lyrics were edited; confirm to replace them', code: 'lyrics-customized' },
          409,
        );
      case 'song-not-found':
        return c.json({ error: 'Song not found' }, 404);
      case 'no-source':
        return c.json({ error: 'No lyrics source enabled' }, 503);
      case 'source-error':
        return c.json({ error: 'Lyrics source unavailable' }, 502);
      case 'no-match':
        return c.json({
          outcome: 'no-match',
          lyrics: r.lyrics,
          applied: null,
        } satisfies LyricsNextDto);
      default:
        return c.json({
          outcome: r.kind,
          lyrics: r.lyrics,
          applied: r.applied,
        } satisfies LyricsNextDto);
    }
  });

  // Save user-edited lyrics (admin): marks the row customized so a re-fetch won't
  // clobber it, and writes the plain text back to the file tag.
  //
  // `synced` is optional and its absence is meaningful. Omit it and the stored
  // LRC is cleared — an edited body no longer lines up with timings written for
  // the text it replaced. Send it and it is kept verbatim. Until that choice
  // existed, the only way a curator could act on bad timing was to erase all
  // timing, which is also why synced lyrics had never been reachable from e2e.
  app.put('/songs/:id/lyrics', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const body = await c.req
      .json<{ plain?: string; synced?: string | null }>()
      .catch(() => ({}) as { plain?: string; synced?: string | null });
    const plain = (body.plain ?? '').trim();
    if (!plain) return c.json({ error: 'plain is required' }, 400);
    const synced = typeof body.synced === 'string' && body.synced.trim() ? body.synced : null;

    const db = getDatabase();
    const song = db
      .query<{ path: string }, [string]>(`SELECT path FROM library_songs WHERE id = ?`)
      .get(id);
    if (!song) return c.json({ error: 'Song not found' }, 404);

    const saved = setLyrics(db, id, {
      plain,
      synced,
      source: 'user',
      customized: true,
      actor: c.get('user')?.sub ?? null,
      customizedKind: lyricsEditKind(db, id, plain, synced),
      // A timing save keeps the row it replaced for "Undo last change" (#1960).
      snapshot: synced !== null && getLyrics(db, id) !== null,
    });
    if (musicDir) {
      const abs = resolveSongPath(expandDir(musicDir), song.path);
      if (isUnderMusicDir(expandDir(musicDir), abs) && existsSync(abs)) {
        await writeAudioTags(abs, { lyrics: plain }).catch(() => false);
      }
    }
    return c.json(saved);
  });

  // "Undo last change" (curator, #1960): put back the one previous version a
  // "Try another source", a forced fetch or a timing save kept, and forget it.
  // 409 `lyrics-nothing-to-undo` when none is kept.
  app.post('/songs/:id/lyrics/undo', (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const db = getDatabase();
    const song = db
      .query<{ id: string }, [string]>(`SELECT id FROM library_songs WHERE id = ?`)
      .get(id);
    if (!song) return c.json({ error: 'Song not found' }, 404);
    const restored = undoLyrics(db, id);
    if (!restored) {
      return c.json({ error: 'Nothing to undo', code: 'lyrics-nothing-to-undo' }, 409);
    }
    return c.json(restored);
  });

  // Sync correction (admin): shift the stored LRC's timings by a fixed offset,
  // applied at render time rather than written into the text.
  //
  // Deliberately its own route rather than a field on PUT: this writes no text
  // at all, so correcting timing can never cost the words, and the correction
  // is undone by setting the offset back to 0. It is the remedy for a source
  // that is right about the lyrics and wrong about the clock — a different
  // master of the same performance, which no amount of re-fetching mends.
  app.patch('/songs/:id/lyrics/offset', async (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const body = await c.req
      .json<{ offsetMs?: number }>()
      .catch(() => ({}) as { offsetMs?: number });
    if (typeof body.offsetMs !== 'number' || !Number.isFinite(body.offsetMs)) {
      return c.json({ error: 'offsetMs must be a finite number' }, 400);
    }
    const db = getDatabase();
    const song = db
      .query<{ id: string }, [string]>(`SELECT id FROM library_songs WHERE id = ?`)
      .get(id);
    if (!song) return c.json({ error: 'Song not found' }, 404);
    // Out-of-range values are clamped, not refused: a nudge held down should
    // stop at the limit, not fail. The store owns the bound so the MCP tool
    // and this route cannot promise different ranges.
    const saved = setLyricsOffset(db, id, body.offsetMs, c.get('user')?.sub ?? null);
    if (!saved) return c.json({ error: 'No lyrics stored for this song' }, 400);
    return c.json(saved);
  });

  // The lyrics as a self-contained record for a future share-back to the source
  // (curator, #1676 — nothing is uploaded): track fields, the LRC with the stored
  // offset baked into its timestamps, and where the words came from and who
  // corrected them. `null` when none are stored, like the plain GET.
  app.get('/songs/:id/lyrics/export', (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const db = getDatabase();
    const song = db
      .query<{ id: string }, [string]>(`SELECT id FROM library_songs WHERE id = ?`)
      .get(id);
    if (!song) return c.json({ error: 'Song not found' }, 404);
    return c.json(getLyricsExport(db, id));
  });

  // Reset lyrics (admin): drops the stored row. Leaves any embedded file tag in
  // place (rewriting a file to strip a tag is risky and low-value).
  app.delete('/songs/:id/lyrics', (c) => {
    requireCurator(c);
    const id = c.req.param('id');
    const db = getDatabase();
    deleteLyrics(db, id);
    return c.json({ ok: true });
  });

  app.get('/songs/:id/similar', async (c) => {
    const id = c.req.param('id');
    const size = clampQueryInt(c, 'size', { fallback: 20, max: 50 });
    const db = getDatabase();

    const source = db.query<SongRow, [string]>(`${SONG_SELECT} WHERE s.id = ?`).get(id);
    if (!source) return c.json({ error: 'Song not found' }, 404);

    const seed: SongFeatures = songRowFeatures(source);

    // Build candidate pool: same-artist + same-genre songs. The listener's own
    // rejections are pre-seeded as "seen" so they never enter the pool.
    const candidateRows: SongRow[] = [];
    const listener = c.get('user')?.sub;
    const seen = new Set<string>([id, ...(listener ? excludedSongIds(db, listener) : [])]);
    const add = (rows: SongRow[]): void => {
      for (const row of rows) {
        if (!seen.has(row.id)) {
          seen.add(row.id);
          candidateRows.push(row);
        }
      }
    };

    // Pool on ANY shared genre (full set), not just the primary column.
    const seedGenres = loadGenreSets(db, [id]).get(id) ?? (source.genre ? [source.genre] : []);
    seed.genres = seedGenres.length > 0 ? seedGenres : undefined;

    const poolAt = (tier: ReadinessTier): void => {
      const eligible = feedEligibilitySql({ alias: 's', albumAlias: 'a', tier });
      add(
        db
          .query<SongRow, [string]>(`${SONG_SELECT} WHERE s.artist_id = ? AND ${eligible}`)
          .all(source.artist_id),
      );
      if (seedGenres.length > 0) {
        const marks = seedGenres.map(() => '?').join(', ');
        add(
          db
            .query<SongRow, string[]>(
              `${SONG_SELECT} WHERE (s.genre IN (${marks}) OR EXISTS (
                 SELECT 1 FROM library_song_genres g WHERE g.song_id = s.id AND g.genre IN (${marks})
               )) AND s.artist_id != ? AND ${eligible}
               ORDER BY RANDOM() LIMIT 200`,
            )
            .all(...seedGenres, ...seedGenres, source.artist_id),
        );
      }
    };
    // Vetted candidates first; widen to un-analysed rows only when they cannot
    // fill the request (same rule as radio's pool).
    poolAt(1);
    if (candidateRows.length < size) poolAt(2);

    // Attach cached embeddings so the scorer's cosine axis engages when present
    // (no-op when the seed has no embedding — comparison needs both sides).
    const model = embeddingModelFor(db, id);
    const embeddings = model
      ? loadEmbeddings(db, [id, ...candidateRows.map((r) => r.id)], model)
      : new Map<string, Float32Array>();
    seed.embedding = embeddings.get(id);
    // Descriptor blocks (formula v5) ride the same attach step as embeddings.
    const descriptors = loadDescriptors(db, [id, ...candidateRows.map((r) => r.id)]);
    const blocksFor = (songId: string) => {
      const f = descriptors.get(songId);
      return f ? descriptorBlocks(f) : {};
    };
    Object.assign(seed, blocksFor(id));

    const candidateGenres = loadGenreSets(
      db,
      candidateRows.map((r) => r.id),
    );
    const candidates = candidateRows.map((r) => ({
      ...songRowFeatures(r),
      genres: candidateGenres.get(r.id),
      embedding: embeddings.get(r.id),
      ...blocksFor(r.id),
      _row: r,
    }));

    // The learned genre axis, unless an admin opted out (#1121,
    // docs/genre-affinity.md). Resolved over exactly the genres in play, like
    // radio's own `resolveGenreAffinity`; `undefined` (opted out, or no
    // centroid stored) keeps the lexical rule.
    let genreAffinity: GenreAffinityFn | undefined;
    if (getRadioSettings(db).genreAffinity) {
      const names = new Set<string>(seedGenres);
      for (const c of candidates)
        for (const g of c.genres ?? (c.genre ? [c.genre] : [])) names.add(g);
      genreAffinity = loadGenreAffinity(db, names);
    }

    // Use a higher artist cap for "similar" than for radio — same-artist results
    // are expected here — and a small NORMALIZED-space boost (scores are 0..1)
    // so same-artist tracks are nudged up rather than penalized.
    const ranked = rankCandidates(seed, candidates, {
      count: size,
      maxPerArtist: 5,
      weights: { ...DEFAULT_WEIGHTS, artistPenalty: -0.1 },
      genreAffinity,
    });

    const results = ranked.map((e) => rowToSong((e.song as (typeof candidates)[number])._row));
    attachSongArtists(db, results);

    return c.json(results);
  });

  app.get('/genres', (c) => {
    const db = getDatabase();
    const rows = db
      .query<{ name: string; song_count: number; album_count: number }, []>(
        `SELECT name, song_count, album_count FROM library_genres ORDER BY song_count DESC`,
      )
      .all();
    return c.json(
      rows.map((r) => ({ value: r.name, songCount: r.song_count, albumCount: r.album_count })),
    );
  });

  app.get('/genres/songs', (c) => {
    const genre = c.req.query('genre') ?? '';
    // Cap is high enough to enumerate a full genre for the offline "Download"
    // flow; the client-side storage budget is the real limiter.
    const count = clampQueryInt(c, 'count', { fallback: 100, max: 10000 });
    if (!genre) return c.json([]);
    const db = getDatabase();
    // Match the FULL genre set, not just the mirrored primary — the facet count
    // in library_genres counts a song under every genre it carries, so matching
    // s.genre alone left counted genres opening to an empty page.
    // s.genre is kept in the predicate as a fallback for songs whose join rows
    // drifted away; there it stands in as position 0.
    const rows = db
      .query<SongRow, [string, string, string, number]>(
        `${SONG_SELECT}
         WHERE s.hidden = 0
           AND (s.genre = ? OR EXISTS (
             SELECT 1 FROM library_song_genres g WHERE g.song_id = s.id AND g.genre = ?))
         ORDER BY COALESCE(
             (SELECT MIN(g.position) FROM library_song_genres g
              WHERE g.song_id = s.id AND g.genre = ?),
             0
           ) ASC, s.created DESC NULLS LAST
         LIMIT ?`,
      )
      .all(genre, genre, genre, count);
    const songs = rows.map(rowToSong);
    attachSongArtists(db, songs);
    return c.json(songs);
  });

  app.get('/random', (c) => {
    const size = clampQueryInt(c, 'size', { fallback: 10, max: 200 });
    const db = getDatabase();
    // `a` is SONG_SELECT's own join; a second one on the same PK cost ~35% here (#822).
    const drawAt = (tier: ReadinessTier, n: number): SongRow[] =>
      db
        .query<SongRow, [number]>(
          `${SONG_SELECT}
           WHERE ${feedEligibilitySql({ alias: 's', albumAlias: 'a', tier })}
           ORDER BY RANDOM() LIMIT ?`,
        )
        .all(n);
    // The listener's rejections are filtered after the draw: over-fetch by the
    // set's size so a heavy excluder still gets a full batch.
    const listener = c.get('user')?.sub;
    const rejected = listener ? excludedSongIds(db, listener) : new Set<string>();
    const fetchN = Math.min(size + rejected.size, 200);
    const keep = (r: SongRow): boolean => !rejected.has(r.id);
    // Vetted tracks first; only a library that cannot fill the request from
    // them (fresh install, mid-backfill) tops up with un-analysed rows.
    let rows = drawAt(1, fetchN).filter(keep).slice(0, size);
    if (rows.length < size) {
      const seen = new Set(rows.map((r) => r.id));
      rows = [...rows, ...drawAt(2, fetchN).filter((r) => keep(r) && !seen.has(r.id))].slice(
        0,
        size,
      );
    }
    const songs = rows.map(rowToSong);
    attachSongArtists(db, songs);
    return c.json(songs);
  });

  // Whole-library flat songs listing — powers the Library "Songs" tab. Mirrors
  // /artists/:id/songs (same LibraryFilter grammar + sort whitelist) but without
  // the artist predicate, so it filters/sorts/paginates the entire landed library.
  app.get('/songs', (c) => {
    const size = clampQueryInt(c, 'size', { fallback: 60, max: 200 });
    const offset = Math.max(Number(c.req.query('offset') ?? 0), 0);
    const sort = c.req.query('sort') ?? 'newest';
    const q = String(c.req.query('q') ?? '').trim();
    const db = getDatabase();
    const wheres = ['s.hidden = 0', '(a.hidden IS NULL OR a.hidden = 0)'];
    const params: Array<string | number> = [];
    const frag = songFilterWheres(parseLibraryFilter(c.req.queries()), 's');
    wheres.push(...frag.wheres);
    params.push(...frag.params);

    // Free-text `q` matches through the shared folded matcher, not SQL (issue
    // #719). `LIKE ? COLLATE NOCASE` is ASCII-only — it folds neither
    // diacritics nor a non-ASCII upper case, so "Cancion" and even "CANCIÓN"
    // both missed "Canción". That left this box answering differently from the
    // cross-type find bar above it, which already folded.
    //
    // Matching therefore runs in JS, which means paging must too: SQL keeps the
    // cheap row gating and the ordering, JS filters and slices. Measured on
    // prod (16,253 landed songs) that costs ~40-55 ms against ~16-22 ms for the
    // SQL-side version — the same trade `LibrarySearchProvider` already makes.
    // If it stops being affordable the answer is a stored folded column with an
    // index, written by the scanner; not a return to ASCII matching.
    const where = `WHERE ${wheres.join(' AND ')} ORDER BY ${songOrderBy(sort)}`;
    const tokens = tokenize(q);
    let rows: SongRow[];
    if (!q) {
      // No text filter: SQL pages, as before.
      rows = db
        .query<SongRow, (string | number)[]>(`${SONG_SELECT} ${where} LIMIT ? OFFSET ?`)
        .all(...params, size, offset);
    } else if (tokens.length === 0) {
      // A punctuation-only query ("%", "...") has nothing to match on. It must
      // return nothing rather than everything — the wildcard-injection case the
      // old LIKE-escaping guarded against.
      rows = [];
    } else {
      rows = db
        .query<SongRow, (string | number)[]>(`${SONG_SELECT} ${where}`)
        .all(...params)
        .filter((r) => matchesAllTokens(`${r.title} ${r.artist} ${r.album_name ?? ''}`, tokens))
        .slice(offset, offset + size);
    }
    const songs = rows.map(rowToSong);
    attachSongArtists(db, songs);
    return c.json(songs);
  });

  // Recently added — uses completed_downloads history to surface user's most-recent imports.
  app.get('/recent-songs', (c) => {
    const size = clampQueryInt(c, 'size', { fallback: 50, max: 200 });
    const db = getDatabase();
    const rows = db
      .query<SongRow, [number]>(
        `${SONG_SELECT}
         WHERE s.hidden = 0 AND (a.hidden IS NULL OR a.hidden = 0)
         ORDER BY s.created DESC NULLS LAST LIMIT ?`,
      )
      .all(size * 4);
    const baseSongs = rows.map(rowToSong);
    attachSongArtists(db, baseSongs);
    const songs = baseSongs.map((s, i) => ({
      ...s,
      albumName: rows[i].album_name ?? '',
      albumArtist: rows[i].artist,
    }));
    const ordered = orderByCompletionHistory(songs);
    return c.json(ordered.slice(0, size));
  });

  app.delete('/songs/:id', async (c) => {
    requireCurator(c);

    const db = getDatabase();
    const id = c.req.param('id');
    const songRow = db
      .query<{ artist: string; title: string }, [string]>(
        `SELECT artist, title FROM library_songs WHERE id = ?`,
      )
      .get(id);
    const result = await deleteOne(db, id, { musicDir, shareRescan });
    if (!result.ok) {
      return c.json({ error: result.error }, (result.status ?? 500) as 400 | 404 | 500);
    }

    recordAudit(db, c.get('user'), 'song.delete', {
      targetKind: 'song',
      targetId: id,
      detail: songRow ? `${songRow.artist} — ${songRow.title}` : undefined,
    });

    // deleteOne already removed the row, its links and any emptied album or
    // artist; only the surviving album's release type can have changed. A
    // full rescan here cost one whole-library scan per delete (#1303).
    if (result.albumId) curator?.reclassify([result.albumId], 'song-delete');

    return c.json({ ok: true });
  });

  app.post('/songs/bulk-delete', async (c) => {
    requireCurator(c);

    const { ids } = await c.req.json<{ ids: string[] }>();
    if (!ids || !Array.isArray(ids)) {
      return c.json({ error: 'IDs array required' }, 400);
    }

    const db = getDatabase();
    log.info({ count: ids.length }, 'Bulk deleting songs');
    const results = await Promise.allSettled(
      ids.map((id) => deleteOne(db, id, { musicDir, shareRescan })),
    );

    const failed = results.filter(
      (r) => r.status === 'rejected' || (r.status === 'fulfilled' && !r.value.ok),
    );
    if (failed.length === ids.length) {
      const firstError = results.find((r) => r.status === 'fulfilled' && !r.value.ok) as
        PromiseFulfilledResult<{ ok: false; error: string; status: number }> | undefined;
      const status = firstError?.value.status ?? 500;
      return c.json(
        { error: firstError?.value.error ?? 'Failed to delete any songs' },
        status as 400 | 404 | 500,
      );
    }

    const albumIds = results.flatMap((r) =>
      r.status === 'fulfilled' && r.value.ok && r.value.albumId ? [r.value.albumId] : [],
    );
    if (albumIds.length > 0) curator?.reclassify([...new Set(albumIds)], 'song-delete');

    recordAudit(getDatabase(), c.get('user'), 'songs.bulk-delete', {
      targetKind: 'songs',
      detail: `${ids.length - failed.length}/${ids.length} deleted`,
    });
    return c.json({ ok: true, deletedCount: ids.length - failed.length });
  });

  // Duplicate detection — now reads entirely from canonical DB.
  app.get('/duplicates', (c) => {
    requireAdmin(c);

    const db = getDatabase();
    const rows = db
      .query<SongRow, []>(
        `${SONG_SELECT} WHERE s.hidden = 0 AND (a.hidden IS NULL OR a.hidden = 0)`,
      )
      .all();
    const allSongs = rows.map(rowToSong);
    // One rule with the health report's `duplicateSongs` count (#951).
    const duplicates = clusterDuplicateSongs(allSongs).map((cluster) =>
      markSameRelease(cluster).map((s) => ({
        id: s.id,
        title: s.title,
        artist: s.artist,
        album: s.album,
        duration: s.duration,
        bitRate: s.bitRate,
        suffix: s.suffix,
        path: s.path,
        coverArt: s.coverArt,
        sameRelease: s.sameRelease,
      })),
    );

    return c.json(duplicates);
  });

  return app;
}

interface DownloadHistoryRow {
  relative_path: string | null;
  basename: string;
  completed_at: number;
}

function orderByCompletionHistory<T extends { path: string; created?: string; title: string }>(
  songs: T[],
): T[] {
  const byPath = new Map<string, number>();
  const byBasename = new Map<string, number>();

  try {
    const db = getDatabase();
    const rows = db
      .query<DownloadHistoryRow, []>(
        `SELECT relative_path, basename, completed_at
         FROM completed_downloads
         ORDER BY completed_at DESC
         LIMIT 5000`,
      )
      .all();

    for (const row of rows) {
      if (row.relative_path) {
        const normalizedPath = normalizePath(row.relative_path);
        if (!byPath.has(normalizedPath)) {
          byPath.set(normalizedPath, row.completed_at);
        }
      }
      const normalizedBasename = row.basename.toLowerCase();
      if (!byBasename.has(normalizedBasename)) {
        byBasename.set(normalizedBasename, row.completed_at);
      }
    }
  } catch {
    // DB not initialized — fallback ordering still applies.
  }

  const scored = songs.map((song) => {
    const normalizedSongPath = normalizePath(song.path);
    const normalizedSongBase = basename(normalizedSongPath).toLowerCase();
    const completedAt = byPath.get(normalizedSongPath) ?? byBasename.get(normalizedSongBase) ?? 0;
    const createdAt = parseCreatedAt(song.created);
    return { song, completedAt, createdAt };
  });

  scored.sort((a, b) => {
    if (a.completedAt !== b.completedAt) return b.completedAt - a.completedAt;
    if (a.createdAt !== b.createdAt) return b.createdAt - a.createdAt;
    return a.song.title.localeCompare(b.song.title);
  });

  return scored.map((entry) => entry.song);
}

function normalizePath(input: string): string {
  return input.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
}

function parseCreatedAt(created?: string): number {
  if (!created) return 0;
  const parsed = Date.parse(created);
  return Number.isFinite(parsed) ? parsed : 0;
}
