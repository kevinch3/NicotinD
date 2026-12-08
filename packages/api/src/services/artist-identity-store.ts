import type { Database } from 'bun:sqlite';
import { normalizeArtistForGrouping } from './album-grouping';
import { confirmAtomicNames } from './artist-split';
import { createLogger } from '@nicotind/core';

const log = createLogger('artist-identity-store');

/**
 * The two normalized sets that gate {@link splitArtists}. See {@link KnownArtistSets}.
 * `loadSplitAuthority` assembles them offline from (1) atomic artist names already in
 * the library and (2) the cached `library_artist_identity` decisions (Lidarr/MB). The
 * synchronous scanner consumes this — never a live network call.
 */
export interface SplitAuthority {
  confirmedArtists: ReadonlySet<string>;
  canonicalWhole: ReadonlySet<string>;
  /** normalizeArtistForGrouping(variant) → canonical display spelling (see deriveMbidAliases). */
  aliases: ReadonlyMap<string, string>;
  /** User split decisions only: normalized compound → its members (issue #1520). */
  explicitSplits?: ReadonlyMap<string, readonly string[]>;
}

export function emptyAuthority(): SplitAuthority {
  return { confirmedArtists: new Set(), canonicalWhole: new Set(), aliases: new Map() };
}

/**
 * Build the split authority from the current DB state. Fully offline:
 * - Every artist string already stored **atomically** (no delimiter / featuring) is a
 *   confirmed individual artist — a compound can never confirm itself this way.
 * - `library_artist_identity` rows contribute Lidarr/MB decisions: `single` → protect
 *   the whole compound (`canonicalWhole`); `split` → each resolved member is confirmed.
 *   A *user* split is also the split itself (`explicitSplits`): the curator named the
 *   members, so it must not wait on a delimiter the lexical pass can see (#1520).
 *   Lidarr/MB rows keep the confirm-only meaning they have always had.
 */
export function loadSplitAuthority(db: Database): SplitAuthority {
  const confirmedArtists = new Set<string>();
  const canonicalWhole = new Set<string>();
  const aliases = new Map<string, string>();
  const explicitSplits = new Map<string, string[]>();

  try {
    const rows = db
      .query<{ name: string }, []>(
        `SELECT DISTINCT artist AS name FROM library_songs WHERE artist IS NOT NULL
         UNION
         SELECT DISTINCT album_artist AS name FROM library_songs WHERE album_artist IS NOT NULL`,
      )
      .all();
    confirmAtomicNames(
      rows.map((r) => r.name),
      confirmedArtists,
    );
  } catch {
    // library_songs absent (fresh db) — nothing to seed from.
  }

  try {
    const rows = db
      .query<{ raw_name: string; decision: string; members: string | null; source: string }, []>(
        `SELECT raw_name, decision, members, source FROM library_artist_identity`,
      )
      .all();
    for (const r of rows) {
      if (r.decision === 'single') {
        canonicalWhole.add(normalizeArtistForGrouping(r.raw_name));
      } else if (r.decision === 'split' && r.members) {
        let members: unknown;
        try {
          members = JSON.parse(r.members);
        } catch {
          continue;
        }
        if (Array.isArray(members)) {
          const names = members.filter((m): m is string => typeof m === 'string' && m !== '');
          for (const m of names) confirmedArtists.add(normalizeArtistForGrouping(m));
          if (r.source === 'user' && names.length > 1)
            explicitSplits.set(normalizeArtistForGrouping(r.raw_name), names);
        }
      }
    }
  } catch {
    // library_artist_identity absent (pre-migration) — degrade to library-only authority.
  }

  try {
    const rows = db
      .query<{ alias_norm: string; canonical_name: string }, []>(
        `SELECT alias_norm, canonical_name FROM library_artist_aliases`,
      )
      .all();
    for (const r of rows) aliases.set(r.alias_norm, r.canonical_name);
  } catch {
    // library_artist_aliases absent (pre-migration) — no alias rewriting.
  }

  return { confirmedArtists, canonicalWhole, aliases, explicitSplits };
}

