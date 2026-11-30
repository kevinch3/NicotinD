/**
 * Worker body for `snapshotDatabase`: `VACUUM INTO` on its own read-only
 * connection, so the copy runs off the main thread (#1313). A read-only
 * connection is enough — VACUUM INTO only reads the source. The copy is then
 * read back with `quick_check`, so a backup that exists is one that opens.
 */
import { Database } from 'bun:sqlite';
import { snapshotProblem } from './snapshot-check.js';

declare const self: Worker;

self.onmessage = (event: MessageEvent<{ dbPath: string; target: string }>) => {
  const { dbPath, target } = event.data;
  try {
    const db = new Database(dbPath, { readonly: true });
    try {
      db.run('VACUUM INTO ?', [target]);
    } finally {
      db.close();
    }
    const problem = snapshotProblem(target);
    postMessage(problem ? { ok: false, error: problem } : { ok: true });
  } catch (err) {
    postMessage({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
