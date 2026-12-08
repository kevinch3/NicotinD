/**
 * The incomplete-evidence contract, run against every `LibraryScanner` write path
 * (issue #2123). Each scenario runs through each path, and the expected outcome
 * is derived from two facts — whether the scenario's evidence is complete, and
 * what the path is declared to do (`scope`, `prunes`) — never written per cell.
 * A new write path, or a new rule one path forgets, fails this table instead of
 * waiting for a reviewer to find it (kevinch3/NicotinD#2118 found them one per
 * round).
 *
 * Fixture files are 8-byte placeholders whose tags live in `scan_cache`.
 */
import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { Database } from 'bun:sqlite';
import { applySchema } from '../db.js';
import {
  LibraryScanner,
  albumIdFor,
  artistIdFor,
  songId,
  type ScannedTrack,
} from './library-scanner.js';
import { saveScanCache } from './scan-cache.js';
import { upsertArtistIdentity } from './artist-identity-store.js';

const COLLAB = 'Vicentico & Valeria Bertuccelli';
const ALBUM = 'Vicentico 5';
const BASE_ID = albumIdFor('Vicentico', ALBUM);
const FRAGMENT_ID = albumIdFor(COLLAB, ALBUM);
/** A credit only the fragment's song carries, as far as any build can tell. */
const EXTRA_ARTIST = artistIdFor('Valeria Bertuccelli');

function track(p: Partial<ScannedTrack> & { relPath: string }): ScannedTrack {
  return {
    size: 1000,
    mtimeMs: Date.parse('2026-01-01T00:00:00Z'),
    suffix: 'mp3',
    contentType: 'audio/mpeg',
    duration: 200,
    bitRate: 320,
    ...p,
  };
}

const solo = (n: number, title: string) =>
  track({
    relPath: `Vicentico/${ALBUM}/0${n} - ${title}.mp3`,
    artist: 'Vicentico',
    album: ALBUM,
    title,
    track: n,
  });
const SOLOS = [solo(1, 'Creo'), solo(3, 'Fuego'), solo(4, 'La tormenta')];
/** In the base folder; deleted before each run, so it is what a prune would take. */
const DELETED = solo(5, 'Borrada');
const COLLAB_TRACK = track({
  relPath: `${COLLAB}/${ALBUM}/02 - No Te Apartes de Mí.mp3`,
  artist: COLLAB,
  albumArtist: COLLAB,
  album: ALBUM,
  title: 'No Te Apartes de Mí',
  track: 2,
});
/** A stored sibling in the same album whose whole folder is later removed. */
const STALE = track({
  relPath: `Vicentico (old)/${ALBUM}/09 - Vieja.mp3`,
  artist: 'Vicentico',
  album: ALBUM,
  title: 'Vieja',
  track: 9,
});

let musicDir: string;
let db: Database;

const baseDir = () => join(musicDir, 'Vicentico', ALBUM);
const fragmentDir = () => join(musicDir, COLLAB, ALBUM);

function put(t: ScannedTrack): void {
  const abs = join(musicDir, t.relPath);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, Buffer.alloc(8));
  const st = statSync(abs);
  saveScanCache(db, [{ ...t, size: st.size, mtimeMs: st.mtimeMs }]);
}

const albumOf = (t: ScannedTrack) =>
  db
    .query<{ album_id: string }, [string]>('SELECT album_id FROM library_songs WHERE id = ?')
    .get(songId(t.relPath))?.album_id;

const extraLinked = () =>
  db
    .query<{ n: number }, [string, string]>(
      'SELECT COUNT(*) AS n FROM library_album_artists WHERE album_id = ? AND artist_id = ?',
    )
    .get(BASE_ID, EXTRA_ARTIST)!.n > 0;

