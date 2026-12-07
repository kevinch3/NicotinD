/**
 * Discover's background lookups (docs/discover.md).
 *
 * One worker for the whole server, one run per person. The sources are public
 * and shared by everyone on this server, so being polite is a property of the
 * server and not of a request: runs never overlap, a run has a request budget,
 * and repeated failures hold every lookup back for a while.
 */
import type { Database } from 'bun:sqlite';
import {
  DISCOVER_MAX_YEAR,
  DISCOVER_MIN_YEAR,
  createLogger,
  type DiscoverReleaseType,
} from '@nicotind/core';
import { storeSimilarArtists } from '../artist-relations.js';
import type { SimilarArtist } from '../listenbrainz-client.js';
import type { MbArtistReleaseGroup } from '../musicbrainz-client.js';
import {
  LOOKUP_ATTEMPTS,
  LOOKUP_BUDGET,
  LOOKUP_MAX_FAILURES,
  LOOKUP_PAUSE_MS,
} from './constants.js';
import { storeArtistReleases } from './releases.js';
import type { DiscoverPlan, LookupStatus } from './suggestions.js';

const log = createLogger('discover');

/** The outbound requests a run makes. Each one is a single polite request. */
export interface DiscoverLookups {
  /** Who listeners of this artist also play. `null` = the request failed. */
  similarArtists(mbid: string): Promise<SimilarArtist[] | null>;
  /** An artist's studio releases of one type. `null` = the request failed. */
  releaseGroups(mbid: string, type: DiscoverReleaseType): Promise<MbArtistReleaseGroup[] | null>;
  /** Listens per release. An id missing from the answer = the request failed. */
  listenCounts(releaseGroupMbids: string[]): Promise<Map<string, number | null>>;
}

export interface DiscoverLookupDeps {
  db: Database;
  lookups: DiscoverLookups;
  /** One person's plan, from what is stored right now. */
  plan: (userId: string) => DiscoverPlan;
  now?: () => number;
  /** Requests one run may make. */
  budget?: number;
}

/** `running`: this person already has a run queued or in flight. */
export type RefreshOutcome = 'started' | 'running' | 'paused';

type Lookup =
  | { key: string; kind: 'seed'; mbid: string }
  | { key: string; kind: 'releases'; mbid: string; type: DiscoverReleaseType };

/** The next lookups a plan still needs: every unasked seed first, then the releases. */
function pending(plan: DiscoverPlan, eligible: (key: string) => boolean): Lookup[] {
  const seeds = plan.unasked
    .map((s): Lookup => ({ key: `seed:${s.mbid}`, kind: 'seed', mbid: s.mbid }))
    .filter((l) => eligible(l.key));
  if (seeds.length > 0) return seeds;
  return plan.wanted
    .map((w): Lookup => ({
      key: `${w.type}:${w.mbid}`,
      kind: 'releases',
      mbid: w.mbid,
      type: w.type,
    }))
    .filter((l) => eligible(l.key));
}

function yearOf(date: string | undefined): number | null {
  const year = Number(date?.slice(0, 4));
  return Number.isInteger(year) && year >= DISCOVER_MIN_YEAR && year <= DISCOVER_MAX_YEAR
    ? year
    : null;
}

export class DiscoverLookupService {
  private readonly queue: string[] = [];
  private current: string | null = null;
  private draining = false;
  private settled: Promise<void> = Promise.resolve();
  private pausedUntil = 0;
  private readonly now: () => number;
  private readonly budget: number;

  constructor(private readonly deps: DiscoverLookupDeps) {
    this.now = deps.now ?? Date.now;
    this.budget = deps.budget ?? LOOKUP_BUDGET;
  }

  /** Queue a run for this person, unless they have one or lookups are held back. */
  refresh(userId: string): RefreshOutcome {
    if (this.paused()) return 'paused';
    if (this.waiting(userId)) return 'running';
    this.queue.push(userId);
    if (!this.draining) {
      this.draining = true;
      this.settled = this.drain();
    }
    return 'started';
  }

