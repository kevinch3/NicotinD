import { describe, expect, it, beforeEach, afterEach } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { applySchema } from '../db.js';
import { getProcessingSettings, setProcessingSettings } from './processing-settings.js';
import { LibraryProcessingService } from './library-processing.service.js';
import { getTask, type EnrichmentContext } from './enrichment/tasks.js';
import { countGenreCentroids } from './genre-centroids.js';

let db: Database;
let dataDir: string;

// Seeds a scanned song (landed_at set, as the scanner always does): these tests
// cover background enrichment of the existing library.
function seedSong(id: string, artist = 'Artist'): void {
  db.run(
    `INSERT INTO library_songs (id, album_id, title, artist, artist_id, duration, path, size, bit_rate, suffix, content_type, created, landed_at, synced_at)
     VALUES (?, 'alb', ?, ?, 'art', 0, ?, 10, 320, 'opus', 'audio/opus', '2024-01-01', 1, 1)`,
    [id, `T-${id}`, artist, `${artist}/Album/${id}.opus`],
  );
}

/** A fast, deterministic context — no real ffmpeg/Lidarr. */
function fakeCtx(counters: { analyzed: number; genreLookups: number }) {
  return (): EnrichmentContext => ({
    musicDir: '/music',
    coverCacheDir: '/data/cover-cache',
    lidarr: {} as never,
    readArtistFields: async () => null,
    concurrency: 2,
    ffmpegAvailable: () => true,
    readTags: async () => ({}),
    writeTags: async () => true,
    analyzeBpm: async () => {
      counters.analyzed += 1;
      return 120;
    },
    analyzeRhythm: null,
    analyzeKey: async () => 'C major',
    analyzeLoudness: async () => ({ loudness: -9.5, energy: 0.7 }),
    analyzeAudioFeatures: null,
    audioFeaturesAvailable: () => false,
    analyzeDescriptors: null,
    descriptorsAvailable: () => false,
    lookupGenre: async () => {
      counters.genreLookups += 1;
      return 'Rock';
    },
    lookupArtistImageSpotify: async () => null,
    lookupArtistImageDiscogs: null,
    lookupArtistInfo: null,
    lookupGenreForRelease: null,
    resolveArtistIdentity: null,
    lookupPopularity: async () => new Map(),
    lookupSimilarArtists: async () => null,
    lookupArtistRelationships: async () => null,
    lookupArtistOrigin: null,
    lookupArtistReleaseGroups: null,
    fileExists: () => true,
  });
}

function service(opts: {
  now: Date;
  counters: { analyzed: number; genreLookups: number };
  batchSize?: number;
}): LibraryProcessingService {
  return new LibraryProcessingService({
    db,
    lidarr: {} as never,
    musicDir: '/music',
    dataDir,
    now: () => opts.now,
    batchSize: opts.batchSize,
    contextFactory: fakeCtx(opts.counters),
  });
}

const pendingBpm = () =>
  Number(
    db.query<{ n: number }, []>('SELECT COUNT(*) AS n FROM library_songs WHERE bpm IS NULL').get()!
      .n,
  );

beforeEach(() => {
  db = new Database(':memory:');
  applySchema(db);
  dataDir = mkdtempSync(join(tmpdir(), 'nd-proc-'));
});

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true });
});

