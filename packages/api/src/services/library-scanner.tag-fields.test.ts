/**
 * What the scanner stores from a real tagged file of each container (#2089).
 *
 * music-metadata 13 renamed most of `common` (`albumartist` → `albumArtist`,
 * `track.no` → `trackNumber`, `genre` → `genres`, …). The scanner reads it
 * through its own `MMCommon` type, so an unmigrated bump still type-checked
 * while every file lost its album artist, track, disc, genre, composer and
 * conductor. These fixtures are parsed for real, so the next rename fails here.
 *
 * `test-fixtures/tagged/` was written with mutagen: the same tags in each
 * container, plus a lone-ARTIST FLAC and an ID3v2.3 `AC/DC`. Every row below
 * was identical under music-metadata 11 and 13.
 */
import { afterEach, describe, expect, it } from 'bun:test';
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Database } from 'bun:sqlite';
import { applySchema } from '../db.js';
import { LibraryScanner } from './library-scanner.js';

const FIXTURES = join(import.meta.dir, '../../test-fixtures/tagged');

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Scan one fixture alone: they share title and track, so together they would dedupe. */
async function scanOne(file: string) {
  const musicDir = mkdtempSync(join(tmpdir(), 'nicotind-tag-fields-'));
  dirs.push(musicDir);
  mkdirSync(join(musicDir, 'Band/Record'), { recursive: true });
  cpSync(join(FIXTURES, file), join(musicDir, 'Band/Record', file));
  const db = new Database(':memory:');
  applySchema(db);
  await new LibraryScanner(musicDir, db).scanFull();
  const row = db
    .query<Record<string, unknown>, []>(
      `SELECT s.title, s.artist, s.track, s.disc, s.year, s.genre, s.bpm, s.key,
              s.composer, s.conductor, s.work, s.movement, s.movement_number, s.mood,
              a.artist AS album_artist,
              (SELECT group_concat(ar.name, ' | ') FROM library_song_artists sa
                 JOIN library_artists ar ON ar.id = sa.artist_id
                WHERE sa.song_id = s.id) AS credited
         FROM library_songs s JOIN library_albums a ON a.id = s.album_id`,
    )
    .get();
  db.close();
  return row;
}

/** The fields every container carries identically. */
const COMMON = {
  title: 'Song',
  track: 3,
  disc: 1,
  year: 2001,
  bpm: 128,
  key: 'Am',
  composer: 'Comp One; Comp Two',
  conductor: 'Cond',
  movement: 'Allegro',
  movement_number: 2,
  mood: 'happy',
  album_artist: 'Band',
};

describe('scanned tag fields, per container (#2089)', () => {
  it.each([
    [
      'full.flac',
      { artist: 'Alice feat. Bob', credited: 'Alice | Bob', genre: 'Rock', work: 'Big Work' },
    ],
    [
      'full.opus',
      { artist: 'Alice feat. Bob', credited: 'Alice | Bob', genre: 'Rock', work: 'Big Work' },
    ],
    [
      'full.m4a',
      { artist: 'Alice feat. Bob', credited: 'Alice | Bob', genre: 'Rock', work: 'Big Work' },
    ],
    // ID3v2.4 stores TPE1 as a list; ID3 has no work frame this file sets (TIT1 is grouping).
    ['full.id3v24.mp3', { artist: 'Alice', credited: 'Alice | Bob', genre: 'Rock', work: null }],
    // ID3v2.3 keeps one string, which music-metadata cuts at `/`: put back whole (#1601).
    ['full.id3v23.mp3', { artist: 'Alice/Bob', credited: 'Band', genre: 'Rock/Pop', work: null }],
    ['slash.id3v23.mp3', { artist: 'AC/DC', credited: 'Band', genre: 'Rock/Pop', work: null }],
    // A lone ARTIST is the credit, not a one-name list.
    ['lone.flac', { artist: 'Solo Act', credited: 'Band', genre: 'Rock', work: 'Big Work' }],
  ] as const)('%s', async (file, expected) => {
    expect(await scanOne(file)).toEqual({ ...COMMON, ...expected });
  });
});