/** A `readdir` that fails for one folder, as an unmounted or unreadable share does. */
const readdirFailingFor = (unreadable: () => string) =>
  (async (path: Parameters<typeof readdir>[0], options: unknown) => {
    if (String(path) === unreadable()) {
      throw Object.assign(new Error(`EACCES: scandir '${String(path)}'`), { code: 'EACCES' });
    }
    return readdir(path, options as { withFileTypes: true });
  }) as unknown as typeof readdir;

/** A `stat` that fails for every file under one folder: listed, but unreadable. */
const statFailingUnder = (dir: () => string) =>
  (async (path: Parameters<typeof stat>[0], ...rest: unknown[]) => {
    if (String(path).startsWith(dir() + '/')) {
      throw Object.assign(new Error(`EACCES: stat '${String(path)}'`), { code: 'EACCES' });
    }
    return (stat as (...a: unknown[]) => unknown)(path, ...rest);
  }) as unknown as typeof stat;

// ── The write paths, and what each is declared to do ────────────────────────
interface WritePath {
  name: string;
  /** `full` sees every owner on disk; `partial` only what it reads and what stored rows point at. */
  scope: 'full' | 'partial';
  /** Whether the path may delete the row of a file gone from disk. */
  prunes: boolean;
  /** Runs the path over the fixture; returns its own completeness report, if it gives one. */
  run: (s: LibraryScanner) => Promise<boolean | undefined>;
}

const PATHS: WritePath[] = [
  {
    name: 'scanFull',
    scope: 'full',
    prunes: true,
    run: async (s) => void (await s.scanFull()),
  },
  {
    name: 'scanPaths',
    scope: 'partial',
    prunes: false,
    run: async (s) =>
      void (await s.scanPaths([...SOLOS, DELETED, COLLAB_TRACK].map((t) => t.relPath))),
  },
  {
    name: 'reconcileAlbums',
    scope: 'partial',
    prunes: true,
    run: async (s) => void (await s.reconcileAlbums([baseDir(), fragmentDir()])),
  },
  {
    name: 'rebucketArtists',
    scope: 'partial',
    prunes: false,
    run: async (s) => (await s.rebucketArtists(['Vicentico'])).complete,
  },
];

// ── The scenarios ───────────────────────────────────────────────────────────
interface Scenario {
  name: string;
  /** Whether the run can see everything it needs. */
  complete: boolean;
  /** Adds to the stored state, before the fixture's first full scan. */
  stored?: () => void;
  /** Changes the disk after the fold is stored, before the run. */
  arrange?: () => void;
  /** The scanner the run uses: the failure seams, if any. */
  scanner: () => LibraryScanner;
}

const plain = () => new LibraryScanner(musicDir, db);

const SCENARIOS: Scenario[] = [
  { name: 'a clean read (one file simply deleted)', complete: true, scanner: plain },
  {
    name: 'a stored sibling folder that vanished entirely',
    complete: true,
    stored: () => put(STALE),
    arrange: () => rmSync(join(musicDir, 'Vicentico (old)'), { recursive: true, force: true }),
    scanner: plain,
  },
  {
    name: 'an unreadable folder',
    complete: false,
    scanner: () => new LibraryScanner(musicDir, db, undefined, readdirFailingFor(fragmentDir)),
  },
  {
    name: 'a folder that lists but whose files will not stat',
    complete: false,
    scanner: () =>
      new LibraryScanner(musicDir, db, undefined, readdir, statFailingUnder(fragmentDir)),
  },
  {
    name: 'a missing music root',
    complete: false,
    arrange: () => rmSync(musicDir, { recursive: true, force: true }),
    scanner: plain,
  },
];

