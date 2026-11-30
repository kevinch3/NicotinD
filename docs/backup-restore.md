# Backup & restore

Automatic daily backups of NicotinD's stateful core, modeled on Home
Assistant's built-in backup feature scoped to what actually needs saving.
Implementation: `packages/api/src/services/backup.ts`; admin endpoints in
`routes/admin.ts`; Admin-panel "Back up now" block.

## What a backup contains

`<dataDir>/backups/nicotind-<YYYYMMDD-HHmmss>/`:

- `nicotind.db` — an online snapshot of the SQLite database taken with
  `VACUUM INTO`, which is safe under WAL with concurrent writers and produces
  a compact, self-contained file (no `-wal`/`-shm` sidecars to copy).
  The snapshot runs **off the main thread** (#1313): `snapshotDatabase` hands it to
  `backup-worker.ts`, which opens its own read-only connection (VACUUM INTO only
  reads the source) — it used to run on the server's connection and every request
  waited the whole copy out. An in-memory DB (tests) snapshots in place. The daily
  guard allows one backup per data dir in flight, since its marker is only written
  once the off-thread copy lands — see "Off the event loop" below.
  The worker then reads the copy back with `PRAGMA quick_check` (`snapshotProblem`,
  `services/snapshot-check.ts`); a copy that fails it is deleted and the backup fails,
  so a backup that exists is one that opens. `quick_check` rather than
  `integrity_check`: it skips the index-content cross-check, the part that grows
  O(N log N).
- `secrets.json` — the auto-generated slskd/Lidarr/JWT secrets (when present).
- `artist-overrides/` — hand-uploaded artist images (when present). Small, and
  unlike the cover cache they cannot be re-derived.

**Music files are deliberately excluded** — they're plain files on disk;
rsync/snapshot them with whatever the host already uses. The cover cache is
excluded too (re-derivable). Addon state lives in the addons' own volumes (for
example the cookies pasted into the yt-dlp addon), not here: back those volumes up
with the host's tools.

## Scheduling & retention

- The daily guard `maybeRunDailyBackup` is driven from the
  processor's tick (same pattern as the weekly auto-playlists refresh),
  **before** the enabled/paused checks — so backups never depend on library
  enrichment being turned on.
- At most one backup per calendar day, taken at the first tick at/after
  **04:00 local** (a server booted later in the day backs up right away). The
  guard is a `library_sync_state` marker (`backup_last_day`), so restarts
  can't double-run it, and a failure is retried on the next tick.
- After every backup the set is pruned to the newest **7** (only directories
  matching the backup name pattern are ever deleted).
- The tick starts the backup and does not await it; the snapshot itself runs
  in a worker (see "Off the event loop" below), so neither the tick nor any
  request waits on the copy.

## Off the event loop (#1313)

`snapshotDatabase` spawns `backup-worker.ts` per run. The worker opens its own
**read-only** connection to `nicotind.db` and runs `VACUUM INTO` there. The
database is WAL (`initDatabase` sets `journal_mode=WAL`, which persists in the
file), so the second connection reads a consistent snapshot that includes
commits still sitting in the `-wal`, while the server keeps writing.

