import { describe, it, expect, afterAll } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { snapshotProblem } from './snapshot-check.js';

const dir = mkdtempSync(join(tmpdir(), 'nicotind-snapcheck-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('snapshotProblem', () => {
  it('passes a healthy database', () => {
    const path = join(dir, 'ok.db');
    const db = new Database(path);
    db.run('CREATE TABLE t (v TEXT)');
    db.close();
    expect(snapshotProblem(path)).toBeNull();
  });

  it('names a file that is not a database', () => {
    const path = join(dir, 'junk.db');
    writeFileSync(path, 'x'.repeat(4096));
    expect(snapshotProblem(path)).toMatch(/^(unreadable|quick_check)/);
  });

  it('names a file that does not exist', () => {
    expect(snapshotProblem(join(dir, 'missing.db'))).toMatch(/^unreadable/);
  });
});
