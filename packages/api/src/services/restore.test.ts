import { describe, it, expect, beforeEach, afterAll } from 'bun:test';
import { Database } from 'bun:sqlite';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runBackup } from './backup.js';
import { listRestorable, resolveBackupDir, restoreBackup } from './restore.js';

const root = mkdtempSync(join(tmpdir(), 'nicotind-restore-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
let dataDir = '';
const noon = new Date(2026, 6, 20, 12, 0, 0).getTime();
const down = async () => false;

function liveDb(value: string): Database {
  const db = new Database(join(dataDir, 'nicotind.db'));
  db.run('PRAGMA journal_mode = WAL');
  db.run('CREATE TABLE IF NOT EXISTS t (v TEXT)');
  db.run('DELETE FROM t');
  db.run('INSERT INTO t VALUES (?)', [value]);
  return db;
}

function read(path: string): string | undefined {
  const db = new Database(path, { readonly: true });
  try {
    return db.query<{ v: string }, []>('SELECT v FROM t').get()?.v;
  } finally {
    db.close();
  }
}

beforeEach(() => {
  dataDir = mkdtempSync(join(root, 'data-'));
});

async function backupOf(value: string, now = noon) {
  const db = liveDb(value);
  writeFileSync(join(dataDir, 'secrets.json'), `{"v":"${value}"}`);
  mkdirSync(join(dataDir, 'artist-overrides'), { recursive: true });
  writeFileSync(join(dataDir, 'artist-overrides', 'a.jpg'), value);
  const info = await runBackup(db, { dataDir, now });
  db.close();
  return info;
}

describe('restoreBackup', () => {
  it('brings the backup back and moves the live files aside, never deleting them', async () => {
    await backupOf('old');
    const db = liveDb('new');
    writeFileSync(join(dataDir, 'secrets.json'), '{"v":"new"}');
    writeFileSync(join(dataDir, 'artist-overrides', 'a.jpg'), 'new');
    // An open writer leaves a -wal beside the live file, as a crashed server would.
    expect(existsSync(join(dataDir, 'nicotind.db-wal'))).toBe(true);

    const r = await restoreBackup({ dataDir, backup: 'latest', serverUp: down, now: noon });
    db.close();

    expect(read(join(dataDir, 'nicotind.db'))).toBe('old');
    expect(readFileSync(join(dataDir, 'artist-overrides', 'a.jpg'), 'utf8')).toBe('old');
    // Secrets are opt-in: the live ones stay put.
    expect(readFileSync(join(dataDir, 'secrets.json'), 'utf8')).toBe('{"v":"new"}');
    expect(r.restored).toEqual(['nicotind.db', 'artist-overrides']);
    expect(r.movedAside).toContain('nicotind.db-wal');
    expect(r.asideDir).not.toBeNull();
    expect(read(join(r.asideDir as string, 'nicotind.db'))).toBe('new');
  });

  it('restores secrets only when asked', async () => {
    await backupOf('old');
    writeFileSync(join(dataDir, 'secrets.json'), '{"v":"new"}');
    await restoreBackup({ dataDir, backup: 'latest', withSecrets: true, serverUp: down });
    expect(readFileSync(join(dataDir, 'secrets.json'), 'utf8')).toBe('{"v":"old"}');
  });

  it('refuses while a server still answers, and changes nothing', async () => {
    const info = await backupOf('old');
    liveDb('new').close();
    const before = readdirSync(dataDir).sort();
    await expect(
      restoreBackup({ dataDir, backup: info.name, serverUp: async () => true }),
    ).rejects.toThrow(/stop it first/);
    expect(readdirSync(dataDir).sort()).toEqual(before);
    expect(read(join(dataDir, 'nicotind.db'))).toBe('new');
  });

  it('refuses a backup that fails quick_check, before asking about the server', async () => {
    const info = await backupOf('old');
    writeFileSync(join(dataDir, 'backups', info.name, 'nicotind.db'), 'not a database at all');
    let asked = false;
    await expect(
      restoreBackup({
        dataDir,
        backup: info.name,
        serverUp: async () => (asked = true),
      }),
    ).rejects.toThrow(/fails its check/);
    expect(asked).toBe(false);
  });

  it('changes nothing on a dry run', async () => {
    await backupOf('old');
    liveDb('new').close();
    const r = await restoreBackup({ dataDir, backup: 'latest', dryRun: true, serverUp: down });
    expect(r.asideDir).toBeNull();
    expect(read(join(dataDir, 'nicotind.db'))).toBe('new');
    expect(existsSync(join(dataDir, 'backups', 'pre-restore'))).toBe(false);
  });
});

describe('resolveBackupDir', () => {
  it('rejects a path that escapes the backups dir', () => {
    expect(() => resolveBackupDir(dataDir, '../secrets')).toThrow(/not a backup name/);
    expect(() => resolveBackupDir(dataDir, 'pre-deploy/../../x')).toThrow(/not a backup name/);
  });

  it('says so when there is no backup at all', () => {
    expect(() => resolveBackupDir(dataDir, 'latest')).toThrow(/no backups/);
  });

  it('finds pre-deploy snapshots by their subdir', async () => {
    const dir = join(dataDir, 'backups', 'pre-deploy', 'pre-deploy-v1.2.3-20260720-120000');
    mkdirSync(dir, { recursive: true });
    const db = new Database(join(dir, 'nicotind.db'));
    db.run('CREATE TABLE t (v TEXT)');
    db.close();
    expect(resolveBackupDir(dataDir, 'pre-deploy/pre-deploy-v1.2.3-20260720-120000')).toBe(dir);
    expect(listRestorable(dataDir)).toEqual(['pre-deploy/pre-deploy-v1.2.3-20260720-120000']);
  });
});
