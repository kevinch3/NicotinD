/**
 * An album split off by a collaborator on its album artist folds back into the
 * base artist's album (`planAlbumFolds`). The pure build is tested first, then
 * the scanner against a database: a fold is relational, so a scan of one folder
 * has to reach the same answer a full scan does.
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
  buildLibrary,
  findSameAlbumKeepers,
  songId,
  type ScannedTrack,
} from './library-scanner.js';
import { saveScanCache } from './scan-cache.js';
import {
  emptyAuthority,
  upsertArtistAlias,
  upsertArtistIdentity,
} from './artist-identity-store.js';
import { emptyOverrideIndex } from './genre-overrides.js';
import { albumGroupKey } from './album-grouping.js';
import { setOverride, setSongAlbumOverride } from './metadata-override-store.js';

const COLLAB = 'Vicentico & Valeria Bertuccelli';
const ALBUM = 'Vicentico 5';
const BASE_ID = albumIdFor('Vicentico', ALBUM);
const FRAGMENT_ID = albumIdFor(COLLAB, ALBUM);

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

/** Three solo tracks of the album, numbered 1, 3 and 4. */
const soloTracks = (): ScannedTrack[] =>
  [
    [1, 'Creo que me enamoré'],
    [3, 'Fuego'],
    [4, 'La tormenta'],
  ].map(([n, title]) =>
    track({
      relPath: `Vicentico/${ALBUM}/0${n} - ${title}.mp3`,
      artist: 'Vicentico',
      album: ALBUM,
      title: String(title),
      track: Number(n),
    }),
  );

/** Track 2, as the bug filed it: its own artist folder, its credit as album artist. */
const collabTrack = (over: Partial<ScannedTrack> = {}): ScannedTrack =>
  track({
    relPath: `${COLLAB}/${ALBUM}/02 - No Te Apartes de Mí.mp3`,
    artist: COLLAB,
    albumArtist: COLLAB,
    album: ALBUM,
    title: 'No Te Apartes de Mí (feat. Valeria Bertuccelli)',
    track: 2,
    ...over,
  });

