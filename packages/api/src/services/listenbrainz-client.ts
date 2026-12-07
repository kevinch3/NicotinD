import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createLogger } from '@nicotind/core';

/** One POST batches every pending MBID, so allow more than a point lookup. */
const LISTENBRAINZ_TIMEOUT_MS = 20_000;

const log = createLogger('listenbrainz-client');

/** ListenBrainz asks for an identifying User-Agent, same as MusicBrainz. */
export const LB_USER_AGENT = 'NicotinD (+https://github.com/kevinch3/nicotind)';

const LB_BASE = 'https://api.listenbrainz.org';
// ListenBrainz publishes X-RateLimit headers; 1 req/s is comfortably under any
// documented cap and matches how we treat MusicBrainz.
const MIN_INTERVAL_MS = 1000;
// The /popularity/recording endpoint accepts a batch of MBIDs per POST; keep it
// bounded so one call can't build an enormous body.
export const MAX_BATCH = 100;

type FetchFn = typeof fetch;

export interface ListenBrainzClientOptions {
  /** On-disk cache path. Omit for an in-memory-only client (tests). */
  cacheFile?: string;
  userAgent?: string;
  /** Injected for tests — defaults to global `fetch`. */
  fetchFn?: FetchFn;
  /** Injected clock for the rate limiter (tests). */
  now?: () => number;
  /** Injected sleep for the rate limiter / backoff (tests). */
  sleep?: (ms: number) => Promise<void>;
  /** Override the API base (tests). */
  baseUrl?: string;
  /** Override the labs API base, which serves similar artists (tests). */
  labsUrl?: string;
}

/** One artist listeners of the queried artist also listen to. */
export interface SimilarArtist {
  mbid: string;
  name: string;
  /** The source's own score: an unbounded co-occurrence count. */
  score: number;
}

const LB_LABS = 'https://labs.api.listenbrainz.org';

/** The two `/1/popularity/*` endpoints: same batch shape, different field names. */
const POPULARITY = {
  recording: { ids: 'recording_mbids', id: 'recording_mbid' },
  'release-group': { ids: 'release_group_mbids', id: 'release_group_mbid' },
} as const;
type PopularityEntity = keyof typeof POPULARITY;
/** The session-based dataset measured on prod on 2026-11-09 (#1486): 64% coverage. */
export const SIMILAR_ARTISTS_ALGORITHM =
  'session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30';

/**
 * Minimal ListenBrainz client for the extrinsic **popularity** signal (issue
 * #220). ListenBrainz aggregates global listen counts keyed on the MusicBrainz
 * **recording** MBID, needs no credentials, and is MBID-native — the right fit
 * for our plugin-less enrichment model.
 *
 * The recording call is `/1/popularity/recording`, batched. Results are
 * content-addressed by MBID and cached on disk (a recording's aggregate listen
 * count barely moves day to day, so re-fetching every window would be waste).
 * Similar artists (#1486) and release-group counts (#2117) are not cached here;
 * their callers store them in the database.
 */
export class ListenBrainzClient {
  // recordingMbid -> total listen count, or null = LB confirmed it has no data.
  private cache = new Map<string, number | null>();
  private lastCallAt = 0;
  private readonly cacheFile?: string;
  private readonly userAgent: string;
  private readonly fetchFn: FetchFn;
  private readonly now: () => number;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly base: string;
  private readonly labs: string;

  constructor(opts: ListenBrainzClientOptions = {}) {
    this.cacheFile = opts.cacheFile;
    this.userAgent = opts.userAgent ?? LB_USER_AGENT;
    this.fetchFn = opts.fetchFn ?? fetch;
    this.now = opts.now ?? Date.now;
    this.sleepFn = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.base = opts.baseUrl ?? LB_BASE;
    this.labs = opts.labsUrl ?? LB_LABS;
    if (this.cacheFile && existsSync(this.cacheFile)) {
      try {
        const raw = JSON.parse(readFileSync(this.cacheFile, 'utf-8')) as Record<
          string,
          number | null
        >;
        for (const [k, v] of Object.entries(raw)) this.cache.set(k, v);
        log.debug({ entries: this.cache.size }, 'LB cache loaded');
      } catch {
        log.warn({ cacheFile: this.cacheFile }, 'failed to parse LB cache; starting fresh');
      }
    }
  }

  /**
   * Total listen counts for a set of recording MBIDs, batched and cached.
   * Returns a map keyed by the MBIDs it could resolve. A value of `null` means
   * ListenBrainz confirmed it has no listen data for that recording; an MBID
   * **absent** from the map means the request for it failed transiently (429 /
   * network) and should be retried later — the two are deliberately distinct so
   * the caller ledgers a confirmed miss but leaves a transient one to retry.
   */
  async getListenCounts(recordingMbids: string[]): Promise<Map<string, number | null>> {
    const out = new Map<string, number | null>();
    const uncached: string[] = [];
    for (const m of recordingMbids) {
      if (this.cache.has(m)) out.set(m, this.cache.get(m) ?? null);
      else if (!uncached.includes(m)) uncached.push(m);
    }
    let wrote = false;
    for (let i = 0; i < uncached.length; i += MAX_BATCH) {
      const batch = uncached.slice(i, i + MAX_BATCH);
      const counts = await this.fetchBatch('recording', batch);
      for (const [m, v] of counts) {
        out.set(m, v);
        this.cache.set(m, v);
        wrote = true;
      }
    }
    if (wrote) this.flushCache();
    return out;
  }

