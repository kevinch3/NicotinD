import { beforeEach, describe, expect, it } from 'bun:test';
import type { Database } from 'bun:sqlite';
import { dismissArtist, dismissedMbids, listDismissals, restoreArtist } from './dismissals.js';
import { discoverTestDb } from '../../test-helpers/discover-db.js';

let db: Database;
beforeEach(() => {
  db = discoverTestDb();
});

describe('discover dismissals', () => {
  it('lists hidden artists newest first', () => {
    dismissArtist(db, 'u1', 'mbid-a', 'Soda Stereo', 10);
    dismissArtist(db, 'u1', 'mbid-b', 'Los Piojos', 30);
    dismissArtist(db, 'u1', 'mbid-c', 'Divididos', 20);
    expect(listDismissals(db, 'u1')).toEqual([
      { mbid: 'mbid-b', name: 'Los Piojos', at: 30 },
      { mbid: 'mbid-c', name: 'Divididos', at: 20 },
      { mbid: 'mbid-a', name: 'Soda Stereo', at: 10 },
    ]);
  });

  it('hiding an artist twice keeps one row and its first time', () => {
    dismissArtist(db, 'u1', 'mbid-a', 'Soda Stereo', 10);
    dismissArtist(db, 'u1', 'mbid-a', 'Soda Stereo', 99);
    expect(listDismissals(db, 'u1')).toEqual([{ mbid: 'mbid-a', name: 'Soda Stereo', at: 10 }]);
  });

  it('restores one and says whether it was there', () => {
    dismissArtist(db, 'u1', 'mbid-a', 'Soda Stereo', 10);
    dismissArtist(db, 'u1', 'mbid-b', 'Los Piojos', 20);
    expect(restoreArtist(db, 'u1', 'mbid-a')).toBe(true);
    expect(restoreArtist(db, 'u1', 'mbid-a')).toBe(false);
    expect(listDismissals(db, 'u1').map((d) => d.mbid)).toEqual(['mbid-b']);
  });

  it('keeps each person’s list apart', () => {
    dismissArtist(db, 'u1', 'mbid-a', 'Soda Stereo', 10);
    expect(listDismissals(db, 'u2')).toEqual([]);
    expect(restoreArtist(db, 'u2', 'mbid-a')).toBe(false);
    expect(listDismissals(db, 'u1')).toHaveLength(1);
  });

  it('treats an id as the same in either case', () => {
    dismissArtist(db, 'u1', 'ABCD-1', 'Soda Stereo', 10);
    dismissArtist(db, 'u1', 'abcd-1', 'Soda Stereo', 20);
    expect(listDismissals(db, 'u1')).toHaveLength(1);
    expect(dismissedMbids(db, 'u1').has('abcd-1')).toBe(true);
    expect(restoreArtist(db, 'u1', 'ABCD-1')).toBe(true);
  });

  it('gives the hidden ids as a set, for the caller only', () => {
    dismissArtist(db, 'u1', 'mbid-a', 'Soda Stereo', 10);
    dismissArtist(db, 'u2', 'mbid-b', 'Los Piojos', 10);
    expect([...dismissedMbids(db, 'u1')]).toEqual(['mbid-a']);
  });
});