describe('buildLibrary — a collaboration split off its album', () => {
  it('builds one album, owned by the base artist, and keeps the track credit', () => {
    const built = buildLibrary([...soloTracks(), collabTrack()]);

    expect(built.albums.map((a) => [a.id, a.artist, a.songCount])).toEqual([
      [BASE_ID, 'Vicentico', 4],
    ]);
    const song = built.songs.find((s) => s.track === 2)!;
    expect(song.albumId).toBe(BASE_ID);
    expect(song.artist).toBe(COLLAB);
    expect(song.artistId).toBe(artistIdFor('Vicentico'));
    expect(song.albumArtist).toBe('Vicentico');
    // No second artist: the compound owns nothing and is credited nowhere.
    expect(built.artists.map((a) => a.name)).toEqual(['Vicentico']);
    expect(built.albumFolds).toEqual([
      {
        fromAlbumId: FRAGMENT_ID,
        fromArtist: COLLAB,
        fromTracks: 1,
        album: ALBUM,
        toAlbumId: BASE_ID,
        toArtist: 'Vicentico',
        toTracks: 3,
        fromRowId: FRAGMENT_ID,
        landsIn: { albumId: BASE_ID, artist: 'Vicentico', album: ALBUM },
        songIds: [songId(collabTrack().relPath)],
      },
    ]);
    expect(built.blockedFolds).toEqual([]);
  });

  it('folds a track whose credit is only its ARTIST tag', () => {
    const built = buildLibrary([...soloTracks(), collabTrack({ albumArtist: undefined })]);
    expect(built.albums).toHaveLength(1);
    expect(built.albums[0]!.songCount).toBe(4);
  });

  it('never puts two track 2s in one album when an alias merges two bases', () => {
    const song = (artist: string, n: number, title: string) =>
      track({ relPath: `${artist}/E/0${n} - ${title}.mp3`, artist, album: 'E', title, track: n });
    const authority = { ...emptyAuthority(), aliases: new Map([['alpha', 'Bravo']]) };
    const built = buildLibrary(
      [
        song('Alpha', 1, 'a1'),
        song('Alpha', 3, 'a3'),
        song('Bravo', 4, 'b4'),
        song('Bravo', 5, 'b5'),
        song('Alpha & GuestOne', 2, 'one'),
        song('Bravo & GuestTwo', 2, 'two'),
      ],
      undefined,
      undefined,
      authority,
    );
    const merged = albumIdFor('Bravo', 'E');
    // Both collaborations collide there, so both stay in their own albums.
    expect(built.songs.filter((x) => x.albumId === merged && x.track === 2)).toHaveLength(0);
    expect(built.blockedFolds.map((b) => b.reason)).toEqual(['track-collision', 'track-collision']);
  });

  it('leaves a credit aliased to a known one-act with its album', () => {
    const authority = {
      ...emptyAuthority(),
      aliases: new Map([[COLLAB.toLowerCase(), 'The Duo']]),
      canonicalWhole: new Set(['the duo']),
    };
    const built = buildLibrary([...soloTracks(), collabTrack()], undefined, undefined, authority);
    expect(built.albums).toHaveLength(2);
    expect(built.blockedFolds.map((b) => b.reason)).toEqual(['one-act']);
  });

  it('keeps two real releases apart and says why', () => {
    const release = (artist: string, titles: string[]) =>
      titles.map((title, i) =>
        track({
          relPath: `${artist}/Greatest Hits/0${i + 1} - ${title}.mp3`,
          artist,
          album: 'Greatest Hits',
          title,
          track: i + 1,
        }),
      );
    const built = buildLibrary([
      ...release('Tina Turner', ['The Best', 'Private Dancer', 'Typical Male']),
      ...release('Ike & Tina Turner', ['Proud Mary', 'River Deep']),
    ]);
    expect(built.albums).toHaveLength(2);
    expect(built.albumFolds).toEqual([]);
    expect(built.blockedFolds.map((b) => [b.artist, b.reason])).toEqual([
      ['Ike & Tina Turner', 'track-collision'],
    ]);
  });

  it('leaves a compound the library knows is one act with its album', () => {
    const authority = { ...emptyAuthority(), canonicalWhole: new Set([COLLAB.toLowerCase()]) };
    const built = buildLibrary([...soloTracks(), collabTrack()], undefined, undefined, authority);
    expect(built.albums).toHaveLength(2);
    expect(built.blockedFolds.map((b) => b.reason)).toEqual(['one-act']);
  });

  it('blocks the same way whichever copy of an ambiguous track is read first', () => {
    const mp3 = collabTrack({ track: 2 });
    const flac = collabTrack({
      relPath: `${COLLAB}/${ALBUM}/03 - No Te Apartes de Mí.flac`,
      suffix: 'flac',
      bitRate: 900,
      track: 3,
    });
    for (const order of [
      [mp3, flac],
      [flac, mp3],
    ]) {
      const built = buildLibrary([...soloTracks(), ...order]);
      expect(built.albumFolds).toEqual([]);
      expect(built.albums).toHaveLength(2);
    }
  });

  it('leaves a fragment a genre decision is keyed on', () => {
    const genres = emptyOverrideIndex();
    genres.album.set(albumGroupKey(COLLAB, ALBUM), { genres: ['Rock'], source: 'user' });
    const built = buildLibrary(
      [...soloTracks(), collabTrack()],
      undefined,
      undefined,
      undefined,
      undefined,
      genres,
    );
    expect(built.albums).toHaveLength(2);
    expect(built.blockedFolds.map((b) => b.reason)).toEqual(['overridden']);
  });

  it("leaves a fragment a curator's correction applies to", () => {
    const overrides = new Map([[FRAGMENT_ID, { album: 'Sencillo' }]]);
    const built = buildLibrary([...soloTracks(), collabTrack()], undefined, overrides);
    expect(built.albums.map((a) => a.name).sort()).toEqual(['Sencillo', ALBUM]);
    expect(built.albumFolds).toEqual([]);
  });

  it('never folds onto a slot a song-scoped correction fills', () => {
    // Another album's track 2, moved into this album by its own correction.
    const moved = track({
      relPath: 'Otro/Otro/02 - Ajena.mp3',
      artist: 'Otro',
      album: 'Otro',
      title: 'Ajena',
      track: 2,
    });
    const overrides = new Map([
      [`song:${songId(moved.relPath)}`, { artist: 'Vicentico', album: ALBUM }],
    ]);
    const built = buildLibrary([...soloTracks(), collabTrack(), moved], undefined, overrides);
    expect(built.albumFolds).toEqual([]);
    expect(built.blockedFolds.map((b) => b.reason)).toEqual(['track-collision']);
  });

  it('counts a song-scoped move whichever copy of the track is read first', () => {
    const copy = (suffix: string) =>
      track({
        relPath: `Otro/Otro/02 - Ajena.${suffix}`,
        artist: 'Otro',
        album: 'Otro',
        title: 'Ajena',
        track: 2,
        suffix,
      });
    // Only the FLAC is moved into this album; the MP3 stays in its own.
    const overrides = new Map([
      [`song:${songId(copy('flac').relPath)}`, { artist: 'Vicentico', album: ALBUM }],
    ]);
    for (const order of [
      [copy('mp3'), copy('flac')],
      [copy('flac'), copy('mp3')],
    ]) {
      const built = buildLibrary([...soloTracks(), collabTrack(), ...order], undefined, overrides);
      expect(built.albumFolds).toEqual([]);
      expect(built.blockedFolds.map((b) => b.reason)).toEqual(['track-collision']);
    }
  });

  it("checks a fold against the keys the album's canonical tracklist gives unindexed tracks", () => {
    // Track 2 has a title of its own, but the tracklist entry it matches is track 3's.
    const sameEntry = collabTrack({ title: 'Fuego Eterno' });
    const canonical = new Map([
      [BASE_ID, ['Creo que me enamoré', 'No Te Apartes de Mí', 'Fuego', 'La tormenta']],
    ]);
    const blocked = buildLibrary([...soloTracks(), sameEntry], canonical);
    expect(blocked.albumFolds).toEqual([]);
    expect(blocked.blockedFolds.map((b) => b.reason)).toEqual(['title-collision']);
    // A track matching an entry of its own still folds.
    const folded = buildLibrary([...soloTracks(), collabTrack()], canonical);
    expect(folded.albums.map((a) => [a.id, a.songCount])).toEqual([[BASE_ID, 4]]);
  });

  it('carries the folded track along when the base album is corrected', () => {
    const overrides = new Map([[BASE_ID, { album: 'Cinco', year: 2012 }]]);
    const built = buildLibrary([...soloTracks(), collabTrack()], undefined, overrides);
    expect(built.albums.map((a) => [a.name, a.songCount])).toEqual([['Cinco', 4]]);
  });

  it('collapses a duplicate file inside the fragment as it does in any album', () => {
    const twin = collabTrack({
      relPath: `${COLLAB}/${ALBUM}/02 - No Te Apartes de Mí.flac`,
      suffix: 'flac',
      bitRate: 900,
    });
    const built = buildLibrary([...soloTracks(), collabTrack(), twin]);
    expect(built.albums[0]!.songCount).toBe(4);
    expect(built.sameTrackDuplicates).toHaveLength(1);
  });
});

