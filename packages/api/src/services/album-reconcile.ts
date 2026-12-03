// packages/api/src/services/album-reconcile.ts
import { readdirSync, statSync, unlinkSync } from 'node:fs';
import { extname, join } from 'node:path';
import { getMusicMetadata, trackNoFromParse } from './music-metadata-loader.js';
import { selectAlbumTracksDetailed, type SelectableTrack } from './library-track-select.js';
import { AUDIO_EXTENSIONS } from '@nicotind/core';
import { parseOrganizerStem } from './path-sanitize.js';

/** Album folders that must never be collapsed as one album (each loose track is its own single). */
export const SINGLES_DIR_RE = /(^|[/\\])Singles$/i;

export interface ReconcileFile {
  name: string;
  title: string;
  suffix: string;
  bitRate: number;
  /** Disc number from tags. Absent/null means "the only disc" (issue #747). */
  disc?: number | null;
  /** Track number from tags. See `SelectableTrack.trackNumber` (#1089). */
  track?: number | null;
  /** Seconds, from the file's header. Absent/null means unknown: no guard applies. */
  duration?: number | null;
}

/**
 * Two copies of one (disc, title) whose durations differ by more than this are
 * taken to be different recordings, a live take beside the studio one, and both
 * are kept (#2059). Identity here is disc + title only, and this pass deletes,
 * so a wrong "same" loses a recording while a wrong "different" costs one extra
 * file that `disk.sameTrackDuplicates` still counts. Matches the `within10s`
 * bound of `replacementDurations`.
 */
export const DIFFERENT_RECORDING_S = 10;

export interface ReconcileResult {
  deletedNames: string[];
  keptNames: string[];
  /**
   * Deleted file name → the name that survived in its place. Lets a caller that
   * recorded a now-deleted path re-point at the copy that replaced it (#1032).
   */
  supersededBy: Record<string, string>;
}

/**
 * Pure keeper-selection for one album folder. Uses the SAME identity + quality
 * ranking as the library scanner (`selectAlbumTracks`): identity is `(disc,
 * title)` — canonical-title match (dropping foreign rips) when `canonicalTitles`
 * is given, else normalized title — then FLAC > lossy > bitrate, ties on
 * smallest name. Returns which files to keep vs delete. No IO — directly
 * unit-testable.
 */
export function chooseFolderKeepers(
  files: ReconcileFile[],
  canonicalTitles?: readonly string[] | null,
): ReconcileResult {
  // relPath === name here so selectAlbumTracks' deterministic tiebreak sorts by name.
  const selectable: (SelectableTrack & { name: string })[] = files.map((x) => ({
    relPath: x.name,
    name: x.name,
    title: x.title,
    suffix: x.suffix,
    bitRate: x.bitRate,
    // This pass DELETES, so a title repeated across discs must not collide (issue #747).
    disc: x.disc ?? null,
    trackNumber: x.track ?? null,
  }));
  const selection = selectAlbumTracksDetailed(selectable, canonicalTitles);
  const kept = new Set(selection.kept.map((t) => t.name));
  const durationOf = new Map(files.map((x) => [x.name, x.duration ?? null]));
  const supersededBy: Record<string, string> = {};
  for (const [loser, winner] of selection.supersededBy) {
    const a = durationOf.get(loser.name);
    const b = durationOf.get(winner.name);
    if (a != null && b != null && Math.abs(a - b) > DIFFERENT_RECORDING_S) {
      kept.add(loser.name);
      continue;
    }
    supersededBy[loser.name] = winner.name;
  }
  const keptNames: string[] = [];
  const deletedNames: string[] = [];
  for (const x of files) (kept.has(x.name) ? keptNames : deletedNames).push(x.name);
  return { keptNames, deletedNames, supersededBy };
}

/** Read a folder's audio files into ReconcileFile[] (title + disc via tag, fallback filename stem). */
export async function readFolderTracks(dir: string): Promise<ReconcileFile[]> {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  const mm = await getMusicMetadata();
  const out: ReconcileFile[] = [];
  for (const name of entries) {
    const ext = extname(name).toLowerCase();
    if (!AUDIO_EXTENSIONS.has(ext)) continue;
    const abs = join(dir, name);
    try {
      if (!statSync(abs).isFile()) continue;
    } catch {
      continue;
    }
    const stem = name.slice(0, name.length - ext.length);
    // The organizer's `D-NN - Title` name (#747) is the fallback for an untagged
    // file: its disc keeps two discs' same-titled tracks apart in this deleting pass.
    const own = parseOrganizerStem(stem);
    let title = own?.disc !== undefined ? own.title : stem;
    let bitRate = 0;
    let disc: number | null = null;
    let track: number | null = null;
    let duration: number | null = null;
    try {
      const meta = mm ? await mm.parseFile(abs, { duration: false, skipCovers: true }) : undefined;
      if (meta?.common?.title) title = meta.common.title;
      if (meta?.format?.bitrate) bitRate = Math.round(meta.format.bitrate / 1000);
      // Nullish, not truthy: the scanner keeps a `TPOS: 0`, so a truthy guard
      // here would disagree with it about the identity of the same file.
      disc = meta?.common?.discNumber ?? null;
      track = trackNoFromParse(meta) ?? null;
      // Header duration only (`duration: false` skips the full scan): enough to
      // tell a live take from the studio one, and null when a format lacks it.
      duration = meta?.format?.duration ?? null;
    } catch {
      // unreadable — fall back to filename stem + 0 bitrate
    }
    if (disc === null && own?.disc !== undefined) disc = own.disc;
    out.push({ name, title, suffix: ext.slice(1), bitRate, disc, track, duration });
  }
  return out;
}

/**
 * Reconcile one album folder on disk: keep one best copy per track, delete the
 * rest. `canonicalTitles` (from a matching album_jobs row) enables foreign-rip
 * dropping. Skips the shared `Singles` bucket. Deletes only when `apply`.
 */
export async function reconcileAlbumFolder(
  dir: string,
  canonicalTitles: readonly string[] | null,
  opts: { apply?: boolean } = {},
): Promise<ReconcileResult> {
  if (SINGLES_DIR_RE.test(dir)) return { deletedNames: [], keptNames: [], supersededBy: {} };
  const files = await readFolderTracks(dir);
  const result = chooseFolderKeepers(files, canonicalTitles);
  if (opts.apply) {
    for (const name of result.deletedNames) {
      try {
        unlinkSync(join(dir, name));
      } catch {
        // leave it; the scanner's existence-based prune will not remove a live file
      }
    }
  }
  return result;
}
