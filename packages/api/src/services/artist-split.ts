import { normalizeArtistForGrouping } from './album-grouping';

export interface ArtistCredit {
  name: string;
  role: 'primary' | 'featuring';
}

/**
 * Split authority sets (all values normalized via {@link normalizeArtistForGrouping}).
 *
 * - `confirmedArtists` — names known to be a **real individual artist** (they appear
 *   atomically somewhere in the library, or a Lidarr/MB lookup confirmed them). A
 *   compound is only split when *every* candidate part is confirmed.
 * - `canonicalWhole` — compound strings that Lidarr/MB says are **one act** (bands,
 *   duos like "Wisin & Yandel"). These are kept whole even when both members are
 *   independently confirmed.
 *
 * - `explicitSplits` — a curator's split decision: the compound maps to exactly these
 *   members, with no delimiter or confirmation needed ("Gordo/Feid", whose unspaced
 *   `/` the lexical pass deliberately ignores so AC/DC survives — issue #1520).
 *
 * With empty sets the parser keeps every compound whole (the safe default) — it only
 * ever splits on positive confirmation, never mangling a band/duo name. A list credit
 * (`/`, `;`) needs one confirmed name, every other delimiter needs all of them.
 */
export interface KnownArtistSets {
  confirmedArtists?: ReadonlySet<string>;
  canonicalWhole?: ReadonlySet<string>;
  explicitSplits?: ReadonlyMap<string, readonly string[]>;
}

const FEAT_BRACKET = /\s*[([]\s*(?:feat\.?|ft\.?|featuring|with|w\/)\s+([^)\]]+)[)\]]/gi;
const FEAT_BARE = /\s+(?:feat\.?|ft\.?|featuring|with|w\/)\s+(.+)$/i;

// `;` is a known artist divider in our acquisition sources (mirrors genre-split's
// separators). Like the others, it only *splits* when every part is a confirmed
// artist — see the gate in splitArtists — so a stray semicolon never mangles a name.
const DELIMITERS = [/\s*;\s*/, / & /i, / and /i, /\s*,\s+/, / \/ /, / \+ /, / vs\.? /i];

const WORD_BOUNDARY_DELIMITERS = [
  { pattern: /\bx\b/i, text: ' x ' },
  { pattern: /\by\b/i, text: ' y ' },
  { pattern: /\bcon\b/i, text: ' con ' },
];

function normalize(s: string): string {
  return normalizeArtistForGrouping(s);
}

function extractFeaturing(raw: string): { primary: string; featuring: string[] } {
  const featuringNames: string[] = [];

  let primary = raw.replace(FEAT_BRACKET, (_match, names: string) => {
    featuringNames.push(...splitOnDelimiters(names.trim()));
    return '';
  });

  const bareMatch = primary.match(FEAT_BARE);
  if (bareMatch) {
    featuringNames.push(...splitOnDelimiters(bareMatch[1].trim()));
    primary = primary.slice(0, bareMatch.index).trim();
  }

  return { primary: primary.trim(), featuring: featuringNames };
}

/**
 * Break a segment into candidate artist names on the known delimiters. This is purely
 * lexical detection — it does NOT decide whether the split *should* happen (that gate
 * lives in {@link splitArtists} and requires confirmation). Exported so the scanner can
 * ask "is this raw name a single atomic artist?" via {@link isAtomicArtist}.
 */
export function splitOnDelimiters(segment: string): string[] {
  for (const delim of DELIMITERS) {
    const parts = segment
      .split(delim)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 1) return parts.flatMap((p) => splitOnDelimiters(p));
  }

  for (const { pattern } of WORD_BOUNDARY_DELIMITERS) {
    const match = segment.match(pattern);
    if (match && match.index != null) {
      const before = segment.slice(0, match.index).trim();
      const after = segment.slice(match.index + match[0].length).trim();
      if (before && after) {
        return [...splitOnDelimiters(before), ...splitOnDelimiters(after)];
      }
    }
  }

  return [segment];
}

/**
 * True when `raw` denotes a single individual artist — no featuring credit and no
 * delimiter that would split it. The scanner uses this to decide which raw library
 * artist strings seed the `confirmedArtists` set (a compound must never confirm itself).
 */
export function isAtomicArtist(raw: string): boolean {
  if (!raw || raw === 'Unknown Artist') return true;
  const { primary, featuring } = extractFeaturing(raw);
  if (featuring.length > 0) return false;
  return splitOnDelimiters(primary).length === 1;
}