describe('LibraryScanner — folds across partial scans', () => {
  let musicDir: string;
  let db: Database;
  let scanner: LibraryScanner;

  beforeEach(() => {
    musicDir = mkdtempSync(join(tmpdir(), 'fold-test-'));
    db = new Database(':memory:');
    applySchema(db);
    scanner = new LibraryScanner(musicDir, db);
  });

  afterEach(() => {
    db.close();
    rmSync(musicDir, { recursive: true, force: true });
  });

  /** Put a track's placeholder on disk and its tags in the scan cache. */
  function put(t: ScannedTrack): void {
    const abs = join(musicDir, t.relPath);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, Buffer.alloc(8));
    const st = statSync(abs);
    saveScanCache(db, [{ ...t, size: st.size, mtimeMs: st.mtimeMs }]);
  }

  const albums = () =>
    db
      .query<{ id: string; artist: string; song_count: number }, []>(
        'SELECT id, artist, song_count FROM library_albums ORDER BY artist',
      )
      .all();
  const artists = () =>
    db
      .query<{ name: string }, []>('SELECT name FROM library_artists ORDER BY name')
      .all()
      .map((r) => r.name);
  const albumOf = (t: ScannedTrack) =>
    db
      .query<{ album_id: string }, [string]>('SELECT album_id FROM library_songs WHERE id = ?')
      .get(songId(t.relPath))?.album_id;

  const baseDir = () => join(musicDir, 'Vicentico', ALBUM);
  const fragmentDir = () => join(musicDir, COLLAB, ALBUM);
  const ONE_ALBUM = [{ id: BASE_ID, artist: 'Vicentico', song_count: 4 }];

  it('heals an album that was already split, on a full scan', async () => {
    // The state the bug left: two album rows and a second artist.
    soloTracks().forEach(put);
    put(collabTrack());
    db.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, song_count, synced_at)
       VALUES (?, ?, ?, ?, 1, 1)`,
      [FRAGMENT_ID, ALBUM, COLLAB, artistIdFor(COLLAB)],
    );
    db.run(`INSERT INTO library_artists (id, name, album_count, synced_at) VALUES (?, ?, 1, 1)`, [
      artistIdFor(COLLAB),
      COLLAB,
    ]);

    await scanner.scanFull();

    expect(albums()).toEqual(ONE_ALBUM);
    expect(artists()).toEqual(['Vicentico']);
  });

  it('does not un-fold when only the fragment folder is rescanned', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();

    await scanner.reconcileAlbums([fragmentDir()]);

    expect(albums()).toEqual(ONE_ALBUM);
    expect(albumOf(collabTrack())).toBe(BASE_ID);
    expect(artists()).toEqual(['Vicentico']);
  });

  it('does not un-fold when only the base folder is rescanned', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();

    await scanner.reconcileAlbums([baseDir()]);

    expect(albums()).toEqual(ONE_ALBUM);
    expect(albumOf(collabTrack())).toBe(BASE_ID);
  });

  it('folds a stored fragment as soon as its base album lands', async () => {
    put(collabTrack());
    await scanner.reconcileAlbums([fragmentDir()]);
    expect(albums()).toEqual([{ id: FRAGMENT_ID, artist: COLLAB, song_count: 1 }]);

    soloTracks().forEach(put);
    await scanner.reconcileAlbums([baseDir()]);

    expect(albums()).toEqual(ONE_ALBUM);
    expect(artists()).toEqual(['Vicentico']);
  });

  it('folds a fragment that lands after its base album', async () => {
    soloTracks().forEach(put);
    await scanner.reconcileAlbums([baseDir()]);

    put(collabTrack());
    await scanner.scanPaths([collabTrack().relPath]);

    expect(albums()).toEqual(ONE_ALBUM);
    expect(artists()).toEqual(['Vicentico']);
  });

  it('un-folds once the compound is marked one act, on a scoped re-bucket', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    expect(albums()).toEqual(ONE_ALBUM);

    upsertArtistIdentity(db, {
      artistKey: artistIdFor(COLLAB),
      rawName: COLLAB,
      decision: 'single',
      source: 'user',
    });
    await scanner.rebucketArtists([COLLAB]);

    expect(albums()).toEqual([
      { id: BASE_ID, artist: 'Vicentico', song_count: 3 },
      { id: FRAGMENT_ID, artist: COLLAB, song_count: 1 },
    ]);
  });

  it("keeps a fold through a fragment-folder rescan after the base album's correction", async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    setOverride(db, BASE_ID, { album: 'Cinco' }, { source: 'manual' });
    await scanner.scanFull();
    const cinco = albumIdFor('Vicentico', 'Cinco');
    expect(albums()).toEqual([{ id: cinco, artist: 'Vicentico', song_count: 4 }]);

    await scanner.reconcileAlbums([fragmentDir()]);

    expect(albums()).toEqual([{ id: cinco, artist: 'Vicentico', song_count: 4 }]);
    expect(albumOf(collabTrack())).toBe(cinco);
  });

  it('keeps a fold through a fragment-folder rescan after a corrected, aliased base', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    setOverride(db, BASE_ID, { artist: 'Vicentico Variant', album: 'Cinco' }, { source: 'manual' });
    upsertArtistAlias(db, {
      aliasNorm: 'vicentico variant',
      canonicalName: 'Vicentico Canonical',
      source: 'user',
    });
    await scanner.scanFull();
    const stored = albumIdFor('Vicentico Canonical', 'Cinco');
    expect(albumOf(collabTrack())).toBe(stored);

    await scanner.reconcileAlbums([fragmentDir()]);

    expect(albumOf(collabTrack())).toBe(stored);
  });

  it("un-folds when a new base track takes the fragment's number, on a base-folder rescan", async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    expect(albums()).toEqual(ONE_ALBUM);

    put(
      track({
        relPath: `Vicentico/${ALBUM}/02 - Otra.mp3`,
        artist: 'Vicentico',
        album: ALBUM,
        title: 'Otra',
        track: 2,
      }),
    );
    await scanner.reconcileAlbums([baseDir()]);

    expect(albums()).toEqual([
      { id: BASE_ID, artist: 'Vicentico', song_count: 4 },
      { id: FRAGMENT_ID, artist: COLLAB, song_count: 1 },
    ]);
  });

  it('keeps a fragment with two owners apart on a one-folder rescan', async () => {
    put(collabTrack());
    [5, 6].forEach((n) =>
      put(
        track({
          relPath: `Valeria Bertuccelli/${ALBUM}/0${n}.mp3`,
          artist: 'Valeria Bertuccelli',
          album: ALBUM,
          title: `Valeria ${n}`,
          track: n,
        }),
      ),
    );
    await scanner.scanFull();
    soloTracks().forEach(put);

    await scanner.reconcileAlbums([baseDir()]);

    expect(albumOf(collabTrack())).toBe(FRAGMENT_ID);
    expect(albums().map((a) => a.artist)).toContain(COLLAB);
  });

  it('finds the keeper of a duplicate file inside a folded fragment', async () => {
    const twin = collabTrack({
      relPath: `${COLLAB}/${ALBUM}/02 - No Te Apartes de Mí.flac`,
      suffix: 'flac',
      bitRate: 900,
    });
    soloTracks().forEach(put);
    put(collabTrack());
    put(twin);
    await scanner.scanFull();

    const dropped = collabTrack().relPath;
    expect(albumOf(twin)).toBe(BASE_ID);
    expect(albumOf(collabTrack())).toBeUndefined();
    expect(findSameAlbumKeepers(db, [dropped])).toEqual(new Map([[dropped, twin.relPath]]));
  });

  it('decides no fold on a full scan whose walk missed a folder', async () => {
    // Two owners keep the collaboration apart. With Valeria's folder unreadable a
    // scan would see one owner, fold it, and drop the starred fragment row.
    put(collabTrack());
    [5, 6].forEach((n) =>
      put(
        track({
          relPath: `Valeria Bertuccelli/${ALBUM}/0${n}.mp3`,
          artist: 'Valeria Bertuccelli',
          album: ALBUM,
          title: `Valeria ${n}`,
          track: n,
        }),
      ),
    );
    soloTracks().forEach(put);
    await scanner.scanFull();
    expect(albumOf(collabTrack())).toBe(FRAGMENT_ID);
    db.run(`UPDATE library_albums SET starred = '2026-01-01' WHERE id = ?`, [FRAGMENT_ID]);

    const unreadable = join(musicDir, 'Valeria Bertuccelli');
    const failingReaddir = (async (path: Parameters<typeof readdir>[0], options: unknown) => {
      if (String(path) === unreadable) {
        throw Object.assign(new Error(`EACCES: permission denied, scandir '${unreadable}'`), {
          code: 'EACCES',
        });
      }
      return readdir(path, options as { withFileTypes: true });
    }) as unknown as typeof readdir;
    await new LibraryScanner(musicDir, db, undefined, failingReaddir).scanFull();

    expect(albumOf(collabTrack())).toBe(FRAGMENT_ID);
    expect(
      db
        .query<{ starred: string | null }, [string]>(
          'SELECT starred FROM library_albums WHERE id = ?',
        )
        .get(FRAGMENT_ID)?.starred,
    ).toBe('2026-01-01');
  });

  /** A readdir that fails for one folder, as an unreadable share would. */
  const failingFor = (unreadable: string) =>
    (async (path: Parameters<typeof readdir>[0], options: unknown) => {
      if (String(path) === unreadable) {
        throw Object.assign(new Error(`EACCES: permission denied, scandir '${unreadable}'`), {
          code: 'EACCES',
        });
      }
      return readdir(path, options as { withFileTypes: true });
    }) as unknown as typeof readdir;

  /** A `stat` that fails with `code` for every file under `dir`. */
  const statFailingUnder = (dir: string, code: string) =>
    (async (path: Parameters<typeof stat>[0], ...rest: unknown[]) => {
      if (String(path).startsWith(dir + '/')) {
        throw Object.assign(new Error(`${code}: stat '${String(path)}'`), { code });
      }
      return (stat as (...a: unknown[]) => unknown)(path, ...rest);
    }) as unknown as typeof stat;

  it('decides and prunes nothing when a folder lists but its files fail stat', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    expect(albumOf(collabTrack())).toBe(BASE_ID);
    const partial = new LibraryScanner(
      musicDir,
      db,
      undefined,
      readdir,
      statFailingUnder(baseDir(), 'EACCES'),
    );

    await partial.reconcileAlbums([fragmentDir()]);

    // The base went unread, not missing: the fold stays, and so do its rows.
    expect(albumOf(collabTrack())).toBe(BASE_ID);
    for (const t of soloTracks()) expect(albumOf(t)).toBe(BASE_ID);
  });

  it('treats a file that vanished before stat as simply gone, not unread', async () => {
    soloTracks().forEach(put);
    await scanner.scanFull();
    put(collabTrack());
    const vanished = soloTracks()[1]!;
    const partial = new LibraryScanner(musicDir, db, undefined, readdir, (async (
      path: Parameters<typeof stat>[0],
      ...rest: unknown[]
    ) => {
      if (String(path).endsWith(vanished.relPath)) {
        throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      }
      return (stat as (...a: unknown[]) => unknown)(path, ...rest);
    }) as unknown as typeof stat);

    await partial.reconcileAlbums([fragmentDir()]);

    // Complete evidence, so the fold is decided.
    expect(albumOf(collabTrack())).toBe(BASE_ID);
  });

  it('skips the prune and pins folds when a full scan cannot stat a folder', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    const partial = new LibraryScanner(
      musicDir,
      db,
      undefined,
      readdir,
      statFailingUnder(baseDir(), 'EACCES'),
    );

    await partial.scanFull();

    expect(albumOf(collabTrack())).toBe(BASE_ID);
    for (const t of soloTracks()) expect(albumOf(t)).toBe(BASE_ID);
  });

  it("prunes a fragment's deleted track when the reconcile folds the rest away", async () => {
    const five = collabTrack({
      relPath: `${COLLAB}/${ALBUM}/05 - Otra.mp3`,
      title: 'Otra',
      track: 5,
    });
    put(collabTrack());
    put(five);
    await scanner.scanFull();
    expect(albumOf(five)).toBe(FRAGMENT_ID);
    rmSync(join(musicDir, five.relPath));
    // The base lands; its scan folds what is left of the fragment.
    soloTracks().forEach(put);
    await scanner.scanPaths(soloTracks().map((t) => t.relPath));

    await scanner.reconcileAlbums([fragmentDir()]);

    expect(albumOf(collabTrack())).toBe(BASE_ID);
    expect(albumOf(five)).toBeUndefined();
    expect(albums()).toEqual(ONE_ALBUM);
  });

  it('applies a re-bucket to what it can place when a folder goes unread', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    const partial = new LibraryScanner(musicDir, db, undefined, failingFor(baseDir()));

    const result = await partial.rebucketArtists(['Vicentico']);

    expect(result.complete).toBe(false);
    expect(result.songs).toBe(3);
    // The folded track was decided otherwise: it keeps its row, and its album its links.
    expect(albumOf(collabTrack())).toBe(BASE_ID);
    expect(
      db
        .query<{ n: number }, [string]>(
          'SELECT COUNT(*) AS n FROM library_album_artists WHERE album_id = ?',
        )
        .get(BASE_ID)!.n,
    ).toBeGreaterThan(0);
  });

  it('keeps the links of an album a re-bucket could not read', async () => {
    soloTracks().forEach(put);
    // Another act's album with a Vicentico feature: in the re-bucket's scope.
    const guest = track({
      relPath: 'Other/Record/01 - Duet.mp3',
      artist: 'Other feat. Vicentico',
      albumArtist: 'Other',
      album: 'Record',
      title: 'Duet',
      track: 1,
    });
    put(guest);
    await scanner.scanFull();
    const guestAlbum = albumOf(guest)!;
    const links = () =>
      db
        .query<{ artist_id: string }, [string]>(
          'SELECT artist_id FROM library_album_artists WHERE album_id = ? ORDER BY artist_id',
        )
        .all(guestAlbum);
    const before = links();
    expect(before.length).toBeGreaterThan(0);
    const partial = new LibraryScanner(
      musicDir,
      db,
      undefined,
      readdir,
      statFailingUnder(join(musicDir, 'Other'), 'EACCES'),
    );

    const result = await partial.rebucketArtists(['Vicentico']);

    expect(result.complete).toBe(false);
    expect(albumOf(guest)).toBe(guestAlbum);
    // Unread is not emptied: its album stays in its artists' lists.
    expect(links()).toEqual(before);
  });

  it('never folds a curated fragment away on a partial scan; a full scan still does', async () => {
    put(collabTrack());
    await scanner.scanFull();
    expect(albumOf(collabTrack())).toBe(FRAGMENT_ID);
    db.run('UPDATE library_albums SET starred = ? WHERE id = ?', [
      '2026-01-02T00:00:00Z',
      FRAGMENT_ID,
    ]);
    soloTracks().forEach(put);

    await scanner.scanPaths(soloTracks().map((t) => t.relPath));
    await scanner.reconcileAlbums([baseDir(), fragmentDir()]);

    // A second owner on disk could be unindexed: only a full scan sees them all.
    expect(albumOf(collabTrack())).toBe(FRAGMENT_ID);

    await scanner.scanFull();

    expect(albumOf(collabTrack())).toBe(BASE_ID);
  });

  it('prunes a reconcile when a stored sibling folder has vanished entirely', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    // A stale stored sibling: an album with the same title whose folder is gone.
    const stale = track({
      relPath: `Vicentico (old)/${ALBUM}/09 - Vieja.mp3`,
      artist: 'Vicentico',
      album: ALBUM,
      title: 'Vieja',
      track: 9,
    });
    put(stale);
    await scanner.scanPaths([stale.relPath]);
    rmSync(join(musicDir, 'Vicentico (old)'), { recursive: true, force: true });
    const deleted = soloTracks()[2]!;
    rmSync(join(musicDir, deleted.relPath));

    await scanner.reconcileAlbums([baseDir()]);

    expect(albumOf(deleted)).toBeUndefined();
    expect(albumOf(stale)).toBeUndefined();
    expect(albumOf(collabTrack())).toBe(BASE_ID);
  });

  it('prunes nothing when the music root itself is missing', async () => {
    soloTracks().forEach(put);
    await scanner.scanFull();
    rmSync(musicDir, { recursive: true, force: true });

    await scanner.scanFull();

    for (const t of soloTracks()) expect(albumOf(t)).toBe(BASE_ID);
  });

  it('reports a re-bucket incomplete, and changes nothing, when the music root is missing', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    rmSync(musicDir, { recursive: true, force: true });

    const result = await scanner.rebucketArtists(['Vicentico']);

    expect(result.complete).toBe(false);
    for (const t of [...soloTracks(), collabTrack()]) expect(albumOf(t)).toBe(BASE_ID);
  });

  it('decides no fold on an incremental scan when the music root is missing', async () => {
    put(collabTrack());
    await scanner.scanFull();
    soloTracks().forEach(put);
    await scanner.scanPaths(soloTracks().map((t) => t.relPath));
    expect(albumOf(collabTrack())).toBe(BASE_ID);
    rmSync(musicDir, { recursive: true, force: true });

    await scanner.scanPaths([collabTrack().relPath]);

    expect(albumOf(collabTrack())).toBe(BASE_ID);
    expect(albums()).toEqual(ONE_ALBUM);
  });

  it("merges, not replaces, a partly rebuilt album's links on incomplete evidence", async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    // A credit only the fragment's song carries, as far as the build can tell.
    const extra = artistIdFor('Valeria Bertuccelli');
    db.run(
      `INSERT OR IGNORE INTO library_album_artists (album_id, artist_id, role, position)
       VALUES (?, ?, 'featured', 9)`,
      [BASE_ID, extra],
    );
    const linked = () =>
      db
        .query<{ n: number }, [string, string]>(
          'SELECT COUNT(*) AS n FROM library_album_artists WHERE album_id = ? AND artist_id = ?',
        )
        .get(BASE_ID, extra)!.n;

    const partial = new LibraryScanner(musicDir, db, undefined, failingFor(fragmentDir()));
    expect((await partial.rebucketArtists(['Vicentico'])).complete).toBe(false);
    expect(linked()).toBe(1);

    // With every song read, the build's links are the truth again.
    expect((await scanner.rebucketArtists(['Vicentico'])).complete).toBe(true);
    expect(linked()).toBe(0);
  });

  it("keeps a partly rebuilt album's links on an incomplete full scan", async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    const extra = artistIdFor('Valeria Bertuccelli');
    db.run(
      `INSERT OR IGNORE INTO library_album_artists (album_id, artist_id, role, position)
       VALUES (?, ?, 'featured', 9)`,
      [BASE_ID, extra],
    );
    const linked = () =>
      db
        .query<{ n: number }, [string, string]>(
          'SELECT COUNT(*) AS n FROM library_album_artists WHERE album_id = ? AND artist_id = ?',
        )
        .get(BASE_ID, extra)!.n;

    await new LibraryScanner(musicDir, db, undefined, failingFor(fragmentDir())).scanFull();
    expect(linked()).toBe(1);

    await scanner.scanFull();
    expect(linked()).toBe(0);
  });

  it('keeps a fold in effect when an unrelated folder goes unread on a full scan', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    put(
      track({
        relPath: 'Other/Record/01.mp3',
        artist: 'Other',
        album: 'Record',
        title: 'x',
        track: 1,
      }),
    );
    await scanner.scanFull();
    expect(albumOf(collabTrack())).toBe(BASE_ID);

    await new LibraryScanner(
      musicDir,
      db,
      undefined,
      failingFor(join(musicDir, 'Other')),
    ).scanFull();

    expect(albumOf(collabTrack())).toBe(BASE_ID);
    expect(albums().find((a) => a.id === FRAGMENT_ID)).toBeUndefined();
  });

  it('decides no new fold on a reconcile that could not read an owner folder', async () => {
    put(collabTrack());
    [5, 6].forEach((n) =>
      put(
        track({
          relPath: `Valeria Bertuccelli/${ALBUM}/0${n}.mp3`,
          artist: 'Valeria Bertuccelli',
          album: ALBUM,
          title: `Valeria ${n}`,
          track: n,
        }),
      ),
    );
    soloTracks().forEach(put);
    await scanner.scanFull();
    // Two owners, so the full scan keeps it apart.
    expect(albumOf(collabTrack())).toBe(FRAGMENT_ID);
    db.run(`UPDATE library_albums SET starred = '2026-01-01' WHERE id = ?`, [FRAGMENT_ID]);

    const partial = new LibraryScanner(
      musicDir,
      db,
      undefined,
      failingFor(join(musicDir, 'Valeria Bertuccelli', ALBUM)),
    );
    await partial.reconcileAlbums([baseDir()]);

    expect(albumOf(collabTrack())).toBe(FRAGMENT_ID);
    expect(
      db
        .query<{ starred: string | null }, [string]>(
          'SELECT starred FROM library_albums WHERE id = ?',
        )
        .get(FRAGMENT_ID)?.starred,
    ).toBe('2026-01-01');
  });

  it('keeps a fold on its base when that base folder goes unread, even with a second owner now readable', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    expect(albumOf(collabTrack())).toBe(BASE_ID);
    // Valeria's album arrives; with Vicentico's folder unread she is the only owner in sight.
    [5, 6].forEach((n) =>
      put(
        track({
          relPath: `Valeria Bertuccelli/${ALBUM}/0${n}.mp3`,
          artist: 'Valeria Bertuccelli',
          album: ALBUM,
          title: `Valeria ${n}`,
          track: n,
        }),
      ),
    );

    await new LibraryScanner(musicDir, db, undefined, failingFor(baseDir())).scanFull();

    expect(albumOf(collabTrack())).toBe(BASE_ID);
  });

  it('never lets a retag on partial evidence fold a fragment that was kept apart', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    [5, 6].forEach((n) =>
      put(
        track({
          relPath: `Valeria Bertuccelli/${ALBUM}/0${n}.mp3`,
          artist: 'Valeria Bertuccelli',
          album: ALBUM,
          title: `Valeria ${n}`,
          track: n,
        }),
      ),
    );
    put(
      track({
        relPath: 'Z/Other/07 - Moved.mp3',
        artist: 'Z',
        album: 'Other',
        title: 'Moved',
        track: 7,
      }),
    );
    await scanner.scanFull();
    expect(albumOf(collabTrack())).toBe(FRAGMENT_ID);
    db.run(`UPDATE library_albums SET starred = '2026-01-01' WHERE id = ?`, [FRAGMENT_ID]);
    // `Moved` is retagged into the collaboration, then a scan cannot read Valeria's folder.
    put(
      track({
        relPath: 'Z/Other/07 - Moved.mp3',
        artist: COLLAB,
        album: ALBUM,
        title: 'Moved',
        track: 7,
      }),
    );

    await new LibraryScanner(
      musicDir,
      db,
      undefined,
      failingFor(join(musicDir, 'Valeria Bertuccelli', ALBUM)),
    ).scanFull();

    expect(albumOf(collabTrack())).toBe(FRAGMENT_ID);
    expect(
      db
        .query<{ starred: string | null }, [string]>(
          'SELECT starred FROM library_albums WHERE id = ?',
        )
        .get(FRAGMENT_ID)?.starred,
    ).toBe('2026-01-01');
  });

  it('indexes a landed download but decides and prunes nothing when a reconcile cannot read a sibling folder', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    [5, 6].forEach((n) =>
      put(
        track({
          relPath: `Valeria Bertuccelli/${ALBUM}/0${n}.mp3`,
          artist: 'Valeria Bertuccelli',
          album: ALBUM,
          title: `Valeria ${n}`,
          track: n,
        }),
      ),
    );
    await scanner.scanFull();
    const before = db
      .query<{ id: string; album_id: string }, []>(
        'SELECT id, album_id FROM library_songs ORDER BY id',
      )
      .all();
    // A new base track lands, but a sibling folder the decision depends on is unreadable.
    const added = track({
      relPath: `Vicentico/${ALBUM}/05 - Nueva.mp3`,
      artist: 'Vicentico',
      album: ALBUM,
      title: 'Nueva',
      track: 5,
    });
    put(added);
    // And a stored file is missing: an incomplete walk cannot prove it gone.
    rmSync(join(musicDir, soloTracks()[1]!.relPath));
    const partial = new LibraryScanner(
      musicDir,
      db,
      undefined,
      failingFor(join(musicDir, 'Valeria Bertuccelli', ALBUM)),
    );

    await partial.reconcileAlbums([baseDir()]);
    // The download that landed is indexed — the acquisition seam counts on its rows...
    expect(albumOf(added)).toBe(albumOf(soloTracks()[0]!));
    // ...and nothing stored moves or goes: no fold is decided, nothing is pruned.
    const stored = new Set(before.map((r) => r.id));
    expect(
      db
        .query<{ id: string; album_id: string }, []>(
          'SELECT id, album_id FROM library_songs ORDER BY id',
        )
        .all()
        .filter((r) => stored.has(r.id)),
    ).toEqual(before);
    // The failure is the reconcile's own: the scanner's shared record stays clean.
    expect((partial as unknown as { unreadableDirs: string[] }).unreadableDirs).toEqual([]);
  });

  it('prunes a deleted song even when every requested file lost to a copy elsewhere', async () => {
    const shared = (dir: string, suffix: string, bitRate: number) =>
      track({
        relPath: `Artist/${dir}/01 - Shared.${suffix}`,
        artist: 'Artist',
        album: 'E',
        title: 'Shared',
        track: 1,
        suffix,
        bitRate,
      });
    put(shared('E', 'mp3', 320));
    put(shared('E-deluxe', 'flac', 900));
    const gone = track({
      relPath: 'Artist/E/02 - Gone.mp3',
      artist: 'Artist',
      album: 'E',
      title: 'Gone',
      track: 2,
    });
    put(gone);
    await scanner.scanFull();
    expect(albumOf(gone)).toBe(albumIdFor('Artist', 'E'));
    rmSync(join(musicDir, gone.relPath));

    await scanner.reconcileAlbums([join(musicDir, 'Artist', 'E')]);

    expect(albumOf(gone)).toBeUndefined();
  });

  it("never prunes the base's other folders when a requested fragment folds into it", async () => {
    soloTracks().forEach(put);
    await scanner.scanFull();
    put(collabTrack());
    // A base file goes missing in a folder this reconcile was not asked about.
    const elsewhere = soloTracks()[1]!;
    rmSync(join(musicDir, elsewhere.relPath));

    await scanner.reconcileAlbums([fragmentDir()]);

    expect(albumOf(collabTrack())).toBe(BASE_ID);
    expect(albumOf(elsewhere)).toBe(BASE_ID);
  });

  it('never prunes an album a reconcile only pulled in to plan folds', async () => {
    soloTracks().forEach(put);
    put(collabTrack());
    [5, 6].forEach((n) =>
      put(
        track({
          relPath: `Valeria Bertuccelli/${ALBUM}/0${n}.mp3`,
          artist: 'Valeria Bertuccelli',
          album: ALBUM,
          title: `Valeria ${n}`,
          track: n,
        }),
      ),
    );
    await scanner.scanFull();
    const gone = `Valeria Bertuccelli/${ALBUM}/05.mp3`;
    rmSync(join(musicDir, gone));

    await scanner.reconcileAlbums([baseDir()]);

    // Valeria's album was read only as a sibling; its own folder was never reconciled.
    expect(db.query('SELECT 1 FROM library_songs WHERE path = ?').get(gone)).not.toBeNull();
  });

  it('follows a chain of collaborations to every owner, however long', async () => {
    // Reaching `Delta` from `Alpha & Bravo` takes five rounds of discovery.
    const song = (artist: string, n: number) =>
      track({
        relPath: `${artist}/${ALBUM}/0${n}.mp3`,
        artist,
        album: ALBUM,
        title: `${artist} ${n}`,
        track: n,
      });
    const charlieAndDelta = song('Charlie & Delta', 9);
    [
      song('Alpha', 1),
      song('Alpha', 2),
      song('Bravo', 3),
      song('Bravo', 4),
      song('Charlie', 5),
      song('Charlie', 6),
      song('Delta', 7),
      song('Delta', 8),
      song('Alpha & Bravo', 1),
      song('Alpha & Charlie', 1),
      charlieAndDelta,
    ].forEach(put);
    await scanner.scanFull();
    expect(albumOf(charlieAndDelta)).toBe(albumIdFor('Charlie & Delta', ALBUM));

    await scanner.reconcileAlbums([join(musicDir, 'Alpha & Bravo', ALBUM)]);

    expect(albumOf(charlieAndDelta)).toBe(albumIdFor('Charlie & Delta', ALBUM));
  });

  it('finds the keeper of a folded duplicate after the base album is corrected', async () => {
    const twin = collabTrack({
      relPath: `${COLLAB}/${ALBUM}/02 - No Te Apartes de Mí.flac`,
      suffix: 'flac',
      bitRate: 900,
    });
    soloTracks().forEach(put);
    put(collabTrack());
    put(twin);
    setOverride(db, BASE_ID, { album: 'Cinco' }, { source: 'manual' });
    await scanner.scanFull();

    const dropped = collabTrack().relPath;
    expect(albumOf(twin)).toBe(albumIdFor('Vicentico', 'Cinco'));
    expect(findSameAlbumKeepers(db, [dropped])).toEqual(new Map([[dropped, twin.relPath]]));
  });

  it('finds a folded keeper in another folder after the base album is corrected', async () => {
    const elsewhere = collabTrack({
      relPath: `${COLLAB}/Extra/02 - No Te Apartes de Mí.flac`,
      suffix: 'flac',
      bitRate: 900,
    });
    soloTracks().forEach(put);
    put(collabTrack());
    put(elsewhere);
    setOverride(db, BASE_ID, { album: 'Cinco' }, { source: 'manual' });
    await scanner.scanFull();

    const dropped = collabTrack().relPath;
    expect(albumOf(elsewhere)).toBe(albumIdFor('Vicentico', 'Cinco'));
    expect(findSameAlbumKeepers(db, [dropped])).toEqual(new Map([[dropped, elsewhere.relPath]]));
  });

  it('never takes a keeper from a stored album id the current plan no longer folds into', async () => {
    // Folded on the last scan. Since then a new base track took the fragment's
    // number, so the plan now keeps the fragment apart. The fragment's twin is
    // still indexed under the base id, which must not make it the base's keeper.
    soloTracks().forEach(put);
    put(collabTrack());
    await scanner.scanFull();
    expect(albumOf(collabTrack())).toBe(BASE_ID);
    const newBase = track({
      relPath: `Vicentico/${ALBUM}/02 - No Te Apartes de Mí.flac`,
      artist: 'Vicentico',
      album: ALBUM,
      title: 'No Te Apartes de Mí (feat. Valeria Bertuccelli)',
      track: 2,
      suffix: 'flac',
    });
    put(newBase);

    expect(findSameAlbumKeepers(db, [newBase.relPath])).toEqual(new Map());
  });

  it('plans keeper folds from live files only, not a cache row for a deleted file', async () => {
    const twin = collabTrack({
      relPath: `${COLLAB}/${ALBUM}/02 - No Te Apartes de Mí.flac`,
      suffix: 'flac',
      bitRate: 900,
    });
    soloTracks().forEach(put);
    put(collabTrack());
    put(twin);
    await scanner.scanFull();
    // A cached track whose file is gone, numbered like a base track: if it took
    // part, the fold would be blocked and the keeper missed.
    saveScanCache(db, [
      collabTrack({ relPath: `${COLLAB}/${ALBUM}/03 - Ghost.mp3`, title: 'Ghost', track: 3 }),
    ]);

    const dropped = collabTrack().relPath;
    expect(findSameAlbumKeepers(db, [dropped])).toEqual(new Map([[dropped, twin.relPath]]));
  });

  it('never takes a keeper, or a fold input, from an indexed file gone from disk', async () => {
    const twin = collabTrack({
      relPath: `${COLLAB}/${ALBUM}/02 - No Te Apartes de Mí.flac`,
      suffix: 'flac',
      bitRate: 900,
    });
    soloTracks().forEach(put);
    put(collabTrack());
    put(twin);
    await scanner.scanFull();
    // The keeper's file is deleted; its row stays until the next prune.
    rmSync(join(musicDir, twin.relPath));
    const onDisk = new Set([...soloTracks().map((t) => t.relPath), collabTrack().relPath]);

    const dropped = collabTrack().relPath;
    expect(findSameAlbumKeepers(db, [dropped], onDisk)).toEqual(new Map());
    expect(findSameAlbumKeepers(db, [dropped])).toEqual(new Map([[dropped, twin.relPath]]));
  });

  it('keeps blocking a fold on a base-folder rescan when a dropped duplicate holds another number', async () => {
    soloTracks().forEach(put);
    put(collabTrack({ track: 2 }));
    put(
      collabTrack({
        relPath: `${COLLAB}/${ALBUM}/05 - No Te Apartes de Mí.flac`,
        suffix: 'flac',
        bitRate: 900,
        track: 5,
      }),
    );
    await scanner.scanFull();
    expect(albums().map((a) => a.artist)).toContain(COLLAB);

    await scanner.reconcileAlbums([baseDir()]);

    expect(albums().map((a) => a.artist)).toContain(COLLAB);
    expect(albums().find((a) => a.id === BASE_ID)?.song_count).toBe(3);
  });

  it('never takes a keeper from a same-title album when the fold was blocked', async () => {
    // Band B owns a 'Greatest Hits' numbered from 1, so `Band A & Band B`'s own
    // 'Greatest Hits' collides and stays apart. A Band B song shares its folder.
    const hits = (artist: string, dir: string, n: number, title: string) =>
      track({
        relPath: `${dir}/0${n} - ${title}.mp3`,
        artist,
        album: 'Greatest Hits',
        title,
        track: n,
      });
    put(hits('Band B', 'Band B/Greatest Hits', 1, 'Opener'));
    put(hits('Band B', 'Band B/Greatest Hits', 2, 'Second'));
    put(hits('Band B', 'Band B/Greatest Hits', 3, 'Shared Song'));
    put(hits('Band A & Band B', 'Mixed', 1, 'Duet'));
    put(hits('Band B', 'Mixed', 4, 'Mixed Only'));
    await scanner.scanFull();
    const loose = hits('Band A & Band B', 'Mixed', 3, 'Shared Song');
    saveScanCache(db, [loose]);

    expect(findSameAlbumKeepers(db, [loose.relPath])).toEqual(new Map());
  });

  it('never takes a keeper through a neighbour a song override moved on its own', async () => {
    // `Moved` sits in the fragment's folder but is moved alone to `Rarezas`, an
    // album that holds a `Shared` track. The unindexed `Shared` beside it is
    // still the fragment's, so `Rarezas` is not its album.
    const own = (n: number, title: string, album = ALBUM, dir = `${COLLAB}/${ALBUM}`) =>
      track({ relPath: `${dir}/0${n} - ${title}.mp3`, artist: COLLAB, album, title, track: n });
    const moved = own(5, 'Moved');
    put(own(2, 'No te apartes'));
    put(moved);
    put(own(1, 'Shared', 'Rarezas', `${COLLAB}/Rarezas`));
    setSongAlbumOverride(db, songId(moved.relPath), { album: 'Rarezas' });
    await scanner.scanFull();
    expect(albumOf(moved)).toBe(albumIdFor(COLLAB, 'Rarezas'));
    const loose = own(7, 'Shared');
    saveScanCache(db, [loose]);

    expect(findSameAlbumKeepers(db, [loose.relPath])).toEqual(new Map());
  });

  it('never takes a keeper from another album that shares the folder', async () => {
    put(
      track({
        relPath: 'Shared/Other.mp3',
        artist: 'Band B',
        album: 'B Side',
        title: 'Missing',
        track: 1,
      }),
    );
    await scanner.scanFull();
    const loose = track({
      relPath: 'Shared/Missing.mp3',
      artist: 'Band A',
      album: 'A Side',
      title: 'Missing',
      track: 1,
    });
    saveScanCache(db, [loose]);

    expect(findSameAlbumKeepers(db, [loose.relPath])).toEqual(new Map());
  });
});
