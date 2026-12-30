import { Database } from 'bun:sqlite';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { createLogger, PROCESSING_TASK_IDS } from '@nicotind/core';
import { repairGenreMirrorDrift } from './services/genre-split.js';
import { repairArtistIdentityNfc } from './services/artist-identity-store.js';
import {
  hasSomethingToLose,
  migrationBackupEnabled,
  runMigrationBackup,
} from './services/migration-backup.js';

const log = createLogger('db');

let db: Database;

export function initDatabase(dataDir: string): Database {
  mkdirSync(dataDir, { recursive: true });
  const dbPath = join(dataDir, 'nicotind.db');
  db = new Database(dbPath, { create: true });

  db.run('PRAGMA journal_mode=WAL');
  db.run('PRAGMA foreign_keys=ON');
  applyPerformancePragmas(db);
  applySchema(db, { onBeforeMigrate: migrationBackupHook(db, dataDir) });
  return db;
}

/**
 * Connection-level performance pragmas. Split out so it's directly testable and
 * so both `initDatabase` and any auxiliary connection can share one policy.
 *
 * - `synchronous=NORMAL`: safe under WAL (no corruption on app crash; only a
 *   power-loss window can lose the last commit) and much faster for the large
 *   scan-write transaction than the default FULL.
 * - `cache_size=-64000`: ~64 MiB page cache (negative = KiB) — keeps hot library
 *   pages resident across listing queries.
 * - `mmap_size`: memory-map up to 256 MiB so reads avoid syscall copies.
 * - `busy_timeout=5000`: wait out a concurrent writer (the background scan)
 *   instead of erroring immediately, matching the one-off scripts.
 * - `journal_size_limit=64 MiB`: a full scan is one large transaction that
 *   grows the WAL; without a limit the file is never truncated after a
 *   checkpoint (#1307).
 */
export function applyPerformancePragmas(db: Database): void {
  db.run('PRAGMA synchronous=NORMAL');
  db.run('PRAGMA cache_size=-64000');
  db.run('PRAGMA mmap_size=268435456');
  db.run('PRAGMA busy_timeout=5000');
  db.run('PRAGMA journal_size_limit=67108864');
}

/**
 * `PRAGMA optimize`: refresh planner statistics for tables whose shape changed
 * enough to matter. Run after a full scan and at shutdown (#1307). Best-effort —
 * a failure (e.g. a busy writer) only logs, never fails the caller.
 */
export function optimizeDatabase(db: Database): void {
  try {
    db.run('PRAGMA optimize');
  } catch (err) {
    log.warn({ err }, 'PRAGMA optimize failed');
  }
}

/**
 * The one way to wire a pre-migration snapshot onto `applySchema`.
 *
 * A factory rather than a call site so the three paths that migrate a real
 * on-disk database (`initDatabase` and the two maintenance scripts) cannot
 * drift apart. Hooking only `initDatabase` would reproduce the #457/#606 shape:
 * a narrow entry point that silently misses the others.
 */
export function migrationBackupHook(
  db: Database,
  dataDir: string,
): (from: number, to: number) => void {
  return (fromVersion, toVersion) => {
    // A fresh install is at version 0 too, and an empty database has nothing to
    // protect — snapshotting it is pure cost on every new deployment.
    if (!hasSomethingToLose(db)) return;
    if (!migrationBackupEnabled()) {
      log.warn(
        { fromVersion, toVersion },
        'migrating without a snapshot (NICOTIND_MIGRATION_BACKUP=off)',
      );
      return;
    }
    runMigrationBackup(db, { dataDir, fromVersion, toVersion });
  };
}

/**
 * The schema revision this binary writes, kept in SQLite's own
 * `PRAGMA user_version`.
 *
 * Version 0 means "never stamped" — a fresh database, or one last touched by a
 * binary from before this existed. Both are treated identically: the whole
 * schema is applied and the database comes out stamped at the current version.
 *
 * Bump this ONLY when adding a step that must not run twice. Ordinary additive
 * work (`CREATE ... IF NOT EXISTS`, `addColumnIfMissing`) is idempotent by
 * construction and deliberately re-runs every boot — see `applySchema`.
 */
export const SCHEMA_VERSION = 2;

/** What a share link may point at; the `share_tokens` CHECK, and `routes/share.ts`'s own list. */
export const SHARE_RESOURCE_TYPES = ['playlist', 'album', 'artist', 'song'] as const;
const SHARE_RESOURCE_TYPES_SQL = SHARE_RESOURCE_TYPES.map((t) => `'${t}'`).join(', ');

/** SQLite's built-in schema marker; 0 on a database this has never stamped. */
export function readSchemaVersion(db: Database): number {
  return db.query<{ user_version: number }, []>('PRAGMA user_version').get()?.user_version ?? 0;
}

/**
 * True while a database may still carry a pre-versioning table shape.
 *
 * Version 1 is stamped by the first binary that ran every legacy-shape
 * migration, so at 1 or above they are provably past and must never run again.
 * Each one decides whether to *destroy data* from a substring match on a schema
 * string — a heuristic that was armed on every boot, forever. See
 * docs/design-patterns.md "Schema versioning + atomic migration".
 */
export function mayCarryLegacyShape(fromVersion: number): boolean {
  return fromVersion < 1;
}

/**
 * Additive column migration, idempotent across boots.
 *
 * `applySchema` runs on every start, so a column that already exists is the
 * normal case — but this checks `PRAGMA table_info` rather than catching,
 * which is the point: the `try { ALTER } catch {}` this replaced swallowed a
 * genuine migration bug (a typo'd type, a bad default) exactly as silently as
 * an already-applied column, and the damage only surfaced much later as a
 * missing column. Making "already there" a *condition* lets a real failure
 * throw loudly at boot.
 *
 * Returns whether the column was added, so a one-time backfill can be gated on
 * it instead of re-running a full table scan on every boot.
 *
 * Additive only — never a destructive migration. See docs/design-patterns.md.
 */
