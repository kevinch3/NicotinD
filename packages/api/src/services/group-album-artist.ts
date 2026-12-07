/**
 * The one artist a group of downloaded files belongs under, decided for the whole
 * group so every batch of the same release reaches the same answer.
 *
 * A track credit that adds a collaborator (`Vicentico & Valeria Bertuccelli` on
 * one track of a `Vicentico` album) used to become that file's album artist: files
 * arrive a poll tick at a time, a batch of one has no folder to agree with, and a
 * batch whose artists disagreed got no album artist at all. Either way the track
 * was filed under its own artist folder and the scanner minted a second album and
 * a second artist from it.
 *
 * A leaf module (it needs only the credit parser) so the rule is testable without
 * a disk.
 */
import { normalizeArtistForGrouping } from './album-grouping.js';
import { memberOfCredit } from './artist-split.js';

export interface GroupFileCredit {
  artist?: string;
  albumArtist?: string;
  album?: string;
}

export interface GroupBaseArtistOptions {
  /** The artist the download job was created for. */
  jobArtist?: string | null;
  /** A compound the library knows is one act (`Wisin & Yandel`): it never yields. */
  isOneAct?: (name: string) => boolean;
}

/**
 * The base artist of a group, or undefined when the files do not agree on one.
 *
 * - **Job rule.** Every file is credited to the job's artist or to a longer credit
 *   that names it. Holds for a batch of one, which is what makes the answer the
 *   same whichever files a tick happened to carry.
 * - **Dominance rule** (no job to ask): the files share one album, one credit
 *   holds a strict majority, and every other credit names it.
 *
 * The spelling returned is the files' own, so the artist folder does not depend on
 * how the job happened to capitalize the name.
 */
export function groupBaseArtist(
  files: readonly GroupFileCredit[],
  opts: GroupBaseArtistOptions = {},
): string | undefined {
  const credits = new Map<string, { name: string; count: number }>();
  let total = 0;
  for (const f of files) {
    const name = f.albumArtist ?? f.artist;
    if (!name) continue;
    total++;
    const key = normalizeArtistForGrouping(name);
    const seen = credits.get(key);
    if (seen) seen.count++;
    else credits.set(key, { name, count: 1 });
  }
  if (total === 0) return undefined;

  const distinct = [...credits.values()];
  const isOneAct = opts.isOneAct ?? (() => false);
  /** `credit` as `base` spells it, when the credit is `base` or names it. */
  const baseSpelling = (credit: string, base: string): string | null => {
    if (normalizeArtistForGrouping(credit) === normalizeArtistForGrouping(base)) return credit;
    return isOneAct(credit) ? null : memberOfCredit(credit, base);
  };
  /** The base's spelling when every credit is `base` or names it, the solo one first. */
  const agreedOn = (base: string): string | undefined => {
    const spellings = distinct.map((c) => baseSpelling(c.name, base));
    if (spellings.some((s) => s === null)) return undefined;
    return credits.get(normalizeArtistForGrouping(base))?.name ?? spellings[0]!;
  };

  if (opts.jobArtist) {
    const fromJob = agreedOn(opts.jobArtist);
    if (fromJob) return fromJob;
  }

  if (distinct.length === 1) return distinct[0]!.name;

  const albums = new Set(files.map((f) => f.album?.toLowerCase()));
  if (albums.size !== 1 || albums.has(undefined)) return undefined;
  const top = distinct.reduce((a, b) => (b.count > a.count ? b : a));
  return top.count * 2 > total ? agreedOn(top.name) : undefined;
}
