/**
 * Restore a backup, with the server stopped. In Docker:
 *
 *   docker compose stop nicotind
 *   docker compose run --rm --no-deps nicotind bun packages/api/src/scripts/restore-backup.ts latest
 *   docker compose up -d nicotind
 *
 *   restore-backup.ts --list
 *   restore-backup.ts <latest | name | pre-deploy/<name> | pre-migrate/<name>> [--with-secrets] [--dry-run]
 *
 * Env: NICOTIND_DATA_DIR, NICOTIND_PORT, NICOTIND_RESTORE_CHECK_URL (an extra
 * health URL that must not answer). → docs/backup-restore.md "Restore"
 */
import { expandHome } from '@nicotind/core';
import { listRestorable, restoreBackup } from '../services/restore.js';

const dataDir = expandHome(process.env.NICOTIND_DATA_DIR ?? '~/.nicotind');
const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const ref = args.find((a) => !a.startsWith('--'));

/**
 * `docker compose run` does not take the service's network alias, so
 * `nicotind` resolves only while the real server runs; 127.0.0.1 covers a
 * bare-metal install.
 */
async function serverUp(): Promise<boolean> {
  const port = process.env.NICOTIND_PORT ?? '8484';
  const urls = [
    `http://127.0.0.1:${port}/api/health`,
    'http://nicotind:8484/api/health',
    ...(process.env.NICOTIND_RESTORE_CHECK_URL ? [process.env.NICOTIND_RESTORE_CHECK_URL] : []),
  ];
  for (const url of urls) {
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) return true;
    } catch {
      // Unreachable is what we want.
    }
  }
  return false;
}

if (flags.has('--list') || !ref) {
  const all = listRestorable(dataDir);
  console.log(all.length ? all.join('\n') : `no backups under ${dataDir}/backups`);
  if (!ref && !flags.has('--list')) {
    console.error('\nusage: restore-backup.ts <latest | name> [--with-secrets] [--dry-run]');
    process.exit(2);
  }
  process.exit(0);
}

try {
  const r = await restoreBackup({
    dataDir,
    backup: ref,
    withSecrets: flags.has('--with-secrets'),
    dryRun: flags.has('--dry-run'),
    serverUp,
  });
  const verb = r.dryRun ? 'would restore' : 'restored';
  console.log(`${verb} ${r.restored.join(', ')} from ${r.source}`);
  if (r.movedAside.length) {
    console.log(
      r.dryRun
        ? `would move aside: ${r.movedAside.join(', ')}`
        : `live files moved to ${r.asideDir}: ${r.movedAside.join(', ')}`,
    );
  }
  if (!r.dryRun) console.log('start the server; it migrates the restored database forward on boot');
} catch (err) {
  console.error(`restore failed: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
}
