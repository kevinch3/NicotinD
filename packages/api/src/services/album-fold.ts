/**
 * Which album rows are a piece of another album, split off because their album
 * artist adds a collaborator to the base album's artist.
 *
 * An album is keyed on its album artist's text, so `Vicentico & Valeria
 * Bertuccelli` and `Vicentico` are two albums even when both are titled
 * `Vicentico 5`. The organizer now settles the album artist before a download
 * lands (`groupBaseArtist`), but a file that reached the library another way, or
 * before that fix, still carries the compound. This decides, from the tags alone,
 * when such a row is a fragment of the base artist's album and folds it back in.
 *
 * It only ever folds a fragment that *fills gaps* in the base. Two real releases
 * that share a title (`Ike & Tina Turner – Greatest Hits` and `Tina Turner –
 * Greatest Hits`) both number their tracks from 1, so they collide and stay apart.
 *
 * Pure: the scanner builds the candidates and applies the result.
 * → docs/library-scanner.md
 */
import { normalizeArtistForGrouping } from './album-grouping.js';
import { memberOfCredit, primaryCredit } from './artist-split.js';

export interface FoldTrack {
  /** Disc number, `1` when the file names none. */
  disc: number;
  /** Tagged track number, null when the file has none. */
  track: number | null;
  /** Every key this track's title answers to within its disc. */
  titleKeys: readonly string[];
}

export interface FoldAlbum {
  /** The album id minted from the tags alone, before any override or fold. */
  albumId: string;
  /** The album artist as tagged. */
  artist: string;
  /** One spelling of the title, for the report. */
  album: string;
  /** `normalizeForGrouping(album)`: two albums are the same title when it matches. */
  titleKey: string;
  years: readonly number[];
  /** A curator's correction applies to this album or one of its tracks. */
  overridden: boolean;
  /** A loose single: its "album" is its own track title. */
  loose: boolean;
  tracks: readonly FoldTrack[];
}

export interface AlbumFold {
  fromAlbumId: string;
  fromArtist: string;
  fromTracks: number;
  album: string;
  toAlbumId: string;
  toArtist: string;
  toTracks: number;
}

/** A fold as a build applied it: where the fragment's row was, and where its tracks went. */
export interface BuiltAlbumFold extends AlbumFold {
  /** The fragment's album id unfolded, after aliases: the row a stored library holds. */
  fromRowId: string;
  /** The album the folded tracks were built into, after the base's corrections. */
  landsIn: { albumId: string; artist: string; album: string } | null;
}

export type FoldBlockReason =
  /** The compound is recorded as one act. */
  | 'one-act'
  /** A curator's correction applies to the fragment. */
  | 'overridden'
  /**
   * More than one of the credit's members owns an album with this title. This is
   * also what stops a chain: a base that is itself a fragment names a member the
   * fragment names too, so the fragment has two owners.
   */
  | 'two-owners'
  /** The fragment is not smaller than the base. */
  | 'not-smaller'
  /** A fragment track has no track number, so it cannot be shown to fill a gap. */
  | 'unnumbered'
  /** A fragment track has a number the base already has. */
  | 'track-collision'
  /** A fragment track has a title the base already has. */
  | 'title-collision'
  /** The two carry years more than one apart. */
  | 'year';

export interface BlockedFold {
  albumId: string;
  artist: string;
  album: string;
  tracks: number;
  /** The base it would have folded into, when there is exactly one. */
  toArtist: string | null;
  reason: FoldBlockReason;
}

export interface AlbumFoldPlan {
  folds: AlbumFold[];
  /** Fragments with a base that a guard kept apart: the list a human reviews. */
  blocked: BlockedFold[];
}

/** A lead single often carries the year before its album's. */
const YEAR_TOLERANCE = 1;

const yearsApart = (a: readonly number[], b: readonly number[]): boolean =>
  a.length > 0 && b.length > 0 && a.every((x) => b.every((y) => Math.abs(x - y) > YEAR_TOLERANCE));

const slot = (t: FoldTrack): string => `${t.disc}:${t.track}`;
const titleSlots = (t: FoldTrack): string[] => t.titleKeys.map((k) => `${t.disc}:${k}`);

export interface PlanAlbumFoldsOptions {
  /**
   * The album a base is finally stored as, after corrections and aliases. Two bases
   * that resolve to one album share what they hold, so fragments folding into
   * either cannot take the same slot. Defaults to the raw album id.
   */
  destinationOf?: (album: FoldAlbum) => string;
  /** The spelling an artist's id is minted from, so a one-act alias protects its variants. */
  aliasOf?: (name: string) => string;
}

