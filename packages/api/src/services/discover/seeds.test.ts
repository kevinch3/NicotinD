import { beforeEach, describe, expect, it } from 'bun:test';
import type { Database } from 'bun:sqlite';
import { discoverTestDb } from '../../test-helpers/discover-db.js';
import { normalizeArtistForGrouping } from '../album-grouping.js';
import { recordPlayEvents } from '../play-history.js';
import { AUTO_MIN_SEEDS, SEED_LIMIT } from './constants.js';
import { discoverSeeds } from './seeds.js';

let db: Database;
const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const DAY = 24 * 3_600_000;
const allowed = { historyAllowed: true, now: NOW };

beforeEach(() => {
  db = discoverTestDb();
});

/** A library artist with one song, and a MusicBrainz id unless `mbid` is null. */
function artist(name: string, opts: { mbid?: string | null; albums?: number } = {}): string {
  const id = `art-${name}`;
  db.run(`INSERT INTO library_artists (id, name, album_count, synced_at) VALUES (?, ?, ?, 1)`, [
    id,
    name,
    opts.albums ?? 1,
  ]);
  const mbid = opts.mbid === undefined ? `mbid-${name}` : opts.mbid;
  if (mbid) {
    db.run(
      `INSERT INTO library_mbids (scope, key, mbid, source, confidence, checked_at)
       VALUES ('artist', ?, ?, 'tag', 1, 1)`,
      [normalizeArtistForGrouping(name), mbid],
    );
  }
  song(`song-${name}`, name);
  return id;
}

function song(id: string, artistName: string): void {
  db.run(
    `INSERT INTO library_songs (id, album_id, title, artist, artist_id, duration, path, size,
                                created, synced_at, hidden, landed_at)
     VALUES (?, 'al', ?, ?, ?, 180, ?, 100, '2024-01-01', 1, 0, 1)`,
    [id, id, artistName, `art-${artistName}`, `/m/${id}.opus`],
  );
  db.run(`INSERT INTO library_song_artists (song_id, artist_id) VALUES (?, ?)`, [
    id,
    `art-${artistName}`,
  ]);
}

let seq = 0;
function plays(userId: string, artistName: string, times: number, at = NOW - DAY): void {
  recordPlayEvents(
    db,
    userId,
    Array.from({ length: times }, () => ({
      clientEventId: `evt-${(seq += 1)}`,
      songId: `song-${artistName}`,
      startedAt: at,
      msPlayed: 200_000,
      durationMs: 300_000,
      reason: 'ended',
      source: 'album',
      device: 'browser',
      title: 't',
      artist: artistName,
      album: 'al',
    })),
  );
}

function like(userId: string, songId: string): void {
  const playlist = `liked-${userId}`;
  db.run(
    `INSERT OR IGNORE INTO playlists (id, user_id, name, created_at, modified_at, kind)
     VALUES (?, ?, 'Liked Songs', 1, 1, 'liked')`,
    [playlist, userId],
  );
  db.run(
    `INSERT INTO playlist_songs (playlist_id, song_id, position, added_at)
     VALUES (?, ?, (SELECT COUNT(*) FROM playlist_songs WHERE playlist_id = ?), 1)`,
    [playlist, songId, playlist],
  );
}

const names = (seeds: Array<{ name: string }>) => seeds.map((s) => s.name);

