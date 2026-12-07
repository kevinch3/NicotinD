/**
 * A person's Discover preferences (docs/discover.md), one JSON value on their
 * `user_settings` row. Kept out of `UserPreferences` on purpose: that shape is
 * mirrored by every installed app and rejects a key it does not know.
 */
import type { Database } from 'bun:sqlite';
import { parseDiscoverPreferences, type DiscoverPreferences } from '@nicotind/core';

/** The defaults when nothing is stored, or when what is stored cannot be read. */
export function getDiscoverPreferences(db: Database, userId: string): DiscoverPreferences {
  const row = db
    .query<{ discover_prefs: string | null }, [string]>(
      `SELECT discover_prefs FROM user_settings WHERE user_id = ?`,
    )
    .get(userId);
  if (!row?.discover_prefs) return parseDiscoverPreferences(null);
  try {
    return parseDiscoverPreferences(JSON.parse(row.discover_prefs));
  } catch {
    return parseDiscoverPreferences(null);
  }
}

/** Replace the person's preferences (the row is created on first write); returns what was stored. */
export function setDiscoverPreferences(
  db: Database,
  userId: string,
  preferences: DiscoverPreferences,
): DiscoverPreferences {
  const clean = parseDiscoverPreferences(preferences);
  db.run(
    `INSERT INTO user_settings (user_id, discover_prefs) VALUES (?, ?)
     ON CONFLICT(user_id) DO UPDATE SET discover_prefs = excluded.discover_prefs`,
    [userId, JSON.stringify(clean)],
  );
  return clean;
}
