import { describe, expect, it } from 'bun:test';
import { Database } from 'bun:sqlite';
import { applySchema } from '../db.js';
import {
  buildLibrary,
  albumIdFor,
  artistIdFor,
  songId,
  type ScannedTrack,
} from '../services/library-scanner.js';
import { emptyAuthority } from '../services/artist-identity-store.js';
import { compareCredits, loadStored, type StoredLibrary } from './joint-credits-dry-run.js';

function track(p: Partial<ScannedTrack> & { relPath: string }): ScannedTrack {
  return {
    size: 1,
    mtimeMs: 1,
    suffix: 'opus',
    contentType: 'audio/ogg',
    duration: 200,
    bitRate: 128,
    ...p,
  };
}

const solo = track({
  relPath: 'G/E/01.opus',
  artist: 'Gramatik',
  albumArtist: 'Gramatik',
  album: 'E',
  title: 'Solo',
});
const duet = track({
  relPath: 'G/E/02.opus',
  artist: 'Gramatik/Luxas',
  albumArtist: 'Gramatik',
  album: 'E',
  title: 'Duet',
});
const built = buildLibrary([solo, duet]);
const id = (path: string) => built.songs.find((s) => s.path === path)!.id;
const album = built.songs[0]!.albumId;
const gramatik = artistIdFor('Gramatik');

const stored = (over: Partial<StoredLibrary> = {}): StoredLibrary => ({
  songs: [
    { id: id(solo.relPath), artist: 'Gramatik', albumId: album },
    { id: id(duet.relPath), artist: 'Gramatik/Luxas', albumId: album },
  ],
  songLinks: [
    { songId: id(solo.relPath), artistId: gramatik },
    { songId: id(duet.relPath), artistId: gramatik },
  ],
  artists: [
    {
      id: gramatik,
      name: 'Gramatik',
      albumCount: 1,
      hidden: 0,
      splitCompound: 0,
      fragmentOf: null,
      starred: null,
      manualOverride: 0,
    },
  ],
  ...over,
});

describe('compareCredits', () => {
  it('lists a credit that gains links, with its names before and after', () => {
    const report = compareCredits(built, stored());
    expect(report.songs).toMatchObject({
      total: 2,
      creditsChanged: 1,
      albumChanged: 0,
      missing: 0,
    });
    expect(report.changes).toEqual([
      { credit: 'Gramatik/Luxas', songs: 1, before: ['Gramatik'], after: ['Gramatik', 'Luxas'] },
    ]);
  });

  it('does not report a repeated name, which the database collapses to one link', () => {
    const once = compareCredits(
      { ...built, songArtists: [...built.songArtists, ...built.songArtists] },
      stored(),
    );
    expect(once.songs.creditsChanged).toBe(1);
    expect(once.changes[0]!.after).toEqual(['Gramatik', 'Luxas']);
  });

  it('counts new artists, separating guests the grid will not show', () => {
    const report = compareCredits(built, stored());
    expect(report.artists).toMatchObject({ added: 1, addedGuests: 1, newlyHidden: 0 });
    expect(report.addedNames).toEqual(['Luxas']);
    expect(report.grid).toEqual({ before: 1, after: 1 });
  });

  it('surfaces any album id that would move', () => {
    const report = compareCredits(
      built,
      stored({ songs: [{ id: id(solo.relPath), artist: 'Gramatik', albumId: 'other' }] }),
    );
    expect(report.songs.albumChanged).toBe(1);
  });

  it('names a removed artist row, and any curation it carries', () => {
    const gone = {
      id: 'gone',
      name: 'Gone/Name',
      albumCount: 1,
      hidden: 0,
      splitCompound: 0,
      fragmentOf: null,
      starred: '2026-01-01',
      manualOverride: 0,
    };
    const base = stored();
    const report = compareCredits(built, { ...base, artists: [...base.artists, gone] });
    expect(report.artists.removed).toBe(1);
    expect(report.removedCurated).toEqual(['Gone/Name']);
  });
});

