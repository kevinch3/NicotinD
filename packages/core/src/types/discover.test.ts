import { describe, expect, it } from 'bun:test';
import {
  DEFAULT_DISCOVER_PREFERENCES,
  DISCOVER_MAX_GENRES,
  parseDiscoverPreferences,
  type DiscoverPreferences,
} from './discover.js';
import { DiscoverDismissSchema, DiscoverPreferencesSchema } from './discover-schema.js';

describe('parseDiscoverPreferences', () => {
  // One-element rows: bun spreads an array case into arguments, so a bare `[]`
  // would call the test with none.
  it.each([[null], [undefined], ['x'], [7], [[]], [{}]])(
    'reads %p as the defaults',
    (stored: unknown) => {
      expect(parseDiscoverPreferences(stored)).toEqual(DEFAULT_DISCOVER_PREFERENCES);
    },
  );

  it('keeps a valid stored value', () => {
    const stored: DiscoverPreferences = {
      seedSource: 'liked',
      genresFavoured: ['Rock Nacional'],
      genresAvoided: ['Metal'],
      releaseTypes: ['album', 'ep'],
      yearFrom: 1980,
      yearTo: 1999,
    };
    expect(parseDiscoverPreferences(stored)).toEqual(stored);
  });

  it('falls back key by key, so one bad value does not lose the rest', () => {
    const parsed = parseDiscoverPreferences({
      seedSource: 'telepathy',
      genresAvoided: ['Metal'],
      releaseTypes: ['album', 'bootleg'],
      yearFrom: 'old',
      yearTo: 1999,
    });
    expect(parsed).toEqual({
      ...DEFAULT_DISCOVER_PREFERENCES,
      genresAvoided: ['Metal'],
      yearTo: 1999,
    });
  });

  it('trims genres, drops blanks and non-strings, and folds case when de-duplicating', () => {
    const parsed = parseDiscoverPreferences({
      genresFavoured: ['  Dub ', 'dub', '', 4, 'Reggae'],
    });
    expect(parsed.genresFavoured).toEqual(['Dub', 'Reggae']);
  });

  it('caps each genre list', () => {
    const many = Array.from({ length: DISCOVER_MAX_GENRES + 5 }, (_, i) => `genre ${i}`);
    expect(parseDiscoverPreferences({ genresAvoided: many }).genresAvoided).toHaveLength(
      DISCOVER_MAX_GENRES,
    );
  });

  it('lets avoid win over favour for one genre', () => {
    const parsed = parseDiscoverPreferences({
      genresFavoured: ['Metal', 'Jazz'],
      genresAvoided: ['metal'],
    });
    expect(parsed.genresFavoured).toEqual(['Jazz']);
    expect(parsed.genresAvoided).toEqual(['metal']);
  });

  it('orders release types and never leaves the list empty', () => {
    const mixed = parseDiscoverPreferences({ releaseTypes: ['single', 'album', 'single'] });
    expect(mixed.releaseTypes).toEqual(['album', 'single']);
    expect(parseDiscoverPreferences({ releaseTypes: [] }).releaseTypes).toEqual(['album']);
  });

  it.each([1899, 2101, 1990.5, Number.NaN])('reads the year %p as unset', (year) => {
    expect(parseDiscoverPreferences({ yearFrom: year }).yearFrom).toBeNull();
  });

  it('unsets an era that ends before it starts', () => {
    const parsed = parseDiscoverPreferences({ yearFrom: 2000, yearTo: 1990 });
    expect(parsed.yearFrom).toBeNull();
    expect(parsed.yearTo).toBeNull();
  });
});

describe('DiscoverPreferencesSchema', () => {
  it('accepts the defaults', () => {
    expect(DiscoverPreferencesSchema.parse(DEFAULT_DISCOVER_PREFERENCES)).toEqual(
      DEFAULT_DISCOVER_PREFERENCES,
    );
  });

  it('rejects a key it does not know', () => {
    expect(
      DiscoverPreferencesSchema.safeParse({ ...DEFAULT_DISCOVER_PREFERENCES, adventurous: 3 })
        .success,
    ).toBe(false);
  });

  it('rejects an empty release-type list', () => {
    expect(
      DiscoverPreferencesSchema.safeParse({ ...DEFAULT_DISCOVER_PREFERENCES, releaseTypes: [] })
        .success,
    ).toBe(false);
  });

  it('rejects an era that ends before it starts', () => {
    expect(
      DiscoverPreferencesSchema.safeParse({
        ...DEFAULT_DISCOVER_PREFERENCES,
        yearFrom: 2000,
        yearTo: 1990,
      }).success,
    ).toBe(false);
  });
});

describe('DiscoverDismissSchema', () => {
  it('needs an MBID and a name', () => {
    expect(
      DiscoverDismissSchema.safeParse({
        mbid: '3f8a5e5b-c24b-4068-9f1c-afad8829e06b',
        name: 'Soda Stereo',
      }).success,
    ).toBe(true);
    expect(DiscoverDismissSchema.safeParse({ mbid: 'soda', name: 'Soda Stereo' }).success).toBe(
      false,
    );
    expect(
      DiscoverDismissSchema.safeParse({ mbid: '3f8a5e5b-c24b-4068-9f1c-afad8829e06b', name: ' ' })
        .success,
    ).toBe(false);
  });
});