/** Only ever separate names: a `;`, or a run of spaces where a separator was stripped. */
const LIST_BREAK = /\s*;\s*|\s{2,}/;
/** ID3v2.3's list separator once a transcode flattens it: separates names, except `AC/DC`. */
const BARE_SLASH = /(?<=\S)\/(?=\S)/;

const cut = (s: string, on: RegExp): string[] =>
  s
    .split(on)
    .map((p) => p.trim())
    .filter(Boolean);

/** A slash between two-letter fragments is a name (`AC/DC`, `Au/Ra`, `VE/RA`), never a list. */
const slashSides = (piece: string): string[] => {
  const sides = cut(piece, BARE_SLASH);
  return sides.every((s) => s.length <= 2) ? [piece] : sides;
};

/** The credit without its `feat.` guests, which `splitArtists` handles on their own. */
export function primaryCredit(raw: string): string {
  return extractFeaturing(raw).primary;
}

/** Every name a list credit could hold, before asking which are artists. */
export function listCreditSides(raw: string): string[] {
  return cut(raw, LIST_BREAK).flatMap(slashSides);
}

/** A name the library knows as an artist, whole or (`Oden & Fatzo`) through each of its parts. */
export function isKnownMember(name: string, known: KnownArtistSets): boolean {
  const key = normalize(name);
  if (known.confirmedArtists?.has(key) || known.canonicalWhole?.has(key)) return true;
  const parts = splitOnDelimiters(name);
  return parts.length > 1 && parts.every((p) => known.confirmedArtists?.has(normalize(p)));
}

/**
 * Every name a credit could be naming, read off the text alone: the credit itself,
 * each side of a list, and each delimiter part of a side. `feat.` guests are left
 * out, because a guest never owns the release. Unlike {@link splitArtists} this asks
 * no authority, so it answers "could `A & B` involve `A`?", never "is it a split?".
 */
