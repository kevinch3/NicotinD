import { beforeEach, describe, expect, it } from 'bun:test';
import type { Database } from 'bun:sqlite';
import { fetchedReleaseTypes, releasesFor, storeArtistReleases } from './releases.js';
import { discoverTestDb } from '../../test-helpers/discover-db.js';

let db: Database;
beforeEach(() => {
  db = discoverTestDb();
});

const animal = {
  releaseGroupMbid: 'rg-animal',
  title: 'Canción animal',
  year: 1990,
  listenCount: 59_091,
  tags: [
    { name: 'rock', count: 3 },
    { name: 'new wave', count: 1 },
  ],
};
const dynamo = {
  releaseGroupMbid: 'rg-dynamo',
  title: 'Dynamo',
  year: 1992,
  listenCount: null,
  tags: [],
};

describe('discover releases', () => {
  it('stores an artist’s releases of one type and reads them back by artist', () => {
    storeArtistReleases(db, 'soda', 'album', [animal, dynamo], 100);
    storeArtistReleases(db, 'piojos', 'album', [{ ...dynamo, releaseGroupMbid: 'rg-x' }], 100);

    const stored = releasesFor(db, ['soda', 'piojos', 'nobody']);
    expect(stored.get('soda')).toEqual([
      { ...animal, releaseType: 'album' },
      { ...dynamo, releaseType: 'album' },
    ]);
    expect(stored.get('piojos')).toHaveLength(1);
    expect(stored.has('nobody')).toBe(false);
  });

  it('replaces only that artist and type on a second answer', () => {
    storeArtistReleases(db, 'soda', 'album', [animal, dynamo], 100);
    storeArtistReleases(db, 'soda', 'ep', [{ ...dynamo, releaseGroupMbid: 'rg-ep' }], 100);
    storeArtistReleases(db, 'soda', 'album', [animal], 200);

    expect(
      releasesFor(db, ['soda'])
        .get('soda')!
        .map((r) => [r.releaseGroupMbid, r.releaseType]),
    ).toEqual([
      ['rg-animal', 'album'],
      ['rg-ep', 'ep'],
    ]);
  });

  it('records an empty answer, so the artist is not asked again', () => {
    storeArtistReleases(db, 'soda', 'single', [], 100);
    expect(fetchedReleaseTypes(db, ['soda'], 50).get('soda')).toEqual(new Set(['single']));
    expect(releasesFor(db, ['soda']).has('soda')).toBe(false);
  });

  it('reports the types asked since the cutoff, per artist', () => {
    storeArtistReleases(db, 'soda', 'album', [animal], 100);
    storeArtistReleases(db, 'soda', 'ep', [], 300);
    storeArtistReleases(db, 'piojos', 'album', [], 300);

    const fresh = fetchedReleaseTypes(db, ['soda', 'piojos', 'nobody'], 200);
    expect(fresh.get('soda')).toEqual(new Set(['ep']));
    expect(fresh.get('piojos')).toEqual(new Set(['album']));
    expect(fresh.has('nobody')).toBe(false);
  });

  it('a second answer moves the time it was asked', () => {
    storeArtistReleases(db, 'soda', 'album', [animal], 100);
    storeArtistReleases(db, 'soda', 'album', [animal], 300);
    expect(fetchedReleaseTypes(db, ['soda'], 200).get('soda')).toEqual(new Set(['album']));
  });

  it('moves a release group that changed type instead of failing', () => {
    storeArtistReleases(db, 'soda', 'album', [animal], 100);
    storeArtistReleases(db, 'soda', 'ep', [animal], 200);
    expect(releasesFor(db, ['soda']).get('soda')).toEqual([{ ...animal, releaseType: 'ep' }]);
  });

  it('reads a tags value it cannot parse as no tags', () => {
    storeArtistReleases(db, 'soda', 'album', [animal], 100);
    db.run(`UPDATE discover_artist_albums SET tags = 'oops'`);
    expect(releasesFor(db, ['soda']).get('soda')![0]!.tags).toEqual([]);
  });

  it('reads an artist past the first chunk of a long list', () => {
    const many = Array.from({ length: 1200 }, (_, i) => `artist-${i}`);
    storeArtistReleases(db, 'artist-1199', 'album', [animal], 100);
    expect(releasesFor(db, many).get('artist-1199')).toHaveLength(1);
    expect(fetchedReleaseTypes(db, many, 0).get('artist-1199')).toEqual(new Set(['album']));
  });

  it('answers an empty question without a query', () => {
    expect(releasesFor(db, []).size).toBe(0);
    expect(fetchedReleaseTypes(db, [], 0).size).toBe(0);
  });
});
