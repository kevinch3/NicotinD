/** A person's "Not interested" list for Discover (docs/discover.md). */
import type { Database } from 'bun:sqlite';
import type { DiscoverDismissal } from '@nicotind/core';

/** Hide an artist. Doing it twice keeps the first time. */
export function dismissArtist(
  db: Database,
  userId: string,
  mbid: string,
  name: string,
  now = Date.now(),
): void {
  db.run(
    `INSERT INTO discover_dismissals (user_id, artist_mbid, artist_name, dismissed_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, artist_mbid) DO NOTHING`,
    [userId, mbid.toLowerCase(), name, now],
  );
}

/** True when the artist was hidden and no longer is. */
export function restoreArtist(db: Database, userId: string, mbid: string): boolean {
  return (
    db.run(`DELETE FROM discover_dismissals WHERE user_id = ? AND artist_mbid = ?`, [
      userId,
      mbid.toLowerCase(),
    ]).changes > 0
  );
}

/** Newest first. */
export function listDismissals(db: Database, userId: string): DiscoverDismissal[] {
  return db
    .query<DiscoverDismissal, [string]>(
      `SELECT artist_mbid AS mbid, artist_name AS name, dismissed_at AS at
         FROM discover_dismissals WHERE user_id = ?
        ORDER BY dismissed_at DESC, artist_name`,
    )
    .all(userId);
}

export function dismissedMbids(db: Database, userId: string): Set<string> {
  return new Set(
    db
      .query<{ artist_mbid: string }, [string]>(
        `SELECT artist_mbid FROM discover_dismissals WHERE user_id = ?`,
      )
      .all(userId)
      .map((r) => r.artist_mbid),
  );
}
