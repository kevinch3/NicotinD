/**
 * Discover's rows (docs/discover.md), as a pure function of what is stored.
 *
 * One list ranked across all seeds does not work: measured on real seeds, the
 * sum of votes surfaced the artists every seed weakly points at and buried each
 * seed's own scene. So every seed ranks on its own scale, in its own row, and
 * agreement between seeds gets exactly one row of its own.
 *
 * The same pass says which lookups are still missing, in the order the tiles
 * are shown, so the background run fills the screen from the top.
 */
import {
  DISCOVER_RELEASE_TYPES,
  type DiscoverPreferences,
  type DiscoverReleaseType,
} from '@nicotind/core';
import {
  ACROSS_TILES,
  FAVOURED_BOOST,
  MAX_BECAUSE,
  MAX_RELEASES,
  MAX_SEED_ROWS,
  MIN_ROW,
  SEED_TILES,
} from './constants.js';
import type { StoredRelease } from './releases.js';
import { artistGenres, genreVerdict } from './score.js';
import type { DiscoverSeed } from './seeds.js';

/** One stored "listeners of the seed also play the target". */
export interface RelationEdge {
  /** The seed's MusicBrainz id. */
  sourceMbid: string;
  targetMbid: string;
  targetName: string;
  /** 0–1, against the seed's strongest relation. */
  score: number;
}

export interface PlanInput {
  /** Strongest first. */
  seeds: readonly DiscoverSeed[];
  edges: readonly RelationEdge[];
  /** True for an artist the library already holds. */
  owned: (mbid: string, name: string) => boolean;
  /** Lower-cased ids of the artists this person hid. */
  dismissed: ReadonlySet<string>;
  /** Stored releases per candidate. */
  releases: ReadonlyMap<string, readonly StoredRelease[]>;
  /** The release types each candidate was asked about, and is still fresh for. */
  fetched: ReadonlyMap<string, ReadonlySet<DiscoverReleaseType>>;
  preferences: DiscoverPreferences;
  /** How several seeds' votes become one score: `combineVotes` in production. */
  combine: (votes: readonly number[]) => number;
}

export interface PlannedSuggestion {
  mbid: string;
  name: string;
  /** The library artists that led here, strongest vote first. */
  because: Array<{ id: string; name: string }>;
  genres: string[];
  /** What passes the person's types and era; the first one is the tile. */
  releases: StoredRelease[];
}

export interface PlannedRow {
  kind: 'across' | 'seed';
  /** The library artist a `seed` row is built from. */
  seed?: { id: string; name: string };
  suggestions: PlannedSuggestion[];
  /** Tiles held for artists whose releases are not known yet. */
  pending: number;
}

export interface WantedLookup {
  mbid: string;
  name: string;
  type: DiscoverReleaseType;
}

export interface Plan {
  rows: PlannedRow[];
  /** Lookups still missing, most visible first. */
  wanted: WantedLookup[];
}

interface Backer {
  seed: DiscoverSeed;
  relation: number;
  vote: number;
}

interface Candidate {
  mbid: string;
  name: string;
  backers: Backer[];
  /** Releases that pass the person's types and era, tile first. */
  releases: StoredRelease[];
  genres: string[];
  boost: number;
  /** Selected release types not asked about yet. */
  missing: DiscoverReleaseType[];
}

function offered(
  stored: readonly StoredRelease[],
  types: readonly DiscoverReleaseType[],
  preferences: DiscoverPreferences,
): StoredRelease[] {
  const { yearFrom, yearTo } = preferences;
  const inEra = (year: number | null): boolean => {
    if (yearFrom === null && yearTo === null) return true;
    if (year === null) return false;
    return (yearFrom === null || year >= yearFrom) && (yearTo === null || year <= yearTo);
  };
  const byListens = [...stored]
    .filter((r) => types.includes(r.releaseType) && inEra(r.year))
    .sort(
      (a, b) =>
        (b.listenCount ?? -1) - (a.listenCount ?? -1) ||
        (a.year ?? Number.MAX_SAFE_INTEGER) - (b.year ?? Number.MAX_SAFE_INTEGER) ||
        a.title.localeCompare(b.title),
    );
  // The tile is the most listened release of the first selected type that has
  // one, so an album leads even when a single of the artist is played far more.
  const lead = types.map((t) => byListens.find((r) => r.releaseType === t)).find(Boolean);
  return lead ? [lead, ...byListens.filter((r) => r !== lead)].slice(0, MAX_RELEASES) : [];
}