describe('LibraryScanner — the incomplete-evidence contract, on every write path', () => {
  beforeEach(() => {
    musicDir = mkdtempSync(join(tmpdir(), 'evidence-test-'));
    db = new Database(':memory:');
    applySchema(db);
  });

  afterEach(() => {
    db.close();
    rmSync(musicDir, { recursive: true, force: true });
  });

  for (const scenario of SCENARIOS) {
    for (const path of PATHS) {
      it(`${path.name}, on ${scenario.name}`, async () => {
        // The stored state: the fold in effect, a file about to go missing, and
        // an album credit only the fragment's song carries.
        [...SOLOS, DELETED, COLLAB_TRACK].forEach(put);
        scenario.stored?.();
        await plain().scanFull();
        expect(albumOf(COLLAB_TRACK)).toBe(BASE_ID);
        db.run(
          `INSERT OR IGNORE INTO library_album_artists (album_id, artist_id, role, position)
           VALUES (?, ?, 'featured', 9)`,
          [BASE_ID, EXTRA_ARTIST],
        );
        rmSync(join(musicDir, DELETED.relPath));
        scenario.arrange?.();

        const reported = await path.run(scenario.scanner());

        // A fold in effect stays in effect: complete evidence re-decides it the
        // same way, incomplete evidence leaves it as stored.
        expect(albumOf(COLLAB_TRACK)).toBe(BASE_ID);
        // A missing file's row goes only where the path prunes, and only on
        // complete evidence: an unread folder can hide the file a prune would
        // call missing.
        expect(albumOf(DELETED) === undefined).toBe(path.prunes && scenario.complete);
        // A complete build replaces album links (a retag clears a stale credit);
        // an incomplete one merges, so a credit only an unread song carried stays.
        expect(extraLinked()).toBe(!scenario.complete);
        // A path that reports completeness reports the scenario's.
        if (reported !== undefined) expect(reported).toBe(scenario.complete);
      });
    }
  }

  // An unread folder can hide a second owner, so no path decides a new fold on
  // incomplete evidence: a fragment stored apart stays apart until a complete read.
  for (const path of PATHS) {
    it(`${path.name} decides no new fold while a sibling folder is unreadable`, async () => {
      // The fragment stored apart (its credit marked one act), beside a stored
      // sibling folder of the base album.
      [...SOLOS, COLLAB_TRACK, STALE].forEach(put);
      upsertArtistIdentity(db, {
        artistKey: artistIdFor(COLLAB),
        rawName: COLLAB,
        decision: 'single',
        source: 'user',
      });
      await plain().scanFull();
      expect(albumOf(COLLAB_TRACK)).toBe(FRAGMENT_ID);
      // The decision is withdrawn, so a complete read would now fold it.
      db.run('DELETE FROM library_artist_identity');
      const unreadable = () => join(musicDir, 'Vicentico (old)', ALBUM);

      await path.run(new LibraryScanner(musicDir, db, undefined, readdirFailingFor(unreadable)));

      expect(albumOf(COLLAB_TRACK)).toBe(FRAGMENT_ID);
      // And the complete read does fold it, so the cell above is not vacuous.
      await path.run(plain());
      expect(albumOf(COLLAB_TRACK)).toBe(BASE_ID);
    });
  }

  // A partial path sees only stored owners: one on disk that no scan has indexed
  // is invisible to it, so it never folds away a fragment row a person curated.
  for (const path of PATHS) {
    it(`${path.name} folds a curated fragment only if it sees the whole library`, async () => {
      // The fragment stored apart (its credit marked one act), then starred.
      [...SOLOS, COLLAB_TRACK].forEach(put);
      upsertArtistIdentity(db, {
        artistKey: artistIdFor(COLLAB),
        rawName: COLLAB,
        decision: 'single',
        source: 'user',
      });
      await plain().scanFull();
      expect(albumOf(COLLAB_TRACK)).toBe(FRAGMENT_ID);
      db.run('UPDATE library_albums SET starred = ? WHERE id = ?', [
        '2026-01-02T00:00:00Z',
        FRAGMENT_ID,
      ]);
      // The decision is withdrawn, so the fold is now otherwise allowed.
      db.run('DELETE FROM library_artist_identity');

      await path.run(plain());

      expect(albumOf(COLLAB_TRACK)).toBe(path.scope === 'full' ? BASE_ID : FRAGMENT_ID);
    });
  }
});
