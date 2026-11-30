/**
 * Restore a backup into the data dir, with the server stopped. The live files
 * are moved aside into `backups/pre-restore/`, never deleted, so a restore is
 * itself undoable. → docs/backup-restore.md "Restore"
 */
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';
import { ARTIST_OVERRIDES_SUBDIR, backupsRoot, listBackups } from './backup.js';
import { MIGRATION_BACKUPS_SUBDIR } from './migration-backup.js';
import { PRE_DEPLOY_SUBDIR } from './pre-deploy-snapshot.js';
import { snapshotProblem } from './snapshot-check.js';

export const PRE_RESTORE_SUBDIR = 'pre-restore';
const DB = 'nicotind.db';
const SECRETS = 'secrets.json';
/** A backup is named on its own, or under one of the snapshot subdirs. */
const REF_RE = new RegExp(`^((${PRE_DEPLOY_SUBDIR}|${MIGRATION_BACKUPS_SUBDIR})/)?[\\w.-]+$`);

export interface RestoreOptions {
  dataDir: string;
  /** `latest`, a daily backup's name, or `pre-deploy/<name>` / `pre-migrate/<name>`. */
  backup: string;
  /** Also restore `secrets.json`. Off by default: it logs every client out. */
  withSecrets?: boolean;
  /** Validate and report the plan, change nothing. */
  dryRun?: boolean;
  /** True when a NicotinD server still answers; restoring under it would be overwritten. */
  serverUp: () => Promise<boolean>;
  now?: number;
}

export interface RestoreResult {
  /** The backup directory restored from. */
  source: string;
  /** Names restored into the data dir. */
  restored: string[];
  /** Where the live files went; null on a dry run or when there were none. */
  asideDir: string | null;
  /** Names moved into `asideDir`. */
  movedAside: string[];
  dryRun: boolean;
}

export function resolveBackupDir(dataDir: string, ref: string): string {
  if (ref === 'latest') {
    const newest = listBackups(dataDir)[0];
    if (!newest) throw new Error(`no backups in ${backupsRoot(dataDir)}`);
    return join(backupsRoot(dataDir), newest.name);
  }
  if (!REF_RE.test(ref) || ref.split('/').some((p) => p === '..' || p === '.')) {
    throw new Error(`"${ref}" is not a backup name (try --list)`);
  }
  const dir = join(backupsRoot(dataDir), ref);
  if (!existsSync(join(dir, DB))) throw new Error(`${dir} holds no ${DB} (try --list)`);
  return dir;
}

/** Local time, like the daily backups' names. */
function stamp(now: number): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function freeName(root: string, base: string): string {
  if (!existsSync(join(root, base))) return base;
  for (let i = 2; ; i++) if (!existsSync(join(root, `${base}-${i}`))) return `${base}-${i}`;
}

export async function restoreBackup(opts: RestoreOptions): Promise<RestoreResult> {
  const source = resolveBackupDir(opts.dataDir, opts.backup);
  const problem = snapshotProblem(join(source, DB));
  if (problem) throw new Error(`${source} fails its check, refusing to restore it: ${problem}`);
  if (await opts.serverUp()) {
    throw new Error('a NicotinD server still answers /api/health; stop it first');
  }

  const restored = [DB];
  if (opts.withSecrets) {
    if (!existsSync(join(source, SECRETS))) throw new Error(`${source} has no ${SECRETS}`);
    restored.push(SECRETS);
  }
  if (existsSync(join(source, ARTIST_OVERRIDES_SUBDIR))) restored.push(ARTIST_OVERRIDES_SUBDIR);

  // The WAL and shm belong to the live database: left behind, SQLite would
  // replay the old WAL into the restored file on the next open.
  const live = [...restored, `${DB}-wal`, `${DB}-shm`].filter((n) =>
    existsSync(join(opts.dataDir, n)),
  );
  if (opts.dryRun) return { source, restored, asideDir: null, movedAside: live, dryRun: true };

  let asideDir: string | null = null;
  if (live.length) {
    const root = join(backupsRoot(opts.dataDir), PRE_RESTORE_SUBDIR);
    mkdirSync(root, { recursive: true });
    asideDir = join(root, freeName(root, `pre-restore-${stamp(opts.now ?? Date.now())}`));
    mkdirSync(asideDir);
  }
  try {
    for (const n of live) renameSync(join(opts.dataDir, n), join(asideDir!, n));
    for (const n of restored) {
      const from = join(source, n);
      if (statSync(from).isDirectory()) cpSync(from, join(opts.dataDir, n), { recursive: true });
      else copyFileSync(from, join(opts.dataDir, n));
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`restore stopped part-way (${msg}); the live files are in ${asideDir}`);
  }
  return { source, restored, asideDir, movedAside: live, dryRun: false };
}

/** Every restorable backup, newest first within each group, as `--list` prints them. */
export function listRestorable(dataDir: string): string[] {
  const out = listBackups(dataDir).map((b) => b.name);
  for (const sub of [PRE_DEPLOY_SUBDIR, MIGRATION_BACKUPS_SUBDIR]) {
    const root = join(backupsRoot(dataDir), sub);
    if (!existsSync(root)) continue;
    const names = readdirSync(root)
      .filter((n) => existsSync(join(root, n, DB)))
      .sort((a, b) => statSync(join(root, b)).mtimeMs - statSync(join(root, a)).mtimeMs);
    out.push(...names.map((n) => `${sub}/${n}`));
  }
  return out;
}