/**
 * Plan the folds among `albums`. `canonicalWhole` holds the normalized names the
 * library knows are one act, which never fold.
 *
 * Fragments are taken largest first, then by id, so the result does not depend on
 * the order the tracks were read in.
 */
export function planAlbumFolds(
  albums: readonly FoldAlbum[],
  canonicalWhole: ReadonlySet<string> = new Set(),
  opts: PlanAlbumFoldsOptions = {},
): AlbumFoldPlan {
  const destinationOf = opts.destinationOf ?? ((a: FoldAlbum) => a.albumId);
  const aliasOf = opts.aliasOf ?? ((n: string) => n);
  const byTitle = new Map<string, FoldAlbum[]>();
  for (const a of albums) {
    if (a.loose || !a.titleKey) continue;
    const same = byTitle.get(a.titleKey);
    if (same) same.push(a);
    else byTitle.set(a.titleKey, [a]);
  }

  // Every album with a same-title album owned by one of its credit's members.
  const candidates: Array<{ fragment: FoldAlbum; bases: FoldAlbum[] }> = [];
  for (const same of byTitle.values()) {
    if (same.length < 2) continue;
    for (const fragment of same) {
      const bases = same.filter(
        (b) => b !== fragment && memberOfCredit(fragment.artist, b.artist) !== null,
      );
      if (bases.length > 0) candidates.push({ fragment, bases });
    }
  }
  candidates.sort(
    (a, b) =>
      b.fragment.tracks.length - a.fragment.tracks.length ||
      (a.fragment.albumId < b.fragment.albumId ? -1 : 1),
  );

  const folds: AlbumFold[] = [];
  const blocked: BlockedFold[] = [];
  /**
   * What each destination holds once the fragments accepted so far are in it. Every
   * album that is not itself a candidate fragment and resolves there starts it.
   */
  const fragmentIds = new Set(candidates.map((c) => c.fragment.albumId));
  const taken = new Map<string, { slots: Set<string>; titles: Set<string> }>();
  const holdings = (base: FoldAlbum) => {
    const dest = destinationOf(base);
    let held = taken.get(dest);
    if (!held) {
      const there = albums.filter((a) => !fragmentIds.has(a.albumId) && destinationOf(a) === dest);
      const tracks = there.flatMap((a) => a.tracks);
      held = {
        slots: new Set(tracks.filter((t) => t.track !== null).map(slot)),
        titles: new Set(tracks.flatMap(titleSlots)),
      };
      taken.set(dest, held);
    }
    return held;
  };

  for (const { fragment, bases } of candidates) {
    const base = bases.length === 1 ? bases[0]! : null;
    const block = (reason: FoldBlockReason): void => {
      blocked.push({
        albumId: fragment.albumId,
        artist: fragment.artist,
        album: fragment.album,
        tracks: fragment.tracks.length,
        toArtist: base?.artist ?? null,
        reason,
      });
    };
    const isOneAct = [fragment.artist, primaryCredit(fragment.artist)]
      .flatMap((n) => [n, aliasOf(n)])
      .some((n) => canonicalWhole.has(normalizeArtistForGrouping(n)));
    if (isOneAct) block('one-act');
    else if (fragment.overridden) block('overridden');
    else if (!base) block('two-owners');
    else if (fragment.tracks.length >= base.tracks.length) block('not-smaller');
    else if (fragment.tracks.some((t) => t.track === null)) block('unnumbered');
    else if (yearsApart(fragment.years, base.years)) block('year');
    else {
      // Checked against the base and the fragment's own earlier tracks, so two of
      // its tracks cannot take one slot either. Committed only if all of it fits.
      const held = holdings(base);
      const slots = new Set(held.slots);
      const titles = new Set(held.titles);
      let clash: FoldBlockReason | null = null;
      for (const t of fragment.tracks) {
        if (slots.has(slot(t))) clash = 'track-collision';
        else if (titleSlots(t).some((k) => titles.has(k))) clash = 'title-collision';
        if (clash) break;
        slots.add(slot(t));
        for (const k of titleSlots(t)) titles.add(k);
      }
      if (clash) block(clash);
      else {
        held.slots = slots;
        held.titles = titles;
        folds.push({
          fromAlbumId: fragment.albumId,
          fromArtist: fragment.artist,
          fromTracks: fragment.tracks.length,
          album: fragment.album,
          toAlbumId: base.albumId,
          toArtist: base.artist,
          toTracks: base.tracks.length,
        });
      }
    }
  }
  return { folds, blocked };
}