  status(userId: string): LookupStatus {
    return { running: this.waiting(userId), paused: this.paused() };
  }

  /** Resolves once no run is queued or in flight. */
  async idle(): Promise<void> {
    while (this.draining) await this.settled;
  }

  private waiting(userId: string): boolean {
    return this.current === userId || this.queue.includes(userId);
  }

  private paused(): boolean {
    return this.now() < this.pausedUntil;
  }

  private async drain(): Promise<void> {
    try {
      for (let userId = this.queue.shift(); userId !== undefined; userId = this.queue.shift()) {
        this.current = userId;
        try {
          if (!this.paused()) await this.run(userId);
        } catch (err) {
          log.error({ err }, 'A discover lookup run broke');
        }
        this.current = null;
      }
    } finally {
      // Cleared in the same turn the queue was seen empty, so a refresh can
      // never land between the two and wait on a worker that has left.
      this.draining = false;
    }
  }

  private async run(userId: string): Promise<void> {
    const failures = new Map<string, number>();
    const done = new Set<string>();
    const spent = { requests: 0 };
    let failedInARow = 0;

    for (;;) {
      // Re-planned after every pass: a seed's answer changes which artists are
      // wanted, and an artist with nothing to offer gives its tile to the next.
      const plan = this.deps.plan(userId);
      const untried = pending(plan, (key) => !done.has(key) && !failures.has(key));
      const pass =
        untried.length > 0
          ? untried
          : pending(plan, (key) => {
              const failed = failures.get(key);
              return failed !== undefined && failed < LOOKUP_ATTEMPTS;
            });
      if (pass.length === 0) return this.ended('nothing left to ask', spent.requests);

      for (const lookup of pass) {
        if (spent.requests >= this.budget) return this.ended('budget spent', spent.requests);
        if (await this.lookUp(lookup, spent)) {
          done.add(lookup.key);
          failedInARow = 0;
          continue;
        }
        failures.set(lookup.key, (failures.get(lookup.key) ?? 0) + 1);
        failedInARow += 1;
        if (failedInARow >= LOOKUP_MAX_FAILURES) {
          this.pausedUntil = this.now() + LOOKUP_PAUSE_MS;
          log.warn(
            { failedInARow, pausedForMs: LOOKUP_PAUSE_MS, requests: spent.requests },
            'Discover lookups keep failing: holding them back',
          );
          return;
        }
      }
    }
  }

  private ended(why: string, requests: number): void {
    if (requests > 0) log.info({ requests, why }, 'Discover lookup run ended');
  }

  /** One lookup, stored when it answered. False when a request failed: nothing is stored. */
  private async lookUp(lookup: Lookup, spent: { requests: number }): Promise<boolean> {
    const { db, lookups } = this.deps;
    try {
      spent.requests += 1;
      if (lookup.kind === 'seed') {
        const similar = await lookups.similarArtists(lookup.mbid);
        if (!similar) return false;
        storeSimilarArtists(db, lookup.mbid, similar, this.now());
        return true;
      }

      const groups = await lookups.releaseGroups(lookup.mbid, lookup.type);
      if (!groups) return false;
      let counts = new Map<string, number | null>();
      if (groups.length > 0) {
        spent.requests += 1;
        counts = await lookups.listenCounts(groups.map((g) => g.id));
        // Both answers or neither: a release stored without its count would be
        // ranked as one nobody plays until the answer expires.
        if (groups.some((g) => !counts.has(g.id))) return false;
      }
      storeArtistReleases(
        db,
        lookup.mbid,
        lookup.type,
        groups.map((g) => ({
          releaseGroupMbid: g.id,
          title: g.title,
          year: yearOf(g.firstReleaseDate),
          listenCount: counts.get(g.id) ?? null,
          tags: g.tags,
        })),
        this.now(),
      );
      return true;
    } catch (err) {
      log.warn({ err, lookup: lookup.key }, 'A discover lookup threw');
      return false;
    }
  }
}