export function addColumnIfMissing(
  db: Database,
  table: string,
  column: string,
  decl: string,
): boolean {
  const cols = db.query(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (cols.some((c) => c.name === column)) return false;
  db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${decl}`);
  return true;
}

/**
 * Applies the canonical schema to a database. Extracted so tests can build
 * in-memory databases without the disk-side `initDatabase` setup.
 *
 * Atomic, and deliberately NOT skipped when `user_version` is already current —
 * the idempotent body is the self-healing mechanism, and gating it on a
 * hand-maintained number would add a fresh silent failure. Full rationale for
 * both calls: docs/design-patterns.md "Schema versioning + atomic migration".
 */
export interface ApplySchemaOptions {
  /**
   * Called once, immediately before a migration that will advance the version.
   * Not called on an ordinary boot where the version is already current, so the
   * cost lands only when the schema actually changes.
   *
   * Runs OUTSIDE the transaction, and must: SQLite refuses `VACUUM INTO` from
   * within one, and taking a snapshot is the whole reason this hook exists.
   * A throw here aborts the migration, which is the point — see
   * services/migration-backup.ts.
   */
  onBeforeMigrate?: (fromVersion: number, toVersion: number) => void;
}

export function applySchema(db: Database, opts: ApplySchemaOptions = {}): void {
  const fromVersion = readSchemaVersion(db);
  // Warn, never refuse: rolling back to a previous image tag is the documented
  // recovery path, so dying here would turn a working rollback into an outage.
  if (fromVersion > SCHEMA_VERSION) {
    log.warn(
      { dbVersion: fromVersion, binaryVersion: SCHEMA_VERSION },
      'database was written by a newer NicotinD; continuing, but this binary does not know its schema',
    );
  }
  // Before the transaction, deliberately — see ApplySchemaOptions.onBeforeMigrate.
  if (fromVersion < SCHEMA_VERSION) opts.onBeforeMigrate?.(fromVersion, SCHEMA_VERSION);
  db.transaction(() => {
    // Stamped first so only the commit can publish it — last would rest on
    // statement order instead. Never lowered, or an older binary erases the
    // record that newer run-once migrations already ran. PRAGMA takes no bind
    // parameters; both operands are integers this module owns.
    db.run(`PRAGMA user_version = ${Math.max(fromVersion, SCHEMA_VERSION)}`);
    applySchemaSteps(db, fromVersion);
  })();
}

function applySchemaSteps(db: Database, fromVersion: number): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      theme TEXT NOT NULL DEFAULT 'system',
      default_min_bitrate INTEGER,
      default_file_types TEXT,
      welcome_dismissed INTEGER NOT NULL DEFAULT 0,
      autoplay_on_load INTEGER NOT NULL DEFAULT 0
    )
  `);

  // Add status column to existing users table (safe if column already exists)
  addColumnIfMissing(db, 'users', 'status', "TEXT NOT NULL DEFAULT 'active'");

  // Last connection (epoch ms), stamped by services/user-last-seen.ts. NULL = never
  // seen since this column landed — there is nothing to backfill it from, since
  // presence has always been in-memory only (docs/presence-tracking.md).
  addColumnIfMissing(db, 'users', 'last_seen_at', 'INTEGER');
  // Session version: every JWT carries the value it was minted at (`tv`), and
  // the auth middleware refuses a mismatch. Bumped by a password change/reset,
  // which is how stateless tokens get a "sign out everywhere".
  addColumnIfMissing(db, 'users', 'token_version', 'INTEGER NOT NULL DEFAULT 0');
  // The account's email (docs/email-invitations.md, increment 4): stored trimmed
  // and lower-cased (`normalizeEmail`), unique among the accounts that have one —
  // a partial index, so any number of users can have none. `email_verified_at`
  // is when the address was proven (an emailed invite's link was clicked, or a
  // verification link was); NULL = unverified. Only a verified address ever
  // receives a reset link.
  addColumnIfMissing(db, 'users', 'email', 'TEXT');
  addColumnIfMissing(db, 'users', 'email_verified_at', 'INTEGER');
  db.run(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (email) WHERE email IS NOT NULL',
  );

  // Add welcome_dismissed column to existing user_settings table
  addColumnIfMissing(db, 'user_settings', 'welcome_dismissed', 'INTEGER NOT NULL DEFAULT 0');
  // The listener's default radio strategy (docs/radio.md "Strategies"); NULL = balanced.
  addColumnIfMissing(db, 'user_settings', 'radio_strategy', 'TEXT');
  // Per-user preferences that follow the person across devices (#1299). All
  // nullable: NULL = never chosen here, the device keeps its own resolution.
  // `theme` predates this with a NOT NULL 'system' default, read as NULL.
  addColumnIfMissing(db, 'user_settings', 'home_view', 'TEXT');
  addColumnIfMissing(db, 'user_settings', 'follow_system_theme', 'INTEGER');
  // The home mosaic's tile kinds, comma-separated; NULL = the default set.
  addColumnIfMissing(db, 'user_settings', 'mosaic_kinds', 'TEXT');
  addColumnIfMissing(db, 'user_settings', 'language', 'TEXT');
  // Opt-out for "a track got from search joins the queue when it lands" (#1294):
  // NULL = never chosen, which reads as on.
  addColumnIfMissing(db, 'user_settings', 'queue_acquired', 'INTEGER');
  // Discover preferences (#2117) as one JSON value; NULL = the defaults. Not
  // part of `UserPreferences`: only the server reads it (docs/discover.md).
  addColumnIfMissing(db, 'user_settings', 'discover_prefs', 'TEXT');

  // Add autoplay_on_load column to existing user_settings table (opt-in
  // resume-on-page-load; default off — see PlayerService.maybeResumeAutoplay).
  addColumnIfMissing(db, 'user_settings', 'autoplay_on_load', 'INTEGER NOT NULL DEFAULT 0');
  // Listening-history consent (issue #454). Opt-OUT: default 1, so the Stats
  // tab and the radio recency demotion work out of the box; a user turns it off
  // in Settings → Privacy. Gated further by an instance setting and an env
  // floor — see services/privacy.ts.
  addColumnIfMissing(db, 'user_settings', 'history_enabled', 'INTEGER NOT NULL DEFAULT 1');

  // Generic key/value app settings (JSON values). Used for streaming/transcode
  // preferences; not user-scoped.
  db.run(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS hidden_transfers (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Tracks auto-retry attempts for failed slskd transfers. Keyed the same way as
  // the download watcher's completion set: `${username}::${filename}`. When
  // attempts exhaust, gave_up=1 freezes it (UI shows Error; cross-peer fallback
  // and manual retry can still act on it).
  db.run(`
    CREATE TABLE IF NOT EXISTS transfer_retries (
      transfer_key TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      filename TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_attempt INTEGER,
      gave_up INTEGER NOT NULL DEFAULT 0
    )
  `);

  // Album download jobs from the Lidarr hunt. Persists the canonical tracklist
  // and the ranked alternate folder candidates so the cross-peer fallback layer
  // can pull tracks the primary peer failed to deliver from a different peer.
  db.run(`
    CREATE TABLE IF NOT EXISTS album_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lidarr_album_id INTEGER,
      username TEXT NOT NULL,
      directory TEXT NOT NULL,
      canonical_tracks_json TEXT NOT NULL,
      alternates_json TEXT NOT NULL,
      fallback_attempts INTEGER NOT NULL DEFAULT 0,
      state TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL
    )
  `);

  db.run(`CREATE INDEX IF NOT EXISTS idx_album_jobs_state ON album_jobs (state)`);

  // The cross-peer fallback recovers tracks the *chosen folder* promised but the
  // peer failed to deliver. Its recovery target is this manifest (the files the
  // user actually selected) — NOT the canonical Lidarr tracklist, which can be a
  // bloated deluxe/special edition whose bonus/live cuts no single Soulseek
  // folder contains, leaving the fallback permanently "incomplete" and dumping
  // duplicate rips into the album folder. Nullable for pre-existing rows.
  addColumnIfMissing(db, 'album_jobs', 'target_files_json', 'TEXT');

  // Artist name, captured at hunt-download time. Lets the cross-peer fallback
  // fire a *fresh* slskd search ("<artist> <track>") for tracks no recorded
  // alternate can supply, instead of giving up the moment the stale alternates
  // are exhausted. Nullable for pre-existing rows (those skip the fresh-search
  // step and behave exactly as before).
  addColumnIfMissing(db, 'album_jobs', 'artist_name', 'TEXT');

  // Album title, for the "incomplete albums" UI surface (so a user can see which
  // hunts ended exhausted and re-trigger them). Nullable for pre-existing rows.
  addColumnIfMissing(db, 'album_jobs', 'album_title', 'TEXT');

  // Auto-retry of exhausted jobs: how many times a job has been revived for
  // another fallback wave, and when it was last revived (cooldown gate). Lets
  // the fallback periodically re-attempt albums whose peers were offline at
  // hunt time without churning — bounded by exhaustedMaxRevives + cooldown.
  addColumnIfMissing(db, 'album_jobs', 'revive_count', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing(db, 'album_jobs', 'last_revived_at', 'INTEGER');

  // Unified acquisition jobs: every download (slskd hunt, fallback recovery,
  // direct grab, track search, URL acquire) belongs to one job whose
  // transfer↔job linkage is stored at enqueue time — never re-derived by
  // string-matching folders. `album_jobs` above remains the cross-peer
  // fallback engine's private table, owned via album_job_id. For kind='url'
  // the id equals acquire_jobs.id (mirror row; acquire_jobs stays authoritative).
  db.run(`
    CREATE TABLE IF NOT EXISTS acquisition_jobs (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      method TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'active',
      stage TEXT NOT NULL DEFAULT 'downloading',
      artist_name TEXT,
      album_title TEXT,
      lidarr_album_id INTEGER,
      release_mbid TEXT,
      artist_mbid TEXT,
      genres_json TEXT,
      year INTEGER,
      canonical_tracks_json TEXT,
      album_job_id INTEGER,
      source_ref TEXT,
      error TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_acquisition_jobs_state ON acquisition_jobs (state)`);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_acquisition_jobs_lidarr ON acquisition_jobs (lidarr_album_id)`,
  );

  // One row per expected file. The row is stable across peers: when the
  // fallback re-pulls a track from a new peer, username/filename/transfer_key
  // are updated in place (attempts++), so relative_path/song_id accumulate on
  // one row. transfer_key is the EXACT enqueued `username::filename` string —
  // backslashes and case preserved (same contract as transfer_retries).
  db.run(`
    CREATE TABLE IF NOT EXISTS acquisition_job_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id TEXT NOT NULL REFERENCES acquisition_jobs(id) ON DELETE CASCADE,
      track_title TEXT,
      username TEXT,
      filename TEXT,
      transfer_key TEXT,
      attempts INTEGER NOT NULL DEFAULT 1,
      state TEXT NOT NULL DEFAULT 'downloading',
      relative_path TEXT,
      song_id TEXT,
      updated_at INTEGER NOT NULL
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_acq_items_job ON acquisition_job_items (job_id)`);
  // One row per hunt or enqueue an addon was asked for, failures included, so
  // "what fraction of hunts fail, and why" is a query, not a log parse (#1626).
  // Written by services/acquisition-attempts.ts; pruned after 90 days.
  db.run(`
    CREATE TABLE IF NOT EXISTS acquisition_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at INTEGER NOT NULL,
      kind TEXT NOT NULL,
      lane TEXT,
      attempt_id TEXT,
      addon_url TEXT,
      lidarr_album_id INTEGER,
      artist TEXT,
      album TEXT,
      outcome TEXT NOT NULL,
      detail TEXT,
      duration_ms INTEGER,
      queued_ms INTEGER,
      candidates INTEGER,
      searches_fired INTEGER,
      searches_answered INTEGER
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_acq_attempts_at ON acquisition_attempts (at)`);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_acq_items_transfer ON acquisition_job_items (transfer_key)`,
  );
  // Per-file quality captured at enqueue time (slskd search response bitRate)
  // or upgraded post-organize (library scan populates library_songs.bit_rate).
  // Optional so legacy rows survive untouched; null renders as "no quality info".
  addColumnIfMissing(db, 'acquisition_job_items', 'bit_rate_kbps', 'INTEGER');
  addColumnIfMissing(db, 'acquisition_job_items', 'audio_format', 'TEXT');
  // Byte-level progress mirrored from the addon protocol (issue #805) — the only
  // signal that can show a 9-track album moving before the first whole file
  // lands. Nullable: an addon that reports no bytes degrades the card to the
  // whole-file count.
  addColumnIfMissing(db, 'acquisition_job_items', 'size_bytes', 'INTEGER');
  addColumnIfMissing(db, 'acquisition_job_items', 'bytes_transferred', 'INTEGER');
  // When the item last moved — more bytes or a new state (#2048). Not
  // `updated_at`: the addon mirror rewrites that on every report.
  addColumnIfMissing(db, 'acquisition_job_items', 'progress_at', 'INTEGER');
  // Which addon job delivered this item (#1065). One card used to mean one addon
  // job, so every job-terminal sweep could say `WHERE job_id = ?`. Re-sourcing
  // puts a SECOND addon job on the same card, and without this column the first
  // one going terminal would mark the second one's live items `unavailable`.
  // Null on legacy rows and on non-addon lanes. Nothing backfills it globally:
  // a job with one addon job cannot suffer the cross-talk, so the sweeps read
  // NULL as "mine" and the re-source route stamps a job's stragglers at the one
  // moment a second addon job is about to make the distinction matter.
  addColumnIfMissing(db, 'acquisition_job_items', 'addon_job_id', 'TEXT');
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_acq_items_addon_job ON acquisition_job_items (addon_job_id)`,
  );
  // Durable cancel intent (issue #806), stamped by the cancel route BEFORE any
  // addon I/O: the feed shows "Cancelling…" instantly and idempotently, the
  // poller stops re-pinning the job to `downloading`, and its grace valve
  // closes a request the addon never acts on.
  addColumnIfMissing(db, 'acquisition_jobs', 'cancel_requested_at', 'INTEGER');
  // The user discarded this job's partial tracks (issue #810): the poller
  // stops ingesting its remaining fileReady items so a track that was
  // mid-flight when the discard fired cannot resurrect the album.
  addColumnIfMissing(db, 'acquisition_jobs', 'partial_discarded_at', 'INTEGER');

  // The submitted URL for kind='url' jobs run by an **addon** (yt-dlp/spotdl/
  // archive). Those never get an `acquire_jobs` row — that table belongs to the
  // in-process engine — so without this column the job carries no record of the
  // link that started it, and a re-paste of the same URL could not be recognised
  // as already in flight (the duplicate-download bug). `source_ref` can't hold
  // it: it stores the `addon:<id>:<jobId>` back-reference the poller keys on.
  addColumnIfMissing(db, 'acquisition_jobs', 'source_url', 'TEXT');
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_acquisition_jobs_source_url ON acquisition_jobs (source_url)`,
  );

  // What the Downloads card is *called* — a playlist name, a video title, an
  // import's source folder. Deliberately separate from `album_title`, which is
  // filing metadata: it mints an album id and steers the organizer, so a
  // playlist name there would create a phantom album. Never a lookup key, so no
  // index. See `downloadTitleFor` (@nicotind/core) for the whole title chain.
  addColumnIfMissing(db, 'acquisition_jobs', 'display_title', 'TEXT');

  // Playlist-from-acquisition on the addon lane (issue #587). The original
  // design (docs/playlist-from-acquisition.md) ran entirely inside
  // `AcquireWatcher`/`acquire_jobs`, the in-process URL engine — which no
  // in-process resolve plugin has fed since the addon split, so that whole
  // path is dead code today. An addon-run `kind:'url'` job never gets an
  // `acquire_jobs` row, so it needs its own copy of the three facts a
  // playlist step requires: who submitted it (a retry mints a *new* job row,
  // so continuity across retries is resolved by `(source_url, user_id)`, not
  // by carrying an id forward), whether the addon classified the link as a
  // playlist, and — once generated — which playlist to keep in sync.
  addColumnIfMissing(db, 'acquisition_jobs', 'user_id', 'TEXT');
  // `album_title` came from the peer's folder name, not from anyone who knew the
  // album: enough for the card and the duplicate guard, not to retag a file (#1540).
  addColumnIfMissing(db, 'acquisition_jobs', 'album_from_folder', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing(db, 'acquisition_jobs', 'is_playlist', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing(db, 'acquisition_jobs', 'playlist_id', 'TEXT');
  // Automatic completion of a partial from another peer (#1879): how many
  // hand-overs it made, and when a search found nobody left to ask.
  addColumnIfMissing(
    db,
    'acquisition_jobs',
    'auto_resource_attempts',
    'INTEGER NOT NULL DEFAULT 0',
  );
  addColumnIfMissing(db, 'acquisition_jobs', 'auto_resource_exhausted_at', 'INTEGER');

  db.run(`
    CREATE TABLE IF NOT EXISTS completed_downloads (
      transfer_key TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      directory TEXT NOT NULL,
      filename TEXT NOT NULL,
      relative_path TEXT,
      basename TEXT NOT NULL,
      completed_at INTEGER NOT NULL
    )
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_completed_downloads_completed_at
    ON completed_downloads (completed_at DESC)
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_completed_downloads_relative_path
    ON completed_downloads (relative_path)
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_completed_downloads_basename_completed_at
    ON completed_downloads (basename, completed_at DESC)
  `);

  addColumnIfMissing(db, 'completed_downloads', 'navidrome_id', 'TEXT');

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_completed_downloads_navidrome_id
    ON completed_downloads (navidrome_id)
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS playlist_visibility (
      playlist_id TEXT PRIMARY KEY,
      owner_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      visibility  TEXT NOT NULL DEFAULT 'personal'
                       CHECK (visibility IN ('personal', 'global'))
    )
  `);

  // visibility column is retained but unused; all playlists are shared.
  addColumnIfMissing(db, 'playlist_visibility', 'created_by', 'TEXT REFERENCES users(id)');
  addColumnIfMissing(db, 'playlist_visibility', 'created_at', 'TEXT');
  addColumnIfMissing(db, 'playlist_visibility', 'modified_by', 'TEXT REFERENCES users(id)');
  addColumnIfMissing(db, 'playlist_visibility', 'modified_at', 'TEXT');

  try {
    db.run(`
      UPDATE playlist_visibility
      SET created_by   = owner_id,
          created_at   = datetime('now'),
          modified_by  = owner_id,
          modified_at  = datetime('now'),
          visibility   = 'global'
      WHERE created_at IS NULL
    `);
  } catch {
    /* columns not present on first boot; UPDATE runs harmlessly next time */
  }

  db.run(
    `CREATE INDEX IF NOT EXISTS idx_playlist_visibility_created_by ON playlist_visibility(created_by)`,
  );

  // URL-based acquisition jobs (yt-dlp / spotdl). Separate from album_jobs which
  // is tightly coupled to Lidarr album IDs. Each row represents one submitted URL
  // (a single track, playlist, or album page) and tracks spawned-process state.
  db.run(`
    CREATE TABLE IF NOT EXISTS acquire_jobs (
      id          TEXT PRIMARY KEY,
      backend     TEXT NOT NULL,
      url         TEXT NOT NULL,
      label       TEXT,
      state       TEXT NOT NULL DEFAULT 'queued'
                      CHECK (state IN ('queued', 'running', 'done', 'failed')),
      progress    TEXT,
      error       TEXT,
      created_at  INTEGER NOT NULL DEFAULT (unixepoch())
    )
  `);

  // `backend` was once CHECK (backend IN ('ytdlp','spotdl')); it's now an open
  // acquisition-plugin id. Rebuild legacy tables to drop that constraint.
  const acquireSql = db
    .query<{ sql: string }, []>(
      `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'acquire_jobs'`,
    )
    .get();
  if (mayCarryLegacyShape(fromVersion) && acquireSql?.sql.includes('backend IN')) {
    db.run('ALTER TABLE acquire_jobs RENAME TO acquire_jobs_old');
    db.run(`
      CREATE TABLE acquire_jobs (
        id          TEXT PRIMARY KEY,
        backend     TEXT NOT NULL,
        url         TEXT NOT NULL,
        label       TEXT,
        state       TEXT NOT NULL DEFAULT 'queued'
                        CHECK (state IN ('queued', 'running', 'done', 'failed')),
        progress    TEXT,
        error       TEXT,
        created_at  INTEGER NOT NULL DEFAULT (unixepoch())
      )
    `);
    db.run(
      `INSERT INTO acquire_jobs (id, backend, url, label, state, progress, error, created_at)
       SELECT id, backend, url, label, state, progress, error, created_at FROM acquire_jobs_old`,
    );
    db.run('DROP TABLE acquire_jobs_old');
  }
  db.run(`CREATE INDEX IF NOT EXISTS idx_acquire_jobs_state ON acquire_jobs (state)`);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_acquire_jobs_created_at ON acquire_jobs (created_at DESC)`,
  );
  // Fine-grained pipeline stage + the canonical album dir the job landed in, so
  // the downloads feed can show queued → downloading → organizing → scanning →
  // done and where the files ended up. Added after the original schema shipped.
  addColumnIfMissing(db, 'acquire_jobs', 'stage', 'TEXT');
  addColumnIfMissing(db, 'acquire_jobs', 'storage_path', 'TEXT');
  // The distinct set of destination albums the job's files landed in (JSON
  // array of {albumArtist, albumTitle, albumId}) — a job whose files span
  // multiple albums (e.g. a large playlist) needs more than the single
  // first-landed storage_path to link every album, not just the first one.
  addColumnIfMissing(db, 'acquire_jobs', 'dest_albums_json', 'TEXT');
  // Per-track download state (JSON array of {title, status}), in playlist
  // order where known. spotdl/archive know the full track list upfront;
  // yt-dlp/spotdl discover titles incrementally, so the array is
  // appended-to / status-updated in place by title match rather than fully
  // known ahead of time. Powers the "Now downloading: X / Next: Y, Z" UI.
  addColumnIfMissing(db, 'acquire_jobs', 'tracks_json', 'TEXT');
  // Marks a URL acquire job whose source URL was a *playlist* (Spotify playlist,
  // YouTube playlist, archive.org item flagged as playlist via `as=playlist`).
  // When 1, AcquireWatcher's post-ingest step materializes a per-user native
  // playlist from the landed tracks in playlist order. See
  // docs/playlist-from-acquisition.md.
  addColumnIfMissing(db, 'acquire_jobs', 'is_playlist', 'INTEGER NOT NULL DEFAULT 0');
  // Set after the generated playlist is created; lets the Downloads card link
  // straight to the playlist detail page. ON DELETE SET NULL so a user who
  // removes the playlist doesn't leave a dangling reference on the job row.
  addColumnIfMissing(
    db,
    'acquire_jobs',
    'playlist_id',
    'TEXT REFERENCES playlists(id) ON DELETE SET NULL',
  );
  // Dominant bitrate (kbps) and codec for the URL-acquire job's landed files,
  // populated by AcquireWatcher.ingest via ffprobe AFTER the lossless→opus
  // transcode so the value matches what landed in the library. Powers the
  // "· 320 kbps" chip on the download card. Nullable: legacy / pre-feature
  // rows survive untouched, and the chip is hidden when both are null.
  addColumnIfMissing(db, 'acquire_jobs', 'bit_rate_kbps', 'INTEGER');
  addColumnIfMissing(db, 'acquire_jobs', 'audio_format', 'TEXT');

  // Per-track plugin output for URL acquire jobs, in download order. Separate
  // from acquire_jobs.tracks_json because the post-ingest playlist step needs
  // (title, path) in row order — the JSON column is title-only and powers the
  // "Now:" / "Next:" card UI, which doesn't need paths. Rows are written by
  // recordAcquireJobTrack (acquire-playlist.ts), which upserts keyed on
  // (job_id, title): re-emits for the same title (downloading → done, or a
  // retry replaying the list) update in place, new titles append at
  // MAX(position)+1 — so `position` is first-appearance (= playlist) order.
  // `path` is the file basename the plugin knows it's about to write ('' for
  // title-only sources like spotdl) — used to resolve the post-scan
  // library_song via the basename stem of the organized relative path, so two
  // tracks with identical titles in one playlist still map to distinct songs.
  db.run(`
    CREATE TABLE IF NOT EXISTS acquire_job_tracks (
      job_id   TEXT NOT NULL REFERENCES acquire_jobs(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      title    TEXT NOT NULL,
      status   TEXT NOT NULL,
      path     TEXT NOT NULL,
      PRIMARY KEY (job_id, position)
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_acquire_job_tracks_job ON acquire_job_tracks(job_id)`);

  // Acquisition provenance, keyed on the final on-disk path (== library_songs.path)
  // — the same join the rest of the system already uses. Records HOW (method),
  // WHERE-FROM (source_ref: slskd peer or acquire URL), and WHEN each file was
  // acquired. Written at download time by download-watcher (slskd) and
  // acquire-watcher (URL), and best-effort backfilled for pre-existing rows.
  // Same side-table pattern as library_artwork/library_release_meta: keyed on a
  // stable path/id so it survives full rescans. A file moved by a later rescan
  // changes its path and orphans its row (same fragility as library_songs.id).
  db.run(`
    CREATE TABLE IF NOT EXISTS acquisitions (
      relative_path TEXT PRIMARY KEY,
      method        TEXT NOT NULL,
      source_ref    TEXT,
      stage         TEXT NOT NULL,
      started_at    INTEGER NOT NULL,
      completed_at  INTEGER,
      error         TEXT
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_acquisitions_method ON acquisitions (method)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_acquisitions_started ON acquisitions (started_at DESC)`);
  // Orphan-prune stamp (issue #319): an acquisition row keyed on a path whose
  // song is gone is unreachable through the per-track provenance UI. The daily
  // orphan pass marks→grace→sweeps them, after `repointOrphanedAcquisitions`
  // has already recovered the ones that are the only provenance for a live song.
  addColumnIfMissing(db, 'acquisitions', 'orphaned_at', 'INTEGER');

  // Admin folder-import jobs (docs/import.md). Separate from acquire_jobs —
  // that table is URL-shaped (url NOT NULL, a state CHECK, and AcquireWatcher's
  // orphan sweep / retry both assume URL jobs). Each import job also mirrors an
  // item-less row into acquisition_jobs (kind='import', same id) so the
  // Downloads feed renders it; import_jobs stays authoritative. No CHECK
  // constraints (dropping one later needs a table rebuild — see acquire_jobs).
  db.run(`
    CREATE TABLE IF NOT EXISTS import_jobs (
      id               TEXT PRIMARY KEY,
      source_path      TEXT NOT NULL,
      remove_originals INTEGER NOT NULL DEFAULT 0,
      state            TEXT NOT NULL DEFAULT 'queued',
      stage            TEXT,
      error            TEXT,
      files_total      INTEGER NOT NULL DEFAULT 0,
      files_done       INTEGER NOT NULL DEFAULT 0,
      bytes_total      INTEGER NOT NULL DEFAULT 0,
      current_dir      TEXT,
      summary_json     TEXT,
      dest_albums_json TEXT,
      started_by       TEXT,
      created_at       INTEGER NOT NULL,
      updated_at       INTEGER NOT NULL
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_import_jobs_state ON import_jobs (state)`);
  // One row per source directory — the resume unit: a Retry skips 'done' rows,
  // so a 20k-file import interrupted mid-way re-imports only what's left.
  db.run(`
    CREATE TABLE IF NOT EXISTS import_job_dirs (
      job_id     TEXT NOT NULL REFERENCES import_jobs(id) ON DELETE CASCADE,
      source_dir TEXT NOT NULL,
      file_count INTEGER NOT NULL,
      state      TEXT NOT NULL DEFAULT 'pending',
      error      TEXT,
      PRIMARY KEY (job_id, source_dir)
    )
  `);

  // Browser-upload sessions feeding the import lane (docs/import.md). The
  // staged bytes under `<dataDir>/staging/upload/<id>/` are the real state —
  // this row only carries the manifest (so a chunk can be checked against what
  // was declared) and enough identity to sweep an abandoned session. Per-file
  // progress is deliberately NOT stored: it is read back off disk, so a resume
  // survives a restart that lost every in-memory tally.
  db.run(`
    CREATE TABLE IF NOT EXISTS import_uploads (
      id            TEXT PRIMARY KEY,
      user_id       TEXT,
      manifest_json TEXT NOT NULL,
      total_bytes   INTEGER NOT NULL,
      state         TEXT NOT NULL DEFAULT 'open',
      job_id        TEXT,
      created_at    INTEGER NOT NULL,
      updated_at    INTEGER NOT NULL
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_import_uploads_state ON import_uploads(state)`);

  // Watchlist: albums the user asked to auto-acquire. A background poller
  // (WatchlistService) periodically hunts each `watching` row and, when a
  // confidently-complete folder is found, fires the normal album-hunt download
  // flow (reusing its idempotency guards) and flips the row to `acquired`.
  // foreign_album_id (MusicBrainz release-group) is the natural unique key; it
  // can be null for rows added without catalog metadata, so NULLs may repeat.
  db.run(`
    CREATE TABLE IF NOT EXISTS watchlist (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      foreign_album_id TEXT UNIQUE,
      artist_mbid      TEXT,
      artist_name      TEXT NOT NULL,
      album_title      TEXT NOT NULL,
      lidarr_album_id  INTEGER,
      state            TEXT NOT NULL DEFAULT 'watching'
                           CHECK (state IN ('watching', 'acquired', 'failed')),
      last_checked_at  INTEGER,
      last_error       TEXT,
      created_at       INTEGER NOT NULL DEFAULT (unixepoch())
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_watchlist_state ON watchlist (state)`);

  db.run(`
    CREATE TABLE IF NOT EXISTS share_tokens (
      token             TEXT    PRIMARY KEY,
      resource_type     TEXT    NOT NULL CHECK (resource_type IN (${SHARE_RESOURCE_TYPES_SQL})),
      resource_id       TEXT    NOT NULL,
      created_by        TEXT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at        INTEGER NOT NULL,
      first_accessed_at INTEGER,
      expires_at        INTEGER
    )
  `);
  // The shareable set grew twice: 'artist' (#229), then 'song' (#2004). A CHECK
  // cannot be altered, so a database whose table predates either is rebuilt
  // (same recreate-to-drop-a-CHECK pattern as acquire_jobs above). The 'artist'
  // rebuild predates versioning and is gated on the legacy shape; the 'song'
  // rebuild is version 2's one step, so it runs once and never again.
  const shareTokensSql = db
    .query<{ sql: string }, []>(
      `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'share_tokens'`,
    )
    .get();
  if (
    shareTokensSql &&
    ((mayCarryLegacyShape(fromVersion) && !shareTokensSql.sql.includes("'artist'")) ||
      (fromVersion < 2 && !shareTokensSql.sql.includes("'song'")))
  ) {
    db.run('ALTER TABLE share_tokens RENAME TO share_tokens_old');
    db.run(`
      CREATE TABLE share_tokens (
        token             TEXT    PRIMARY KEY,
        resource_type     TEXT    NOT NULL CHECK (resource_type IN (${SHARE_RESOURCE_TYPES_SQL})),
        resource_id       TEXT    NOT NULL,
        created_by        TEXT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at        INTEGER NOT NULL,
        first_accessed_at INTEGER,
        expires_at        INTEGER
      )
    `);
    db.run(
      `INSERT INTO share_tokens (token, resource_type, resource_id, created_by, created_at, first_accessed_at, expires_at)
       SELECT token, resource_type, resource_id, created_by, created_at, first_accessed_at, expires_at FROM share_tokens_old`,
    );
    db.run('DROP TABLE share_tokens_old');
  }

  // Device pairing (QR link): short-lived single-use tokens minted by a logged-in
  // user and exchanged (unauthenticated claim) for a normal JWT bound to a
  // paired_devices row. Deleting the device row is the revocation mechanism —
  // the JWT dies at its next refresh.
  db.run(`
    CREATE TABLE IF NOT EXISTS pairing_tokens (
      token      TEXT    PRIMARY KEY,
      code       TEXT    NOT NULL,
      user_id    TEXT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      claimed_at INTEGER
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_pairing_tokens_code ON pairing_tokens (code)`);

  db.run(`
    CREATE TABLE IF NOT EXISTS paired_devices (
      id           TEXT    PRIMARY KEY,
      user_id      TEXT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name         TEXT    NOT NULL,
      platform     TEXT    NOT NULL,
      created_at   INTEGER NOT NULL,
      last_seen_at INTEGER
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_paired_devices_user ON paired_devices (user_id)`);

  // TV sign-in via phone approval (device-grant direction of pairing): the
  // UNAUTHENTICATED device mints a request (token + 6-char code) and polls;
  // a signed-in user approves the code from their own device; the claim then
  // exchanges the token for a device-bound JWT. Unlike pairing_tokens (minted
  // by an authenticated user), anonymous minting makes unbounded growth a
  // real risk — expired rows are pruned on every mint.
  db.run(`
    CREATE TABLE IF NOT EXISTS login_requests (
      token               TEXT    PRIMARY KEY,
      code                TEXT    NOT NULL,
      device_name         TEXT    NOT NULL,
      platform            TEXT    NOT NULL,
      created_at          INTEGER NOT NULL,
      expires_at          INTEGER NOT NULL,
      approved_by_user_id TEXT,
      approved_at         INTEGER,
      claimed_at          INTEGER
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_login_requests_code ON login_requests (code)`);

  // MCP agent tokens (issue #232): a scoped, revocable bearer an external
  // LLM/agent uses to curate the library via /api/mcp. Only the sha256 HASH of
  // the token is stored (a leak of this table never leaks a live token — a
  // stronger posture than pairing_tokens' raw storage, justified because these
  // are long-lived). The effective role is capped at `refiner` regardless of
  // the owner's role, so an admin who mints one does NOT get an admin agent.
  // Deleting/`revoked_at`-stamping the row is the revocation mechanism, enforced
  // on every request (the token is looked up by hash each call).
  db.run(`
    CREATE TABLE IF NOT EXISTS agent_tokens (
      id           TEXT    PRIMARY KEY,
      user_id      TEXT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name         TEXT    NOT NULL,
      scope        TEXT    NOT NULL DEFAULT 'refiner:curate',
      token_hash   TEXT    NOT NULL,
      created_at   INTEGER NOT NULL,
      last_used_at INTEGER,
      expires_at   INTEGER,
      revoked_at   INTEGER
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_agent_tokens_user ON agent_tokens (user_id)`);
  db.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_tokens_hash ON agent_tokens (token_hash)`);

  // OpenSubsonic API keys (docs/opensubsonic.md): the credential a Subsonic
  // client (Music Assistant, Symfonium…) presents on /rest/*. Only the sha256
  // hash is stored — Subsonic's md5 token auth needs a plaintext secret, which
  // is exactly what this table refuses to keep.
  db.run(`
    CREATE TABLE IF NOT EXISTS subsonic_api_keys (
      id           TEXT    PRIMARY KEY,
      user_id      TEXT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name         TEXT    NOT NULL,
      key_hash     TEXT    NOT NULL,
      created_at   INTEGER NOT NULL,
      last_used_at INTEGER,
      revoked_at   INTEGER
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_subsonic_api_keys_user ON subsonic_api_keys (user_id)`);
  db.run(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_subsonic_api_keys_hash ON subsonic_api_keys (key_hash)`,
  );
  // Invitations (docs/email-invitations.md): an admin-minted link that lets a
  // friend create their own account at a preset role, even while public signup
  // is closed. Only the sha256 hash of the token is stored — the link is shown
  // once at mint time, and rotating it replaces the hash. `use_count` advances
  // through a compare-and-swap UPDATE, so two concurrent accepts can't both
  // spend the last use.
  db.run(`
    CREATE TABLE IF NOT EXISTS invites (
      id           TEXT    PRIMARY KEY,
      token_hash   TEXT    NOT NULL,
      role         TEXT    NOT NULL,
      note         TEXT,
      created_by   TEXT    REFERENCES users(id) ON DELETE SET NULL,
      created_at   INTEGER NOT NULL,
      expires_at   INTEGER NOT NULL,
      max_uses     INTEGER NOT NULL DEFAULT 1,
      use_count    INTEGER NOT NULL DEFAULT 0,
      revoked_at   INTEGER,
      last_used_at INTEGER
    )
  `);
  db.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_invites_token_hash ON invites (token_hash)`);
  // An emailed invite (increment 4) records its recipient: accepting it sets the
  // new account's email, already verified — the link reached that inbox.
  addColumnIfMissing(db, 'invites', 'email', 'TEXT');
  // Who joined through which invite — the admin list's "used by". Survives the
  // invite being revoked; dies with either side.
  db.run(`
    CREATE TABLE IF NOT EXISTS invite_acceptances (
      invite_id   TEXT    NOT NULL REFERENCES invites(id) ON DELETE CASCADE,
      user_id     TEXT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      accepted_at INTEGER NOT NULL,
      PRIMARY KEY (invite_id, user_id)
    )
  `);

  // Password reset links (docs/email-invitations.md): single-use, hashed like
  // invites. `created_by` is the admin who issued it (NULL once self-service
  // recovery exists). At most one live link per user — issuing replaces it.
  db.run(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id         TEXT    PRIMARY KEY,
      token_hash TEXT    NOT NULL,
      user_id    TEXT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_by TEXT    REFERENCES users(id) ON DELETE SET NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at    INTEGER
    )
  `);
  db.run(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_password_resets_token_hash ON password_resets (token_hash)`,
  );
  db.run(`CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets (user_id)`);

  // Email verification links (docs/email-invitations.md, increment 5): hashed and
  // single-use like reset links, 24 h. The *pending* address lives here, not on
  // `users`: the account's email only changes once the link is opened, so a
  // typo never replaces a working address. One live row per user.
  db.run(`
    CREATE TABLE IF NOT EXISTS email_verifications (
      id         TEXT    PRIMARY KEY,
      user_id    TEXT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email      TEXT    NOT NULL,
      token_hash TEXT    NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at    INTEGER
    )
  `);
  db.run(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_email_verifications_token_hash ON email_verifications (token_hash)`,
  );
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications (user_id)`,
  );

  // Mail (docs/email-invitations.md, increment 3). The send log drives the
  // "N / cap today" meter and records who was mailed and how it went — never a
  // body or a token. `status`: sent | failed | refused (transport off, cap hit).
  db.run(`
    CREATE TABLE IF NOT EXISTS mail_send_log (
      id          TEXT    PRIMARY KEY,
      kind        TEXT    NOT NULL,
      recipient   TEXT    NOT NULL,
      status      TEXT    NOT NULL CHECK (status IN ('sent','failed','refused')),
      reason      TEXT,
      provider_id TEXT,
      created_at  INTEGER NOT NULL
    )
  `);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_mail_send_log_status_created ON mail_send_log (status, created_at)`,
  );
  // The `outbox` test transport's mailbox — the only table that holds a body,
  // and only ever written when NICOTIND_MAIL_TRANSPORT=outbox (tests, e2e).
  db.run(`
    CREATE TABLE IF NOT EXISTS mail_outbox (
      id         TEXT    PRIMARY KEY,
      recipient  TEXT    NOT NULL,
      subject    TEXT    NOT NULL,
      text       TEXT    NOT NULL,
      html       TEXT    NOT NULL,
      created_at INTEGER NOT NULL
    )
  `);

  // Per-user stars on albums and artists, set through Subsonic `star`. A song
  // star is a like (the Liked Songs playlist), so songs never land here.
  db.run(`
    CREATE TABLE IF NOT EXISTS user_starred_items (
      user_id    TEXT    NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_type  TEXT    NOT NULL CHECK (item_type IN ('album','artist')),
      item_id    TEXT    NOT NULL,
      starred_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, item_type, item_id)
    )
  `);

  // Canonical library tables — populated by the native LibraryScanner. The UI
  // reads exclusively from these; the scanner mints stable ids and groups
  // editions at scan time, so hide/classify/group all happen here.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_albums (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL,
      artist          TEXT NOT NULL,
      artist_id       TEXT NOT NULL,
      cover_art       TEXT,
      song_count      INTEGER NOT NULL DEFAULT 0,
      duration        INTEGER NOT NULL DEFAULT 0,
      year            INTEGER,
      genre           TEXT,
      created         TEXT,
      starred         TEXT,
      classification  TEXT NOT NULL DEFAULT 'unknown'
                          CHECK (classification IN ('album','ep','single','compilation','unknown')),
      hidden          INTEGER NOT NULL DEFAULT 0,
      manual_override INTEGER NOT NULL DEFAULT 0,
      synced_at       INTEGER NOT NULL
    )
  `);

  // Migration: widen `classification` to allow 'ep' (the release-type model).
  // SQLite can't ALTER a CHECK constraint, so when an old DB's table still has
  // the pre-'ep' constraint we rebuild it, preserving every column (incl. the
  // curation columns hidden/classification/manual_override/starred). Idempotent:
  // skipped once the constraint already permits 'ep'. Runs before the index
  // statements below so they re-create indexes on the rebuilt table.
  const albumsSql =
    db
      .query<{ sql: string }, []>(
        `SELECT sql FROM sqlite_master WHERE type='table' AND name='library_albums'`,
      )
      .get()?.sql ?? '';
  if (mayCarryLegacyShape(fromVersion) && albumsSql && !albumsSql.includes("'ep'")) {
    db.transaction(() => {
      db.run(`ALTER TABLE library_albums RENAME TO library_albums_old`);
      db.run(`
        CREATE TABLE library_albums (
          id              TEXT PRIMARY KEY,
          name            TEXT NOT NULL,
          artist          TEXT NOT NULL,
          artist_id       TEXT NOT NULL,
          cover_art       TEXT,
          song_count      INTEGER NOT NULL DEFAULT 0,
          duration        INTEGER NOT NULL DEFAULT 0,
          year            INTEGER,
          genre           TEXT,
          created         TEXT,
          starred         TEXT,
          classification  TEXT NOT NULL DEFAULT 'unknown'
                              CHECK (classification IN ('album','ep','single','compilation','unknown')),
          hidden          INTEGER NOT NULL DEFAULT 0,
          manual_override INTEGER NOT NULL DEFAULT 0,
          synced_at       INTEGER NOT NULL
        )
      `);
      db.run(`INSERT INTO library_albums SELECT * FROM library_albums_old`);
      db.run(`DROP TABLE library_albums_old`);
    })();
  }

  // Redundant/dead indexes (#1306), dropped so existing DBs stop paying for
  // them on every write: `hidden` is the leading column of idx_library_albums_grid
  // below. docs/library-scanner.md "Database performance".
  db.run(`DROP INDEX IF EXISTS idx_library_albums_hidden`);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_library_albums_classification ON library_albums(classification)`,
  );
  db.run(`CREATE INDEX IF NOT EXISTS idx_library_albums_artist_id ON library_albums(artist_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_library_albums_created ON library_albums(created DESC)`);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_library_albums_name ON library_albums(name COLLATE NOCASE)`,
  );
  // Composite index covering the default /albums grid: WHERE hidden = 0
  // AND classification IN (...) ORDER BY created DESC. Lets SQLite satisfy the
  // filter + sort from one index instead of picking a single-column index then
  // sorting the result set.
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_library_albums_grid ON library_albums(hidden, classification, created DESC)`,
  );
  // Album-level licence aggregate: the unanimous licence code across all the
  // album's tracks (else NULL = mixed/unknown), so "entirely Public Domain"
  // albums/compilations are filterable + badgeable. ALTER-only (like the song
  // enrichment columns), NOT added to either CREATE block above — that keeps a
  // single column order across fresh + migrated DBs and, crucially, keeps the
  // 'ep'-migration rebuild's `INSERT ... SELECT *` column counts matched.
  addColumnIfMissing(db, 'library_albums', 'licence', 'TEXT');
  db.run(`DROP INDEX IF EXISTS idx_library_albums_licence`); // rolled-back #683, unread
  // Cover revision (#1666): bumped by the service-layer cover writers whenever the
  // album's art bytes change (services/cover-rev.ts), and carried on the Album and
  // Song DTOs beside the id-stable `coverArt`. ALTER-only, like `licence` above.
  addColumnIfMissing(db, 'library_albums', 'cover_rev', 'INTEGER NOT NULL DEFAULT 0');

  db.run(`
    CREATE TABLE IF NOT EXISTS library_songs (
      id            TEXT PRIMARY KEY,
      album_id      TEXT NOT NULL,
      title         TEXT NOT NULL,
      artist        TEXT NOT NULL,
      artist_id     TEXT NOT NULL,
      track         INTEGER,
      disc          INTEGER,
      duration      INTEGER NOT NULL DEFAULT 0,
      year          INTEGER,
      genre         TEXT,
      cover_art     TEXT,
      path          TEXT NOT NULL,
      size          INTEGER,
      bit_rate      INTEGER,
      sample_rate   INTEGER,
      bit_depth     INTEGER,
      channels      INTEGER,
      suffix        TEXT,
      content_type  TEXT,
      created       TEXT,
      starred       TEXT,
      hidden        INTEGER NOT NULL DEFAULT 0,
      bpm           INTEGER,
      key           TEXT,
      synced_at     INTEGER NOT NULL
    )
  `);
  // Scan cache: raw, IO-derived tags keyed by relative path. Lets a full rescan
  // skip music-metadata parseFile() for files whose size + mtime are unchanged.
  // Stores the *raw* ScannedTrack (not resolved values) so the resolveTags /
  // override pipeline still runs identically — overrides survive rescans.
  db.run(`
    CREATE TABLE IF NOT EXISTS scan_cache (
      path       TEXT PRIMARY KEY,
      size       INTEGER NOT NULL,
      mtime_ms   REAL NOT NULL,
      track_json TEXT NOT NULL
    )
  `);
  // Grace-period stamp for the orphan pruner (issue #313). Additive, so an
  // existing cache keeps every entry and simply starts being swept.
  addColumnIfMissing(db, 'scan_cache', 'orphaned_at', 'INTEGER');
  // Add bpm to existing library_songs tables (safe if it already exists). Set by
  // tag reads at scan time and by on-demand track analysis.
  addColumnIfMissing(db, 'library_songs', 'bpm', 'INTEGER');
  // Musical key (e.g. "C major" / "A minor"), same additive pattern as bpm — read
  // from tags at scan time, filled by on-demand/windowed key analysis.
  addColumnIfMissing(db, 'library_songs', 'key', 'TEXT');
  // Perceptual audio features. energy/loudness come from ffmpeg ebur128 (works
  // without the analysis sidecar); danceability/valence/acousticness/instrumental/
  // mood come from the Essentia analysis sidecar. Same additive contract as
  // bpm/key: read from file tags at scan time, filled by windowed enrichment,
  // COALESCE-preserved on rescan.
  for (const col of [
    'energy REAL',
    'loudness REAL',
    'danceability REAL',
    'valence REAL',
    'acousticness REAL',
    'instrumental REAL',
    'mood TEXT',
    // Rights/licence code (LICENCE_VOCAB, e.g. 'public-domain'/'cc-by') + its
    // provenance. Same additive/COALESCE-preserved contract as bpm/key: read from
    // file tags (LICENSE/COPYRIGHT/WCOP) at scan time, filled by the `licence`
    // enrichment task (tag → MusicBrainz), or set by a curator. `licence_source`
    // ∈ {tag, musicbrainz, user}; a NULL `licence` means unknown, so the
    // enrichment task (WHERE licence IS NULL) keeps trying to resolve it.
    'licence TEXT',
    'licence_source TEXT',
    // Extrinsic popularity (issue #220): a 0–1 scalar derived from a global
    // listen count, + its provenance. Unlike genre/bpm/licence this is NOT read
    // from file tags — it is a network-only signal — so the scanner never writes
    // it and it survives rescans by simply being absent from the upsert. Filled
    // by the `popularity` enrichment task (`popularity_source` ∈ {listenbrainz});
    // a NULL means unknown, so the task (WHERE popularity IS NULL) keeps trying.
    'popularity REAL',
    'popularity_source TEXT',
  ]) {
    const [name, ...decl] = col.split(' ');
    addColumnIfMissing(db, 'library_songs', name, decl.join(' '));
  }
  db.run(`DROP INDEX IF EXISTS idx_library_songs_licence`); // rolled-back #683, unread
  db.run(`CREATE INDEX IF NOT EXISTS idx_library_songs_popularity ON library_songs(popularity)`);

  // The loudness the audio was MEASURED at, as distinct from whatever `loudness`
  // currently says. Write-once: filled the first time a song is analysed and
  // never rewritten (#1256).
  //
  // Today the two are always equal, because the only normalization we ship
  // writes Opus's `output_gain` header field and leaves the samples untouched.
  // A format without that field — mp3 and AAC have no in-header gain — can only
  // bake the gain into the audio, and then `loudness` describes post-gain
  // samples while `energy` (derived from the pre-gain measurement by
  // `computeEnergy`, −25 LUFS → 0, −7 → 1) is what radio scores on. Re-deriving
  // energy from normalized audio would flatten the library's own descriptor,
  // and nothing would report it.
  //
  // So the guarantee is structural rather than a rule anyone has to remember:
  // this column is absent from the scanner's upsert entirely (the `popularity`
  // precedent above), so no tag read or rescan can reach it, and both analysis
  // writers COALESCE rather than assign, so a second pass cannot overwrite a
  // first measurement.
  if (addColumnIfMissing(db, 'library_songs', 'loudness_measured', 'REAL')) {
    // Every existing row's `loudness` IS a pre-gain measurement — nothing in the
    // codebase bakes gain into audio — so seeding from it is exact, not an
    // approximation. Gated on the column having just been added, so a later boot
    // finds it present and never re-runs this over corrected values.
    db.run(`UPDATE library_songs SET loudness_measured = loudness WHERE loudness IS NOT NULL`);
  }

  // Container technical details — sample rate (Hz), bit depth (bits/sample,
  // lossless-only), channel count. Read from music-metadata's format at scan
  // time (no DSP), same additive pattern as bit_rate; purely file-derived so a
  // rescan always overwrites them (no COALESCE preservation).
  addColumnIfMissing(db, 'library_songs', 'sample_rate', 'INTEGER');
  addColumnIfMissing(db, 'library_songs', 'bit_depth', 'INTEGER');
  addColumnIfMissing(db, 'library_songs', 'channels', 'INTEGER');
  // Whether the FILE carries an attached picture. Cheap to record during the tag
  // read the scanner already does, and the only way to tell "this album has no
  // canonical artwork row" (what `missingAlbumArtSql` measures) from "this album
  // renders nothing" — which were the same number, ~3x apart, until issue #952.
  addColumnIfMissing(db, 'library_songs', 'has_embedded_art', 'INTEGER');
  // #1752: the on-disk art stamp a scan last saw per album (NULL = never
  // stamped, '' = no art); a change bumps cover_rev (services/album-art-stamp.ts).
  addColumnIfMissing(db, 'library_albums', 'art_stamp', 'TEXT');
  // "Landed" timestamp (epoch ms): when the song was FIRST scanned into the
  // library. Landing is instant — a scanned song is visible at once — so the
  // scanner stamps this on INSERT and leaves it alone on rescan. It is the
  // fillNewAlbumMetadata watermark and the recent-songs ordering key. The
  // `landing_backfill_v2` block below stamps any row a pre-instant-landing
  // build left NULL, so no listing ever needs to filter on it.
  addColumnIfMissing(db, 'library_songs', 'landed_at', 'INTEGER');
  // Composer / conductor (#1083): classical files filed the composer in
  // `artist` because there was nowhere else to put it. File-derived, like title.
  addColumnIfMissing(db, 'library_songs', 'composer', 'TEXT');
  addColumnIfMissing(db, 'library_songs', 'conductor', 'TEXT');
  // Work / movement (#1369): movements used to be crammed into the title.
  addColumnIfMissing(db, 'library_songs', 'work', 'TEXT');
  addColumnIfMissing(db, 'library_songs', 'movement', 'TEXT');
  addColumnIfMissing(db, 'library_songs', 'movement_number', 'INTEGER');
  // Album-level artist (e.g. "Various Artists" on compilations) vs track-level
  // artist. Existing rows backfill from the current artist column.
  // The backfill is gated on the column having just been added, matching the
  // old try-block semantics: on every later boot the ALTER threw and the
  // UPDATE was skipped with it, so it never re-scanned the whole table.
  if (addColumnIfMissing(db, 'library_songs', 'album_artist', `TEXT NOT NULL DEFAULT ''`)) {
    db.run(`UPDATE library_songs SET album_artist = artist WHERE album_artist = ''`);
  }
  if (addColumnIfMissing(db, 'library_songs', 'album_artist_id', `TEXT NOT NULL DEFAULT ''`)) {
    db.run(`UPDATE library_songs SET album_artist_id = artist_id WHERE album_artist_id = ''`);
  }
  db.run(`CREATE INDEX IF NOT EXISTS idx_library_songs_album_id ON library_songs(album_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_library_songs_artist_id ON library_songs(artist_id)`);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_library_songs_album_artist_id ON library_songs(album_artist_id)`,
  );
  db.run(`CREATE INDEX IF NOT EXISTS idx_library_songs_path ON library_songs(path)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_library_songs_genre ON library_songs(genre)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_library_songs_hidden ON library_songs(hidden)`);
  // `landed_at` is the recent-songs ORDER BY key and the new-album watermark;
  // index it so both stay cheap on a large library.
  db.run(`CREATE INDEX IF NOT EXISTS idx_library_songs_landed ON library_songs(landed_at)`);

  // Cached audio embeddings from the analysis sidecar. The embedding is the
  // expensive artifact — computed once per (song, model), reused for classifier
  // heads and future similarity search. Keyed (song_id, model) so a second
  // embedding model can coexist later. Survives rescans (path-derived song ids).
  //
  // `file_size` is the content check (issue #258): the song id is derived from
  // the *path*, so replacing a file in place — a re-download at better quality,
  // a repaired rip — keeps the id and silently serves an embedding describing
  // audio that is no longer there, which the Radio scorer then matches against.
  // Recording the size at analysis time makes that a cache miss, mirroring the
  // reset already used by `library_song_analysis_failures`. NULL = written
  // before this column existed; treated as "unknown, still usable" so an
  // upgrade doesn't discard every embedding in the library at once.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_embeddings (
      song_id    TEXT NOT NULL,
      model      TEXT NOT NULL,
      dim        INTEGER NOT NULL,
      vec        BLOB NOT NULL,
      file_size  INTEGER,
      orphaned_at INTEGER,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (song_id, model)
    )
  `);
  addColumnIfMissing(db, 'library_embeddings', 'file_size', 'INTEGER');
  // When this row was first seen with no `library_songs` owner (issue #259).
  // NULL = currently owned. Deleting a song leaves its embedding behind by
  // design (no FK cascade — see docs/cache-invalidation.md), so this is what
  // bounds the growth without giving up that design. See `orphan-prune.ts`.
  addColumnIfMissing(db, 'library_embeddings', 'orphaned_at', 'INTEGER');
  // The genre prediction that rode the same /analyze call as the embedding, as
  // JSON ({label, style, confidence}); NULL when the sidecar returned none. Lets
  // the genre-audio task reuse it instead of re-analyzing the file (#1312).
  addColumnIfMissing(db, 'library_embeddings', 'genre_json', 'TEXT');

  // Per-song audio descriptors (timbre / groove / spectral balance) from the
  // sidecar's /descriptors — the RAW named values as one JSON column, so the
  // scoring normalisation can be re-derived without re-analysing 15k files
  // (services/descriptor-store.ts, docs/audio-descriptors.md). `version`
  // mirrors the sidecar's DESCRIPTOR_VERSION: a definition change re-analyses
  // rather than mixing definitions in one axis. `file_size` is the #258
  // content check and `orphaned_at` the #259 prune marker, same as embeddings.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_song_descriptors (
      song_id     TEXT PRIMARY KEY,
      version     INTEGER NOT NULL,
      features    TEXT NOT NULL,
      file_size   INTEGER,
      orphaned_at INTEGER,
      updated_at  INTEGER NOT NULL
    )
  `);

  // One row per whole-library transcode pass (services/transcode-run-store.ts,
  // docs/download-pipeline.md). The pass is long, unattended and irreversible,
  // and `MaintenanceService` keeps its status in memory only — so a crash left
  // no trace at all that a conversion had been running, let alone how far it
  // got. A row is written at START, not only at the end: a terminal-only record
  // cannot answer "did it finish", because an interrupted run writes nothing.
  // `reconcileTranscodeRunsOnBoot` is what makes that sound, the same bargain
  // `import_jobs` strikes above. No CHECK constraints, same reason.
  db.run(`
    CREATE TABLE IF NOT EXISTS transcode_runs (
      id             TEXT PRIMARY KEY,
      state          TEXT NOT NULL DEFAULT 'running',
      apply          INTEGER NOT NULL DEFAULT 0,
      bit_rate       INTEGER NOT NULL DEFAULT 0,
      quarantine_run TEXT,
      candidates     INTEGER NOT NULL DEFAULT 0,
      converted      INTEGER NOT NULL DEFAULT 0,
      skipped        INTEGER NOT NULL DEFAULT 0,
      failed         INTEGER NOT NULL DEFAULT 0,
      bytes_reclaimed INTEGER NOT NULL DEFAULT 0,
      error          TEXT,
      started_by     TEXT,
      started_at     INTEGER NOT NULL,
      finished_at    INTEGER
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_transcode_runs_state ON transcode_runs (state)`);

  // Per-genre-NAME audio centroid over the members' embeddings, the learned
  // genre-to-genre affinity radio's genre axis can consume
  // (services/genre-centroids.ts, docs/genre-affinity.md). Genre-keyed, so no
  // orphan marker: the daily sweep rebuilds the whole table atomically.
  // `coherence` = |mean of unit vectors| — how much the tag's members agree,
  // which is the umbrella-tag signal.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_genre_centroids (
      genre_key   TEXT PRIMARY KEY,
      genre       TEXT NOT NULL,
      model       TEXT NOT NULL,
      dim         INTEGER NOT NULL,
      vec         BLOB NOT NULL,
      members     INTEGER NOT NULL,
      coherence   REAL NOT NULL,
      computed_at INTEGER NOT NULL
    )
  `);

  // The per-artist twin of the table above (docs/related-artists.md). Derived and
  // rebuilt whole every day, so no orphan marker: a merged artist simply drops out.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_artist_centroids (
      artist_id   TEXT PRIMARY KEY,
      model       TEXT NOT NULL,
      dim         INTEGER NOT NULL,
      vec         BLOB NOT NULL,
      members     INTEGER NOT NULL,
      coherence   REAL NOT NULL,
      computed_at INTEGER NOT NULL
    )
  `);

  // Per-(song, task) analysis failure ledger. A file that hard-fails a decode/
  // sidecar analysis (e.g. a corrupt "Invalid data" mp3) is recorded here; once
  // fail_count reaches the task's attempt cap the windowed processor excludes it
  // (see enrichment/analysis-failures.ts), so a permanently-broken file stops
  // being retried — and re-alerting — every run. file_size is the size at the
  // last failure: a re-download changes it, which clears the skip and lets the
  // repaired file be retried. A successful analysis also clears the row.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_song_analysis_failures (
      song_id      TEXT NOT NULL,
      task         TEXT NOT NULL,
      fail_count   INTEGER NOT NULL DEFAULT 0,
      last_error   TEXT,
      file_size    INTEGER,
      orphaned_at  INTEGER,
      last_attempt INTEGER NOT NULL,
      PRIMARY KEY (song_id, task)
    )
  `);
  addColumnIfMissing(db, 'library_song_analysis_failures', 'orphaned_at', 'INTEGER');
  // A confident negative ("we asked, no such data exists") rather than a failed
  // attempt — terminal on the first answer instead of after MAX_ANALYSIS_ATTEMPTS,
  // and deliberately independent of the file-size freshness check (issue #689).
  addColumnIfMissing(
    db,
    'library_song_analysis_failures',
    'terminal',
    'INTEGER NOT NULL DEFAULT 0',
  );

  // Enrichment file-tag writes waiting to be flushed once per song (#1311).
  // `fields` names the columns to mirror; values are re-read from the song row
  // at flush time, never stored here. See enrichment/pending-tag-writes.ts.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_pending_tag_writes (
      song_id     TEXT PRIMARY KEY,
      fields      TEXT NOT NULL,
      enqueued_at INTEGER NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS library_artists (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL,
      album_count     INTEGER NOT NULL DEFAULT 0,
      cover_art       TEXT,
      starred         TEXT,
      hidden          INTEGER NOT NULL DEFAULT 0,
      manual_override INTEGER NOT NULL DEFAULT 0,
      split_compound  INTEGER NOT NULL DEFAULT 0,
      synced_at       INTEGER NOT NULL
    )
  `);
  // Scanner-owned flag (distinct from the user-curated `hidden`): 1 when this
  // artist entity's name is a compound the splitter resolves into >1 primary
  // credit ("Charly García y Luis Alberto Spinetta"). The grid hides these —
  // only the member artists show as tiles — while the row stays functional for
  // direct navigation/search. Recomputed on every scan, so it self-corrects
  // when the split authority changes.
  addColumnIfMissing(db, 'library_artists', 'split_compound', 'INTEGER NOT NULL DEFAULT 0');
  // The other half of the same story (#864), also scanner-owned: the id of the base
  // artist row that already represents this compound's music — its name extends the
  // base's and the base owns an album with the same title key. NULL when nothing
  // represents it. Recomputed over the whole table on every scan.
  addColumnIfMissing(db, 'library_artists', 'fragment_of', 'TEXT');
  // Portrait revision (#1666): the artist twin of library_albums.cover_rev.
  addColumnIfMissing(db, 'library_artists', 'cover_rev', 'INTEGER NOT NULL DEFAULT 0');
  // The highest cover_rev ever issued per entity, kept apart from the album/artist
  // row so it outlives a delete: ids are name-derived, a re-landed entity comes
  // back at cover_rev 0, and its next bump must not re-issue a versioned URL the
  // browser still caches (#1666). Written only by bumpCoverRev.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_cover_rev_floor (
      kind TEXT NOT NULL,
      id   TEXT NOT NULL,
      rev  INTEGER NOT NULL,
      PRIMARY KEY (kind, id)
    )
  `);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_library_artists_name ON library_artists(name COLLATE NOCASE)`,
  );
  db.run(`CREATE INDEX IF NOT EXISTS idx_library_artists_hidden ON library_artists(hidden)`);

  db.run(`
    CREATE TABLE IF NOT EXISTS library_song_artists (
      song_id   TEXT NOT NULL,
      artist_id TEXT NOT NULL,
      role      TEXT NOT NULL DEFAULT 'primary',
      position  INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (song_id, artist_id, role)
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_song_artists_artist ON library_song_artists(artist_id)`);
  db.run(`DROP INDEX IF EXISTS idx_song_artists_song`); // the PK leads with song_id (#1306)

  db.run(`
    CREATE TABLE IF NOT EXISTS library_album_artists (
      album_id  TEXT NOT NULL,
      artist_id TEXT NOT NULL,
      role      TEXT NOT NULL DEFAULT 'primary',
      position  INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (album_id, artist_id, role)
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_album_artists_artist ON library_album_artists(artist_id)`);
  db.run(`DROP INDEX IF EXISTS idx_album_artists_album`); // the PK leads with album_id (#1306)

  db.run(`
    CREATE TABLE IF NOT EXISTS library_genres (
      name        TEXT PRIMARY KEY,
      song_count  INTEGER NOT NULL DEFAULT 0,
      album_count INTEGER NOT NULL DEFAULT 0,
      synced_at   INTEGER NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS library_sync_state (
      key        TEXT PRIMARY KEY,
      value      TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);

  // Canonical artwork (Lidarr/MusicBrainz cover/poster URLs), keyed on the same
  // deterministic ids the scanner mints (albumId / artistId). Kept in its own
  // table — NOT on library_albums/library_artists — so it (a) survives full
  // rescans and prunes untouched, and (b) can be written at hunt time before the
  // album has even been scanned onto disk. The cover route prefers this over the
  // file's embedded/folder art so the app matches the hunt tool, and serves real
  // artist posters (which on-disk audio files never carry).
  db.run(`
    CREATE TABLE IF NOT EXISTS library_artwork (
      id         TEXT PRIMARY KEY,
      kind       TEXT NOT NULL CHECK (kind IN ('album','artist')),
      cover_url  TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);
  // The provider that answered (lidarr, spotify, discogs), when the writer knew
  // it; null for older rows and writers that don't (#1860).
  addColumnIfMissing(db, 'library_artwork', 'source', 'TEXT');

  // When the artist-image task last came back empty for an artist, so it drops
  // out of the queue for PORTRAIT_RETRY_TTL_MS instead of being re-asked every
  // processing tick (issue #1581). Keyed on the artist id, like library_artwork.
  db.run(`
    CREATE TABLE IF NOT EXISTS artist_portrait_attempts (
      artist_id    TEXT PRIMARY KEY,
      attempted_at INTEGER NOT NULL
    )
  `);

  // Authoritative release type (album / ep / single / compilation) from
  // Lidarr/MusicBrainz, keyed on the scanner's deterministic albumId — same
  // side-table pattern as library_artwork: survives full rescans/prunes and can
  // be written at ingest time before the album exists on disk. The curator
  // prefers this over its track-count heuristic when classifying.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_release_meta (
      album_id        TEXT PRIMARY KEY,
      album_type      TEXT NOT NULL CHECK (album_type IN ('album','ep','single','compilation')),
      canonical_title TEXT,
      source          TEXT,
      updated_at      INTEGER NOT NULL
    )
  `);

  // User-confirmed metadata corrections (e.g. a mis-tagged artist "<Desconocido>"
  // → "La Portuaria"). Keyed on the scanner's **raw** albumId — the id derived
  // from the unchanged on-disk tags — because the scanner always re-derives that
  // id at scan time and consults this table inside resolveTags to substitute the
  // corrected artist/album/year. `corrected_album_id` (= albumIdFor(correctedArtist,
  // correctedAlbum)) lets the apply handler reverse-look-up the raw row when the
  // user re-corrects an already-corrected album. Same side-table philosophy as
  // library_artwork/library_release_meta: no files moved, songId stays stable,
  // survives full rescans.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_metadata_overrides (
      raw_album_id       TEXT PRIMARY KEY,
      artist             TEXT,
      album              TEXT,
      year               INTEGER,
      corrected_album_id TEXT,
      source             TEXT,
      updated_at         INTEGER NOT NULL
    )
  `);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_metadata_overrides_corrected ON library_metadata_overrides(corrected_album_id)`,
  );

  // The song-scoped twin of the table above (#1866): which album a single song
  // belongs to, so one row holding two releases can be split. Keyed on the
  // path-derived song id, so it survives rescans and is carried on a re-land.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_song_album_overrides (
      song_id    TEXT PRIMARY KEY,
      artist     TEXT,
      album      TEXT NOT NULL,
      year       INTEGER,
      source     TEXT,
      updated_at INTEGER NOT NULL
    )
  `);

  // The download inbox (#411, "hold for review") is gone with instant landing:
  // drop its decision table wherever an older build created it.
  db.run(`DROP TABLE IF EXISTS download_reviews`);

  // Curation review queue (#682): a durable "this needs a human decision" note a
  // curator or an MCP agent can leave on a library row it deliberately did NOT
  // act on. Post-landing, about identity and metadata ambiguity; these rows are
  // the record itself.
  db.run(`
    CREATE TABLE IF NOT EXISTS curation_flags (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      target_kind TEXT NOT NULL CHECK (target_kind IN ('artist','album','song')),
      target_id   TEXT NOT NULL,
      reason      TEXT NOT NULL,
      created_by  TEXT NOT NULL,
      created_at  INTEGER NOT NULL,
      resolved_at INTEGER,
      resolved_by TEXT
    )
  `);
  // One OPEN flag per target: an agent re-running its sweep must not pile up a
  // new row for the same unresolved ambiguity on every pass. Resolved rows are
  // excluded from the constraint, so the same target can be flagged again later.
  db.run(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_curation_flags_open
       ON curation_flags(target_kind, target_id) WHERE resolved_at IS NULL`,
  );
  // Who raised it (issue #987). Listener reports share the curator's queue —
  // one worklist, not two — but a curator must be able to see at a glance
  // whether a row is an operator's own finding or a report from someone
  // listening, because the two carry different confidence. Defaulting to
  // 'curator' keeps every pre-existing row correct.
  addColumnIfMissing(db, 'curation_flags', 'source', "TEXT NOT NULL DEFAULT 'curator'");
  // How many distinct listeners have reported this target. The open-flag index
  // means repeat reports fold into one row, so without a tally the difference
  // between one person's gripe and twelve people's is invisible.
  addColumnIfMissing(db, 'curation_flags', 'report_count', 'INTEGER NOT NULL DEFAULT 1');
  // A machine-readable case (CurationCaseKind) and its CaseOption[] blob, so a
  // triage UI can render decision buttons instead of only prose. Both nullable
  // with no default: an existing prose-only flag keeps rendering as a
  // read-and-resolve card.
  addColumnIfMissing(db, 'curation_flags', 'case_kind', 'TEXT');
  addColumnIfMissing(db, 'curation_flags', 'options_json', 'TEXT');
  // The one sentence a human answers; `reason` stays the raiser's long-form
  // context. Null on a prose flag, which the triage round never serves.
  addColumnIfMissing(db, 'curation_flags', 'question', 'TEXT');
  // "Skip for now" is a server-side deferral: a client-side skip put the same
  // card first in every round, and a curator who sees the same card three
  // days running stops opening the surface.
  addColumnIfMissing(db, 'curation_flags', 'snoozed_until', 'INTEGER');
  // Which option a person picked when the card was applied (#1516 P6). NULL for
  // a flag resolved without a pick, and for every flag resolved before this.
  addColumnIfMissing(db, 'curation_flags', 'resolved_option', 'TEXT');

  // One row per (target, reporter) — issue #987. This *is* the rate limit, and a
  // structural one beats a time window: the abuse worth stopping is one person
  // inflating a tally, not someone reporting two different tracks quickly. It
  // also makes `report_count` mean what it says (distinct people, not clicks)
  // and keeps each reporter's own reason, which a single merged string loses.
  db.run(`
    CREATE TABLE IF NOT EXISTS curation_flag_reports (
      target_kind TEXT NOT NULL CHECK (target_kind IN ('artist','album','song')),
      target_id   TEXT NOT NULL,
      user_id     TEXT NOT NULL,
      reason      TEXT NOT NULL,
      note        TEXT,
      at          INTEGER NOT NULL,
      PRIMARY KEY (target_kind, target_id, user_id)
    )
  `);

  // On-demand lyrics, keyed on the scanner's path-derived songId. Lyrics are
  // fetched from a lyrics-capable plugin (LRCLIB, …), persisted here, and may be
  // edited by the user (customized=1 protects them from being overwritten by a
  // re-fetch). Plain text is also written back to the file tag, so it survives a
  // move/transcode (which changes songId and orphans this row) — synced LRC is
  // DB-only (no clean embedded standard). Same side-table pattern as
  // library_artwork / library_metadata_overrides.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_lyrics (
      song_id     TEXT PRIMARY KEY,
      plain_text  TEXT,
      synced_text TEXT,
      source      TEXT,
      customized  INTEGER NOT NULL DEFAULT 0,
      updated_at  INTEGER NOT NULL
    )
  `);
  // How long the recording the source matched was, and its id there. Without
  // these a stored row cannot be told apart from a good match, so a library had
  // no way to count — let alone find — lyrics belonging to a different take
  // (issue #1212). NULL means "never verified", which is not the same as "fine":
  // rows written before this column existed keep it, and the health report
  // counts them as unknown rather than clean.
  addColumnIfMissing(db, 'library_lyrics', 'matched_duration', 'INTEGER');
  addColumnIfMissing(db, 'library_lyrics', 'source_id', 'TEXT');
  // The human sync correction, applied at render time so the fetched text stays
  // pristine and the fix stays reversible. A source can be right about the words
  // and wrong about the timing — a different master of the same performance —
  // and no amount of re-fetching mends that, because the source has nothing
  // better to offer. Defaults to 0, which is also what every pre-existing row
  // gets: "not corrected", never "corrected to zero by someone".
  addColumnIfMissing(db, 'library_lyrics', 'offset_ms', 'INTEGER NOT NULL DEFAULT 0');
  // Provenance (#1676): why the words were chosen (a `LyricsChoice` as JSON —
  // timed or not, the duration delta, how the source matched; kept across a
  // user edit), and who made each human correction and when. All nullable with
  // no default, so the ALTER rewrites no rows; every pre-existing row reads as
  // "not recorded", never as a choice someone made.
  addColumnIfMissing(db, 'library_lyrics', 'choice_json', 'TEXT');
  addColumnIfMissing(db, 'library_lyrics', 'customized_by', 'TEXT');
  addColumnIfMissing(db, 'library_lyrics', 'customized_at', 'INTEGER');
  addColumnIfMissing(db, 'library_lyrics', 'offset_by', 'TEXT');
  addColumnIfMissing(db, 'library_lyrics', 'offset_at', 'INTEGER');
  // One previous version (#1960): the whole row as JSON, taken just before a
  // "Try another source", a forced fetch or a timing save replaced it, and
  // cleared by the undo or by any later whole-row write. And what a human edit
  // changed: `text`, `timing` or `text+timing`. Nullable, so no row is rewritten.
  addColumnIfMissing(db, 'library_lyrics', 'previous_json', 'TEXT');
  addColumnIfMissing(db, 'library_lyrics', 'customized_kind', 'TEXT');

  // Native per-user playlists (re-added after the Navidrome removal). Playlists
  // reference songs by the scanner's stable songId; reads JOIN library_songs and
  // drop rows whose song no longer exists (file moved → id changed), so a
  // playlist degrades gracefully rather than showing dead entries.
  //
  // Migration: an older schema exists on some DBs (pre-native-playlists era,
  // before Navidrome was removed) with different columns (no description,
  // updated_at instead of modified_at, TEXT timestamps). Those tables are empty
  // — the feature was disabled — so it's safe to drop and recreate them.
  const playlistsOldSql =
    db
      .query<{ sql: string }, []>(
        `SELECT sql FROM sqlite_master WHERE type='table' AND name='playlists'`,
      )
      .get()?.sql ?? '';
  if (
    mayCarryLegacyShape(fromVersion) &&
    playlistsOldSql &&
    !playlistsOldSql.includes('description')
  ) {
    db.transaction(() => {
      db.run(`DROP TABLE IF EXISTS playlist_songs`);
      db.run(`DROP TABLE IF EXISTS playlists`);
    })();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS playlists (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name        TEXT NOT NULL,
      description TEXT,
      created_at  INTEGER NOT NULL,
      modified_at INTEGER NOT NULL
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_playlists_user_id ON playlists(user_id)`);

  // Curated (system-seeded) playlists vs user playlists. `kind='curated'` rows
  // are globally visible (any user sees them) and read-only through the API —
  // they're managed by scripts/seed-curated-playlists.ts, not user mutations.
  // `cover_art` holds a designed gradient cover URL (e.g. /playlist-covers/<slug>.svg).
  addColumnIfMissing(db, 'playlists', 'cover_art', 'TEXT');
  addColumnIfMissing(db, 'playlists', 'kind', "TEXT NOT NULL DEFAULT 'user'");

  db.run(`
    CREATE TABLE IF NOT EXISTS playlist_songs (
      playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
      song_id     TEXT NOT NULL,
      position    INTEGER NOT NULL,
      added_at    INTEGER NOT NULL,
      PRIMARY KEY (playlist_id, song_id)
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_playlist_songs_pl ON playlist_songs(playlist_id)`);

  // Drop the dead `library_album_tombstones` table (Navidrome-era album-deletion
  // tombstones). The native scanner reads disk directly + synchronously, so the
  // delete path stopped writing it long ago and **nothing reads it** — verified
  // by grep across the codebase. Cleaning up the schema debt per §D2. Idempotent:
  // a no-op on fresh installs that never created it.
  if (mayCarryLegacyShape(fromVersion)) db.run(`DROP TABLE IF EXISTS library_album_tombstones`);

  db.run(`
    CREATE TABLE IF NOT EXISTS artist_discography_links (
      artist_id  TEXT NOT NULL,
      lidarr_id  INTEGER,
      mbid       TEXT,
      checked_at INTEGER NOT NULL,
      PRIMARY KEY (artist_id)
    )
  `);

  // Cached artist-split authority. For a compound artist string like
  // "Bob Marley & The Wailers" (one act) vs "Bob Marley, Peter Tosh" (two artists),
  // this records the resolved decision so the *synchronous* scanner can split with
  // zero network calls. Keyed on artistIdFor(rawCompoundName) and kept off the
  // scanner-managed tables (like library_artwork / library_release_meta) so it
  // survives full rescans/prunes and can be written at hunt/ingest time before scan.
  // Populated by the `artist-identity` windowed enrichment task (Lidarr/MB) and, as a
  // fallback, inferred purely from atomic library names when no authority row exists.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_artist_identity (
      artist_key  TEXT NOT NULL,
      raw_name    TEXT NOT NULL,
      decision    TEXT NOT NULL,   -- 'single' | 'split'
      members     TEXT,            -- JSON string[] of resolved member names (decision='split')
      source      TEXT NOT NULL,   -- 'lidarr' | 'mb' | 'library'
      checked_at  INTEGER NOT NULL,
      PRIMARY KEY (artist_key)
    )
  `);

  // Artist-name alias map: a spelling variant ("Snoop Dog") → the canonical display
  // spelling ("Snoop Dogg") the scanner should mint IDs from. Applied in buildLibrary
  // *before* artistIdFor/albumIdFor run, so variants collapse into one entity on the
  // next rescan — deriveMbidAliases writes rows only on MBID equality (two library
  // artists resolving to the same MusicBrainz artist), never string distance;
  // source='user' rows come from the admin merge flow and are never overwritten.
  // Side table (like library_artist_identity): survives rescans/prunes.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_artist_aliases (
      alias_norm     TEXT NOT NULL,  -- normalizeArtistForGrouping(variant spelling)
      canonical_name TEXT NOT NULL,  -- display spelling to mint IDs from
      mbid           TEXT,
      source         TEXT NOT NULL,  -- 'mbid' | 'user'
      created_at     INTEGER NOT NULL,
      PRIMARY KEY (alias_norm)
    )
  `);

  // Full multi-genre set per song (position 0 = the primary, which is also
  // mirrored into library_songs.genre for zero-breakage single-value reads).
  // Scanner-managed like library_song_artists: rebuilt from tags on rescan.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_song_genres (
      song_id  TEXT NOT NULL,
      genre    TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (song_id, genre)
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_song_genres_genre ON library_song_genres(genre)`);
  db.run(`DROP INDEX IF EXISTS idx_song_genres_song`); // the PK leads with song_id (#1306)

  // Genre alias map (human-gated, like library_artist_aliases): a raw tag
  // value → its canonical form. Canonical may be a ';'-joined LIST (one alias
  // expands to many genres — fixes no-separator concatenations like
  // "RockPunk") or '' (junk value dropped, e.g. "Other"). Applied by
  // splitGenres in buildLibrary before aggregation, so rescans of unchanged
  // messy files still produce clean genres without rewriting the files.
  // Side table: survives rescans/prunes. Populated by reclassify-genres.ts.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_genre_aliases (
      alias      TEXT NOT NULL COLLATE NOCASE,
      canonical  TEXT NOT NULL,
      source     TEXT NOT NULL,   -- 'rule' | 'user'
      created_at INTEGER NOT NULL,
      PRIMARY KEY (alias)
    )
  `);

  // Genre overrides (issue #187 A3): the one genre write that can REPLACE a
  // song's primary rather than append to it. Keyed at the granularity the
  // SOURCE provides — MusicBrainz gives genres per release-group (album),
  // Lidarr per artist, a future Essentia head per track — so one row fixes
  // every song it covers and is inherited by tracks downloaded later.
  // `key` is normalizeArtistForGrouping(name) / albumGroupKey(artist, album) /
  // the song id, matching what buildLibrary computes. `genres` is a ';'-joined
  // ordered list, primary first; '' suppresses every genre (junk drop).
  // status='pending' is the review queue — a column rather than reclassify-
  // genres.ts's review FILE because a file has no memory of rejection, so
  // re-running --propose over 2,474 artists would re-propose everything the
  // curator already declined. Side table: survives rescans/prunes.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_genre_overrides (
      scope       TEXT NOT NULL,   -- 'artist' | 'album' | 'song'
      key         TEXT NOT NULL,
      genres      TEXT NOT NULL,
      source      TEXT NOT NULL,   -- 'musicbrainz' | 'lidarr' | 'user' | 'essentia'
      mbid        TEXT,
      confidence  REAL,
      status      TEXT NOT NULL,   -- 'applied' | 'pending' | 'rejected'
      note        TEXT,
      mode        TEXT,           -- 'replace' | 'append'; NULL = legacy source rule
      created_at  INTEGER NOT NULL,
      updated_at  INTEGER NOT NULL,
      PRIMARY KEY (scope, key)
    )
  `);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_genre_overrides_status ON library_genre_overrides(status)`,
  );
  // Issue #260. Deliberately nullable with no default: an existing row must keep
  // the semantics it was applied under (source='user' replaced), so backfilling
  // a value here would silently re-interpret every curator decision ever made.
  addColumnIfMissing(db, 'library_genre_overrides', 'mode', 'TEXT');

  // Persisted MusicBrainz ids, so genre (and any future MB) lookups can query
  // BY ID instead of fuzzy-by-name — the hazard docs/library-scanner.md warns
  // about, which reproduced immediately during #187 measurement ("Emilia" the
  // Argentine artist exact-name-matched a Swedish Emilia). A side table rather
  // than library_albums.mbid / library_artists.mbid columns because those rows
  // are pruned by synced_at, which would drop a resolved id whenever an album
  // temporarily disappeared.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_mbids (
      scope      TEXT NOT NULL,   -- 'artist' | 'album'
      key        TEXT NOT NULL,
      mbid       TEXT NOT NULL,
      source     TEXT NOT NULL,   -- 'tag' | 'lidarr' | 'mb-search' | 'user'
      confidence REAL NOT NULL,
      checked_at INTEGER NOT NULL,
      PRIMARY KEY (scope, key)
    )
  `);

  // Cultural artist relations (#1486): who listeners of an artist also listen
  // to, fetched once per artist MBID and stored locally, never on a page
  // request. Keyed by MBID on both sides because a relation may point at an
  // artist the library does not hold; it resolves to a library artist at read
  // time, when one exists. `score` is the source's raw score divided by that
  // artist's top score, so it compares across artists (raw scores span about
  // two orders of magnitude); `raw_score` keeps what the source said.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_artist_relations (
      source_mbid TEXT NOT NULL,
      target_mbid TEXT NOT NULL,
      target_name TEXT NOT NULL,
      kind        TEXT NOT NULL,   -- 'similar'
      score       REAL NOT NULL,
      raw_score   REAL,
      source      TEXT NOT NULL,   -- 'listenbrainz'
      fetched_at  INTEGER NOT NULL,
      PRIMARY KEY (source_mbid, target_mbid, kind, source)
    )
  `);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_artist_relations_target ON library_artist_relations (target_mbid)`,
  );
  // One row per artist MBID asked, including an empty answer, so the long tail
  // a source knows nothing about is not asked again every window.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_artist_relation_fetches (
      mbid       TEXT NOT NULL,
      source     TEXT NOT NULL,
      fetched_at INTEGER NOT NULL,
      results    INTEGER NOT NULL,
      PRIMARY KEY (mbid, source)
    )
  `);

  // Discover (#2117, docs/discover.md): what is known about artists the library
  // does NOT hold. One ledger row per (artist, release type) asked, including an
  // empty answer, and the studio releases that came back. Keyed by MBID: these
  // artists have no library id. Shared by every user; nothing here is personal.
  db.run(`
    CREATE TABLE IF NOT EXISTS discover_artist_fetches (
      artist_mbid  TEXT NOT NULL,
      release_type TEXT NOT NULL,   -- 'album' | 'ep' | 'single'
      fetched_at   INTEGER NOT NULL,
      results      INTEGER NOT NULL,
      PRIMARY KEY (artist_mbid, release_type)
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS discover_artist_albums (
      artist_mbid        TEXT NOT NULL,
      release_group_mbid TEXT NOT NULL,
      release_type       TEXT NOT NULL,
      title              TEXT NOT NULL,
      year               INTEGER,
      listen_count       INTEGER,         -- NULL = the source has no count
      tags               TEXT NOT NULL,   -- JSON [{ name, count }]
      PRIMARY KEY (artist_mbid, release_group_mbid)
    )
  `);
  // A person's "Not interested". Cascades with the account.
  db.run(`
    CREATE TABLE IF NOT EXISTS discover_dismissals (
      user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      artist_mbid  TEXT NOT NULL,
      artist_name  TEXT NOT NULL,
      dismissed_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, artist_mbid)
    )
  `);

  // Non-MusicBrainz external ids, generalized (issue #194). library_mbids stays
  // MB-specific (heavily referenced); this holds provider-scoped ids so a
  // release match "locks in" once made — the whole benefit over A1, which re-runs
  // its fuzzy gate every window. One table for all providers rather than a
  // migration per provider (the mistake library_artist_discogs_id would have been).
  db.run(`
    CREATE TABLE IF NOT EXISTS library_external_ids (
      provider    TEXT NOT NULL,   -- 'discogs'
      scope       TEXT NOT NULL,   -- 'release' | 'artist'
      key         TEXT NOT NULL,
      external_id TEXT NOT NULL,   -- provider id, stored verbatim (never re-derived)
      source      TEXT NOT NULL,   -- 'mbid' | 'name-search'
      fetched_at  INTEGER NOT NULL,
      PRIMARY KEY (provider, scope, key)
    )
  `);

  // Discogs (or a future provider) bio + external links for an artist (issue
  // #195). Keyed on the scanner-minted artist id — like library_artist_identity
  // / library_artist_aliases — so it survives rescans. `manual_override` mirrors
  // library_artists.manual_override: once a curator hand-edits, the background
  // task and the refresh route both leave the row alone. A row with bio=NULL and
  // urls='[]' is a written TOMBSTONE (no MBID, no Discogs relation, or a fetch
  // that came back empty) — its mere presence is what keeps a permanent miss out
  // of the background task's pending set, the same "presence = done" model
  // artist-image uses via library_artwork.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_artist_meta (
      artist_id       TEXT PRIMARY KEY,
      bio             TEXT,
      urls            TEXT NOT NULL DEFAULT '[]',
      fetched_at      INTEGER NOT NULL,
      source          TEXT NOT NULL,   -- 'discogs' | 'user'
      manual_override INTEGER NOT NULL DEFAULT 0
    )
  `);

  // Artist origin (nationality) side table — survives rescans like
  // library_artist_meta. country NULL = tombstone (MB confirmed no country /
  // curator said stateless); no row = never attempted (task retries).
  // source='user' rows are permanent — the enrichment task never overwrites.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_artist_origins (
      artist_id  TEXT PRIMARY KEY,
      country    TEXT,
      source     TEXT NOT NULL,   -- 'musicbrainz' | 'user'
      checked_at INTEGER NOT NULL
    )
  `);

  // Album-/artist-keyed side tables joined the orphan sweep in issue #965; each
  // needs the same mark-then-sweep marker the song-keyed tables carry, so a row
  // gets the 30-day grace instead of vanishing the moment its parent moves.
  // Album and artist ids are NAME-derived, so an orphan here is not disk waste:
  // if that exact name is ever minted again the new row inherits the old cover
  // (or the old, authoritative `album_type`) with no error and no log line.
  addColumnIfMissing(db, 'library_artwork', 'orphaned_at', 'INTEGER');
  addColumnIfMissing(db, 'library_release_meta', 'orphaned_at', 'INTEGER');
  addColumnIfMissing(db, 'library_artist_origins', 'orphaned_at', 'INTEGER');
  addColumnIfMissing(db, 'library_artist_meta', 'orphaned_at', 'INTEGER');

  // Which MBID this bio was derived FROM (#1114). Without it a bio outlives the
  // identity that produced it: "Rocky" rendered `France` / `Pop 100%` from a
  // curator's correction with an Israeli psytrance producer's biography directly
  // underneath, because nothing connected the two. NULL on a pre-#1114 row =
  // provenance unknown, which is not the same as "derived from no mbid" — the
  // tombstone case writes bio NULL anyway, so a NULL here never authorises a
  // stale bio to stay.
  addColumnIfMissing(db, 'library_artist_meta', 'mbid', 'TEXT');

  // Audit trail written by normalize-library.ts and future automation.
  // navidrome_id is null until NavidromeSyncer backfills it via path join.
  db.run(`
    CREATE TABLE IF NOT EXISTS library_song_provenance (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      song_path    TEXT NOT NULL,
      navidrome_id TEXT,
      action       TEXT NOT NULL,
      detail       TEXT NOT NULL,
      applied_at   INTEGER NOT NULL
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_provenance_path ON library_song_provenance(song_path)`);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_provenance_navidrome_id ON library_song_provenance(navidrome_id)`,
  );

  // Plugin enablement + consent state. One row per known plugin; absent row ⇒
  // never enabled (default-off compliance posture). config_json is the admin-set
  // config validated against the plugin's manifest schema. consent_* records the
  // admin's acknowledgement of an acquisition plugin's legal disclaimer.
  db.run(`
    CREATE TABLE IF NOT EXISTS plugins (
      id           TEXT PRIMARY KEY,
      enabled      INTEGER NOT NULL DEFAULT 0,
      config_json  TEXT,
      consent_at   INTEGER,
      consent_user TEXT
    )
  `);

  // Remote acquisition addons registered by URL (acquisition addon protocol —
  // docs/acquisition-addon-protocol.md). token is the outbound bearer we must
  // replay on every call, so it is stored plaintext (same class as the Soulseek
  // creds); manifest_json is the manifest snapshot taken at registration so the
  // card renders at boot even while the addon is down.
  db.run(`
    CREATE TABLE IF NOT EXISTS addon_registrations (
      id            TEXT PRIMARY KEY,
      url           TEXT NOT NULL,
      token         TEXT NOT NULL,
      manifest_json TEXT NOT NULL,
      added_at      INTEGER NOT NULL,
      added_by      TEXT NOT NULL
    )
  `);
  // issue #517 PR2 — one-click install: a catalog install mints a token + writes
  // a `pending` row before its container is up. `status` distinguishes those from
  // `active` registrations (existing rows default active); `catalog_id` links the
  // row back to its catalog entry so the promoter can re-render the snippet.
  addColumnIfMissing(db, 'addon_registrations', 'status', "TEXT NOT NULL DEFAULT 'active'");
  addColumnIfMissing(db, 'addon_registrations', 'catalog_id', 'TEXT');

  // Plugin-scoped persistent key/value store (the PluginHostContext.storage
  // surface). Namespaced by plugin id so plugins can't read each other's data.
  db.run(`
    CREATE TABLE IF NOT EXISTS plugin_kv (
      plugin_id TEXT NOT NULL,
      key       TEXT NOT NULL,
      value     TEXT NOT NULL,
      PRIMARY KEY (plugin_id, key)
    )
  `);

  // Every version this server has ever booted (Immich's version-history
  // pattern) — invaluable for support ("did this DB ever run 0.1.180?").
  // Written once per version by recordBootVersion (services/update-check.ts).
  db.run(`
    CREATE TABLE IF NOT EXISTS version_history (
      version       TEXT PRIMARY KEY,
      first_seen_at INTEGER NOT NULL
    )
  `);

  // Event-loop blocks reported by startLoopBlockMonitor (#1058). Container logs
  // die with every recreate; this is the history a re-measure reads
  // (services/loop-block-store.ts, docs/host-monitoring.md). in_flight is a
  // JSON array of the monitor's request labels.
  db.run(`
    CREATE TABLE IF NOT EXISTS loop_blocks (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      at         INTEGER NOT NULL,
      blocked_ms INTEGER NOT NULL,
      in_flight  TEXT NOT NULL DEFAULT '[]'
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_loop_blocks_at ON loop_blocks (at)`);

  // Admin audit log: who did which destructive/curation action to what, when.
  // Written by recordAudit (services/audit-log.ts) from curator/admin routes.
  db.run(`
    CREATE TABLE IF NOT EXISTS audit_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      at          INTEGER NOT NULL,
      user_id     TEXT NOT NULL,
      username    TEXT,
      action      TEXT NOT NULL,
      target_kind TEXT,
      target_id   TEXT,
      detail      TEXT
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_audit_log_at ON audit_log (at DESC)`);

  // Unattended agent runs (#1516 P2): what a `refiner:auto` token wrote, with
  // the value before and after each write, so a run can be reverted. A run is
  // opened by the token's first write and ends when it goes idle; at most one
  // is open at a time (services/agent-runs.ts).
  db.run(`
    CREATE TABLE IF NOT EXISTS agent_runs (
      id          TEXT PRIMARY KEY,
      token_id    TEXT NOT NULL,
      user_id     TEXT NOT NULL,
      started_at  INTEGER NOT NULL,
      last_at     INTEGER NOT NULL,
      ended_at    INTEGER,
      reverted_at INTEGER,
      reverted_by TEXT
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_agent_runs_started ON agent_runs (started_at DESC)`);
  db.run(`
    CREATE TABLE IF NOT EXISTS agent_run_writes (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id      TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
      at          INTEGER NOT NULL,
      tool        TEXT NOT NULL,
      target_kind TEXT NOT NULL,
      target_id   TEXT NOT NULL,
      before_json TEXT,
      after_json  TEXT,
      reverted_at INTEGER,
      revert_note TEXT
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_agent_run_writes_run ON agent_run_writes (run_id, id)`);

  // Generation feedback (removed). It captured album-hunt recognitions as
  // (input, output, verdict) snapshots to distil into replay fixtures, but the
  // acquisition-addon migration severed the capture seam and nothing has written
  // a row since; no fixture was ever produced. Dropped rather than orphaned
  // because output_json holds a full per-hunt snapshot, so the dead rows would
  // sit in every daily VACUUM INTO backup forever with nothing left to prune
  // them. The user_settings.feedback_capture column that gated capture is left
  // in place — nothing in this schema drops a column.
  db.run(`DROP INDEX IF EXISTS idx_generation_feedback_type_at`);
  db.run(`DROP TABLE IF EXISTS generation_feedback`);

  // Radio evaluation polls (docs/radio-eval-polls.md): an admin freezes N radio
  // scenarios behind a public token URL and anonymous raters grade each next-up
  // suggestion. Own tables because a poll is anonymous and multi-rater.
  // snapshot_json is mandatory: the radio pool is ORDER BY RANDOM(), so votes
  // are only comparable against a frozen queue. Written by
  // services/radio-poll-store.ts.
  db.run(`
    CREATE TABLE IF NOT EXISTS radio_polls (
      id             TEXT PRIMARY KEY,
      token          TEXT NOT NULL UNIQUE,
      name           TEXT NOT NULL,
      created_by     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at     INTEGER NOT NULL,
      expires_at     INTEGER,
      closed_at      INTEGER,
      settings_json  TEXT NOT NULL,
      engine_version TEXT
    )
  `);
  // Which similarity formula generated the poll's scenarios (issue #583) -
  // votes graded under different formulas must never be silently pooled.
  // NULL = created before versioning (formula 1).
  addColumnIfMissing(db, 'radio_polls', 'formula_version', 'TEXT');
  db.run(`
    CREATE TABLE IF NOT EXISTS radio_poll_scenarios (
      id            TEXT PRIMARY KEY,
      poll_id       TEXT NOT NULL REFERENCES radio_polls(id) ON DELETE CASCADE,
      position      INTEGER NOT NULL,
      kind          TEXT NOT NULL CHECK (kind IN ('seed','filter')),
      seed_song_id  TEXT,
      snapshot_json TEXT NOT NULL,
      UNIQUE (poll_id, position)
    )
  `);
  // rater_key is an anonymous per-device UUID, deliberately NOT a users FK —
  // votes carry no identity by design (see docs/radio-eval-polls.md "Anonymity").
  // The UNIQUE key makes a re-vote an upsert (change of mind, never a double count).
  db.run(`
    CREATE TABLE IF NOT EXISTS radio_poll_votes (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      scenario_id       TEXT NOT NULL REFERENCES radio_poll_scenarios(id) ON DELETE CASCADE,
      rater_key         TEXT NOT NULL,
      candidate_song_id TEXT NOT NULL,
      verdict           TEXT NOT NULL CHECK (verdict IN ('up','down')),
      note              TEXT,
      at                INTEGER NOT NULL,
      UNIQUE (scenario_id, rater_key, candidate_song_id)
    )
  `);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_radio_poll_votes_scenario
       ON radio_poll_votes (scenario_id)`,
  );
  // 1–5 star votes on stars5-scale polls (issue #800); NULL on every binary
  // vote. verdict stays NOT NULL — stars5 writes a derived one (deriveVerdict)
  // so old readers keep working, but graded analysis reads rating, keyed off
  // the poll's settings voteScale stamp.
  addColumnIfMissing(db, 'radio_poll_votes', 'rating', 'INTEGER CHECK (rating BETWEEN 1 AND 5)');

  // Listening history: one append-only row per playback session, per user.
  // Written by services/play-history.ts from client-reported raw facts; the
  // "did this count as a play" rule is applied here at insert, never by the
  // client, so it stays retunable. See docs/listening-history.md.
  //
  // Two deliberate schema choices:
  //  - No FK on song_id. Song ids are sha1(path) and re-mint on any move or
  //    retag, and the scanner rebuilds library_songs wholesale — a cascade
  //    would delete listening history on a routine rescan.
  //  - title/artist/album are snapshotted onto the event for the same reason:
  //    a year review must survive the id re-mint that would otherwise orphan
  //    the row (the failure that produced dangling playlist_songs, #259).
  db.run(`
    CREATE TABLE IF NOT EXISTS play_events (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      client_event_id TEXT NOT NULL UNIQUE,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      song_id         TEXT NOT NULL,
      title           TEXT,
      artist          TEXT,
      album           TEXT,
      at              INTEGER NOT NULL,
      ms_played       INTEGER NOT NULL,
      duration_ms     INTEGER,
      counted         INTEGER NOT NULL DEFAULT 0,
      reason          TEXT NOT NULL,
      source          TEXT,
      device          TEXT
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_play_events_user_at ON play_events (user_id, at DESC)`);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_play_events_song_counted
       ON play_events (song_id, user_id) WHERE counted = 1`,
  );

  // Per-listener recommendation feedback: an explicit "don't recommend this"
  // (or its undo), and the variety votes the radio chip logs. Song-keyed like
  // play_events; the recording-level effect comes from the radio's key lookup
  // at query time. Cascades with the account; not part of listening history.
  db.run(`
    CREATE TABLE IF NOT EXISTS recommendation_feedback (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      song_id      TEXT NOT NULL,
      kind         TEXT NOT NULL CHECK (kind IN ('exclude','restore','too_similar','balanced','too_different')),
      at           INTEGER NOT NULL,
      context_json TEXT
    )
  `);
  db.run(
    `CREATE INDEX IF NOT EXISTS idx_reco_feedback_user_song
       ON recommendation_feedback (user_id, song_id, at DESC)`,
  );

  // One-time landing backfill (v1, historical). The landed_at column used to
  // default to NULL (quarantined) and this landed every pre-existing song once
  // when the gate first shipped. Kept so the marker semantics stay stable.
  // Runs here (end of applySchema) because library_sync_state is created above.
  const landingBackfillDone = db
    .query<{ value: string }, [string]>(`SELECT value FROM library_sync_state WHERE key = ?`)
    .get('landing_backfill_v1');
  if (!landingBackfillDone) {
    const now = Date.now();
    db.transaction(() => {
      db.run(`UPDATE library_songs SET landed_at = ? WHERE landed_at IS NULL`, [now]);
      db.run(
        `INSERT OR REPLACE INTO library_sync_state (key, value, updated_at) VALUES (?, '1', ?)`,
        ['landing_backfill_v1', now],
      );
    })();
  }

  // Instant landing (v2). The enrichment landing gate is gone and the scanner
  // now stamps landed_at on INSERT, but a database written by a gated build can
  // still hold NULL rows (songs quarantined at upgrade time). Stamp them once so
  // `landed_at` means "first scanned" for every row. Marker-gated so a later
  // boot does not re-touch anything; the retired hold-for-review marker is
  // swept alongside.
  const instantLandingDone = db
    .query<{ value: string }, [string]>(`SELECT value FROM library_sync_state WHERE key = ?`)
    .get('landing_backfill_v2');
  if (!instantLandingDone) {
    const now = Date.now();
    db.transaction(() => {
      db.run(`UPDATE library_songs SET landed_at = ? WHERE landed_at IS NULL`, [now]);
      db.run(
        `INSERT OR REPLACE INTO library_sync_state (key, value, updated_at) VALUES (?, '1', ?)`,
        ['landing_backfill_v2', now],
      );
    })();
  }
  db.run(`DELETE FROM library_sync_state WHERE key = 'review_hold_armed_v1'`);

  // One-time genre mirror/set reconvergence (issue #770). `library_songs.genre`
  // was COALESCE-preserved on a tag-less rescan while `library_song_genres` was
  // deleted unconditionally, so the two stores drifted in both directions. The
  // scanner no longer produces either case; this repairs the rows already
  // written. Marker-gated because it is a full-table pass, not because a repeat
  // would be wrong — the repair is idempotent by construction.
  const genreDriftRepaired = db
    .query<{ value: string }, [string]>(`SELECT value FROM library_sync_state WHERE key = ?`)
    .get('genre_mirror_drift_repair_v1');
  if (!genreDriftRepaired) {
    const now = Date.now();
    const result = repairGenreMirrorDrift(db);
    if (result.seeded > 0 || result.cleared > 0) {
      log.info(result, 'repaired genre mirror/set drift');
    }
    db.run(
      `INSERT OR REPLACE INTO library_sync_state (key, value, updated_at) VALUES (?, '1', ?)`,
      ['genre_mirror_drift_repair_v1', now],
    );
  }

  // One-time NFC pass over curator-written identity/alias text (issue #1440). The
  // writers compose now; this composes the rows written before they did. Only text
  // columns change — both tables' keys already fold the two forms.
  const identityNfcRepaired = db
    .query<{ value: string }, [string]>(`SELECT value FROM library_sync_state WHERE key = ?`)
    .get('artist_identity_nfc_v1');
  if (!identityNfcRepaired) {
    db.transaction(() => {
      const result = repairArtistIdentityNfc(db);
      if (result.identity > 0 || result.aliases > 0) {
        log.info(result, 'composed NFD artist identity/alias text');
      }
      db.run(
        `INSERT OR REPLACE INTO library_sync_state (key, value, updated_at) VALUES (?, '1', ?)`,
        ['artist_identity_nfc_v1', Date.now()],
      );
    })();
  }

  // Retired-task ledger sweep (issue #779). `library_song_analysis_failures` is
  // keyed on (song, task), and nothing dropped a task's rows when the task
  // itself was removed: the rolled-back licence feature (#683) still owned
  // 16,063 rows — 62% of the whole table — that no code path could ever read
  // or clear. Deliberately NOT marker-gated: the sweep derives its denominator
  // from the live task registry, so a task retired later is swept without
  // needing a new migration, and on a ledger of live tasks it is a no-op.
  const retired = db.run(
    `DELETE FROM library_song_analysis_failures
      WHERE task NOT IN (${PROCESSING_TASK_IDS.map(() => '?').join(', ')})`,
    [...PROCESSING_TASK_IDS],
  );
  if (retired.changes > 0) {
    log.info({ rows: retired.changes }, 'swept analysis-failure rows for retired tasks');
  }

  // One-time scan-cache flushes. A cached row is replayed instead of re-parsed,
  // so a field the parser did not used to record can never appear for a file
  // that has not changed — the flush is what gives the new field a COMPLETE
  // denominator instead of a silently partial one.
  //
  //   v2 — multi-genre: pre-v2 rows kept only the FIRST genre frame.
  //   v3 — `has_embedded_art` (#952): pre-v3 rows were parsed with
  //        `skipCovers: true`, so they carry no answer about attached art.
  //   v4 — track (#1077): pre-v4 rows let an ID3v1 track override ID3v2 TRCK.
  //   v5 — composer/conductor (#1083): pre-v5 rows never recorded either.
  //   v6 — work/movement (#1369): likewise.
  //
  // Version-marker-gated: a stale marker ⇒ flush once (next scan re-parses all
  // files), then never again.
  const scanCacheVersion = db
    .query<{ value: string }, [string]>(`SELECT value FROM library_sync_state WHERE key = ?`)
    .get('scan_cache_version');
  if (scanCacheVersion?.value !== '6') {
    const now = Date.now();
    db.transaction(() => {
      db.run(`DELETE FROM scan_cache`);
      db.run(
        `INSERT OR REPLACE INTO library_sync_state (key, value, updated_at) VALUES (?, '6', ?)`,
        ['scan_cache_version', now],
      );
    })();
  }
}

export function getDatabase(): Database {
  if (!db) throw new Error('Database not initialized. Call initDatabase first.');
  return db;
}
