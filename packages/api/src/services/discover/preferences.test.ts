import { beforeEach, describe, expect, it } from 'bun:test';
import type { Database } from 'bun:sqlite';
import { DEFAULT_DISCOVER_PREFERENCES, type DiscoverPreferences } from '@nicotind/core';
import { getDiscoverPreferences, setDiscoverPreferences } from './preferences.js';
import { discoverTestDb } from '../../test-helpers/discover-db.js';

let db: Database;
beforeEach(() => {
  db = discoverTestDb();
});

const chosen: DiscoverPreferences = {
  seedSource: 'liked',
  genresFavoured: ['Dub'],
  genresAvoided: ['Metal'],
  releaseTypes: ['album', 'ep'],
  yearFrom: 1970,
  yearTo: null,
};

describe('discover preferences', () => {
  it('reads the defaults for someone who never chose', () => {
    expect(getDiscoverPreferences(db, 'u1')).toEqual(DEFAULT_DISCOVER_PREFERENCES);
  });

  it('round-trips what one person chose', () => {
    expect(setDiscoverPreferences(db, 'u1', chosen)).toEqual(chosen);
    expect(getDiscoverPreferences(db, 'u1')).toEqual(chosen);
  });

  it('keeps each person’s choice apart', () => {
    setDiscoverPreferences(db, 'u1', chosen);
    expect(getDiscoverPreferences(db, 'u2')).toEqual(DEFAULT_DISCOVER_PREFERENCES);
  });

  it('replaces the earlier choice whole', () => {
    setDiscoverPreferences(db, 'u1', chosen);
    setDiscoverPreferences(db, 'u1', DEFAULT_DISCOVER_PREFERENCES);
    expect(getDiscoverPreferences(db, 'u1')).toEqual(DEFAULT_DISCOVER_PREFERENCES);
  });

  it('leaves the rest of the settings row alone', () => {
    db.run(`INSERT INTO user_settings (user_id, language, history_enabled) VALUES ('u1', 'es', 0)`);
    setDiscoverPreferences(db, 'u1', chosen);
    expect(
      db
        .query<{ language: string; history_enabled: number }, []>(
          `SELECT language, history_enabled FROM user_settings WHERE user_id = 'u1'`,
        )
        .get(),
    ).toEqual({ language: 'es', history_enabled: 0 });
  });

  it('reads a stored value that is not JSON as the defaults', () => {
    db.run(`INSERT INTO user_settings (user_id, discover_prefs) VALUES ('u1', 'not json')`);
    expect(getDiscoverPreferences(db, 'u1')).toEqual(DEFAULT_DISCOVER_PREFERENCES);
  });

  it('reads a value of another shape key by key', () => {
    db.run(
      `INSERT INTO user_settings (user_id, discover_prefs)
       VALUES ('u1', '{"seedSource":"library","adventurous":3,"releaseTypes":["bootleg"]}')`,
    );
    expect(getDiscoverPreferences(db, 'u1')).toEqual({
      ...DEFAULT_DISCOVER_PREFERENCES,
      seedSource: 'library',
    });
  });

  it('stores what it validated, not what it was handed', () => {
    const stored = setDiscoverPreferences(db, 'u1', {
      ...chosen,
      genresFavoured: ['Dub', 'dub', ' Reggae '],
    });
    expect(stored.genresFavoured).toEqual(['Dub', 'Reggae']);
    expect(getDiscoverPreferences(db, 'u1').genresFavoured).toEqual(['Dub', 'Reggae']);
  });
});
