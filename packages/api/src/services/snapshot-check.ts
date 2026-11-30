import { Database } from 'bun:sqlite';

/**
 * Null when the SQLite file at `path` opens and passes `PRAGMA quick_check`,
 * otherwise what is wrong with it. `quick_check` skips the index-content
 * cross-check that makes `integrity_check` O(N log N), which is what a
 * nightly backup and a restore can afford. → docs/backup-restore.md
 */
export function snapshotProblem(path: string): string | null {
  let db: Database | undefined;
  try {
    db = new Database(path, { readonly: true });
    const rows = db.query<{ quick_check: string }, []>('PRAGMA quick_check').all();
    const findings = rows.map((r) => r.quick_check).filter((v) => v !== 'ok');
    return findings.length ? `quick_check: ${findings.slice(0, 5).join('; ')}` : null;
  } catch (err) {
    return `unreadable: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    db?.close();
  }
}
