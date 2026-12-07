import { Database } from 'bun:sqlite';
import { applySchema } from '../db.js';
import { normalizeArtistForGrouping } from '../services/album-grouping.js';

/** A fresh in-memory database with the schema and two people, for the discover tests. */
export function discoverTestDb(): Database {
  const db = new Database(':memory:');
  db.run('PRAGMA foreign_keys=ON');
  applySchema(db, { onBeforeMigrate: () => {} }); // in-memory: nothing to back up
  for (const [id, name] of [
    ['u1', 'ana'],
    ['u2', 'bo'],
  ]) {
    db.run(`INSERT INTO users (id, username, password_hash, role) VALUES (?, ?, 'h', 'user')`, [
      id!,
      name!,
    ]);
  }
  return db;
}

/**
 * A library artist `art-<name>` with one song `song-<name>`, and the
 * MusicBrainz id `mbid-<name>` unless `mbid` says otherwise (null = none).
 */
export function libraryArtist(
  db: Database,
  name: string,
  opts: { mbid?: string | null; albums?: number } = {},
): string {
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
  librarySong(db, `song-${name}`, name);
  return id;
}

/** A song by the library artist `art-<artistName>`, credited to it. */
export function librarySong(db: Database, id: string, artistName: string): void {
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