describe('discoverSeeds — history', () => {
  it('ranks the artists a person played, each weighed against their most played', () => {
    artist('Fito Páez');
    artist('Pink Floyd');
    plays('u1', 'Fito Páez', 4);
    plays('u1', 'Pink Floyd', 1);

    expect(discoverSeeds(db, 'u1', 'history', allowed)).toEqual({
      source: 'history',
      seeds: [
        { id: 'art-Fito Páez', name: 'Fito Páez', mbid: 'mbid-Fito Páez', weight: 1 },
        { id: 'art-Pink Floyd', name: 'Pink Floyd', mbid: 'mbid-Pink Floyd', weight: 0.25 },
      ],
    });
  });

  it('reads only the caller’s plays', () => {
    artist('Fito Páez');
    artist('Pink Floyd');
    plays('u1', 'Fito Páez', 1);
    plays('u2', 'Pink Floyd', 9);
    expect(names(discoverSeeds(db, 'u1', 'history', allowed).seeds)).toEqual(['Fito Páez']);
  });

  it('skips an artist without a MusicBrainz id: there is nothing to look up', () => {
    artist('Fito Páez');
    artist('Sin Datos', { mbid: null });
    plays('u1', 'Sin Datos', 9);
    plays('u1', 'Fito Páez', 3);
    expect(discoverSeeds(db, 'u1', 'history', allowed).seeds).toEqual([
      { id: 'art-Fito Páez', name: 'Fito Páez', mbid: 'mbid-Fito Páez', weight: 1 },
    ]);
  });

  it('counts two spellings of one artist as one seed, under the larger spelling', () => {
    artist('Soda Stereo', { mbid: 'mbid-soda', albums: 7 });
    artist('Soda Stéreo en vivo', { mbid: 'mbid-soda', albums: 1 });
    artist('Pink Floyd');
    plays('u1', 'Soda Stereo', 2);
    plays('u1', 'Soda Stéreo en vivo', 2);
    plays('u1', 'Pink Floyd', 3);

    expect(discoverSeeds(db, 'u1', 'history', allowed).seeds).toEqual([
      { id: 'art-Soda Stereo', name: 'Soda Stereo', mbid: 'mbid-soda', weight: 1 },
      { id: 'art-Pink Floyd', name: 'Pink Floyd', mbid: 'mbid-Pink Floyd', weight: 0.75 },
    ]);
  });

  it(`keeps at most ${SEED_LIMIT} seeds`, () => {
    for (let i = 0; i < SEED_LIMIT + 5; i += 1) {
      artist(`Artist ${i}`);
      plays('u1', `Artist ${i}`, i + 1);
    }
    const { seeds } = discoverSeeds(db, 'u1', 'history', allowed);
    expect(seeds).toHaveLength(SEED_LIMIT);
    expect(seeds[0]!.name).toBe(`Artist ${SEED_LIMIT + 4}`);
  });

  it('prefers the last year, and reaches further back only when that is thin', () => {
    for (let i = 0; i < AUTO_MIN_SEEDS; i += 1) {
      artist(`Recent ${i}`);
      plays('u1', `Recent ${i}`, 1);
    }
    artist('Long Ago');
    plays('u1', 'Long Ago', 50, NOW - 400 * DAY);
    expect(names(discoverSeeds(db, 'u1', 'history', allowed).seeds)).not.toContain('Long Ago');

    db.run(`DELETE FROM play_events WHERE artist = 'Recent 0'`);
    expect(names(discoverSeeds(db, 'u1', 'history', allowed).seeds)[0]).toBe('Long Ago');
  });

  it('gives no seeds when history may not be used, whatever was played', () => {
    artist('Fito Páez');
    plays('u1', 'Fito Páez', 4);
    expect(discoverSeeds(db, 'u1', 'history', { historyAllowed: false, now: NOW })).toEqual({
      source: 'history',
      seeds: [],
    });
  });
});

describe('discoverSeeds — liked', () => {
  it('ranks artists by the songs a person liked', () => {
    artist('Fito Páez');
    artist('Pink Floyd');
    song('song-fito-2', 'Fito Páez');
    like('u1', 'song-Fito Páez');
    like('u1', 'song-fito-2');
    like('u1', 'song-Pink Floyd');
    like('u2', 'song-Pink Floyd');

    expect(discoverSeeds(db, 'u1', 'liked', allowed)).toEqual({
      source: 'liked',
      seeds: [
        { id: 'art-Fito Páez', name: 'Fito Páez', mbid: 'mbid-Fito Páez', weight: 1 },
        { id: 'art-Pink Floyd', name: 'Pink Floyd', mbid: 'mbid-Pink Floyd', weight: 0.5 },
      ],
    });
  });

  it('gives a starred artist full weight, with or without a liked song', () => {
    artist('Fito Páez');
    artist('Charly García');
    like('u1', 'song-Fito Páez');
    db.run(
      `INSERT INTO user_starred_items (user_id, item_type, item_id, starred_at)
       VALUES ('u1', 'artist', 'art-Charly García', 1)`,
    );
    const { seeds } = discoverSeeds(db, 'u1', 'liked', allowed);
    expect(seeds.map((s) => [s.name, s.weight])).toEqual([
      ['Charly García', 1],
      ['Fito Páez', 1],
    ]);
  });

  it('ignores a starred album and another person’s star', () => {
    artist('Fito Páez');
    db.run(
      `INSERT INTO user_starred_items (user_id, item_type, item_id, starred_at)
       VALUES ('u1', 'album', 'art-Fito Páez', 1), ('u2', 'artist', 'art-Fito Páez', 1)`,
    );
    expect(discoverSeeds(db, 'u1', 'liked', allowed).seeds).toEqual([]);
  });
});