/**
 * Alias keys that identify no particular artist.
 *
 * `[Traditional]` is what folk, classical and choral rips carry in the artist or
 * composer field when there is no known one — it means "unattributed", not any
 * performer. On prod it was aliased to `Luciano Pavarotti`, almost certainly
 * collateral from that artist's identity work, so any future file tagged
 * `[Traditional]` would have been re-bucketed into his discography at scan time
 * with no signal that it happened, and no audit rule able to see it: the artist
 * resolves cleanly, the album is well-formed, and `fragmented_artist` sees one
 * artist rather than two (issue #950).
 *
 * The alias table is documented as durable and rescan-surviving, and `source
 * = 'user'` rows are never overwritten by the background identity task — so this
 * class of row does not self-correct and has to be refused at the door.
 *
 * Compared after `normalizeArtistForGrouping`, which is what `alias_norm` holds:
 * that is also why `&ME` is a problem — the fold strips the ampersand and leaves
 * the bare English word `me` as the key for a real artist.
 */
const PLACEHOLDER_ALIAS_KEYS = new Set([
  'traditional',
  'trad',
  'unknown',
  'unknown artist',
  'various',
  'various artists',
  'va',
  'artist',
  'none',
  'me',
]);

/** True when `aliasNorm` is too generic to identify the artist it points at. */
export function isPlaceholderAliasKey(aliasNorm: string): boolean {
  const k = aliasNorm
    .trim()
    .toLowerCase()
    .replace(/[[\]()]/g, '')
    .replace(/\s+/g, ' ');
  return !k || PLACEHOLDER_ALIAS_KEYS.has(k);
}

/**
 * Write one alias row; a task-derived ('mbid') write never clobbers a user merge.
 * Returns whether the row was written — a placeholder-shaped key is refused.
 */
export function upsertArtistAlias(
  db: Database,
  row: { aliasNorm: string; canonicalName: string; mbid?: string | null; source: 'mbid' | 'user' },
): boolean {
  if (isPlaceholderAliasKey(row.aliasNorm)) {
    log.warn(
      { aliasNorm: row.aliasNorm, canonicalName: row.canonicalName },
      'refusing a placeholder-keyed artist alias — it would capture unrelated future arrivals',
    );
    return false;
  }
  db.run(
    `INSERT INTO library_artist_aliases (alias_norm, canonical_name, mbid, source, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(alias_norm) DO UPDATE SET
       canonical_name = excluded.canonical_name,
       mbid = excluded.mbid,
       source = excluded.source,
       created_at = excluded.created_at
     WHERE library_artist_aliases.source != 'user' OR excluded.source = 'user'`,
    [row.aliasNorm, row.canonicalName.normalize('NFC'), row.mbid ?? null, row.source, Date.now()],
  );
  return true;
}

export interface AliasProposal {
  aliasNorm: string;
  variantName: string;
  canonicalName: string;
  mbid: string;
}

/**
 * Derive artist-name alias PROPOSALS from MBID equality: when several
 * `library_artists` rows' cached `artist_discography_links` MBIDs coincide, they are
 * likely spelling variants of ONE MusicBrainz artist that `artistIdFor` (a pure
 * string hash) minted as separate entities. The spelling with the most songs (tie:
 * most albums, then name) becomes canonical; every other spelling is proposed as an
 * alias so a rescan can mint the canonical id for all of them.
 *
 * NOT written unattended, and deliberately so: the MBID cache is only as trustworthy
 * as its writer, and `DiscographyService` stores Lidarr's *top fuzzy lookup hit*
 * (`candidates[0]`) with no name verification — verified against the real library,
 * where the one live MBID-equal pair was "Âme" vs "ME": two different artists whose
 * lookups fuzzy-matched to the same MusicBrainz id. An automatic merge would corrupt
 * the library, so proposals go through a human: `resolve-artist-identity.ts --aliases`
 * prints them for review and `--apply` writes the reviewed set (source='mbid'); the
 * admin merge flow writes its own rows (source='user'). Pass `apply: true` to write.
 */