  /**
   * Total listen counts for release groups (#2117), with the two outcomes of
   * the recordings above: `null` = the source has no data (it answers a row for
   * every id it was sent, measured 2026-12-07), absent = the request failed.
   * Not cached here: the caller stores the answer in the database.
   */
  async getReleaseGroupListenCounts(
    releaseGroupMbids: string[],
  ): Promise<Map<string, number | null>> {
    const out = new Map<string, number | null>();
    const ids = [...new Set(releaseGroupMbids)];
    for (let i = 0; i < ids.length; i += MAX_BATCH) {
      const counts = await this.fetchBatch('release-group', ids.slice(i, i + MAX_BATCH));
      for (const [m, v] of counts) out.set(m, v);
    }
    return out;
  }

  private async fetchBatch(
    entity: PopularityEntity,
    mbids: string[],
  ): Promise<Map<string, number | null>> {
    const keys = POPULARITY[entity];
    const result = new Map<string, number | null>();
    await this.rateLimit();
    try {
      const res = await this.fetchFn(`${this.base}/1/popularity/${entity}`, {
        // Created here, after `await this.rateLimit()` above — hoisting it would
        // spend the budget waiting for our own limiter.
        signal: AbortSignal.timeout(LISTENBRAINZ_TIMEOUT_MS),
        method: 'POST',
        headers: {
          'User-Agent': this.userAgent,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ [keys.ids]: mbids }),
      });
      if (res.status === 429 || res.status === 503) {
        log.warn({ status: res.status, entity }, 'ListenBrainz throttled — backing off 5s');
        await this.sleepFn(5000);
        return result; // leave uncached so a later pass retries
      }
      if (!res.ok) {
        // Warn, not debug: a 4xx here is our bug, not noise. A 400 on one invalid
        // recording id rejects the whole batch, and at debug level that stalled
        // popularity for months with nothing in the log to show it (issue #851).
        log.warn(
          { status: res.status, entity, body: (await res.text().catch(() => '')).slice(0, 200) },
          'ListenBrainz rejected the batch',
        );
        return result;
      }
      const data = (await res.json()) as Array<Record<string, unknown> | null>;
      for (const row of data ?? []) {
        const id = row?.[keys.id];
        if (typeof id !== 'string' || !id) continue;
        const count = row?.['total_listen_count'];
        result.set(id, typeof count === 'number' ? count : null);
      }
      return result;
    } catch (err) {
      log.warn({ err, entity }, 'ListenBrainz fetch failed');
      return result;
    }
  }

  /**
   * Artists that listeners of `artistMbid` also listen to (#1486), best first.
   * An empty list is the source saying it has nothing; `null` is a request that
   * failed, which the caller retries later and must not record as an answer.
   * Not cached here: the caller stores the result in the database.
   */
  async getSimilarArtists(artistMbid: string): Promise<SimilarArtist[] | null> {
    await this.rateLimit();
    try {
      const url =
        `${this.labs}/similar-artists/json?artist_mbids=${encodeURIComponent(artistMbid)}` +
        `&algorithm=${SIMILAR_ARTISTS_ALGORITHM}`;
      const res = await this.fetchFn(url, {
        signal: AbortSignal.timeout(LISTENBRAINZ_TIMEOUT_MS),
        headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
      });
      if (res.status === 429 || res.status === 503) {
        log.warn({ status: res.status }, 'ListenBrainz labs throttled — backing off 5s');
        await this.sleepFn(5000);
        return null;
      }
      if (!res.ok) {
        log.warn({ status: res.status }, 'ListenBrainz labs rejected a similar-artists request');
        return null;
      }
      const body = (await res.json()) as unknown;
      if (!Array.isArray(body)) return null;
      return body
        .map((r) => r as { artist_mbid?: unknown; name?: unknown; score?: unknown })
        .filter(
          (r): r is { artist_mbid: string; name: string; score: number } =>
            typeof r.artist_mbid === 'string' &&
            r.artist_mbid !== artistMbid &&
            typeof r.name === 'string' &&
            typeof r.score === 'number' &&
            r.score > 0,
        )
        .map((r) => ({ mbid: r.artist_mbid, name: r.name, score: r.score }))
        .sort((a, b) => b.score - a.score);
    } catch (err) {
      log.warn({ err }, 'ListenBrainz similar-artists fetch failed');
      return null;
    }
  }

  private async rateLimit(): Promise<void> {
    const elapsed = this.now() - this.lastCallAt;
    if (elapsed < MIN_INTERVAL_MS) await this.sleepFn(MIN_INTERVAL_MS - elapsed);
    this.lastCallAt = this.now();
  }

  private flushCache(): void {
    if (!this.cacheFile) return;
    try {
      const obj: Record<string, number | null> = {};
      for (const [k, v] of this.cache) obj[k] = v;
      writeFileSync(this.cacheFile, JSON.stringify(obj), 'utf-8');
    } catch (err) {
      log.warn({ err }, 'failed to persist LB cache');
    }
  }
}

/**
 * A recording with ~this many total listens reads as popularity ~1.0. A
 * documented, tunable constant — NOT a measured universal — chosen so the log
 * scale below spreads a real library across the 0–1 range rather than pinning
 * everything near 0. See docs/popularity.md "Normalization".
 */
export const POPULARITY_REFERENCE = 1_000_000;

/**
 * Map a raw ListenBrainz total-listen-count to a 0–1 popularity scalar on a log
 * scale: the listen distribution is heavily long-tailed, so a linear map would
 * collapse the obscure majority to ~0 and let a handful of mega-hits own the
 * whole range. Returns 0 for a zero/negative/NaN count (an obscure but real
 * recording), and clamps at 1.
 */
export function normalizePopularity(listenCount: number): number {
  if (!Number.isFinite(listenCount) || listenCount <= 0) return 0;
  return Math.min(1, Math.log10(listenCount + 1) / Math.log10(POPULARITY_REFERENCE));
}