export function creditMembers(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (name: string): void => {
    const key = normalize(name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(name);
  };
  const primary = primaryCredit(raw);
  add(primary);
  // The delimiters first, so a slash name inside a longer credit (`AC/DC & Guest`)
  // is still a member: the list cut below reads its bare `/` as a separator. A part
  // that is itself a list (`Yandel/ROSALÍA`) spans two members and is not one.
  for (const part of splitOnDelimiters(primary)) {
    if (listCreditSides(part).length === 1) add(part);
  }
  for (const side of listCreditSides(primary)) {
    add(side);
    for (const part of splitOnDelimiters(side)) add(part);
  }
  return out;
}

/**
 * `base` as `compound` spells it, when `compound` is a longer credit that names
 * `base` as one whole member (`Vicentico & Valeria Bertuccelli` names `Vicentico`).
 * Null when they are the same credit, and never a substring match: `Tina` is not a
 * member of `Ike & Tina Turner`.
 */
export function memberOfCredit(compound: string, base: string): string | null {
  const key = normalize(base);
  if (!key || normalize(compound) === key) return null;
  return creditMembers(compound).find((m) => normalize(m) === key) ?? null;
}

/**
 * A list credit's members. A bare `/` separates only when one of its sides is a
 * known artist, so a real slash name (`Au/Ra`) survives, even inside a list.
 * Splitting the list first is what keeps `Wisin & Yandel/ROSALÍA` from shredding.
 */
export function listCreditMembers(raw: string, known: KnownArtistSets): string[] {
  return cut(raw, LIST_BREAK).flatMap((piece) => {
    const sides = slashSides(piece);
    return sides.some((s) => isKnownMember(s, known)) ? sides : [piece];
  });
}

/**
 * Add each atomic name to `into`. A list credit must not confirm itself, or it
 * becomes the authority that lets the next compound through the split gate; a slash
 * name with no known side (`AC/DC`) still may, so it waits until the rest are in.
 */
export function confirmAtomicNames(names: Iterable<string>, into: Set<string>): void {
  const slashNames: string[] = [];
  for (const name of names) {
    if (!name || !isAtomicArtist(name)) continue;
    if (listCreditSides(name).length > 1) slashNames.push(name);
    else into.add(normalize(name));
  }
  for (const name of slashNames) {
    const sides = listCreditSides(name);
    if (!sides.some((s) => isKnownMember(s, { confirmedArtists: into }))) into.add(normalize(name));
  }
}

/** Shortest artist segment a concatenation split may produce ("U2"/"M83" are real). */
const MIN_ARTIST_SEGMENT = 2;

/**
 * A 2-char piece must carry a digit ("U2"): letters-only ones ("ID", "ME") are words and
 * placeholders, and were both of prod's false covers (#1427).
 */
const isSegmentLongEnough = (piece: string): boolean =>
  piece.length > MIN_ARTIST_SEGMENT ||
  (piece.length === MIN_ARTIST_SEGMENT && /\p{N}/u.test(piece));

/**
 * Segment a delimiter-less artist mash ("2 MinutosTruenoDie Toten Hosen" — three
 * acts run together with no separator) into its constituent artists, or null when
 * it can't be covered entirely by confirmed real artists.
 *
 * Direct mirror of the scanner's `segmentConcatenatedGenre` (`genre-split.ts`), with
 * the same two safety rules — a delimiter-less mash has the same class of defect as a
 * mashed genre tag and the same shape of fix:
 *
 * - **Cuts only at an uppercase letter directly preceded by a letter or digit.** That
 *   is what a mash looks like ("...TruenoDie..."), and it is what stops a real name
 *   from being torn apart: "Die Toten Hosen", "Wu-Tang Clan" and "Sam & Dave" have no
 *   legal internal cut (a space or hyphen protects the boundary), so they can never be
 *   split by this path.
 * - **Every segment must be a confirmed real artist** (`resolveConfirmed` returns the
 *   confirmed spelling or null), all-or-nothing — the exact same discipline as
 *   {@link splitArtists}' delimiter gate, so it never mints a band name into pieces.
 *
 * Longest segment first (with backtracking) so a multi-word member wins over its own
 * prefix. The confirmation gate makes it safe to apply automatically at scan time.
 */
export function segmentConcatenatedArtist(
  value: string,
  resolveConfirmed: (s: string) => string | null,
): string[] | null {
  const v = value.trim().replace(/\s+/g, ' ');
  if (v.length < MIN_ARTIST_SEGMENT * 2) return null;

  // Legal cut positions: index i splits [0,i) / [i,…) when v[i] is uppercase and
  // v[i-1] is alphanumeric (so a space or a hyphen protects a compound name).
  const cuts: number[] = [];
  for (let i = 1; i < v.length; i++) {
    if (/\p{Lu}/u.test(v[i]!) && /[\p{L}\p{N}]/u.test(v[i - 1]!)) cuts.push(i);
  }
  if (cuts.length === 0) return null;

  const ends = [...cuts, v.length];
  const memo = new Map<number, string[] | null>();
  const solve = (start: number): string[] | null => {
    if (start === v.length) return [];
    const cached = memo.get(start);
    if (cached !== undefined) return cached;
    memo.set(start, null); // cycle guard (unreachable — ends strictly increase)
    // Longest candidate segment first.
    for (let i = ends.length - 1; i >= 0; i--) {
      const end = ends[i]!;
      if (end <= start) continue;
      // The whole value as one segment is not a split (even if it is confirmed
      // atomic — an atomic mash confirms itself, exactly the case we want to break).
      if (start === 0 && end === v.length) continue;
      const piece = v.slice(start, end).trim();
      if (!isSegmentLongEnough(piece)) continue;
      const confirmed = resolveConfirmed(piece);
      if (!confirmed) continue;
      const rest = solve(end);
      if (rest) {
        const out = [confirmed, ...rest];
        memo.set(start, out);
        return out;
      }
    }
    memo.set(start, null);
    return null;
  };

  const segments = solve(0);
  return segments && segments.length >= 2 ? segments : null;
}

/**
 * A list credit's artists, or null when no name in it is a known artist. One known
 * name is enough, because a `/` or `;` is a list far more often than a band name and
 * collaborators rarely appear solo (measured on prod, #1526). A member with its own
 * delimiter splits only under the all-confirmed gate, so it is never shredded.
 */
function listCreditSplit(primary: string, known: KnownArtistSets): string[] | null {
  const members = listCreditMembers(primary, known);
  if (members.length < 2 || !members.some((m) => isKnownMember(m, known))) return null;
  const confirmed = known.confirmedArtists ?? EMPTY;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const member of members) {
    const whole = confirmed.has(normalize(member)) || known.canonicalWhole?.has(normalize(member));
    const parts = whole ? [member] : splitOnDelimiters(member);
    const names = parts.every((p) => confirmed.has(normalize(p))) ? parts : [member];
    for (const name of names) {
      if (!seen.has(normalize(name))) out.push(name);
      seen.add(normalize(name));
    }
  }
  return out.length > 1 ? out : null;
}

/**
 * Segment every delimiter candidate, all-or-nothing: a candidate contributes its
 * confirmed segments, or itself when it is a confirmed artist, and one candidate
 * that is neither abandons the whole split. Same discipline as
 * {@link segmentConcatenatedArtist}, applied one level lower (issue #860).
 */