describe('discoverSeeds — library', () => {
  it('ranks the shared library by how much of each artist it holds', () => {
    artist('Fito Páez', { albums: 10 });
    artist('Pink Floyd', { albums: 5 });
    artist('Sin Datos', { albums: 40, mbid: null });
    expect(discoverSeeds(db, 'u1', 'library', allowed)).toEqual({
      source: 'library',
      seeds: [
        { id: 'art-Fito Páez', name: 'Fito Páez', mbid: 'mbid-Fito Páez', weight: 1 },
        { id: 'art-Pink Floyd', name: 'Pink Floyd', mbid: 'mbid-Pink Floyd', weight: 0.5 },
      ],
    });
  });

  it('leaves out an artist the library hides', () => {
    artist('Fito Páez');
    artist('Oculto');
    db.run(`UPDATE library_artists SET hidden = 1 WHERE name = 'Oculto'`);
    expect(names(discoverSeeds(db, 'u1', 'library', allowed).seeds)).toEqual(['Fito Páez']);
  });
});

describe('discoverSeeds — auto', () => {
  function library(count: number): void {
    for (let i = 0; i < count; i += 1) artist(`Artist ${i}`, { albums: count - i });
  }

  it('uses history once it yields enough seeds', () => {
    library(AUTO_MIN_SEEDS + 2);
    for (let i = 0; i < AUTO_MIN_SEEDS; i += 1) plays('u1', `Artist ${i}`, 1);
    const found = discoverSeeds(db, 'u1', 'auto', allowed);
    expect(found.source).toBe('history');
    expect(found.seeds).toHaveLength(AUTO_MIN_SEEDS);
  });

  it('falls back to likes when history is thin', () => {
    library(AUTO_MIN_SEEDS + 2);
    plays('u1', 'Artist 0', 3);
    for (let i = 0; i < AUTO_MIN_SEEDS; i += 1) like('u1', `song-Artist ${i}`);
    expect(discoverSeeds(db, 'u1', 'auto', allowed).source).toBe('liked');
  });

  it('falls back to the library when the person has neither', () => {
    library(AUTO_MIN_SEEDS + 2);
    plays('u1', 'Artist 0', 3);
    const found = discoverSeeds(db, 'u1', 'auto', allowed);
    expect(found.source).toBe('library');
    expect(found.seeds).toHaveLength(AUTO_MIN_SEEDS + 2);
  });

  it('skips history when it may not be used', () => {
    library(AUTO_MIN_SEEDS + 2);
    for (let i = 0; i < AUTO_MIN_SEEDS; i += 1) plays('u1', `Artist ${i}`, 1);
    expect(discoverSeeds(db, 'u1', 'auto', { historyAllowed: false, now: NOW }).source).toBe(
      'library',
    );
  });

  it('takes the richest source when none yields enough', () => {
    library(2);
    artist('Solo', { albums: 1 });
    artist('Otro', { albums: 1 });
    db.run(`UPDATE library_artists SET hidden = 1 WHERE name LIKE 'Artist %'`);
    plays('u1', 'Solo', 1);
    like('u1', 'song-Solo');
    // history 1, liked 1, library 2.
    expect(discoverSeeds(db, 'u1', 'auto', allowed).source).toBe('library');
  });

  it('has no source when there is nothing to learn from', () => {
    expect(discoverSeeds(db, 'u1', 'auto', allowed)).toEqual({ source: null, seeds: [] });
  });

  it('honours an explicit source even when it is thin', () => {
    library(AUTO_MIN_SEEDS + 2);
    like('u1', 'song-Artist 3');
    const found = discoverSeeds(db, 'u1', 'liked', allowed);
    expect(found.source).toBe('liked');
    expect(names(found.seeds)).toEqual(['Artist 3']);
  });
});
