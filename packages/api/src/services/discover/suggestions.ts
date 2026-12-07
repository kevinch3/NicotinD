/**
 * Discover's read side (docs/discover.md): one person's rows from what is
 * stored. It reads the database and nothing else; the lookups that fill it are
 * `lookup.service.ts`, so a page view never waits on the network.
 */
import type { Database } from 'bun:sqlite';
import type {
  DiscoverAlbum,
  DiscoverReleaseType,
  DiscoverResolvedSource,
  DiscoverState,
  DiscoverSuggestions,
} from '@nicotind/core';
import { normalizeArtistForGrouping } from '../album-grouping.js';
import { artistMbidIndex, freshlyAsked, similarEdges } from '../artist-relations.js';
import { DISCOVER_TTL_MS } from './constants.js';
import { proxiedCoverUrl } from '../remote-cover.js';
import { dismissedMbids } from './dismissals.js';
import { getDiscoverPreferences } from './preferences.js';
import { fetchedReleaseTypes, releasesFor, type StoredRelease } from './releases.js';
import { planRows, type PlanInput, type PlannedRow, type WantedLookup } from './rows.js';
import { discoverSeeds, type DiscoverSeed } from './seeds.js';
import { historyCollectionState } from '../privacy.js';
import { combineVotes } from './score.js';

export interface DiscoverPlan {
  seedSource: DiscoverResolvedSource | null;
  seeds: DiscoverSeed[];
  /** Seeds whose similar artists were not asked for, or too long ago; strongest first. */
  unasked: DiscoverSeed[];
  rows: PlannedRow[];
  /** Release lookups still missing, most visible first. */
  wanted: WantedLookup[];
}

export interface PlanOptions {
  now: number;
  /** False when listening history is not collected for this person. */
  historyAllowed: boolean;
  combine: PlanInput['combine'];
}

/** Everything the payload and the lookup run need about one person, from the database. */
export function loadDiscoverPlan(db: Database, userId: string, opts: PlanOptions): DiscoverPlan {
  const preferences = getDiscoverPreferences(db, userId);
  const { source, seeds } = discoverSeeds(db, userId, preferences.seedSource, opts);
  if (seeds.length === 0) return { seedSource: source, seeds, unasked: [], rows: [], wanted: [] };

  const cutoff = opts.now - DISCOVER_TTL_MS;
  const seedMbids = seeds.map((s) => s.mbid);
  const asked = freshlyAsked(db, seedMbids, cutoff);
  const edges = similarEdges(db, seedMbids);
  const candidates = [...new Set(edges.map((e) => e.targetMbid))];

  const { artistOf } = artistMbidIndex(db);
  const heldNames = new Set(
    db
      .query<{ name: string }, []>(`SELECT name FROM library_artists`)
      .all()
      .map((a) => normalizeArtistForGrouping(a.name)),
  );

  const { rows, wanted } = planRows({
    seeds,
    edges,
    // By id, or by name when the library's copy has no id to compare.
    owned: (mbid, name) => artistOf.has(mbid) || heldNames.has(normalizeArtistForGrouping(name)),
    dismissed: dismissedMbids(db, userId),
    releases: releasesFor(db, candidates),
    fetched: fetchedReleaseTypes(db, candidates, cutoff),
    preferences,
    combine: opts.combine,
  });
  return {
    seedSource: source,
    seeds,
    unasked: seeds.filter((s) => !asked.has(s.mbid)),
    rows,
    wanted,
  };
}

/**
 * One person's plan as the routes and the lookup run both read it: history is
 * a seed source only while it is collected for that person.
 */
export function discoverPlanner(
  db: Database,
  historyEnabled: () => boolean,
  now: () => number = Date.now,
): (userId: string) => DiscoverPlan {
  return (userId) =>
    loadDiscoverPlan(db, userId, {
      now: now(),
      historyAllowed: historyCollectionState(db, userId, historyEnabled()).enabled,
      combine: combineVotes,
    });
}

/** What the lookups are doing for this person right now. */
export interface LookupStatus {
  running: boolean;
  /** Lookups are held back after repeated failures. */
  paused: boolean;
}

const ALBUM_TYPE: Record<DiscoverReleaseType, string> = {
  album: 'Album',
  ep: 'EP',
  single: 'Single',
};

/** A stored release in the shape the catalog search serves an album in. */
function toAlbum(release: StoredRelease, artist: { mbid: string; name: string }): DiscoverAlbum {
  return {
    foreignAlbumId: release.releaseGroupMbid,
    title: release.title,
    artistName: artist.name,
    artistMbid: artist.mbid,
    year: release.year === null ? undefined : String(release.year),
    albumType: ALBUM_TYPE[release.releaseType],
    secondaryTypes: [],
    coverUrl: proxiedCoverUrl(
      `https://coverartarchive.org/release-group/${release.releaseGroupMbid}/front-250`,
    ),
    trackCount: 0,
    listenCount: release.listenCount,
  };
}

/** The payload of `GET /api/discover/suggestions`. */
export function buildSuggestions(
  plan: DiscoverPlan,
  status: LookupStatus,
  capabilities: DiscoverSuggestions['capabilities'],
): DiscoverSuggestions {
  const pending = plan.unasked.length + plan.wanted.length;
  const state: DiscoverState =
    plan.seeds.length === 0
      ? 'no-seeds'
      : status.running
        ? 'filling'
        : status.paused && pending > 0
          ? 'unavailable'
          : 'ready';
  return {
    state,
    seedSource: plan.seedSource,
    pending,
    capabilities,
    rows: plan.rows.map((row) => ({
      kind: row.kind,
      ...(row.seed ? { seed: row.seed } : {}),
      pending: row.pending,
      suggestions: row.suggestions.map((s) => ({
        mbid: s.mbid,
        name: s.name,
        because: s.because,
        genres: s.genres,
        albums: s.releases.map((r) => toAlbum(r, s)),
      })),
    })),
  };
}