function segmentEachCandidate(
  candidates: string[],
  resolveConfirmed: (s: string) => string | null,
  canonicalWhole: ReadonlySet<string>,
): string[] | null {
  const out: string[] = [];
  for (const c of candidates) {
    // A candidate the curator (or Lidarr/MB) calls one act is never carved up —
    // the same escape hatch the whole primary gets, one level down (#860).
    if (canonicalWhole.has(normalize(c))) {
      out.push(c);
      continue;
    }
    // Segmentation first: a mash is `isAtomicArtist`, so it confirms itself.
    const segments = segmentConcatenatedArtist(c, resolveConfirmed);
    const parts = segments ?? (resolveConfirmed(c) ? [c] : null);
    if (!parts) return null;
    out.push(...parts);
  }
  return out.length > 1 ? out : null;
}

export function splitArtists(raw: string, known: KnownArtistSets = {}): ArtistCredit[] {
  const confirmedArtists = known.confirmedArtists ?? EMPTY;
  const canonicalWhole = known.canonicalWhole ?? EMPTY;

  if (!raw || raw === 'Unknown Artist') return [{ name: raw || 'Unknown Artist', role: 'primary' }];

  const { primary, featuring } = extractFeaturing(raw);

  let primaryNames: string[];
  let listed: string[] | null;
  const decided = known.explicitSplits?.get(normalize(primary));
  if (decided && decided.length > 1) {
    primaryNames = [...decided];
  } else if (canonicalWhole.has(normalize(primary))) {
    // Lidarr/MB says this compound is one act (band/duo) — never split it.
    primaryNames = [primary];
  } else if ((listed = listCreditSplit(primary, known))) {
    primaryNames = listed;
  } else {
    const candidates = splitOnDelimiters(primary);
    // Conservative: split only when every candidate is an independently confirmed
    // artist. Otherwise keep the string whole (never mangle a band name).
    if (candidates.length > 1 && candidates.every((c) => confirmedArtists.has(normalize(c)))) {
      primaryNames = candidates;
    } else {
      // No delimiter split. Last resort (issue #212): a delimiter-less mash of
      // confirmed artists ("2 MinutosTruenoDie Toten Hosen"). Same all-confirmed
      // gate, so a real single artist is never carved up. Tried per candidate
      // first (issue #860) — a mash joined to a third artist by a real delimiter
      // ("J. BalvinDua LipaBad Bunny & Tainy") has no legal cut set as a whole.
      const resolve = (s: string): string | null => (confirmedArtists.has(normalize(s)) ? s : null);
      primaryNames = segmentEachCandidate(candidates, resolve, canonicalWhole) ??
        segmentConcatenatedArtist(primary, resolve) ?? [primary];
    }
  }

  const result: ArtistCredit[] = primaryNames.map((name) => ({ name, role: 'primary' as const }));
  // Featuring credits are extracted unconditionally — a "feat. X" is an explicit,
  // unambiguous credit, so it never needs library confirmation to be surfaced.
  for (const name of featuring) {
    result.push({ name, role: 'featuring' });
  }

  return result;
}

const EMPTY: ReadonlySet<string> = new Set();

/**
 * The display text for a raw credit whose names are glued together with no separator
 * ("Los NocherosLos Tekis"), with ", " put back at each glue point. Only a cut where
 * both sides are names in `members` (the entity's own credited artists) is opened, so
 * a credit that is not a mash comes back unchanged. Display only: the stored tag text
 * stays raw, because the identity pass reads it (#860).
 */
export function unmashDisplay(raw: string, members: readonly string[]): string {
  if (!raw || members.length < 2) return raw;
  const byName = new Map(members.map((m) => [normalize(m), m]));
  const resolve = (piece: string): string | null => byName.get(normalize(piece)) ?? null;
  let out = raw;
  for (const candidate of splitOnDelimiters(raw)) {
    const segments = segmentConcatenatedArtist(candidate, resolve);
    if (segments) out = out.replace(candidate, segments.join(', '));
  }
  return out;
}

export function formatArtistDisplay(artists: ArtistCredit[]): string {
  const primaries = artists.filter((a) => a.role === 'primary');
  const feats = artists.filter((a) => a.role === 'featuring');

  let display = primaries.map((a) => a.name).join(' & ');
  if (feats.length > 0) {
    display += ` feat. ${feats.map((a) => a.name).join(' & ')}`;
  }
  return display;
}