export function deriveMbidAliases(db: Database, opts: { apply?: boolean } = {}): AliasProposal[] {
  const rows = db
    .query<{ mbid: string; name: string; songs: number; albums: number }, []>(
      `SELECT l.mbid AS mbid, a.name AS name, a.album_count AS albums,
              (SELECT COUNT(*) FROM library_songs s WHERE s.artist_id = a.id) AS songs
       FROM artist_discography_links l
       JOIN library_artists a ON a.id = l.artist_id
       WHERE l.mbid IS NOT NULL`,
    )
    .all();

  const byMbid = new Map<string, typeof rows>();
  for (const r of rows) {
    const group = byMbid.get(r.mbid);
    if (group) group.push(r);
    else byMbid.set(r.mbid, [r]);
  }

  const proposals: AliasProposal[] = [];
  for (const [mbid, group] of byMbid) {
    if (group.length < 2) continue;
    const canonical = [...group].sort(
      (a, b) => b.songs - a.songs || b.albums - a.albums || a.name.localeCompare(b.name),
    )[0];
    for (const variant of group) {
      const aliasNorm = normalizeArtistForGrouping(variant.name);
      if (aliasNorm === normalizeArtistForGrouping(canonical.name)) continue;
      proposals.push({ aliasNorm, variantName: variant.name, canonicalName: canonical.name, mbid });
    }
  }

  if (opts.apply) {
    for (const p of proposals) {
      upsertArtistAlias(db, {
        aliasNorm: p.aliasNorm,
        canonicalName: p.canonicalName,
        mbid: p.mbid,
        source: 'mbid',
      });
    }
  }
  return proposals;
}

/**
 * Record the canonical artist identity resolved during acquisition (hunt / watchlist /
 * auto-acquire), so a freshly-downloaded album's artist is a known identity *before*
 * the scan lands — no background-task latency. The Lidarr canonical artist name is one
 * act by definition, so it's protected as `decision='single'` (a compound canonical
 * name like "Bob Marley & The Wailers" instantly joins `canonicalWhole`). The MBID is
 * cached in `artist_discography_links` keyed on the same deterministic artist id the
 * scanner will mint, preserving any `lidarr_id` a prior discography fetch stored.
 */
export function recordAcquiredArtistIdentity(
  db: Database,
  input: { artistKey: string; artistName: string; mbid?: string | null },
): void {
  upsertArtistIdentity(db, {
    artistKey: input.artistKey,
    rawName: input.artistName,
    decision: 'single',
    source: 'lidarr',
  });
  if (input.mbid) {
    db.run(
      `INSERT INTO artist_discography_links (artist_id, lidarr_id, mbid, checked_at)
       VALUES (?, NULL, ?, ?)
       ON CONFLICT(artist_id) DO UPDATE SET
         mbid = excluded.mbid,
         checked_at = excluded.checked_at`,
      [input.artistKey, input.mbid, Date.now()],
    );
  }
}

/**
 * True when a stored decision says the artist under this key is one act. The
 * single-row form of `canonicalWhole`, for a caller that asks about one name at a
 * time and cannot afford to load the whole authority (the organizer, per file).
 */
export function isKnownOneAct(db: Database, artistKey: string): boolean {
  return (
    db
      .query<{ one: number }, [string]>(
        `SELECT 1 AS one FROM library_artist_identity WHERE artist_key = ? AND decision = 'single'`,
      )
      .get(artistKey) != null
  );
}

/**
 * `isKnownOneAct` for a spelling, through one alias hop: a curator who marked
 * "Gordo & Feid" one act and aliased "Gordo y Feid" to it meant both. The
 * scanner's fold guard already resolves aliases (`aliasOf` → `canonicalWhole`);
 * the organizer has to agree, because a file it misfiles under a member cannot
 * be recovered by the scanner later. `keyOf` is the artist-key function
 * (`artistIdFor`), passed in so this module keeps off the scanner's imports.
 */