- **Settles once, always terminates the worker.** A reply, an uncaught throw in
  the worker, the worker exiting without a reply (Bun's `close` event), or the
  timeout (default 30 min, `SnapshotOptions.timeoutMs`) each settle the
  promise; `worker.terminate()` runs in `finally` on every path.
- **A failed snapshot leaves nothing behind.** `runBackup` removes the
  half-made `nicotind-<stamp>/` directory before rethrowing — otherwise
  `listBackups` would count it and pruning could evict a good backup for it.
  The error reaches the admin route as a 500 and the daily guard logs it and
  returns false, with the marker unwritten, so the next tick retries.
- **Shipping.** The worker is a plain `.ts` file next to `backup.ts`, loaded
  via `new URL('./backup-worker.ts', import.meta.url)`. The Docker runtime
  stage copies all of `packages/api/`; desktop packaging (`stageBackend`)
  copies each package's `src/` unbundled. Both include it; nothing bundles the
  API, so the URL resolves.
- **Pre-migration snapshots stay in place, on purpose.** `runMigrationBackup`
  runs inside `initDatabase` (and the two CLI seed/refresh scripts), before
  `Bun.serve` starts, so no request is waiting on the loop. `applySchema` is
  synchronous and must not migrate until the snapshot exists, so a worker there
  would add a boot-time `await` for no responsiveness gain.

Measured with `packages/api/src/scripts/measure-backup-loop.ts` (a 10 ms
timer's lateness while the snapshot runs; the ticks column counts the timer
firings in the window):

| DB size | Path | Snapshot | Max timer lateness | Ticks |
| ------- | ---- | -------- | ------------------ | ----- |
| 100 MB  | in place (pre-#1313) | 122–128 ms | 123–129 ms | 5 |
| 100 MB  | worker | 135–136 ms | 1 ms | 18–19 |
| 375 MB  | in place (pre-#1313) | 401 ms | 402 ms | 5 |
| 375 MB  | worker | 404 ms | 1 ms | 45 |

In place, the loop is blocked for the whole copy and grows linearly with the
database; through the worker, it keeps firing on time. These numbers are from
a warm page cache on NVMe. A cold cache or slower disk makes the copy longer,
and in place that meant a longer block. The worker costs one thread spawn
(~10 ms). `backup.test.ts` "event loop during a backup" asserts the same shape
on a 100 MB database.

## Configuration

Environment variables (see `.env.example`):

- `NICOTIND_BACKUP=off` — disable scheduled backups (manual trigger still
  works).
- `NICOTIND_BACKUP_KEEP=7` — how many backups to retain.
- `NICOTIND_MIGRATION_BACKUP=off` — migrate without a pre-migration snapshot
  (see below). **Not** implied by `NICOTIND_BACKUP=off`.
- `NICOTIND_MIGRATION_BACKUP_KEEP=3` — how many pre-migration snapshots to keep.

## Pre-migration snapshots (issue #612)

A schema migration is irreversible: there is no down-migration machinery by
design, and the restore path is a file swap with the server stopped (see "Restore"). `applySchema` is now atomic
(a crash rolls back cleanly), but a transaction cannot help with a migration
that *succeeds and is wrong* — a bad `INSERT ... SELECT` column list in a table
rebuild commits happily. That residual risk is what this snapshot covers.

It lives in `packages/api/src/services/migration-backup.ts`; `migrationBackupHook` is a shared
factory because `initDatabase` is not the only caller of `applySchema`.

It is a different thing from the daily backup, and differs on every axis:

| | Daily backup | Pre-migration snapshot |
|---|---|---|
| When | once per calendar day, ≥04:00 | only when `user_version` is about to advance |
| Where | `<dataDir>/backups/nicotind-<stamp>/` | `<dataDir>/backups/pre-migrate/v<from>-to-v<to>-<stamp>/` |
| Keep | `NICOTIND_BACKUP_KEEP` (7) | `NICOTIND_MIGRATION_BACKUP_KEEP` (3) |
| Off switch | `NICOTIND_BACKUP=off` | `NICOTIND_MIGRATION_BACKUP=off` |
| On failure | logged, tick continues | **throws — the migration is aborted** |

Notes on the choices, because several are deliberate and non-obvious:

- **A fresh install is skipped.** A brand-new database is at version 0 exactly
  like a legacy one, so without an explicit check every new deployment — and
  every e2e run and throwaway container — would snapshot an empty file on its
  first boot. `hasSomethingToLose` gates on the database holding any table.
- **It runs only when the version will actually advance.** On a stamped host
  every restart would otherwise copy the whole database — 170 MB on the
  reference deployment — to protect a migration that is not going to run.
- **`NICOTIND_BACKUP=off` does not suppress it.** That flag means "stop filling
  my disk with daily snapshots". This is a safety net for an irreversible
  operation that happens at most once per version bump, so it gets its own
  switch rather than inheriting one whose meaning does not fit.
- **A failure aborts the boot.** The alternative is running an irreversible
  migration with no net, on someone else's data. A failed boot is recoverable
  (free some space, restart); a bad migration without a snapshot is not. The
  error names `NICOTIND_MIGRATION_BACKUP=off` so an operator can make that call
  explicitly rather than have it made for them. A disk preflight runs first, so
  a full disk reads as "need ~N MB free" rather than a partial file and a
  mid-`VACUUM` `ENOSPC`. Unknown free space is treated as "proceed", never as
  "full".
- **It lives in a subdirectory, which keeps it out of the daily rotation for
  free.** `listBackups` filters on `/^nicotind-\d{8}-\d{6}$/`, so `pre-migrate/`
  is invisible to it and therefore to `pruneBackups`. Otherwise a snapshot would
  evict a daily backup *and* rotate out 7 days later — the opposite of what an
  upgrade net needs, since a bad upgrade may not be noticed for weeks.
- **A name collision suffixes; it never deletes.** The daily backup `rmSync`s
  its target directory first, so two runs in the same second silently destroy
  one another (`stampFor` is second-resolution). Deleting a backup to make room
  for a backup is never right.
- **Every migration path is hooked, and a test enforces it.** `initDatabase` is
  not the only caller: `seed-curated-playlists.ts` and `refresh-auto-playlists.ts`
  both run `applySchema` against the live database. Hooking only `initDatabase`
  would have reproduced the #457/#606 shape — a narrow entry point that silently
  misses the others — so `migrationBackupHook` is a shared factory and a test
  asserts every non-test `applySchema(` call site passes it.
- **The hook runs outside the transaction, and must.** SQLite refuses
  `VACUUM INTO` from within one.

## Pre-deploy snapshots

Every host deploy (`deploy-host.yml`: each green master commit's `edge`, and
every manual rollback)
takes a snapshot **after pulling the new images and before replacing the
server**, into `<dataDir>/backups/pre-deploy/pre-deploy-<version>-<stamp>/`
(`nicotind.db` via `VACUUM INTO`, plus `secrets.json`).

It exists because the pre-migration snapshot rarely fires: `SCHEMA_VERSION` only
moves for run-once steps, while most schema changes are additive ones applied
on every boot, and a downgrade boots an older server against the newer schema
with a warning only. "Just before this deploy" is the one point a rollback can
return to cleanly, and only the deploy knows when that is.

- `packages/api/src/scripts/pre-deploy-snapshot.ts` (the service is
  `services/pre-deploy-snapshot.ts`, sharing `snapshotDatabase` with the
  pre-migration snapshot). It runs inside the **running** server's container if
  that image has the script, otherwise inside the image just pulled — the first
  deploy after it shipped, or a host whose stack is down.
- **A failure stops the deploy**, including "not enough disk": replacing the
  server without the snapshot it asked for is the outcome to avoid.
- Nothing to snapshot (no database yet, or an empty one) is a no-op.
- Kept: the newest 5 (`NICOTIND_PREDEPLOY_KEEP`). Outside the daily rotation,
  like `pre-migrate/`, so a burst of deploys cannot evict a daily backup.

## Admin surface

- `GET /api/admin/backups` — list (name, createdAt, sizeBytes, files),
  newest first.
- `POST /api/admin/backups` — take a backup now (also prunes). Surfaced as
  the **"Back up now"** button in Admin → System, with the existing backups
  listed beneath it, and a **"Last backup"** line above them (or a warning when
  none has ever completed — the API had shipped that summary all along and
  nothing rendered it, so a silently-stopped backup was invisible).

## Restore

The server can't safely swap its own live database out from under itself, so
restore runs with it stopped, through `packages/api/src/scripts/restore-backup.ts`
(the logic is `services/restore.ts`):

```bash
docker compose stop nicotind
docker compose run --rm --no-deps nicotind \
  bun packages/api/src/scripts/restore-backup.ts --list
docker compose run --rm --no-deps nicotind \
  bun packages/api/src/scripts/restore-backup.ts latest --dry-run
docker compose run --rm --no-deps nicotind \
  bun packages/api/src/scripts/restore-backup.ts latest
docker compose up -d nicotind
```

The argument is `latest`, a daily backup's name, or `pre-deploy/<name>` /
`pre-migrate/<name>` (as `--list` prints them). On bare metal, run the same script
with `bun` from the install dir, with the service stopped.

What it does, in order, stopping at the first failure:

1. Resolves the backup, refusing any name that would leave `backups/`.
2. Runs `quick_check` on the backup's `nicotind.db`, so a damaged backup is refused
   before anything moves.
3. Refuses while a server answers `/api/health`, on `127.0.0.1:$NICOTIND_PORT` and
   at `http://nicotind:8484` (`docker compose run` does not take the service's
   network alias, so that name only resolves while the real server runs). Set
   `NICOTIND_RESTORE_CHECK_URL` to check one more.
4. **Moves** the live `nicotind.db`, its `-wal` and `-shm`, and whatever else it is
   about to replace into `backups/pre-restore/pre-restore-<stamp>/`. Nothing is
   deleted, so a restore is undoable the same way. The WAL goes with its database:
   left behind, SQLite would replay it into the restored file. These folders are
   never pruned; delete them by hand once the restore has proved good.
5. Copies the backup's `nicotind.db`, and its `artist-overrides/` when it has one.

`secrets.json` is restored only with `--with-secrets`: restoring it logs every
client out and re-pairs slskd/Lidarr credentials. On start, schema migrations run
forward if the backup came from an older version.

Off-host safety: the backups directory lives inside the data volume — copy
it somewhere else (rsync/restic/etc.) if you want protection against disk
loss, not just bad upgrades. The 3-2-1 rule applies as everywhere.