describe('LibraryProcessingService', () => {
  it('runNow drains all pending work in one call', async () => {
    for (let i = 0; i < 5; i++) seedSong(`s${i}`);
    setProcessingSettings(db, {});
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ batchSize: 2, now: new Date(2024, 0, 1, 12, 0), counters });

    await svc.runNow();

    expect(pendingBpm()).toBe(0);
    expect(counters.analyzed).toBe(5);
    const { status } = svc.getState();
    expect(status.processed).toBeGreaterThanOrEqual(5);
  });

  it('resumes without reprocessing already-enriched rows', async () => {
    for (let i = 0; i < 4; i++) seedSong(`s${i}`);
    setProcessingSettings(db, { tasks: { bpm: true, genre: false, key: false } });
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ batchSize: 2, now: new Date(2024, 0, 1, 12, 0), counters });

    await svc.runNow();
    expect(counters.analyzed).toBe(4);

    // A second run finds nothing pending and does no further analysis.
    await svc.runNow();
    expect(counters.analyzed).toBe(4);
    expect(pendingBpm()).toBe(0);
  });

  // The processing window was removed: enrichment now runs at any hour, so the
  // time of day must not gate a tick. Noon used to sit outside the default
  // 05:00-08:00 window and do nothing.
  it('tick processes work regardless of the time of day', async () => {
    for (let i = 0; i < 3; i++) seedSong(`s${i}`);
    setProcessingSettings(db, { tasks: { bpm: true, genre: false, key: false } });
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ now: new Date(2024, 0, 1, 12, 0), counters });

    await svc.tick();

    expect(counters.analyzed).toBe(3);
    expect(pendingBpm()).toBe(0);
  });

  it('tick processes exactly one batch', async () => {
    for (let i = 0; i < 5; i++) seedSong(`s${i}`);
    setProcessingSettings(db, {
      tasks: { bpm: true, genre: false, key: false },
    });
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ batchSize: 2, now: new Date(2024, 0, 1, 6, 30), counters });

    await svc.tick();

    expect(counters.analyzed).toBe(2); // one batch only
    expect(pendingBpm()).toBe(3);
  });

  it('tick rebuilds the genre centroids once per day, whether or not enrichment is enabled', async () => {
    seedSong('s1');
    db.run(`UPDATE library_songs SET genre = 'Tango' WHERE id = 's1'`);
    db.run(
      `INSERT INTO library_embeddings (song_id, model, dim, vec, file_size, updated_at)
       VALUES ('s1', 'discogs-effnet-bs64-1', 2, ?, 10, 1)`,
      [Buffer.from(new Float32Array([1, 0]).buffer)],
    );
    setProcessingSettings(db, { enabled: false });
    const counters = { analyzed: 0, genreLookups: 0 };

    await service({ now: new Date(2024, 0, 1, 9, 0), counters }).tick();
    expect(countGenreCentroids(db)).toBe(1);

    // A tag added later the same day waits for tomorrow's rebuild.
    db.run(`UPDATE library_songs SET genre = 'Milonga' WHERE id = 's1'`);
    await service({ now: new Date(2024, 0, 1, 15, 0), counters }).tick();
    expect(
      db.query<{ genre: string }, []>('SELECT genre FROM library_genre_centroids').get()!.genre,
    ).toBe('Tango');
    await service({ now: new Date(2024, 0, 2, 9, 0), counters }).tick();
    expect(
      db.query<{ genre: string }, []>('SELECT genre FROM library_genre_centroids').get()!.genre,
    ).toBe('Milonga');
  });

  it('tick is a no-op when disabled', async () => {
    seedSong('s0');
    setProcessingSettings(db, { enabled: false });
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ now: new Date(2024, 0, 1, 6, 30), counters });

    await svc.tick();

    expect(counters.analyzed).toBe(0);
    expect(svc.getState().status.phase).toBe('disabled');
  });

  it('sizes the worker pools from the current parallelJobs setting', () => {
    const svc = new LibraryProcessingService({
      db,
      lidarr: null,
      musicDir: '/music',
      dataDir,
      logToFile: false,
    });
    const poolSize = () => svc['contextFactory'](getProcessingSettings(db)).concurrency;

    expect(poolSize()).toBe(3);
    // Same service instance: a saved value applies without a restart.
    setProcessingSettings(db, { parallelJobs: 1 });
    expect(poolSize()).toBe(1);
  });

  it('tick skips background enrichment when paused', async () => {
    for (let i = 0; i < 3; i++) seedSong(`s${i}`);
    setProcessingSettings(db, { paused: true });
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ batchSize: 2, now: new Date(2024, 0, 1, 6, 30), counters });

    await svc.tick();

    expect(counters.analyzed).toBe(0);
    expect(pendingBpm()).toBe(3);
    expect(svc.getState().status.phase).toBe('paused');
  });

  it('runNow overrides pause — pause throttles the tick, not the admin override', async () => {
    for (let i = 0; i < 3; i++) seedSong(`s${i}`);
    setProcessingSettings(db, { paused: true });
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ now: new Date(2024, 0, 1, 12, 0), counters });

    await svc.runNow();

    expect(pendingBpm()).toBe(0);
  });

  it('paused still reports disabled when the master switch is also off', async () => {
    seedSong('s0');
    setProcessingSettings(db, { enabled: false, paused: true });
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ now: new Date(2024, 0, 1, 6, 30), counters });

    await svc.tick();

    // `enabled: false` is the stronger, persistent statement — it wins the label.
    expect(svc.getState().status.phase).toBe('disabled');
  });

  it('guards against overlapping runs', async () => {
    for (let i = 0; i < 4; i++) seedSong(`s${i}`);
    setProcessingSettings(db, { tasks: { bpm: true, genre: false, key: false } });
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ batchSize: 10, now: new Date(2024, 0, 1, 12, 0), counters });

    // Fire two concurrently; the second must see `busy` and return immediately,
    // so the 4 songs are analyzed exactly once.
    await Promise.all([svc.runNow(), svc.runNow()]);

    expect(counters.analyzed).toBe(4);
    expect(pendingBpm()).toBe(0);
  });

  it('appends a log line per enriched item', async () => {
    for (let i = 0; i < 3; i++) seedSong(`s${i}`);
    setProcessingSettings(db, {
      tasks: { bpm: true, genre: true, key: false, energy: false },
    });
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ batchSize: 10, now: new Date(2024, 0, 1, 12, 0), counters });

    await svc.runNow();

    const logPath = join(dataDir, 'library-processing.log');
    expect(existsSync(logPath)).toBe(true);
    const lines = readFileSync(logPath, 'utf-8').trim().split('\n');
    expect(lines.length).toBe(6); // 3 bpm + 3 genre
    expect(lines.some((l) => l.includes('\tbpm\t'))).toBe(true);
    expect(lines.some((l) => l.includes('\tgenre\t'))).toBe(true);
  });

  it('tallies failures and reports one aggregated event per failing task', async () => {
    for (let i = 0; i < 3; i++) seedSong(`s${i}`);
    setProcessingSettings(db, {
      tasks: { bpm: true, genre: false, key: false, energy: false },
    });
    const reports: { task: string | null; failed: number; sample: string | null }[] = [];
    // A context whose bpm decode always fails via the onError callback.
    const failingCtx = (): EnrichmentContext => ({
      ...fakeCtx({ analyzed: 0, genreLookups: 0 })(),
      analyzeBpm: async (_abs, onError) => {
        onError?.(new Error('ffmpeg PCM decode exited with code 183: Invalid data'));
        return null;
      },
    });
    const svc = new LibraryProcessingService({
      db,
      lidarr: {} as never,
      musicDir: '/music',
      dataDir,
      now: () => new Date(2024, 0, 1, 12, 0),
      contextFactory: failingCtx,
      reportFailure: (r) => reports.push({ task: r.task, failed: r.failed, sample: r.sample }),
    });

    await svc.runNow();

    // Nothing applied, everything failed — reported exactly once (aggregated).
    expect(reports.length).toBe(1);
    expect(reports[0].task).toBe('bpm');
    expect(reports[0].failed).toBe(3);
    expect(reports[0].sample).toContain('code 183');
    const { status } = svc.getState();
    expect(status.failed).toBe(3);
    expect(status.lastError).toContain('code 183');
  });

  it('excludes a permanently-failing file after repeated runs and reports it skipped', async () => {
    seedSong('s0');
    setProcessingSettings(db, {
      tasks: { bpm: true, genre: false, key: false, energy: false },
    });
    const failingCtx = (): EnrichmentContext => ({
      ...fakeCtx({ analyzed: 0, genreLookups: 0 })(),
      analyzeBpm: async (_abs, onError) => {
        onError?.(new Error('ffmpeg PCM decode exited with code 183: Invalid data'));
        return null;
      },
    });
    const svc = new LibraryProcessingService({
      db,
      lidarr: {} as never,
      musicDir: '/music',
      dataDir,
      now: () => new Date(2024, 0, 1, 12, 0),
      contextFactory: failingCtx,
      reportFailure: () => {},
    });

    // Each runNow attempts the file once (then stops on no progress). After the
    // attempt cap the file is excluded and reported as skipped.
    expect(pendingBpm()).toBe(1);
    for (let i = 0; i < 3; i++) await svc.runNow();

    expect(getTask('bpm')!.countPending(db)).toBe(0);
    expect(svc.getState().status.skipped).toBe(1);
  });

  it('accumulates the failure tally across ticks within one drain', async () => {
    seedSong('s0');
    seedSong('s1');
    setProcessingSettings(db, {
      tasks: {
        bpm: true,
        genre: false,
        key: false,
        'artist-image': false,
        'artist-info': false,
        energy: false,
        'audio-features': false,
        descriptors: false,
        'artist-identity': false,
        'genre-audio': false,
        'genre-discogs': false,
        popularity: false,
        'artist-origin': false,
      },
    });
    const failingCtx = (): EnrichmentContext => ({
      ...fakeCtx({ analyzed: 0, genreLookups: 0 })(),
      analyzeBpm: async (_abs, onError) => {
        onError?.(new Error('ffmpeg PCM decode exited with code 183: Invalid data'));
        return null;
      },
    });
    const svc = new LibraryProcessingService({
      db,
      lidarr: {} as never,
      musicDir: '/music',
      dataDir,
      now: () => new Date(2024, 0, 1, 6, 0),
      batchSize: 1, // one failing song per tick, so the tally is observable
      contextFactory: failingCtx,
      reportFailure: () => {},
    });

    await svc.tick();
    expect(svc.getState().status.failed).toBe(1);
    // A second tick with work still pending continues the same run's tally.
    await svc.tick();
    expect(svc.getState().status.failed).toBe(2);
  });

  // The window used to mark the session boundary for the failure tally; with it
  // gone, a "run" spans one continuous drain instead. Draining the queue and
  // then giving the processor new work must clear a resolved failure, or a
  // long-fixed "1 failed — ffmpeg…" would sit on the panel until a restart.
  it('resets the stale failure tally once the queue drains and new work arrives', async () => {
    seedSong('s0');
    // Every other task must be off: the drain boundary is "nothing pending
    // across the runnable tasks", so one still-enabled task would keep the
    // queue permanently non-empty and the boundary would never fire.
    setProcessingSettings(db, {
      tasks: {
        bpm: true,
        genre: false,
        key: false,
        'artist-image': false,
        'artist-info': false,
        energy: false,
        'audio-features': false,
        descriptors: false,
        'artist-identity': false,
        'genre-audio': false,
        'genre-discogs': false,
        popularity: false,
        'artist-origin': false,
      },
    });
    let failDecode = true;
    const ctxFactory = (): EnrichmentContext => ({
      ...fakeCtx({ analyzed: 0, genreLookups: 0 })(),
      analyzeBpm: async (_abs, onError) => {
        if (failDecode) {
          onError?.(new Error('ffmpeg PCM decode exited with code 183: Invalid data'));
          return null;
        }
        return 120;
      },
    });
    const svc = new LibraryProcessingService({
      db,
      lidarr: {} as never,
      musicDir: '/music',
      dataDir,
      now: () => new Date(2024, 0, 1, 6, 0),
      contextFactory: ctxFactory,
      reportFailure: () => {},
    });

    // The file fails; the tally shows it.
    await svc.tick();
    expect(svc.getState().status.failed).toBe(1);
    expect(svc.getState().status.lastError).toContain('code 183');

    // It then succeeds, and a further tick finds nothing pending — the drain is
    // over. The tally is deliberately still on display at this point: a batch
    // that finds no work must not wipe the "complete" summary.
    failDecode = false;
    await svc.tick();
    await svc.tick();
    expect(svc.getState().status.failed).toBe(1);

    // New work arrives: that opens a new run, and the stale banner must be gone.
    seedSong('s1');
    await svc.tick();
    const { status } = svc.getState();
    expect(status.failed).toBe(0);
    expect(status.lastError).toBeNull();
    expect(status.processed).toBe(1);
  });

  it('resets a restored stale failure tally on the first batch after a restart', async () => {
    seedSong('s0');
    setProcessingSettings(db, {
      tasks: { bpm: true, genre: false, key: false, energy: false },
    });
    // A previous process died mid-window having tallied failures (e.g. the
    // pre-mount-fix sidecar era): phase 'running', failed 2300, persisted.
    db.run(
      `INSERT INTO app_settings (key, value) VALUES ('processing_status', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [
        JSON.stringify({
          phase: 'running',
          processed: 0,
          failed: 2300,
          lastError: 'analysis sidecar could not analyze file (see logs)',
          total: 10900,
          lastItems: [],
          startedAt: '2024-01-01T05:45:00.000Z',
          updatedAt: '2024-01-01T05:50:00.000Z',
        }),
      ],
    );
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ batchSize: 10, now: new Date(2024, 0, 1, 6, 0), counters });
    // The restored tally is visible until the process actually runs something…
    expect(svc.getState().status.failed).toBe(2300);

    // …but the first batch of the new process starts a fresh session.
    await svc.tick();
    const { status } = svc.getState();
    expect(status.failed).toBe(0);
    expect(status.lastError).toBeNull();
    expect(status.processed).toBe(1);
  });

  it('persists status across a restart', async () => {
    for (let i = 0; i < 2; i++) seedSong(`s${i}`);
    setProcessingSettings(db, {
      tasks: { bpm: true, genre: false, key: false, energy: false },
    });
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ batchSize: 10, now: new Date(2024, 0, 1, 12, 0), counters });
    await svc.runNow();

    // A new service instance (same db) reads back the persisted run progress.
    const svc2 = service({ now: new Date(2024, 0, 1, 12, 0), counters });
    expect(svc2.getState().status.processed).toBe(2);
  });
});

describe('pending counts are not recounted per status emit (#1356)', () => {
  it('an idle tick counts each task at most once, not once per emit', async () => {
    setProcessingSettings(db, {});
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ now: new Date(2024, 0, 1, 12, 0), counters });
    const { ENRICHMENT_TASKS } = await import('./enrichment/tasks.js');
    const calls = new Map<string, number>();
    const restore: Array<() => void> = [];
    for (const t of ENRICHMENT_TASKS) {
      const real = t.countPending;
      t.countPending = (d) => {
        calls.set(t.id, (calls.get(t.id) ?? 0) + 1);
        return real(d);
      };
      restore.push(() => (t.countPending = real));
    }
    const emits: unknown[] = [];
    svc.on('status', (s) => emits.push(s));
    try {
      await svc.tick();
    } finally {
      for (const r of restore) r();
    }
    // Every status emit still carries counts…
    expect(emits.length).toBeGreaterThan(3);
    // …but an idle library is counted once per task, not once per emit.
    for (const t of ENRICHMENT_TASKS) expect(calls.get(t.id) ?? 0).toBeLessThanOrEqual(1);
  });

  it('recounts a task that did work, so the published count moves', async () => {
    for (let i = 0; i < 3; i++) seedSong(`p${i}`);
    setProcessingSettings(db, {});
    const counters = { analyzed: 0, genreLookups: 0 };
    const svc = service({ batchSize: 10, now: new Date(2024, 0, 1, 12, 0), counters });
    const before = svc.getState().status.taskPending.bpm;
    expect(before).toBe(3);
    const seen: number[] = [];
    svc.on('status', (s: { taskPending: { bpm: number } }) => seen.push(s.taskPending.bpm));
    await svc.tick();
    expect(counters.analyzed).toBeGreaterThan(0);
    expect(seen.at(-1)).toBe(0);
    expect(svc.getState().status.taskPending.bpm).toBe(0);
  });
});

/**
 * #1581: while Lidarr's breaker is open every Lidarr-backed task sits out, so
 * nothing in the background would ever call Lidarr again to close it. The
 * service sends the one probe per cool-down instead.
 */
describe('Lidarr breaker', () => {
  function breakerLidarr(state: { isOpen: boolean; probeDue: boolean; probeAnswers?: boolean }) {
    let probes = 0;
    let lookups = 0;
    const lidarr = {
      circuit: {
        get isOpen() {
          return state.isOpen;
        },
        get probeDue() {
          return state.probeDue;
        },
        lastFailureAt: null,
      },
      probe: async () => {
        probes += 1;
        state.probeDue = false;
        if (state.probeAnswers) state.isOpen = false;
        return !!state.probeAnswers;
      },
      album: {
        lookup: async () => ((lookups += 1), []),
        get: async () => null,
      },
      artist: { list: async () => [], lookup: async () => [] },
      track: { listByAlbum: async () => [] },
    };
    return { lidarr, probes: () => probes, lookups: () => lookups };
  }

  function serviceWith(lidarr: unknown): LibraryProcessingService {
    return new LibraryProcessingService({
      db,
      lidarr: lidarr as never,
      musicDir: '/music',
      dataDir,
      now: () => new Date(2024, 0, 1, 12, 0),
      contextFactory: fakeCtx({ analyzed: 0, genreLookups: 0 }),
    });
  }

  /** A freshly landed album with no cover — what new-album metadata fills. */
  function seedLandedAlbum() {
    db.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, song_count, duration, classification, synced_at)
       VALUES ('alb', 'Album', 'Artist', 'art', 1, 0, 'album', 1)`,
    );
    seedSong('s1');
  }

  const watermark = () =>
    db
      .query<{ value: string }, []>(
        `SELECT value FROM library_sync_state WHERE key = 'album_metadata_watermark_v1'`,
      )
      .get()?.value ?? null;

  it('probes a paused Lidarr once its cool-down is due, and not before', async () => {
    setProcessingSettings(db, {});
    const due = breakerLidarr({ isOpen: true, probeDue: true });
    await serviceWith(due.lidarr).runNow();
    expect(due.probes()).toBe(1);

    const cooling = breakerLidarr({ isOpen: true, probeDue: false });
    await serviceWith(cooling.lidarr).runNow();
    expect(cooling.probes()).toBe(0);
  });

  it('skips new-album metadata while paused, without advancing past the album', async () => {
    seedLandedAlbum();
    setProcessingSettings(db, {});
    const paused = breakerLidarr({ isOpen: true, probeDue: false });

    await serviceWith(paused.lidarr).enrichNewSongsNow();

    expect(paused.lookups()).toBe(0);
    expect(watermark()).toBeNull();
  });

  it('fills new-album metadata as before once the probe closes the breaker', async () => {
    seedLandedAlbum();
    setProcessingSettings(db, {});
    const back = breakerLidarr({ isOpen: true, probeDue: true, probeAnswers: true });

    await serviceWith(back.lidarr).enrichNewSongsNow();

    expect(back.probes()).toBe(1);
    expect(back.lookups()).toBeGreaterThan(0);
    expect(watermark()).not.toBeNull();
  });
});