export function isKnownOneActName(
  db: Database,
  name: string,
  keyOf: (name: string) => string,
): boolean {
  if (isKnownOneAct(db, keyOf(name))) return true;
  try {
    const alias = db
      .query<{ canonical_name: string }, [string]>(
        `SELECT canonical_name FROM library_artist_aliases WHERE alias_norm = ?`,
      )
      .get(normalizeArtistForGrouping(name));
    return alias != null && isKnownOneAct(db, keyOf(alias.canonical_name));
  } catch {
    return false; // library_artist_aliases absent (pre-migration): no alias to follow.
  }
}

/**
 * Compose (NFC) identity and alias text written before these writers did (issue #1440).
 *
 * The scanner stores every tag string NFC since #961, but these two side tables took
 * curator text as sent, and a macOS client sends it decomposed. The keys are
 * unaffected — `artist_key` and `alias_norm` both go through
 * `normalizeArtistForGrouping`, which folds the two forms — so only the text columns
 * change, and nothing keyed on them moves. Idempotent: a composed row is left alone.
 */
export function repairArtistIdentityNfc(db: Database): { identity: number; aliases: number } {
  let identity = 0;
  let aliases = 0;
  const idRows = db
    .query<{ artist_key: string; raw_name: string; members: string | null }, []>(
      `SELECT artist_key, raw_name, members FROM library_artist_identity`,
    )
    .all();
  for (const r of idRows) {
    const raw = r.raw_name.normalize('NFC');
    const members = r.members?.normalize('NFC') ?? null;
    if (raw === r.raw_name && members === r.members) continue;
    db.run(`UPDATE library_artist_identity SET raw_name = ?, members = ? WHERE artist_key = ?`, [
      raw,
      members,
      r.artist_key,
    ]);
    identity++;
  }
  const aliasRows = db
    .query<{ alias_norm: string; canonical_name: string }, []>(
      `SELECT alias_norm, canonical_name FROM library_artist_aliases`,
    )
    .all();
  for (const r of aliasRows) {
    const canonical = r.canonical_name.normalize('NFC');
    if (canonical === r.canonical_name) continue;
    db.run(`UPDATE library_artist_aliases SET canonical_name = ? WHERE alias_norm = ?`, [
      canonical,
      r.alias_norm,
    ]);
    aliases++;
  }
  return { identity, aliases };
}

/**
 * Upsert a resolved split decision (written by the enrichment task / seed script /
 * acquisition / the admin fix flow). A `source='user'` row is the highest authority:
 * background writers (lidarr/mb/library) can never overwrite it — only another user
 * decision can. See also {@link pendingArtistIdentityRows}, which keeps user rows out
 * of the background task's pending set permanently (no TTL re-resolution). An `unknown`
 * answers nothing, so it keeps a stored decision and only marks it checked (#1607). Text
 * is stored NFC, like every tag string the scanner writes (issue #1440).
 */
export function upsertArtistIdentity(
  db: Database,
  row: {
    artistKey: string;
    rawName: string;
    decision: 'single' | 'split' | 'unknown';
    members?: string[];
    source: string;
  },
): void {
  db.run(
    `INSERT INTO library_artist_identity (artist_key, raw_name, decision, members, source, checked_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(artist_key) DO UPDATE SET
       raw_name = excluded.raw_name,
       decision = CASE WHEN excluded.decision = 'unknown' THEN decision ELSE excluded.decision END,
       members = CASE WHEN excluded.decision = 'unknown' THEN members ELSE excluded.members END,
       source = CASE WHEN excluded.decision = 'unknown' THEN source ELSE excluded.source END,
       checked_at = excluded.checked_at
     WHERE library_artist_identity.source != 'user' OR excluded.source = 'user'`,
    [
      row.artistKey,
      row.rawName.normalize('NFC'),
      row.decision,
      row.members && row.members.length
        ? JSON.stringify(row.members.map((m) => m.normalize('NFC')))
        : null,
      row.source,
      Date.now(),
    ],
  );
}