describe('compareCredits — album folds', () => {
  const COLLAB = 'Vicentico & Valeria Bertuccelli';
  const song = (n: number, artist: string) =>
    track({
      relPath: `${artist}/Vicentico 5/0${n}.opus`,
      artist,
      album: 'Vicentico 5',
      title: `Track ${n}`,
      track: n,
    });
  const folded = buildLibrary([song(1, 'Vicentico'), song(3, 'Vicentico'), song(2, COLLAB)]);
  const fragmentId = albumIdFor(COLLAB, 'Vicentico 5');
  const empty: StoredLibrary = { songs: [], songLinks: [], artists: [] };
  const albumRow = (over: Partial<NonNullable<StoredLibrary['albums']>[number]> = {}) => ({
    id: fragmentId,
    starred: null,
    manualOverride: 0,
    hasArtwork: 0,
    userStars: 0,
    openFlags: 0,
    ...over,
  });

  it('lists an album the fold moves, and whether a row goes with it', () => {
    const fresh = compareCredits(folded, empty);
    expect(fresh.albumFolds).toEqual([
      {
        album: 'Vicentico 5',
        fromAlbumId: fragmentId,
        fromArtist: COLLAB,
        fromTracks: 1,
        toAlbumId: albumIdFor('Vicentico', 'Vicentico 5'),
        toArtist: 'Vicentico',
        toAlbum: 'Vicentico 5',
        toTracks: 2,
        removesRow: false,
        curation: [],
        removedRows: [],
      },
    ]);
    const split = compareCredits(folded, { ...empty, albums: [albumRow()] });
    expect(split.albumFolds[0]).toMatchObject({ removesRow: true, curation: [] });
  });

  it('names what a person attached to a row the fold removes', () => {
    const report = compareCredits(folded, {
      ...empty,
      albums: [albumRow({ starred: '2026-01-01', hasArtwork: 1, userStars: 2, openFlags: 1 })],
    });
    expect(report.albumFolds[0]!.curation).toEqual([
      'starred',
      'artwork',
      'user stars: 2',
      'open flags: 1',
    ]);
  });

  it('reports where the tracks land after the base album is corrected', () => {
    const corrected = buildLibrary(
      [song(1, 'Vicentico'), song(3, 'Vicentico'), song(2, COLLAB)],
      undefined,
      new Map([[albumIdFor('Vicentico', 'Vicentico 5'), { album: 'Cinco' }]]),
    );
    expect(compareCredits(corrected, empty).albumFolds[0]).toMatchObject({
      toAlbumId: albumIdFor('Vicentico', 'Cinco'),
      toAlbum: 'Cinco',
    });
  });

  it("finds an aliased fragment's stored row and its curation", () => {
    const authority = {
      ...emptyAuthority(),
      aliases: new Map([['vicentico & valeria bertuccelli', 'Vicentico & Valeria B.']]),
    };
    const aliased = buildLibrary(
      [song(1, 'Vicentico'), song(3, 'Vicentico'), song(2, COLLAB)],
      undefined,
      undefined,
      authority,
    );
    const rowId = albumIdFor('Vicentico & Valeria B.', 'Vicentico 5');
    const report = compareCredits(aliased, {
      ...empty,
      albums: [albumRow({ id: rowId, starred: '2026-01-01' })],
    });
    expect(report.albumFolds[0]).toMatchObject({
      fromAlbumId: rowId,
      removesRow: true,
      curation: ['starred'],
    });
  });

  it('reports no loss when the fragment is aliased onto the base and shares its row', () => {
    const authority = {
      ...emptyAuthority(),
      aliases: new Map([['vicentico & valeria bertuccelli', 'Vicentico']]),
    };
    const merged = buildLibrary(
      [song(1, 'Vicentico'), song(3, 'Vicentico'), song(2, COLLAB)],
      undefined,
      undefined,
      authority,
    );
    const baseId = albumIdFor('Vicentico', 'Vicentico 5');
    const report = compareCredits(merged, {
      ...empty,
      albums: [albumRow({ id: baseId, starred: '2026-01-01' })],
    });
    expect(report.albumFolds[0]).toMatchObject({ removesRow: false, curation: [] });
  });

  it('reports the old fragment row as removed when an alias since the scan maps it onto the base', () => {
    // The last scan stored the collaboration on its own row. An alias added since
    // maps it onto the base, so the build's own id for it is the base row, which
    // stays; the old row is what goes, with its star.
    const authority = {
      ...emptyAuthority(),
      aliases: new Map([['vicentico & valeria bertuccelli', 'Vicentico']]),
    };
    const merged = buildLibrary(
      [song(1, 'Vicentico'), song(3, 'Vicentico'), song(2, COLLAB)],
      undefined,
      undefined,
      authority,
    );
    const collabSong = merged.songs.find((x) => x.track === 2)!.id;
    const report = compareCredits(merged, {
      ...empty,
      songs: [{ id: collabSong, artist: COLLAB, albumId: fragmentId }],
      albums: [albumRow({ starred: '2026-01-01' })],
    });
    expect(report.albumFolds[0]).toMatchObject({
      fromAlbumId: fragmentId,
      removesRow: true,
      curation: ['starred'],
    });
  });

  it('finds the row a dropped duplicate of the fragment is stored under', () => {
    // The fragment's MP3 was indexed on its own row; a better FLAC copy now wins
    // selection, so only the MP3 knows that row. It is still reported.
    const mp3 = song(2, COLLAB);
    const flac = track({
      ...mp3,
      relPath: mp3.relPath.replace('.opus', '.flac'),
      suffix: 'flac',
      bitRate: 900,
    });
    const built = buildLibrary([song(1, 'Vicentico'), song(3, 'Vicentico'), mp3, flac]);
    const oldRow = 'old-fragment-row';
    const report = compareCredits(built, {
      ...empty,
      songs: [{ id: songId(mp3.relPath), artist: COLLAB, albumId: oldRow }],
      albums: [albumRow({ id: oldRow, starred: '2026-01-01' })],
    });
    expect(report.albumFolds[0]).toMatchObject({ removesRow: true, curation: ['starred'] });
  });

  it('lists each removed row on its own, with its own curation', () => {
    const one = song(2, COLLAB);
    const two = song(4, COLLAB);
    const built = buildLibrary([
      song(1, 'Vicentico'),
      song(3, 'Vicentico'),
      song(5, 'Vicentico'),
      one,
      two,
    ]);
    const report = compareCredits(built, {
      ...empty,
      songs: [
        { id: songId(one.relPath), artist: COLLAB, albumId: 'row-a' },
        { id: songId(two.relPath), artist: COLLAB, albumId: 'row-b' },
      ],
      albums: [
        albumRow({ id: 'row-a', starred: '2026-01-01' }),
        albumRow({ id: 'row-b', hasArtwork: 1 }),
      ],
    });
    expect(report.albumFolds[0]!.removedRows).toEqual([
      { id: 'row-a', curation: ['starred'] },
      { id: 'row-b', curation: ['artwork'] },
    ]);
  });

  it('lists a fragment a guard kept apart, with the reason', () => {
    const apart = buildLibrary([song(1, 'Vicentico'), song(3, 'Vicentico'), song(1, COLLAB)]);
    const report = compareCredits(apart, empty);
    expect(report.albumFolds).toEqual([]);
    expect(report.blockedFolds.map((b) => [b.artist, b.reason, b.toArtist])).toEqual([
      [COLLAB, 'track-collision', 'Vicentico'],
    ]);
  });

  it('reads the stored album rows and their curation from a real schema', () => {
    const db = new Database(':memory:');
    applySchema(db);
    db.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, starred, synced_at)
       VALUES (?, 'Vicentico 5', ?, 'a', '2026-01-01', 1)`,
      [fragmentId, COLLAB],
    );
    db.run(
      `INSERT INTO library_artwork (id, kind, cover_url, updated_at) VALUES (?, 'album', 'u', 1)`,
      [fragmentId],
    );
    db.run(
      `INSERT INTO curation_flags (target_kind, target_id, reason, created_by, created_at)
       VALUES ('album', ?, 'split', 'agent', 1)`,
      [fragmentId],
    );
    expect(loadStored(db).albums).toEqual([
      albumRow({ starred: '2026-01-01', hasArtwork: 1, openFlags: 1 }),
    ]);
    db.close();
  });
});

describe('previewFullBuild — what a live full scan would see', () => {
  it('leaves out a cache row whose file is gone, so a stale row cannot block a fold', async () => {
    const { LibraryScanner, songId } = await import('../services/library-scanner.js');
    const { saveScanCache } = await import('../services/scan-cache.js');
    const db = new Database(':memory:');
    applySchema(db);
    const COLLAB = 'Vicentico & Valeria Bertuccelli';
    const song = (n: number, artist: string, title = `Track ${n}`) =>
      track({
        relPath: `${artist}/Vicentico 5/0${n}.opus`,
        artist,
        album: 'Vicentico 5',
        title,
        track: n,
      });
    // A deleted collaboration track numbered like a base track: if it took part,
    // the fold would be blocked as a collision.
    const ghost = song(3, COLLAB, 'Ghost');
    saveScanCache(db, [song(1, 'Vicentico'), song(3, 'Vicentico'), song(2, COLLAB), ghost]);
    const scanner = new LibraryScanner('', db);

    expect(scanner.previewFullBuild().albumFolds).toEqual([]);
    const live = scanner.previewFullBuild((p) => p !== ghost.relPath);
    expect(live.albumFolds).toHaveLength(1);
    expect(live.songs.some((s) => s.id === songId(ghost.relPath))).toBe(false);
    db.close();
  });
});