function candidates(input: PlanInput): Candidate[] {
  const types = DISCOVER_RELEASE_TYPES.filter((t) => input.preferences.releaseTypes.includes(t));
  const seeds = new Map(input.seeds.map((s) => [s.mbid.toLowerCase(), s]));
  const backed = new Map<string, Backer[]>();
  const names = new Map<string, string>();
  for (const e of input.edges) {
    const seed = seeds.get(e.sourceMbid.toLowerCase());
    if (!seed) continue;
    const backers = backed.get(e.targetMbid) ?? [];
    backers.push({ seed, relation: e.score, vote: seed.weight * e.score });
    backed.set(e.targetMbid, backers);
    if (!names.has(e.targetMbid)) names.set(e.targetMbid, e.targetName);
  }

  const out: Candidate[] = [];
  for (const [mbid, backers] of backed) {
    const name = names.get(mbid) ?? '';
    const key = mbid.toLowerCase();
    if (seeds.has(key) || input.dismissed.has(key) || input.owned(mbid, name)) continue;
    const stored = input.releases.get(mbid) ?? [];
    const genres = artistGenres(stored);
    const verdict = genreVerdict(genres, input.preferences);
    if (verdict === 'avoided') continue;
    const releases = offered(stored, types, input.preferences);
    const asked = input.fetched.get(mbid);
    const missing = types.filter((t) => !asked?.has(t));
    // Asked about everything the person wants, and nothing to offer.
    if (releases.length === 0 && missing.length === 0) continue;
    out.push({
      mbid,
      name,
      backers: backers.sort((a, b) => b.vote - a.vote || a.seed.name.localeCompare(b.seed.name)),
      releases,
      genres,
      boost: verdict === 'favoured' ? FAVOURED_BOOST : 1,
      missing,
    });
  }
  return out;
}

/** Rows and the lookups still missing, from what is stored. Reads nothing itself. */
export function planRows(input: PlanInput): Plan {
  const pool = candidates(input);
  const placed = new Set<string>();
  const rows: PlannedRow[] = [];
  const tiles: WantedLookup[] = [];
  const completions: WantedLookup[] = [];

  const ranked = (scored: Array<{ candidate: Candidate; score: number }>): Candidate[] =>
    scored
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.candidate.name.localeCompare(b.candidate.name) ||
          a.candidate.mbid.localeCompare(b.candidate.mbid),
      )
      .map((s) => s.candidate);

  /** Take the best unplaced candidates as one row; false when too few remain. */
  const addRow = (
    order: Candidate[],
    quota: number,
    row: Pick<PlannedRow, 'kind' | 'seed'>,
  ): boolean => {
    const slots = order.filter((c) => !placed.has(c.mbid)).slice(0, quota);
    if (slots.length < MIN_ROW) return false;
    const suggestions: PlannedSuggestion[] = [];
    let pending = 0;
    for (const c of slots) {
      placed.add(c.mbid);
      const next = c.missing[0];
      if (c.releases.length === 0) {
        pending += 1;
        if (next) tiles.push({ mbid: c.mbid, name: c.name, type: next });
        continue;
      }
      if (next) completions.push({ mbid: c.mbid, name: c.name, type: next });
      suggestions.push({
        mbid: c.mbid,
        name: c.name,
        because: c.backers.slice(0, MAX_BECAUSE).map((b) => ({ id: b.seed.id, name: b.seed.name })),
        genres: c.genres,
        releases: c.releases,
      });
    }
    rows.push({ ...row, suggestions, pending });
    return true;
  };

  addRow(
    ranked(
      pool
        .filter((c) => c.backers.length >= 2)
        .map((c) => ({
          candidate: c,
          score: input.combine(c.backers.map((b) => b.vote)) * c.boost,
        })),
    ),
    ACROSS_TILES,
    { kind: 'across' },
  );

  let seedRows = 0;
  for (const seed of input.seeds) {
    if (seedRows === MAX_SEED_ROWS) break;
    const own = pool.flatMap((c) => {
      const backer = c.backers.find((b) => b.seed === seed);
      return backer ? [{ candidate: c, score: backer.relation * c.boost }] : [];
    });
    if (addRow(ranked(own), SEED_TILES, { kind: 'seed', seed: { id: seed.id, name: seed.name } })) {
      seedRows += 1;
    }
  }

  // Every tile first; the other types of artists already shown come after.
  return { rows, wanted: [...tiles, ...completions] };
}
