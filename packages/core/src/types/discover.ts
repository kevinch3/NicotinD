/**
 * Discover (docs/discover.md): artists the library lacks, suggested from one
 * person's taste. The per-user preferences that steer it and the payload the
 * API serves, shared so the web renders exactly what the server validated.
 *
 * Zod-free on purpose, like `user-preferences.ts`: the web imports this file.
 * The request schemas are in `discover-schema.ts`.
 */

export const DISCOVER_SEED_SOURCES = ['auto', 'history', 'liked', 'library'] as const;
export type DiscoverSeedSource = (typeof DISCOVER_SEED_SOURCES)[number];
/** What `auto` resolved to for one request. */
export type DiscoverResolvedSource = Exclude<DiscoverSeedSource, 'auto'>;

/** Studio releases only, in the order a tile prefers them. */
export const DISCOVER_RELEASE_TYPES = ['album', 'ep', 'single'] as const;
export type DiscoverReleaseType = (typeof DISCOVER_RELEASE_TYPES)[number];

export const DISCOVER_MAX_GENRES = 30;
export const DISCOVER_MAX_GENRE_LENGTH = 60;
export const DISCOVER_MIN_YEAR = 1900;
export const DISCOVER_MAX_YEAR = 2100;

export interface DiscoverPreferences {
  seedSource: DiscoverSeedSource;
  genresFavoured: string[];
  genresAvoided: string[];
  releaseTypes: DiscoverReleaseType[];
  /** `null` = no bound on that side. */
  yearFrom: number | null;
  yearTo: number | null;
}

export const DEFAULT_DISCOVER_PREFERENCES: DiscoverPreferences = {
  seedSource: 'auto',
  genresFavoured: [],
  genresAvoided: [],
  releaseTypes: ['album'],
  yearFrom: null,
  yearTo: null,
};

function genreList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of v) {
    if (typeof raw !== 'string') continue;
    const genre = raw.trim();
    const key = genre.toLowerCase();
    if (!genre || genre.length > DISCOVER_MAX_GENRE_LENGTH || seen.has(key)) continue;
    seen.add(key);
    out.push(genre);
    if (out.length === DISCOVER_MAX_GENRES) break;
  }
  return out;
}

function year(v: unknown): number | null {
  return typeof v === 'number' &&
    Number.isInteger(v) &&
    v >= DISCOVER_MIN_YEAR &&
    v <= DISCOVER_MAX_YEAR
    ? v
    : null;
}

/**
 * A stored value as preferences. Each key falls back to its default on its
 * own, so a value written by an older or newer build never loses the rest.
 */
export function parseDiscoverPreferences(v: unknown): DiscoverPreferences {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const seedSource = (DISCOVER_SEED_SOURCES as readonly unknown[]).includes(o['seedSource'])
    ? (o['seedSource'] as DiscoverSeedSource)
    : DEFAULT_DISCOVER_PREFERENCES.seedSource;
  const genresAvoided = genreList(o['genresAvoided']);
  const avoided = new Set(genresAvoided.map((g) => g.toLowerCase()));
  const genresFavoured = genreList(o['genresFavoured']).filter(
    (g) => !avoided.has(g.toLowerCase()),
  );
  const chosen = Array.isArray(o['releaseTypes']) ? o['releaseTypes'] : [];
  const releaseTypes = DISCOVER_RELEASE_TYPES.filter((t) => chosen.includes(t));
  let yearFrom = year(o['yearFrom']);
  let yearTo = year(o['yearTo']);
  if (yearFrom !== null && yearTo !== null && yearFrom > yearTo) {
    yearFrom = null;
    yearTo = null;
  }
  return {
    seedSource,
    genresFavoured,
    genresAvoided,
    releaseTypes: releaseTypes.length
      ? releaseTypes
      : [...DEFAULT_DISCOVER_PREFERENCES.releaseTypes],
    yearFrom,
    yearTo,
  };
}

/**
 * One release of a suggested artist, in the shape the catalog search serves an
 * album in, so the existing Get takes it unchanged. `foreignAlbumId` is the
 * MusicBrainz release-group id.
 */
export interface DiscoverAlbum {
  foreignAlbumId: string;
  title: string;
  artistName: string;
  artistMbid: string;
  year?: string;
  albumType: string;
  secondaryTypes: string[];
  coverUrl?: string;
  trackCount: number;
  /** Total ListenBrainz listens; `null` when the source has none. */
  listenCount: number | null;
}

export interface DiscoverSuggestion {
  mbid: string;
  name: string;
  /** The library artists that led here, strongest first. */
  because: Array<{ id: string; name: string }>;
  genres: string[];
  /** Most-listened first; the first one is the tile. */
  albums: DiscoverAlbum[];
}

export type DiscoverRowKind = 'across' | 'seed';

export interface DiscoverRow {
  kind: DiscoverRowKind;
  /** The library artist a `seed` row is built from. */
  seed?: { id: string; name: string };
  suggestions: DiscoverSuggestion[];
  /** Tiles this row still waits on a lookup for. */
  pending: number;
}

/**
 * `filling`: a lookup run is in flight. `no-seeds`: nothing to learn from.
 * `unavailable`: lookups are paused after repeated failures.
 */
export type DiscoverState = 'ready' | 'filling' | 'no-seeds' | 'unavailable';

export interface DiscoverSuggestions {
  state: DiscoverState;
  seedSource: DiscoverResolvedSource | null;
  /** Lookups still wanted: seeds not asked about, releases not fetched. */
  pending: number;
  /** Whether a guided Get can work: a catalog (Lidarr) and a download source. */
  capabilities: { catalog: boolean; source: boolean };
  rows: DiscoverRow[];
}

export interface DiscoverDismissal {
  mbid: string;
  name: string;
  at: number;
}
