# Download Pipeline

## Scan-then-enrich (instant landing)

A completed download is organized, scanned into `library_songs` and **visible at once**.
The scanner stamps `landed_at` on INSERT (first seen; a rescan preserves it), so the
column is a timestamp for every row and no listing filters on it — it is the
`fillNewAlbumMetadata` watermark and the `/recent-songs` ordering key, nothing more.
Enrichment runs *after* the fact: `scanIncremental` fires `enrichNewSongsNow()` right
after organize+scan so the new songs' analysis tasks start immediately (out of window),
and the 60 s scheduler tick covers anything that missed the kick. Full mechanics in
[library-processing.md](library-processing.md) "Landing is instant".

Surfaces that *need* analysis do not wait on landing — they hold un-analysed tracks out
themselves: radio and recommendation feeds go through the shared eligibility predicate
([radio.md](radio.md) "Feed eligibility"), so a track with no BPM/genre yet is simply not
served there while it is already browsable, searchable and playable from its album.

The previous design (a quarantine gate that hid a download until its required steps
finished, with a 24 h valve and an opt-in curator hold) went because the wait was the
common path, not the edge case: on prod 7,195 of 14,974 songs sat hidden for more than a
day.

## Release-type model — albums, EPs & singles (Spotify-style)

NicotinD is album-centric, but loose tracks (a YouTube single, a Soulseek peer with no album tag) are **first-class** rather than hidden. Every `library_albums` row carries a `classification`: `album` | `ep` | `single` | `compilation` | `unknown`.

### Where a file lands on disk

`LibraryOrganizer` places tracks at `<Artist>/<Album>/<Track>` when an album is known, or `<Artist>/Singles/` as the fallback bucket.

**A multi-disc release stays in one folder, with the disc in the filename (issue #747).** The track
file is `NN - Title.ext`, or `D-NN - Title.ext` (`2-01 - Title.flac`) when the placement group is a
multi-disc release — no `Disc N/` subfolders, because `findCanonicalAlbumFolder`, the per-folder
dedupe and `classifyFolder` all assume one directory per album. Before this a filename had no disc
dimension, so disc 2's track 01 collided with disc 1's and `uniquePath` invented a ` (2)` suffix
indistinguishable from a real duplicate. "Multi-disc" is decided conservatively by
`isMultiDiscRelease` over the whole peer-directory group: some file's disc tag is above 1, or some
file's disc total (`discTotal` — ID3 TPOS `1/2`, Vorbis `disk.of`; written back as `n/total`, so
a transcode carries it) is above 1. Disc `1/1`, a bare
`1` and no disc tag are single-disc and keep `NN - Title.ext` exactly, so no existing song id
(path-derived) re-mints. Only an `<Artist>/<Album>` placement gets the disc; `Singles/` and unsorted
never do. A lone disc-1 file with no disc total cannot be told apart and lands as `NN - Title` — it
no longer collides with disc 2's `2-NN`, which is the point.

Everything that reads the organizer's names back accepts both shapes through
`parseOrganizerStem`: `dupKey` keys disc > 1 as its own identity (disc 1 ≡ no disc, as in
`selectAlbumTracks`), `readFolderTracks` takes the disc from the name when the tag has none,
`flacTwinExists` only skips an MP3 against a FLAC on the same disc, `inferMetadataFromPath` reads
`1-01 - Title` as disc 1 track 1 rather than an artist called "01", and `normalize-library.ts`
A1b groups by `D-NN`. **Existing files are not renamed** by this change; the one-off pass below
does that. `reorganize-library.ts --apply` would also re-file them, but it carries no song ids, so
it is not the migration.

#### Migrating existing multi-disc files (#1392)

`scripts/migrate-multidisc-names.ts` renames the files already on disk to the same shape, and
carries every song-id-keyed row onto the re-minted ids. Song ids are `sha1(path)`, so a rename
without the carry silently drops playlists, likes, lyrics, plays and analysis.

**What it renames.** `planMultiDiscRenames` works from the library rows alone. It is pure and
deterministic, so re-planning halfway through a run yields exactly the remainder:

- Scope is an `<Artist>/<Album>/<file>` folder where some row has disc > 1. `Singles/`, unsorted and
  every reserved path (`isReservedPath`) are out of scope, as they are for the organizer. The scanner
  stores no disc total, so a folder holding only disc 1 of a set keeps its names. It has nothing to
  collide with.
- `NN - Title.ext` becomes `D-NN - Title.ext`, using the row's disc and the file's own number, in the
  same folder. A name already `D-NN` for its own disc counts as done.
- A trailing ` (N)` is `uniquePath`'s collision suffix, and it comes off, when either of two things
  holds. A sibling still holds the unsuffixed name, which is the disc-collision proof. Or the tag
  title does not end in ` (N)`, which means the sibling it dodged has since gone. On prod every one
  of them is the second kind.
- Skipped and listed: `unparsed` (no organizer track prefix, which is the organizer's own output
  when a track has no number), `no-disc` (the organizer names those `NN - ` too), `disc-mismatch`,
  and `duplicate`. `duplicate` means two sources map to one target, or a target another row already
  holds. That is a same-disc duplicate, and duplicates are dedupe's job.

**Staged against the filesystem.** `stageRenames` resolves every entry on the disk the apply will
run on. The source must exist and the target must not. Anything else is `missing` or `conflict`, and
the apply refuses the whole run and writes nothing.

**Order, and why a crash resumes.** For each file, serially:

1. journal `begin`
2. `link(src, dst)`. A hard link fails rather than clobbering an existing target.
3. `unlink(src)`
4. one transaction, `migrateSongIdentity`
5. journal `done`

The disk moves first, so the DB never names a path that does not exist yet. Every intermediate
state can be seen from disk and DB alone. Both names on one inode is `linked`, so the next step is
the unlink. Only the target present, with the row still at the source, is `moved`, so the next step
is the DB step. A re-run therefore finishes a partial apply, and it changes nothing that is already
done. The journal is the audit log and the input to `--revert`. Resuming does not need it.

**What the carry moves.** `migrateSongIdentity` rewrites the `library_songs` row under the new id and
path. It copies every column, so starred, hidden, analysis and tag edits survive. It does not
rescan, because a rescan would depend on the file's tags parsing back identically. Then:

- `carrySongCuration` moves `SONG_CARRY_TABLES` (including `curation_flags` and
  `curation_flag_reports` on `target_kind = 'song'`, and `play_events` since #2032), the song genre
  override and `acquisitions`.
- `RENAME_ALSO_MOVES` covers the tables that `carrySongCuration` exempts because its other callers
  re-encode or re-scan: `library_song_artists`, `library_song_genres`, the analysis-failure ledger,
  pending tag writes, and `acquisition_job_items` (addon playlists). It listed `play_events` too
  until the shared list took it.
- `RENAME_KEEPS` records what stays put: the radio-poll measurements, the provenance log and the
  audit log.

`scan_cache` is dropped for the old path, never moved, because its cached track embeds the old
`relPath` and would re-mint the old id. A test enumerates the live schema's song-keyed columns and
fails on any column in none of the three lists.

**Measured on prod (2026-09-30, read-only, the real planner over the real rows).** 21,773 rows. 132
multi-disc folders. **2,943 renames** in 131 folders, 119 of which drop a ` (N)` suffix. 22 are
already `D-NN`. 0 duplicates. Skipped: 642 `unparsed` and 82 `no-disc`. All 2,943 sources exist,
and no target is occupied. For the sandbox evidence (a prod DB copy plus placeholder files), see
the description of the PR that closed #1392.

**Owner run procedure** (inside the container: `docker compose exec nicotind sh -lc 'cd /app && …'`):

1. `bun run packages/api/src/scripts/migrate-multidisc-names.ts > /data/nicotind/backups/multidisc-dry.txt`
   Read the summary at the end. `BLOCKED` lines mean the apply will refuse.
2. `bun run packages/api/src/scripts/migrate-multidisc-names.ts --apply` takes a `VACUUM INTO`
   snapshot `backups/pre-multidisc-rename-<ts>.db` first, and cannot run without one. It then renames
   and carries. It prints the carried row counts before and after, and a re-plan count, which should
   be 0.
3. Verify. Re-run the dry run: expect `Planned renames: 0`. The `missing_file` count in library
   health should be unchanged. A playlist that holds a renamed track still plays it.
4. **Rollback.** `--revert backups/multidisc-rename-<ts>.jsonl` replays the journal backwards through
   the same staged, resumable path. Names, ids and everything carried go back, and whatever was
   played or starred in between is kept. The last resort is restoring the snapshot, but it only
   covers the DB. The files would then need the revert's renames.

A full rescan after the apply is safe. The renamed rows' ids already match their paths, so the scan
updates them in place.

- **Multi-file downloads**: `classifyFolder` in `compilation-tagger.ts` derives the album from the peer folder name (single-artist consolidation path).
- **Single-file downloads**: `deriveFolderTags` in `library-organizer.ts` calls `inferFolderAlbum` (`path-inference.ts`) to derive the album from the peer directory's leaf segment when the ID3 album tag is missing. Generic folder names ("downloads", "src", "music", …) and folders that just echo the artist name are blocked by `looksLikeGenericFolder` so they don't become fake albums.

**The album artist is decided for the group, before either path runs.** `groupBaseArtist`
(`group-album-artist.ts`) answers once for the files being placed, and its answer is the same
whichever files a batch holds. That matters because addon files are ingested a poll tick at a time,
so a batch is often one file. One track of a `Vicentico` album credited `Vicentico & Valeria
Bertuccelli` used to take that credit as its album artist (a batch of one), or get no album artist at
all (a batch whose artists disagreed). Either way it was filed under its own artist folder, and the
scanner minted a second album and a second artist from it: one job, "View 2 albums".

- **Job rule.** Every file is credited to the job's artist, or to a longer credit that names it as a
  whole member (`memberOfCredit`, `artist-split.ts`: the credit's list sides and delimiter parts, never
  a substring, never a `feat.` guest). The base is the job's artist, in the files' own spelling. This
  holds for a batch of one, and it does not depend on `album_from_folder`: that flag protects the
  file's *album* tag (#1540), not its artist.
- **Dominance rule**, when there is no job to ask: the files share one album tag, one credit holds a
  strict majority, and every other credit names it.
- **One-act escape.** A compound the library knows is one act (`library_artist_identity`,
  `decision = 'single'`, read through the organizer's `oneActLookup` option, `isKnownOneActName`) never yields, and neither does a spelling aliased to one, as the scanner's fold guard reads it. A job for
  `Tina Turner` whose files are all `Ike & Tina Turner` therefore lands under `Tina Turner` unless the
  duo is a known act. That is deliberate: a rule that only moved a *minority* credit would file the
  same album differently depending on how many files a tick carried.

A credit that names the base also counts as the base when the folder is classified, so three
collaborations on one artist's album are not three artists, and the album is not filed under
`Various Artists` by the coherent-album rule. The base is stamped as ALBUMARTIST on every file, so
they land in one `<Artist>/<Album>/` folder, and each file keeps its own ARTIST credit. Albums that
were already split are folded back at scan time (`planAlbumFolds`) → [library-scanner.md](library-scanner.md).

The organizer **no longer force-writes `album="Singles"`** for the bucket fallback — it leaves the album tag empty so the scanner can derive a per-track single (below). The file still physically lives under `<Artist>/Singles/`; only its canonical identity changes.

### Un-bucketing at scan time (each loose track = its own single)

`library-scanner.ts` `resolveTags` calls the exported pure `isLooseSinglesBucket(dir, album)`: when a track has no usable album (`Unknown Album`) **or** sits in the synthetic `<Artist>/Singles/` bucket, its album becomes the **track title**. So `albumIdFor(artist, title)` mints a distinct album per loose track — each surfaces as its own single card instead of all collapsing into one hidden `Singles` bucket. Format-duplicates of the same single still collapse via the shared normalized-title group key (`selectAlbumTracks`). Legacy files the old organizer force-tagged `"Singles"` migrate automatically on the next full rescan (the folder-name check overrides the stale tag). *Trade-off:* a real compilation literally titled "Singles" in `<Artist>/Singles/` now splits into per-track cards — rare and arguably correct.

### Metadata-first classification (`LibraryCurator`)

`LibraryCurator.reclassify(albumIds?)` classifies each album by the rules below. It runs **scoped to
the albums a scan actually touched** at the download seam — `reconcileAlbums` returns the ids it
rebuilt and `scanIncremental` passes them straight through — and unscoped (`reclassifyAll()`) only
for the boot sweep and the explicit full-rescan routes.

Scoping is sound because the classifier is row-local: an album's verdict reads its own row, its own
`library_release_meta` type, whether its own songs have real titles, and a `protectedKeys` probe into
the acquisition-job tables. No album's result depends on another album's state. Unscoped, this read
every row of `library_albums` plus a full pass over `library_songs` **once per ingest batch**, so a
12-track album arriving in four batches paid for the whole library four times and the cost grew with
the library rather than with the work. A write is skipped when the row already holds the verdict, so
the steady state stops churning the WAL; the reported counters are derived from the classification,
not from the write, and are unchanged either way.

The rules:

1. `manual_override` wins (user choice sticks across rescans).
2. **Authoritative metadata** — the Lidarr/MusicBrainz `albumType` from the `library_release_meta` side table (`release-meta-store.ts`, keyed on `albumId`, off the scanner-managed rows so it survives prunes). A known catalog release is never hidden.
3. **Heuristic fallback** — `1 → single`, `2–6 → ep`, `7+ → album`; the `[Unknown Album]/[Unknown Artist]` mega-bucket and unknown-identity single rows are hidden.

**Metadata wins — except when the folder flatly contradicts it (issue #315).** Release titles collide
across types: Dua Lipa has both an album *and* a single called "Future Nostalgia", so the catalog
lookup can attach the single's type to the album's folder. Nothing re-evaluates that as the
remaining tracks land, and because the grid filters on classification, an **18-track album vanished
from Albums** and showed up under Singles & EPs. `contradictsTrackCount` overrides a catalog
`single`/`ep` claim once the album holds **≥ 10 tracks**.

The threshold is deliberately well clear of the `ep` band (6) rather than adjacent to it, and it was
picked from the data rather than by taste: a maxi-single with remixes genuinely **is** a single, and
prod has real 7–8-track examples ("Alejandro", "Paparazzi" — Lady Gaga) that must keep their catalog
type. Measured against the live library, ≥ 10 flips **9** rows that are unambiguously albums
(Waterloo 20, Future Nostalgia 18, She Wolf 18, Space Oddity 16, Ready For The Weekend 14, Teenage
Dream 13, The Plot 13, Evanescence 12, Una Última Vez 11) and keeps all **3** genuine maxi-singles.

The guard is **one-directional** — only an implausibly *short* claim is doubted. A catalog `album`
or `compilation` is never second-guessed, whatever the track count. It is a backstop against a
mismatched lookup, not general distrust of metadata; the deeper fix is re-evaluating classification
when an album gains tracks after its first scan (noted on #315).

### Grid exclusion (centralized) & where singles surface

The main Albums grid stays album-only via a **single** definition, `GRID_CLASSIFICATION_SQL = classification IN ('album','compilation')` in `routes/library.ts`, applied by `GET /api/library/albums` (so no listing endpoint can re-pollute the grid by forgetting the filter). Singles & EPs surface elsewhere:

- `GET /api/library/artists/:id` returns `{ artist, albums, singlesAndEps }` (the web renders a **Singles & EPs** section).
- `GET /api/library/singles?type=&size=&offset=` is the dedicated singles/EPs listing (the web's Library → **Singles** tab).

### Ingest-time enrichment (best-effort)

`SingleEnrichmentService` (`services/single-enrichment.service.ts`), wired into `AcquireWatcher` for URL acquisitions, runs **after** the incremental scan: for each just-scanned loose single/EP it does a best-effort `CatalogService.search("<artist> <title>")` Lidarr/MusicBrainz lookup and writes the canonical **release type** (`release-meta-store`) + **album/artist artwork** (`artwork-store`) keyed on the scanner's ids, then the caller reclassifies. It **degrades gracefully**: Lidarr unconfigured / lookup failure / no match → the heuristic classification + on-disk art stand. Only wired when Lidarr is configured (the callback is `undefined` otherwise).

Files mislabeled as Singles before the original organizer fix can still be repaired with `bun run packages/api/src/scripts/repair-singles.ts`.

---

## Duplicate prevention (three layers)

Shared logic lives in `packages/api/src/services/album-dedupe.ts` (`dupKey`/`pickKeeper`/`dedupeFolder`), reused by the manual `repair-album-dupes.ts` script.

**One organizer, one batch at a time (#1026).** `index.ts` builds a single `LibraryOrganizer` and
hands it to three independent lanes — the addon poller, `AcquireWatcher` and
`LibraryImportService` — while `organizeBatch` keeps its per-batch state (`touchedAlbumDirs`, the
album-folder cache) on the instance. That was safe until #809 moved the poller's organize out of the
non-reentrant tick onto a background pump; after it, two lanes could interleave and share one
`touchedAlbumDirs`. Measured, a batch came back reporting the *other* lane's album dir, which means
the auto-dedupe pass below reconciles a folder it does not own — silently, since the files still land
and nothing logs. `organizeBatch` now queues on an internal promise chain so batches run one at a
time across every lane, which only makes true what the body already assumed. An empty batch skips the
queue, and a rejected batch does not wedge the next caller.

1. **Format preference** — when config `downloads.preferFlacSkipMp3` is on, `LibraryOrganizer.placeFile` drops an incoming MP3 (and removes its source) if a same-title FLAC already sits in the destination album folder.
2. **Auto-dedupe** — after each batch, `organizeBatch` runs `dedupeFolder` on every real `<Artist>/<Album>` dir it touched (never `Singles`/unsorted), removing collision-suffix/mixed-format true copies and returning `dedupedBasenames` so `DownloadWatcher` prunes the matching `completed_downloads` rows. On by default (`autoDedupe`).
3. **Cross-edition folder consolidation** — auto-dedupe is *per folder*, so duplicates split across sibling edition folders (`<Artist>/Ultraviolence/` + `<Artist>/Ultraviolence (JP Deluxe Edition)/`) were never collapsed: album-grouping merges them into one *card* but they stay duplicated on disk. So `placeFile` now resolves the destination through `findCanonicalAlbumFolder(artist, album)` — it reuses an existing same-album folder by the edition-collapsing `albumGroupKey` (a per-batch readdir cache covers on-disk siblings *and* dirs created earlier in the same batch; it picks the fullest match, preferring the shortest/base title on a tie). Deluxe/remaster/JP/year-tagged editions therefore land in **one** `<Artist>/<Album>` dir and layer 2 then collapses the cross-edition true-dups. The active-job canonical name (`applyJobCanonicalName`) still wins when present; the feature is gated by `dedupeAcrossEditions` (default on); `normalizeForGrouping` keeps genuinely distinct titles ("Greatest Hits" vs "II") and live albums separate. **Editions already split on disk** (acquired before this) are merged by the existing `scripts/repair-album-folders.ts` (group by `albumGroupKey` → fullest canonical → move files in → trim to the recorded Lidarr tracklist or `dupKey` → drop empty siblings; dry-run unless `--apply`).

### A deduped acquisition still has to resolve (#1032)

`organizeBatch` stamps `file.relativePath` in `organizeGroup` and **only then** runs the dedupe pass,
so a file whose track the library already held is unlinked *after* its path was recorded. The addon
poller wrote that path into `acquisition_job_items.relative_path` and discarded `organizeBatch`'s
return value entirely, leaving the item pointing at a file that had just been deleted. Nothing could
ever resolve it: the item sat at `organized`, and `recomputeStage` correctly refused to close a job
holding a non-terminal item, so the whole job sat at `stage=scanning` until the 24 h idle valve wrote
off an acquisition that had actually succeeded. Measured on prod at 0.6.16: **8 of 8 jobs stranded**,
14 items, oldest 22.4 h.

So `chooseFolderKeepers` now reports `supersededBy` (dropped name → the name kept in its place),
`reconcileTouched` maps it to music-dir-relative paths as `OrganizeResult.supersededRelPaths`, and the
poller records **the survivor's** path. The item then resolves through the normal
`markItemsScanned` / `reresolveOrganizedItems` route to the copy the user actually has, and the job
closes. The pairing is exact rather than inferred — `selectAlbumTracksDetailed` returns the same
keeper set as `selectAlbumTracks` plus the grouping that produced it, so the winner each casualty lost
to is known, not guessed at by re-matching filenames.

Note what is *not* a failure here: the user asked for tracks they already owned, and the organizer was
right to decline a second copy. Only the bookkeeping was wrong.

### A better copy keeps the song's history (#2032)

The same map carries the opposite case: a **library** file that lost to an incoming one, because the
incoming copy ranks higher (lossless, then bitrate). The reconcile deleting the worse file is existing
behaviour for every duplicate; what was missing was the song's identity. Song ids are `sha1(path)`, so
the winner is a new song, and the album-scoped scan's prune (`pruneAlbumOrphans`) re-matched only genre
overrides by title, artist and duration. Likes, playlist membership, plays, lyrics and album overrides
stayed keyed to an id nothing had.

`replacedLibraryFiles` picks those pairs out of `supersededRelPaths` (loser not placed by this batch,
winner placed by it). `snapshotReplacedSongs` reads each old row's `starred`/`hidden` **before** the
scan, because the prune deletes the row and those two columns with it; every other song-keyed table
survives the prune by id. A pair is kept even when its row is already gone: the library watcher starts
a full scan seconds after a transcode removes its source, and if that scan prunes the old row first,
only the two columns are lost, not the history. After the scan, `carryReplacedSongs` restores the two
columns (when they were caught) and runs `carrySongCuration`, the same carry the transcode and the
multi-disc rename use, so `check:song-carry-coverage` covers this caller with no list of its own. A new
file the scan did not index is left alone (there is no row to carry to). An old row the prune kept,
because the new copy was filed under another album row, is dropped and its album pruned, so the song
is not listed twice.

**Asking for one.** `requestBetterCopy` (`services/song-improve.ts`), behind
`POST /api/library/songs/:id/improve` and the MCP `improve_song` tool, starts a track Get named after
the song's own `<Artist>/<Album>` **folder** (`albumFolderOf`), not its album row: an override or a
split renames the row while the file stays put, and only a copy that lands in the same folder meets
the reconcile (`applyJobCanonicalName` names the destination after the job's album). A song outside
such a folder (a loose single in `Singles`, which the reconcile never collapses, or a layout the
organizer did not make) is refused with `not-in-album-folder` rather than duplicated. Nothing here
ranks quality itself. An active, uncancelled track Get for the same song answers `in-flight` instead
of queueing a second hunt.

Limits, on the record. The reconcile matches on disc and title, so a live take of the same title at a
higher bitrate can still replace a studio one (#2059). A copy whose album-artist tag names someone else
is filed under that artist and never meets the reconcile. And the scanner's own one-copy-per-album
rule still prunes a not-selected duplicate with only playlist and genre re-matching (#2061).

**Every organize lane carries.** The addon poller, the import service (`LibraryImportService`) and
the URL watcher (`AcquireWatcher`) all run the shared `organizeBatch`, so all three take
`snapshotBatchReplacements` before their scan and `carryReplacedSongs` after it (#2061). Until then
only the poller did, and an imported or URL-fetched copy that won the reconcile dropped the replaced
song's history exactly as every lane had before #2032.

---

## Lossless → Opus standardization (storage + web playback)

FLAC is overkill for web streaming and large on disk. `downloads.transcodeLossless` is **default-on at 192 kbps** (config / `NICOTIND_TRANSCODE_LOSSLESS_ENABLED` + `NICOTIND_TRANSCODE_LOSSLESS_BITRATE`; set `enabled:false` to keep originals). When enabled, lossless downloads are transcoded to the library format (Opus by default, see [Choosing the format](#choosing-the-format-1256-1255)) and **already-lossy files (MP3/AAC/…) are left untouched**. The lossless set is shared (`isLossless()` in `library-track-select.ts`); the encoder is `post-download-transcode.ts` `transcodeToLibraryFormat()` (ffmpeg `libopus`, replace-in-place: write `<name>.opus`, drop the original). Everything is gated on `ffmpegAvailable()`.

**No blocking subprocesses on this path (#1304).** Every ffmpeg/ffprobe call made per ingested
track — the output duration check, the cover re-compress ladder (`preparePicture`), the cover
attach (`attachPictureToOpus`, `attachPictureAsStream`), the Ogg picture read-back
(`readOggPicture`) and the fallback staged-file bitrate probe (`probeAudioFile`, bounded to 4 at once) — goes
through `execFileAsync` (`services/exec-file.ts`). They used `execFileSync`, which froze every HTTP
request and stream for the length of each call and serialized the `TRANSCODE_CONCURRENCY` pool on
them. `exec-file.test.ts` fails if `execFileSync(` reappears in those files; the one left in
`transcode.ts` is the memoized boot-time `ffmpeg -version` presence probe.

**The encode writes the settled tags itself (#1305).** The organizer's `finishPlacement` settles
every placed file to its album identity plus the file's junk-stripped artist/title/track
(`canonicalTagsFor`). For a lossless placement those values used to land in a separate
`writeAudioTags` pass after the encode — an ffprobe, a picture read and two full-file remuxes on an
Opus file. `transcodePlacement` now hands the same `CanonicalTags` to `transcodeToLibraryFormat`,
which appends them (via `canonicalTagMetadataArgs`, the key spellings `writeFfmpegTags` uses) after
the carried metadata so they win. `finishPlacement` still reads the result back and writes only what
differs, so it stays the safety net — an `.m4a` or `.mp3` target, whose post-encode carry or ID3
year spelling can still disagree, simply takes the old path. The compilation flag is left to that
pass too. Not done yet: carrying the cover inside the encode (an Ogg picture is too large for a
`-metadata` argument, and an ffmetadata input would replace `-map_metadata 0`).

The in-progress encode is written to a **dot-prefixed** temp path
(`transcodeTempPathFor`) so that a run killed mid-write — a deploy restart, an OOM — leaves a file
the scanner cannot ingest. Every *handled* failure already unlinks the temp; the hidden name is
for the failures no `finally` can catch, which is how a truncated 2 MiB artifact sat in the library
tree for seven weeks. `sweepStaleTranscodeTemps()` runs at boot and clears leftovers, including
ones written under the old un-hidden name (#841).

**The encode runs pooled across a batch.** Measured on prod at 0.6.17 over 18 real ingests, the
lossless→Opus encode is **94% of an organize batch** (109.3 s of 116.3 s) at a median 2.9 s per file,
and `organizeMs` is in turn 90-95% of the whole ingest — so this one ffmpeg call is very nearly the
entire pipeline. It is also pure CPU work that shares nothing between files: each encode reads one
path and writes a temp keyed on that file's own stem.

So `organizeGroup` runs in three phases. `placeOnDisk` is **serial** and must stay that way — it owns
the batch-shared state (`planPlacement`'s collision-name set, `albumFolderCache`, `touchedAlbumDirs`)
and its order decides which file gets a `(2)` suffix. `transcodePlacement` is then pooled through the
shared `mapPool` at `TRANSCODE_CONCURRENCY = 4`. `finishPlacement` (tag rewrite, provenance record,
source-dir prune) is serial again and runs after the encode, because it must read and write the
*final* `.opus`.

Four is a deliberate constant rather than `cpus().length`: the encode is CPU-bound, but the host also
runs the analysis sidecar and whatever else shares it, and an organize batch should not get to take
every core. Measured on prod (8 cores, load ~1.8), four concurrent encodes of a 3-minute FLAC took
**3.4 s against 10.0 s serial** — most of the way to linear already, so more would mostly be taking
cores off neighbours.

**One process-wide ffmpeg cap on top (#1312).** The organizer pool, enrichment (3 per task), stream
transcodes and waveform decodes each cap only themselves, so together they could run far more
children than the host has cores. Every ffmpeg/ffprobe child now also holds a slot of
`ffmpegSlots` (`services/ffmpeg-slots.ts`): `execFileAsync` takes one for every probe and remux,
and each direct `spawn(ffmpegBinary(), …)` is wrapped in `withFfmpegSlot`. The size is
`NICOTIND_FFMPEG_SLOTS`, or the core count (`os.availableParallelism()`, at least 2). Work a
listener is waiting on — `transcodeToFile` for `/api/stream`, the `/peaks` waveform decode — is
`interactive`; everything else is `batch`. Batch may hold at most `size - 1` slots, so one is always
free for interactive, and a released slot goes to a waiting interactive caller before any queued
batch one: a batch flood delays a stream by at most one slot's release, and only when interactive
work already fills the reserved slot. A call made inside a held slot (the tag write re-attaching a
cover, the transcode's output probe) runs under that slot instead of taking a second, which would
deadlock once every holder did it. The per-caller limits stay; the slots only bound their sum.
`ffmpeg-slots.test.ts` proves the ordering and that every direct spawner is wrapped. `fpcalc`
(AcoustID) is not an ffmpeg child and is not counted.

This makes `transcodeSumMs` no longer the elapsed time: it sums each encode's own duration and so
exceeds the wall clock once they overlap. `transcodeWallMs` reports the pooled phase's actual
duration. The sum is the CPU bill, the wall is the wait.

**Imperfect-but-playable sources retry leniently (issue #534)**: the first pass runs strict (`-err_detect explode -xerror` + `+discardcorrupt`) so damage fails fast; on a non-zero exit it retries once **without** the strict flags — a single corrupt frame (routine in Soulseek rips; a real prod album hit this on every track) decodes fine leniently, and rejecting it left the file un-standardized forever. The post-write duration validation still guards the lenient output, so a genuinely truncated source is rejected in both modes. ffmpeg's stderr tail is captured into the thrown error (same contract `track-analysis.ts` adopted) — the log now says `invalid sync code`, not the opaque `exited with code 183`.

**Detection is codec-aware, not extension-only** (`isLosslessFile()` in
`post-download-transcode.ts`): unambiguous extensions (flac/wav/aiff/ape/wv)
are decided without IO, but `.m4a`/`.m4b`/`.mp4` are probed with
music-metadata (`format.lossless`) because **ALAC (Apple Lossless) ships in
the exact same container as lossy AAC** — the `alac` entry in the extension
set never matches real files. ALAC matters doubly: it's lossless (storage) and
**no browser can decode it** (Firefox: `NS_ERROR_DOM_MEDIA_METADATA_ERR`,
Chrome likewise), so an ALAC file that slips through is unplayable in the web
UI whenever server transcoding is off. Found in real use 2026-07-07: 63 ALAC
`.m4a`s across 8 albums had bypassed the standardization. A probe failure
(unreadable/corrupt file, music-metadata absent) answers `false` and the file
is left untouched. Both the ingest hook and the existing-library migration use
`isLosslessFile`, so a library pass (`convert-library.ts` / admin
`POST /api/admin/transcode-library`) also sweeps up historical ALAC.

### The library's format table is not the streaming one (#1256)

Both paths encode audio with ffmpeg, so the obvious move is one shared table. It is wrong, and the
case that proves it is `aac`.

`FORMAT_ARGS` (`services/transcode.ts`) answers *"how do I encode bytes for this request"*. Those
bytes are ephemeral: nothing tags them, nothing scans them, a wrong one costs a cache miss.
`LIBRARY_FORMATS` (`services/library-format.ts`) answers *"what may the library be made of"*, where
the bytes are permanent, tagged, re-scanned, and replace a file that is then deleted.

| | streaming (`FORMAT_ARGS`) | library (`LIBRARY_FORMATS`) |
| --- | --- | --- |
| `opus` | `-f ogg` → served | `-f ogg` → `.opus`, taggable, header gain |
| `mp3` | `-f mp3` → served | `-f mp3` → `.mp3`, taggable, **no** gain field, no art cap |
| `aac` | `-f adts` `.aac` → served | `-f ipod` → `.m4a`, taggable (freeform atoms), no art cap, **no** gain field. `.aac`/adts would be **invalid**: in `AUDIO_EXTENSIONS` but in neither `ID3_EXTS` nor `VORBIS_EXTS`, so `writeAudioTags` returns `false` |

So an `.aac` library would be indexed by the scanner and permanently untaggable — every tag write
silently refused. Library AAC has to be `.m4a` through the `ipod` muxer, which is a *different muxer
for the same codec*. Two tables that look alike are not evidence that one of them is redundant.

That route also needed #1177 before it could be a *valid* choice, and #1177 is now closed: the mov
muxer silently ignores `-metadata BPM=`, so `.m4a` files ended with no tempo atom and were
re-analysed forever. `BPM_METADATA_KEY` (`audio-tags.ts`) overrides the key to `tmpo` for that one
container — see *Tags across a container change* below. #1274 then made the other eleven fields
writable (freeform atoms, same section), and #1279 registered AAC. Two things it needed of its own:
an `.m4a` target reads its source's tags and the encode writes every field `ipod` accepts as explicit
`-metadata` (`ffmpegTagMetadataArgs` — `tmpo` for BPM, which `-map_metadata` alone drops); then,
**after** the cover, whose own remux drops freeform atoms *and* `tmpo`, the strategy's
`postEncodeTags` (`writeMp4FreeformTags`) patches the rest into `moov` in place — including the
work/movement atoms `©wrk`/`©mvn`/`©mvi` (#1369), which a later retag remux also carries from the
file (`readStandardAtoms`), since that remux drops them too. That hook replaced
two `targetExt === 'm4a'` checks and a full second `writeAudioTags` remux per file (#1288, #1289), and
the source read skips covers, since `AudioTags` has no picture field. It encodes without `+faststart`, because
`writeFreeformAtoms` needs `moov` after `mdat`. A 2.9 MB `covr` reads back byte-exact, so it has no
art cap. Every post-encode carry write goes through one failure policy (`carryWrite`, #1287):
`writeAudioTags` signals failure by returning `false` as well as by throwing, and either means the
fields are missing from the library file, so both warn — before, the lyrics/compilation write
ignored a `false` and the file landed without them silently.

### Choosing the format (#1256, #1255)

`LibraryFormatSettings` (`services/library-format-settings.ts`) persists the choice in
`app_settings`, admin-editable at `PUT /api/settings/library-format` and rendered by the **Library
format** admin panel. Validated with zod against `LIBRARY_FORMATS` itself, so a format added to the
registry becomes selectable without a second list going stale, and one removed stops validating.
A corrupt or unknown persisted value falls back to the default rather than throwing — the conversion
pass is the thing an operator would use to fix a mess, so a settings row must not take it down.

**It is read per run, never captured at construction.** The Admin task, the `normalize-loudness`
task and `convert-library.ts` all call `getLibraryFormatSettings` at the moment they run, and the
download path reads it per placement through the organizer's `libraryFormat` reader. A value
frozen at boot would convert to the old target while the UI showed the new one. Until #1290 the
download path passed no format at all, so every new acquisition landed as Opus whatever the
setting said and the library re-diverged from the operator's choice on each download.
`reorganize-library.ts --transcode` has no DB handle and still targets the default.

**Two things make it honest rather than a dropdown.**

*The capabilities ship with the list.* `GET` returns each format's `canNormalizeLoudness`, derived
from the strategy's own `writeGain`, and the panel renders it beside the option. A selector that
silently disables loudness normalization is worse than no selector, because the capability loss has
no symptom — so it is stated where the decision is made. The `normalize-loudness` task's
`available()` says the same thing in the same words when the chosen format cannot do it, instead of
offering a pass that would visit nothing.

*A destructive change is counted and confirmed.* `formatChangeImpact` counts, in SQL, how many songs
a change would re-encode. `PUT` answers **409 `CONFIRM_REQUIRED`** with that count unless
`confirm: true` is sent. The setting reads like a preference and is not one on a populated library:
`scope: 'all'` takes everything that is not already the target, and `songId` is derived from the
relative path, so a new extension **re-mints every song id** and the 13-table carry runs per file.
Choosing a format on an empty library stays free — making someone confirm a no-op only teaches them
to click through.

Where they genuinely agree they share: the Opus strategy's `encodeArgs` calls `FORMAT_ARGS.opus.args`
rather than writing the tuple out again, which is the duplicate this seam removed.
`nicotind/shared-helpers` registers both names so a third copy fails CI — note it matches on the *name*,
so it could never have caught the original inline array literal.

`FormatStrategy` makes each per-format fact a field rather than a constant: `ext`, `encodeArgs`,
`bitrateFor` (its own ladder — Opus 96k ≈ mp3 160k), `maxEmbeddedPictureBytes` (an Ogg reader limit
in `music-metadata` ≤ 11.14, not a format property), `embedArt`, `encodeArtArgs` (args that carry the cover in the encode itself, or `null` where `embedArt` attaches it afterwards), and `writeGain`. `writeGain` is `((path, db) => boolean) | null`
**in the type**: Opus carries `output_gain` in `OpusHead`, mp3 and AAC carry nothing equivalent, and
a nullable field forces every call site to handle that gap at compile time instead of a user
discovering that normalization silently did nothing.

### New downloads (no identity churn)

The hook fires in `LibraryOrganizer.placeFile()` **after the move and before the incremental scan**. Because the scanner only ever sees the final `.opus` path, the song's path-derived `songId` is computed once — no orphaned curation, and format-preference dedup keeps working (all kept files are opus). A transcode failure is best-effort: it logs and leaves the original in place.

### Acquire-flow reminder (UI surface)

`downloads.transcodeLossless` used to be **env/YAML-only** (captured into `LibraryOrganizer` at boot; no runtime toggle). Users never saw it, so a lossless pick silently became Opus. It is now admin-editable via `app_settings.downloads` (see *One resolved setting* below). `GET /api/settings/downloads` (`routes/settings.ts`, any authenticated user, read-only) exposes the **effective** `{ transcodeLossless: {enabled, format, bitRate}, ffmpegAvailable }` so the search/acquire page can show an **accurate** reminder: a "Lossless picks are stored as Opus Nk to save space" note under the Results header plus a per-row `→ Opus Nk` chip on lossless candidates. The web gate is `transcodeActive = enabled && ffmpegAvailable` **and** a lossless item actually in view (`isLosslessCandidate` checks the pick's extension) — so it never promises a conversion that won't happen for a 320k MP3 pick, and it disappears entirely when transcoding is off or ffmpeg is missing.

### Existing library (`transcodeLibraryToFormat`, the careful part)

`services/library-transcode.ts` converts the lossless files already in the library — via `scripts/convert-library.ts` (`--apply`, optional `--bitrate`; dry-run reports candidates) or admin `POST /api/admin/transcode-library` (`?dryRun=1`). Re-encoding changes a file's extension → its relative path → its derived `songId` **and** its `acquisitions` key. Album-keyed data (`library_artwork`, `library_release_meta`, classification, all keyed on the tag-derived `albumId`) is unaffected and survives; song-keyed data does not, so **per file** the job:

1. reads the old `library_songs` row (`id`, `album_id`, `path`, `starred`, `hidden`);
2. transcodes on disk (FLAC → opus, original removed);
3. `scanPaths([newRel])` inserts the new opus row;
4. **one transaction** drops the stale lossless row, carries `starred`/`hidden` onto the new id, calls `carrySongCuration` and refreshes the album aggregate.

**Why the scan runs before the delete.** It used to be the other way round, with the delete
committed *outside* the transaction so `scanPaths` would see a library it had already adjusted. A
scan that threw then left the old row gone and the new one never inserted: the song vanished until
the next full rescan, and the `catch` only counted a failure. Scanning first means either both rows
exist briefly or neither changes, and the aggregate is recomputed explicitly instead of relying on
ordering.

### `carrySongCuration` — the mapping is known, so don't go looking for it

`services/song-curation-carry.ts` moves `playlist_songs.song_id`,
`library_genre_overrides` (scope `song`) and `acquisitions.relative_path` onto a new song identity.
None has an FK on `song_id` — deliberately, since a cascade would delete listening history on a
routine rescan — so each has to be named to be carried (#856), and a missed one fails silently.

It is the sibling of `artist-curation-carry.ts` and takes the same shape: a **known**
`fromId`/`toId`, no matching. That is the line between it and the repoint modules.
`playlist-repoint.ts` and `genre-override-repoint.ts` exist to *find* the successor of a row the
scanner is about to prune, by `(title, artist, duration)`; the transcode pass already knows it,
because it chose the new path itself. Conflating the two is how the same three statements ended up
written out twice, one of them verbatim — `genre-override-repoint.ts` now delegates the move to
`moveSongGenreOverride` and keeps only the search.

Provenance moves on a **different key**: `acquisitions` is keyed on `relative_path`, not on the song
id, the same split `artist-curation-carry` makes for its name-keyed rows. Omit the paths to leave it
alone.

#### Which tables, and who decides

`SONG_CARRY_TABLES` and `SONG_CARRY_EXEMPT` are the two lists. A polymorphic `(target_kind, target_id)`
or `(resource_type, resource_id)` pair counts as a song column too, and its entry must carry a `scope`
selecting the song rows, or the carry would also move an artist or album row sharing the id (#1475).
The second pair is `share_tokens` (#2004): a song share link carries its song id, and an unopened link
never expires, so a link sent before a transcode or a rename would otherwise open a song that no
longer exists.
**`check:song-carry-coverage` reads the denominator from the live schema** — `applySchema` into an
in-memory database, then `pragma_table_info` over every table — so a table added later is in scope
whether or not anyone remembered the registry. Both directions fail: an unclassified column, and a
registered entry the schema no longer has.

Carried, because nothing else restores them: `playlist_songs`, `library_lyrics` (synced LRC offsets
exist only here), `recommendation_feedback`, `curation_flags`, `curation_flag_reports`, song
`share_tokens`, `play_events`, plus `library_embeddings` and
`library_song_descriptors` — regenerable, but the first is ~46% of the database and the second is
hours of recompute across a whole-library pass.

Exempt, each on the record: `library_song_artists` and `library_song_genres` are rebuilt from tags
by the scan; `library_song_analysis_failures` is a ledger about a file no longer at that id;
`radio_poll_scenarios` and `radio_poll_votes` are **recorded measurements** and re-pointing them
would rewrite what was actually asked and answered.

`play_events` was exempt until #2032, on the grounds that the title/artist/album snapshot on each
event keeps history readable across a re-mint. That holds for Stats, but the artist page's Popular
block (`artist-top-songs.ts`) and the skip-based exclusions (`feedback-store.ts`) count plays **by
song id**, so every transcode, multi-disc rename and file replacement silently dropped the song's
plays from both. The event's own snapshot is untouched; only its `song_id` follows the song.

One blind spot, named rather than hidden: `library_genre_overrides` keys on `key`, not `song_id`, so
a name-based sweep cannot see it. It is carried by its own statement and the gate prints that
caveat on every run.

The move policy is uniform and each part earns its place: `UPDATE OR IGNORE` because a key may
already hold a row for the destination and a plain `UPDATE` would abort the caller's transaction;
then an explicit `DELETE` of whatever could not move, because these tables sit outside
`ORPHAN_TABLES` precisely so nothing sweeps them — an abandoned row would live forever.

The caller supplies the transaction, because every caller has other work to make atomic with it.

Returns `{ candidates, converted, skipped, failed, bytesReclaimed, unestimated }`.

### Concurrency: the same three-phase split, over a window

The conversion pass pools its encodes exactly like `organizeGroup` does, and for the same reason —
the ffmpeg call is nearly the whole cost and shares nothing between files. What differs is scale, and
that changes the shape.

`organizeGroup` works one directory at a time, so it can encode the whole batch and then migrate it.
This pass works over the whole library — 13,864 files on prod — where doing the same would hold every
output on disk before freeing a single original, run for hours before the first progress event, and
give `shouldStop` no granularity at all. So the split is applied to a **window** of `ENCODE_BATCH`
(`TRANSCODE_CONCURRENCY * 4`) files:

1. **serial** — skip rows whose file is gone, do the dry-run accounting
2. **pooled** at `TRANSCODE_CONCURRENCY` — `transcodeToLibraryFormat`, which owns nothing shared
3. **serial** — the identity migration

**Phase 3 must stay serial.** `scanPaths` reads whole-DB state outside a transaction and recomputes
album aggregates from it, so two concurrent calls lose the song count for any album with two files
converted at once. Widening a transaction does not fix that: the read set is the whole library.

**`mapPool` has no error isolation.** It is `Promise.all` underneath, so one throw rejects it and
every sibling result is lost. The pooled function therefore catches internally and returns an
outcome record rather than throwing.

**`shouldStop` is checked between batches only.** Stopping between an encode and its migration would
strand an `.opus` on disk that no library row points at, with its original already moved to
quarantine or deleted. Every encode the pass starts is always migrated.

**Progress is a snapshot.** `result` is mutated for the whole pass, so handing the caller the object
itself means every event it kept shows the final counters. `visited` is also counted at emit time
rather than at pick-up: the pooled phase starts a whole batch before any of it finishes, so counting
at pick-up reports the batch as done the moment it begins.

### Embedding cover art in Opus: a size budget, not a reader limit

`-vn` in the encoder discards the attached picture, and the comment there is right — ffmpeg's Ogg
muxer **cannot** attach one. Dropping `-vn` does not help: ffmpeg re-encodes the JPEG as a **Theora
video stream** inside the Ogg, which is worse than losing it.

**`opusenc --picture` writes a correct block.** `opusinfo` reads a 730 KB cover back byte-exact and
`ffprobe` reports the right dimensions. `opus-tools` is in the image for this reason and no other.

**What used to fail was `music-metadata`**, which every read path here goes through —
`extractEmbeddedPicture` for the cover picker, the scanner for `has_embedded_art`. Up to 11.14, same
image each time on opusenc output:

| cover bytes | music-metadata ≤ 11.14 | 11.16.1 |
| --- | --- | --- |
| 7,607 · 104,076 · 415,118 · 457,336 · 598,039 | reads it | reads it |
| **676,153** · 730,846 · 886,362 | throws `Out of bounds access` | byte-exact |
| 1,862,558 · 3,528,896 · 6,553,147 · 11,639,665 | — | byte-exact |

The same 730 KB image read fine from an **mp3**, so it was specific to Opus, consistent with a large
comment spanning Ogg pages, which cap at 65,025 payload bytes each.

**So `MAX_EMBEDDED_PICTURE_BYTES` is a file-size budget now, at 1 MiB (#1496).** It was 512 KB, under
the boundary above, which left it re-compressing covers for a limit that no longer exists. It is kept
rather than lifted because every track of an album carries its own copy: at the library's 128 kbps a
4-minute track is about 3.8 MB of audio, so an 11 MB cover would triple it. 1 MiB keeps a real 3000×3000
cover at native size (982 KB at q4) and costs at most about a quarter of a typical track. Files already
converted stay as they are: the source covers are gone for most of them, so there is nothing better to
re-embed.

A file the app cannot read is worse than no file: the picker shows nothing and `has_embedded_art`
says false, while the bytes are still paid for. The dependency moved once and can move back, so
`opus-artwork.test.ts` pins the reader on a picture spanning 30+ Ogg pages, which fails loudly on a bad
upgrade. `preparePicture` (`services/opus-artwork.ts`) re-compresses anything over budget and returns
**null** when nothing fits, an explicit "do not embed" rather than a path that fails in the encoder.

**The re-compress walks two ladders, quality then dimensions, and the order is the whole design.**
Quality comes first (`RECOMPRESS_QUALITY` q4 → q6 → q8) so a cover that is merely saved wastefully
keeps its full pixel dimensions, which is what a listener sees when they open it. Only when no
quality reaches the cap does it start capping the longest edge (`RECOMPRESS_EDGE` native → 1500px →
1000px), because past a certain size quality alone cannot get there **at all**. Measured on a real
3000×3000 cover that was being dropped (#1252):

| | native | 1500px | 1000px |
| --- | --- | --- | --- |
| q4 | 982 KB | 348 KB | 175 KB |
| q8 | 605 KB, over the 512 KB cap of the time, so no art | 198 KB | 102 KB |

1500px q4 is both smaller *and* better-looking than native q8 — at any realistic display size q8's
artifacts show more than the resample does. So once a cover is over the cap, downscaling dominates
pushing quality; the original ladder spent its entire budget on the weaker axis and then gave up.
With the 1000px rung, **null is no longer reachable by size** — square noise, the worst case there
is, lands ~385 KB there whatever its source dimensions — so it now means an input ffmpeg cannot
decode. The scale filter bounds its box by the source's own dimensions
(`min(edge,iw)`/`min(edge,ih)` with `force_original_aspect_ratio=decrease`), which is what stops it
upscaling a small cover and what caps the longest edge on a portrait image rather than only the
width.

`opus-artwork.test.ts` is the harness, and it asks **two** readers on purpose: `opusinfo`, the
authority on whether the file is right, and `music-metadata`, which is what the app can actually see.
Keeping those apart is the point — "the file is wrong" and "we cannot read a correct file" need
opposite fixes, and conflating them is what made the first two attempts at this wrong (#1226).

#### Attaching it: ffmpeg stream-copy, and why no new dependency

The plan for this was `opustags`, a new binary in the image. It turned out to be unnecessary.
`attachPictureToOpus` (`services/opus-artwork.ts`) writes the picture onto an already-encoded
`.opus` with ffmpeg alone, **without re-encoding the audio**:

```
ffmpeg -i in.opus -f ffmetadata -i meta -map 0:a -map_metadata 1 -c:a copy -f ogg -y tmp
```

Three things had to be measured, because two of them look like they rule the approach out:

- **The payload cannot go on the command line.** A 730 KB cover base64s to 974,524 characters and
  `execFile` fails with `E2BIG` — Linux caps a single argv entry at 128 KB. Hence the ffmetadata
  file, whose escaping matters: base64 padding is `=`, which ffmetadata treats as a separator.
- **`-map_metadata 1` does not replace the existing tags** under `-c:a copy`. It looks like it
  would, and for a re-encode it does — but a stream copy carries the Opus comment header with the
  stream, so the picture merges in. Verified against a file carrying `COPYRIGHT`, which
  `readAudioTags` does not even model: it survives.
- **It is reproducible.** An earlier attempt at this route was abandoned as flaky. Re-run three
  times across three cover sizes it is byte-exact every time — the confound was oversize, not the
  method, and the size cap removes it.

**Every later tag write has to put the picture back (#1280).** ffmpeg surfaces an Ogg
`METADATA_BLOCK_PICTURE` as a video stream the opus/ogg muxer cannot carry, so `writeFfmpegTags`'
remux silently dropped the cover from every `.opus` it retagged — and on `.ogg` default stream
selection mapped that stream as mjpeg, which the muxer rejects, so the write failed outright.
`writeFfmpegTags` now maps audio only on Ogg, reads the picture first with `readOggPicture` (ffmpeg,
not music-metadata, which throws above ~600 KB in Ogg) and re-attaches it to the temp file with
`attachPictureDataToOpus` before the rename. A picture that is present but unreadable refuses the
write rather than stripping it. The re-attached picture is a front cover with no description; a
`METADATA_BLOCK_PICTURE`'s type and description are not carried.

**The scratch paths must carry an image extension.** `preparePicture` re-compresses an oversized
cover with `ffmpeg -i in -q:v N out`, and ffmpeg chooses the output muxer from the **extension** —
an extensionless path fails with *"Unable to choose an output format"*. The first version wrote to
`.cover-src` / `.cover-fit`, so every re-compress failed and every cover over the 512 KB cap was
silently dropped. Measured on a real conversion batch: **10% of files**, and precisely the
well-tagged albums whose art is worth keeping. Covers under the cap were unaffected, which is why
every earlier test passed — none of them used an oversized one.

**For Opus the cover now rides the encode itself (#1305)**, so a lossless ingest no longer pays that
remux. `prepareEmbeddedCover` extracts and caps the cover *before* encoding, and
`opusEncodeArtArgs` hands the same ffmetadata file to the encode as a second input, mapped onto the
output audio stream (`-f ffmetadata -i meta … -map_metadata 0 -map_metadata:s:a:0 1:g`). Mapping it
onto the stream rather than the global dictionary is what leaves the encode's own `-map_metadata 0`
and `-metadata` args untouched. Measured: every scalar tag came through (`COPYRIGHT` included),
the picture read back byte-exact, and an encode *without* the second input carried no picture, so the
source's own does not leak. One ffmpeg run per file instead of two; on a 3-minute FLAC with a 510 KB
cover, median 532 → 480 ms. If the encode carrying the cover fails, the file is encoded again without
it and the cover goes on with `embedArt`, the pre-#1305 route: art never costs the conversion.

mp3 and AAC have `encodeArtArgs: null`, and `carryEmbeddedCover` in `post-download-transcode.ts`
attaches their cover after the duration verdict passes and before the temp file is renamed into
place, so a failure leaves a correct audio file with no art rather than a damaged one. Every step can
decline without failing the conversion: art is an enhancement on a file whose audio is already
verified.

So `opus-tools` stays in the image for the harness's `opusinfo`/`opusenc` only, and nothing new was
added to it.

### Putting art back into the files that already lost it

`embedAlbumArt` (`services/opus-art-embed.ts`, admin task `embed-cover-art`) writes an album's cover
into its own `.opus` files. It exists because the loss already happened: **0 of 7,774** Opus tracks
on prod carry embedded art, against 89.5% of the mp3s.

**What it buys is portability, not pixels.** The cover route already prefers a canonical artwork row,
then a folder image, then embedded art — so any album with either of the first two already renders
in the app and looks identical afterwards. What changes is that the art travels with the file to
other players, and stops depending on a sibling `cover.jpg` surviving a move.

**The obvious target is the wrong one.** `libraryHealth`'s `unrenderable` slice looks like the thing
to fix, and it is exactly the slice this cannot touch: it is *defined* as having no artwork row, no
embedded art and no usable folder image, so there is nothing to embed. Those albums need artwork
**acquisition** (`backfillArtwork`, or the cover picker), and pointing this pass at them would
convert zero. Measured on prod, 2026-09-20:

| Opus albums lacking embedded art | 1,736 |
| --- | --- |
| source = artwork row (a remote URL) | 671 |
| source = folder image only | 509 |
| no source at all | 556 |

So the pass has **two** sources, tried in cost order. The folder image is local and free. The
`library_artwork` row is a **URL, not bytes** — 3,680 of 3,690 rows on prod are `http(s)`, and the
on-disk cover cache does not exist at all on a box that has not served those covers — so that half
needs a bounded fetch, which `localOnly` skips.

Three constraints carried over from elsewhere, each already paid for once:

- **`folderArtBelongsToAlbum` is mandatory**, not advisory. #978 is one stray `cover.jpg` that had
  become the cover of 1,229 unrelated albums. Rendering that is wrong; baking it into the files
  makes it permanent.
- **The pass sets `has_embedded_art` itself.** Only the scanner writes that column, and its upsert
  `COALESCE`s, so a rescan would keep the stale `0` and every later pass would redo the same album.
- **The cover is capped once per album**, not per track — `preparePicture`'s re-compress ladder over
  a 125-track compilation would otherwise run 125 times for one image.

The three "nothing happened" counters stay separate (`noSource`, `sharedBucket`, `fetchFailed`)
because they need three different fixes: acquire art, fix the folder layout, reach the host. One
combined number would hide which.

### Which files the pass takes

`scope` decides, and it defaults to the safe half.

| scope | takes | why |
| --- | --- | --- |
| `'lossless'` (default) | FLAC, WAV, ALAC-in-m4a | what the download path relies on: re-encoding a lossy file there would be a second generation for nothing |
| `'all'` | everything that is not already Opus | the conversion: 13,576 mp3 + 238 m4a + 44 ogg + 6 wma + 3 flac = exactly the 13,864 the plan sizes |

`'all'` is a deliberate second lossy generation across most of a library, so it is **asked for by
name** — `?scope=all` on the admin task, `--all` on the script. A bare click or a bare command stays
on the lossless scope. The destructive choice has to be typed, the same rule the quarantine wiring
settled.

**Neither scope ever re-encodes an existing `.opus`.** Opus to Opus is pure generation loss for zero
gain, and at `'all'` the predicate is wide enough to have swept it in. The check reads the path
extension *and* the `suffix` column, so a mis-scanned or hand-edited row cannot get a file
re-encoded on the strength of a stale column.

The six `.wma` files are worth calling out: `.wma` is in neither `ID3_EXTS` nor `VORBIS_EXTS`, so no
current path can tag them at all. Converting them is a strict improvement rather than a trade.

### One rate per file, not one per pass

the target format's `bitrateFor` (`services/transcode-bitrate.ts`) picks the Opus rate from the source's own
bitrate. The library's mp3 distribution is cleanly bimodal — 8,153 files at 128–159 kbps and 4,589
at 256+ — so a single target is wrong in one direction or the other for most of it. Encoding a
320 kbps source at 96 throws away music; encoding a 128 kbps source at 128 spends bytes preserving
the *first* encoder's artifacts.

| source | → Opus | files | saved |
| --- | --- | --- | --- |
| < 128 kbps | 64 | 80 | 0.21 GiB |
| 128–159 | 96 | 8,153 | 8.34 GiB |
| 160–255 | 112 | 1,038 | 2.50 GiB |
| 256+ | 128 | 4,589 | 25.27 GiB |

**Deliberately conservative at the top.** Opus at 128 kbps is generally held to be transparent for
stereo music, so a higher rate from a 320 kbps mp3 buys no audible quality — it stores the source
encoder's mistakes more faithfully.

**Lossless skips the ladder** and takes the top rate directly. A FLAC's bitrate is a property of the
material, not a quality choice, so mapping it through buckets meant for lossy sources would be
meaningless.

**An unknown bitrate takes the top rate too.** The scanner writes `0` when it could not probe one,
and reading that as "under 128, so encode at 64" would crush exactly the files we know least about.

The ladder is **live under `scope: 'all'`** and idle otherwise: the default lossless-only scope sees
no lossy files, and every lossless file takes the top rate without consulting the buckets. A
pass-level test now asserts a 128 kbps source and a 320 kbps one get different rates, which is the
thing the earlier version of that test could not prove. `transcode-bitrate.test.ts` covers the
boundaries directly.

`bitRate` on the pass is now an override for callers that genuinely want one rate. A run row's
`bit_rate` of `0` means adaptive, not zero kbps.

**The ladder is an operator setting, per format (#1255).** `LibraryFormatSettings.ladders` holds an
override in JSON form (`BitrateLadderJson`, the catch-all's `upTo` as `null`), validated by
`ladderProblem` to the same totality the built-in ladders have: bounds strictly ascending, only the
last step open-ended, every rate `LADDER_MIN_KBPS`..`LADDER_MAX_KBPS`. `effectiveLadder` answers
the override or the measured default; the `transcode-library` task and `convert-library.ts` pass it
as the pass's `ladder`, read per run, and `bitRate` still beats both. `PUT
/api/settings/library-format` with `{ ladder: { format, ladder } }` sets one and `ladder: null`
restores the default. The panel keeps it behind an **"advanced" disclosure** with the measured rate
printed beside every input, because it is the knob most likely to be turned and least likely to be
turned well — a hand-picked flat rate is worse for most of a bimodal library.

### A pass that dies still has to say what it did

`transcode_runs` (`services/transcode-run-store.ts`) is one row per whole-library
conversion, and `GET /api/admin/transcode-runs` reads them back.

It exists because nothing else survives. `MaintenanceService` keeps status in memory by design, the
panel's "last outcome" line is wiped by the next task or any restart, and the only durable trace of a
13,864-file irreversible pass was a single `maintenance.start` audit row saying it began.

**The row is written at start, not at the end.** That is the shape the `MaintenanceService` docstring
argues against, and the objection is right on its own terms: a persisted `running` behind a crash is
a permanently-running UI and a guard that never releases. But a terminal-only record cannot answer
the one question an unattended pass raises — *did it finish* — because an interrupted run never
reaches the code that would write it.

So the two halves ship together, the same bargain `import_jobs` strikes: write at start, and
`reconcileTranscodeRunsOnBoot` flips anything still `running` to `interrupted` before a reader can
mistake it for live. Neither half is sound alone.

Counters are **kept** on an interrupted run rather than zeroed. A pass that converted 4,000 files
before dying is a different situation from one that converted none, and the operator has to be able
to tell which.

`failed` and `interrupted` stay distinct states. A preflight refusal and a power cut need different
responses, and the boot sweep must not relabel the first as the second.

**Per-file detail has no table and no log, deliberately.** The quarantine run dir *is* the per-item
record: every original the pass replaced is a real file under `<dataDir>/quarantine/<run>/` at its
library-relative path. A parallel TSV would be a second, weaker copy of that — and the one precedent
for such a log, `library-processing.log`, grows unbounded with nothing reading it.

### Loudness rides the header, not the audio

`writeOutputGain` (`services/opus-gain.ts`) normalizes an Opus file by editing two bytes of its
header. The audio is not touched.

**Why not a `loudnorm` filter.** Baking gain into the encode changes the samples the loudness was
measured from. `computeEnergy` turns that measurement into `energy` (−25 LUFS → 0, −7 → 1), and
`energy` is what radio scores on (`DEFAULT_WEIGHTS.energy = 5`, the heaviest term). Re-deriving it
from normalized audio would flatten the library's own descriptor while appearing to work.

Note the precise shape, because it is easy to state one step wrong: `computeEnergy` has exactly one
call site (`loudness-analysis.ts`, inside `analyzeLoudness`) and runs **at measurement time**. Raw
`loudness` is not itself scored — `SongFeatures` has no such field. The risk is not that a stored
column is read into the recommender, it is that a *re-measurement* of post-gain audio produces a
different `energy`.

**`loudness_measured` makes that structural rather than a rule to remember (#1256).** It is the
loudness the audio was measured at, seeded once from `loudness` when the column is added — exact,
not approximate, since nothing bakes gain today — and thereafter:

- **absent from the scanner's upsert entirely**, the `popularity` precedent, so no tag read or
  rescan can reach it;
- **COALESCEd, never assigned**, by both analysis writers (`enrichment/tasks.ts`,
  `scripts/analyze-energy.ts`), so a second pass cannot replace a first measurement;
- **re-seeded never** — the backfill is gated on `addColumnIfMissing` returning true, so a later
  boot cannot copy a post-gain `loudness` over it.

`normalizeLibraryLoudness` reads `COALESCE(loudness_measured, loudness)`. The two are identical
today and the distinction still matters: a gain must be derived from the audio's *original*
loudness. Opus keeps them equal for free by leaving the samples alone, so re-running the pass is
idempotent; a format that had to bake the gain in would compound the correction on every pass if it
read `loudness`.

RFC 7845 §5.1 puts `output_gain` in the `OpusHead` packet and requires **decoders** to apply it. So
the gain is 2 bytes of header: the audio is untouched, the descriptor survives, the target stays
re-tunable forever, and the 7,774 files already in Opus can be normalized without any conversion
machinery — a complete answer to #723 for a third of the library.

**The CRC is the whole risk.** `OpusHead` lives in the first Ogg page's payload, bytes 16–17, in
Q7.8 dB. Changing them invalidates that page's checksum, and a page with a stale CRC is a file our
own parser reads happily and every decoder rejects. So `oggPageCrc` recomputes it — Ogg's variant is
MSB-first with no reflection and no final xor, none of the common CRC32 flavours, which is why it is
written out rather than reached for.

A normalized file differs from its original in **exactly six bytes**: two of gain, four of CRC — and
since #1248 those six are also the only bytes *written*. The file is opened once, its head read, and
two short `writeSync`s land at fixed offsets.

That mattered more than it sounds. The first version called `readFileSync(path).subarray(0, 65536)`
to inspect two bytes, with a comment claiming it avoided loading the whole track — which is exactly
what it did. Over 7,774 files that is **43.8 GiB of synchronous reads**, in a loop that never
yielded, and on prod it blocked the event loop long enough for the health check to time out and the
container to be marked unhealthy mid-pass. Cancelling was impossible for the same reason: the
request that would set `shouldStop` could not run. The pass now also yields every `YIELD_EVERY`
files.

The tests assert that count, assert everything past the first page is byte-identical, and assert that
writing `0` back restores the original byte-for-byte. Two independent readers confirm the file is
still valid — and that pair was checked to actually **fail** on a bad CRC rather than tolerate one,
because a test that cannot fail proves nothing.

**Declines rather than guesses.** No loudness reading, or one outside −60..0 LUFS, returns `null`
and the file is left alone: a gain computed from a default would be a confident wrong answer, and a
normalized-to-nothing track is worse than an unnormalized one. The gain clamps to ±32 dB so a
corrupt reading cannot produce a silent or deafening file.

**The pass that applies it** is `normalizeLibraryLoudness` (`services/loudness-normalize.ts`),
exposed as the admin task `normalize-loudness`. The default target is **−14 LUFS**, the streaming
convention; the library's median is −10.1, so most of it comes down a few dB. **The target is an
operator setting** (#1255): `LibraryFormatSettings.targetLufs`, edited in the Library format panel
and bounded to `TARGET_LUFS_MIN`..`TARGET_LUFS_MAX` (−24..−9), read by the task per run and reported
back in its `detail.targetLufs`. It is the one library setting that is a matter of taste (−14 for
mixed listening, −18 for classical and jazz) and the only one free to change afterwards, so unlike
the format it takes no confirm — a later pass re-targets every file by rewriting six header bytes.
A row written before the field existed parses with the default.

**Off by default, and it says why on screen.** The task reports itself unavailable unless
`NICOTIND_OPUS_HEADER_GAIN` is set, because nobody has confirmed on a real device that Safari
applies `output_gain` — Ogg support only arrived in iOS 18.4. A library normalized for clients that
then ignore it is a *half*-normalized library, which is worse than an unnormalized one.

**Idempotent by measurement, not by a flag.** Each file's current header gain is read and compared
against what it should be, within half a Q7.8 step. So a re-run touches nothing, and an interrupted
run resumes correctly with no resume bookkeeping at all — the file itself is the record.

`noMeasurement` is a signal rather than a failure: a file with no loudness reading is skipped, and a
non-zero count means the analysis has fallen behind, not that those files are fine.

### Back up before transcoding

`transcodeToLibraryFormat` unlinks the source once the output verifies. For a freshly downloaded file that is
the intended design — it is one re-download away. For a **whole-library backfill** over thousands of
irreplaceable files it is not, and generation loss is invisible to every check that runs first: the
output can be valid, correct-length and still worse.

So the destructive pass opts in. Pass `dataDir` to `transcodeLibraryToFormat` and each replaced
original is **moved** to `<dataDir>/quarantine/transcode-<stamp>/`, keeping its musicDir-relative
path, instead of being deleted. The result carries `quarantineRun` so the operator knows where, and
`quarantineRunsHeld` so accumulation is visible. `services/transcode-quarantine.ts` owns it.

**A conversion never prunes (#1260).** It used to prune to the newest three runs as it finished, so
the September conversion — five batches, deliberately, because each of the first three surfaced a
defect — deleted runs 1 and 2 the moment run 5 completed, and with them the originals for 214 of 222
measured repairs. Retention counted runs, not bytes or age, so batching for safety was exactly what
it punished; and it was silent, logged at `info` after the fact. Deleting originals is now only the
`prune-quarantine` maintenance task (`POST /api/admin/maintenance/prune-quarantine`): a bare call is
a **dry run** that reports `runsHeld`/`runsToPrune` and names each run it would delete in
`lastItems`; `?apply=1&keep=N` (default 3) deletes. The inverted default is deliberate: this is the
one task whose apply cannot be undone by anything.

**Where an operator sees it (#1255).** `GET /api/admin/quarantine` (`describeQuarantine`) answers
the root (`NICOTIND_QUARANTINE_DIR` or `<dataDir>/quarantine`), each run newest first with its file
count, and the free/total space of the filesystem under it. It counts files and never sizes them —
a stat per original would turn a page load into a whole-quarantine I/O walk. The Library format
panel's **Kept originals** section loads it only when asked, lists the runs, and offers "delete all
but the newest N" through the `prune-quarantine` task, behind a confirm that **names every run it
would delete** before anything is.

**Opting in is exactly how it failed.** The feature shipped, was tested and documented — and then
*neither* production caller passed `dataDir`. `MaintenanceDeps` had no such field, so the Admin task
could not have passed one; `convert-library.ts` computed a `dataDir` for the database path and simply
never forwarded it. Both paths deleted every original they converted, for as long as the feature had
existed.

Nothing could see it from the inside. The pass logged success, the counters were right, the
mechanism's own tests passed, and the only symptom was that an irreversible 13,864-file conversion
had no undo. So two things changed together: `MaintenanceDeps.dataDir` is **required**, not optional,
and `check:transcode-quarantine` fails any production call site that omits it. The gate reports how
many call sites it examined and fails when that count is **zero**, because a gate that quietly
matched nothing prints the same clean line as one that checked every caller.

`convert-library.ts` keeps originals by default and takes `--delete-originals` to opt out — the
dangerous choice has to be typed. `tasks.test.ts` asserts the behaviour rather than the argument: it
runs the real Admin task over a real FLAC and looks for the file under `quarantine/`.

**And the gate's first denominator was still wrong.** It watched callers of `transcodeLibraryToFormat`
and reported a clean two sites — while `reorganize-library.ts --transcode` deleted originals just out
of frame. That script never names the encoder: it constructs a `LibraryOrganizer`, which calls
`transcodeToLibraryFormat` itself. So the gate now watches **three doors** — both encode functions and
`new LibraryOrganizer(` — and counts six sites rather than two.

`LibraryOrganizer` gained `keepOriginals`, which it forwards rather than decides, so the choice sits
with whoever constructs it: the download ingest deliberately deletes, because a just-fetched source
is one re-download away, and `reorganize-library.ts` quarantines, because its files are already in
the library. Both are allowlisted or wired explicitly, with the reason on the record.

**And the denominator was wrong a second time, in a subtler way (#1256).** The gate failed when it
found **zero** call sites — but `CALLEES` holds two names, so renaming *one* of them left the other
matching. The total stayed plausible (four sites instead of six) and the gate reported a clean line
while half of it watched nothing. It now asserts a non-zero count **per watched pattern** and prints
the breakdown it examined, not just the total:

```
check:transcode-quarantine: 6 production call site(s)
  [transcodeLibraryToFormat=2, transcodeToLibraryFormat=2, new LibraryOrganizer(=2]; …
```

Verified by renaming one callee and confirming the failure, which the old shape passed.

The lesson is about gates, not about this feature. A gate's denominator is a claim about the world,
and the first version of this one was checked by reintroducing the original bug — which it caught —
without ever testing the case it could not see. Re-introducing *each* bug the gate claims to cover
is the only thing that distinguishes a gate from a gate-shaped comment — and **a denominator
assertion that is not per-item is only half an assertion**, because the aggregate stays believable
while a component of it goes to zero.

**Why `dataDir` and not `musicDir`.** Three costs, each already paid elsewhere: a directory inside
`musicDir` must be registered in `reservedDirsFor` or the scanner walks it and the disk audit reports
its contents as orphan files (the #826 class); even registered, `LibraryScanner` warns about a
skipped dir holding audio on every full scan; and it would collide on the path stems the identity
remap matches on.

**Why the relative path is preserved.** A restore becomes a copy back — and every album has an
`01 - Intro`, so a flat basename layout would silently overwrite one original with another.

**Retention copies `migration-backup.ts` exactly**: count-based, scoped to its own name pattern,
never time-based, and never a blanket delete of the root. Anything an operator parks in the root by
hand survives. `keep` below 1 is treated as 1 — deleting a backup to make room for a backup is never
the right trade. Pruning runs **after** the pass, so the run that just finished cannot be dropped to
make room for itself.

**It inverts the headroom arithmetic.** Normally each output replaces its source, so peak usage is
one encode above steady state and the run ends smaller. Keeping the originals frees nothing, so the
preflight requires the **whole projected output** rather than one file's worth. On the measured
library that is the difference between needing ~40 MB and needing ~42 GiB.

### Two verification policies, because the stakes differ

`transcodeOutputIsAcceptable` (`transcode.ts`) returns **true** when either duration reads `null`.
That is correct where it is used: the streaming path's output is a *cache* file, an unprobeable one
is served best-effort, and a wrong one is regenerated. Failing open there costs a cache miss.

The ingest/library path is the opposite. Its next statement is
`rmSync(absPath)` on an irreplaceable library file, so `encodeOutputVerdict`
(`post-download-transcode.ts`) **fails closed**: an output that cannot be probed is rejected, and the
original survives.

**An Opus output's duration is read in-process (#1305).** `readOggOpusDurationSec` (`opus-gain.ts`,
next to the `OpusHead` parser) takes the last Ogg page's granule position minus the `OpusHead`
pre-skip, over 48 kHz (RFC 7845 §4), with no ffprobe spawn. It is stricter than the ffprobe it
replaces, and returns `null` (a rejection) for: a head page whose CRC fails, no complete CRC-valid
page ending exactly at EOF (a truncated file, or trailing bytes), a last page without the
end-of-stream flag or from another logical stream, and an unset granule. ffprobe reported a file
with 200 bytes cut off its tail as the full 20.0 s, so the old check would have passed it and
deleted the original. A target that is not Ogg-Opus (`undefined`) still goes to ffprobe. The
granule value is also the exact playable length, where ffprobe over-reports by the 6.5 ms pre-skip
(see opus-library-conversion-plan.md).

Two ways it used to fail open, both ending with a delete on no evidence:

1. the shared predicate's `null` best-effort pass, above;
2. the caller initialised `durationOk = true` and swallowed a probe throw, so an *exception* also
   counted as success.

The verdict carries a **reason** rather than a bare boolean. Across thousands of files, "came out
short" and "could not be probed at all" are different operator problems and the log has to say
which.

`post-download-transcode.test.ts` pins both policies against the same inputs on purpose. If they
ever agree, one of the two callers has the wrong policy for its stakes.

The one genuine exemption is ffmpeg being absent: the strict decode flags are off then too, so there
is nothing to verify against and the delete is never reached.

### Tags across a container change: measure, do not assume

`-map_metadata 0` does **not** carry everything from mp3 to Opus, and the pattern is the opposite of
the intuitive one. Measured on a real mp3 carrying the full tag set:

| field | ID3 frame | survives `-map_metadata 0`? |
| --- | --- | --- |
| energy, loudness, valence, danceability, acousticness, instrumentalness, mood | `TXXX` user text | **yes** — all seven |
| title, artist, album | native | yes |
| **bpm** | `TBPM` | **no** |
| **key** | `TKEY` | **no** |
| **lyrics** | `USLT` | **no** |

So the *user-text* frames map across on their own, and exactly three **native** frames do not. An
earlier analysis had this backwards and predicted losing "every analysis tag"; the measurement is in
`post-download-transcode.test.ts`, which fails if any of the thirteen regresses.

Losing them is not cosmetic. `POST /api/library/songs/:id/bpm` and `analyze-bpm.ts` both prefer a
file's own BPM tag over a DSP run, so a dropped `TBPM` means that track is re-analysed **forever** —
the live cost #1151 and #1177 describe, one container over. The lyrics tag is also the only recovery
path for a `library_lyrics` row orphaned by an id re-mint.

**The same cost had a second cause, on the write side (#1177).** ffmpeg's mov/ipod muxer does not
recognise `-metadata BPM=` and drops it without a warning or a non-zero exit, so every `.m4a` this
app wrote ended with no tempo atom — a tag that could never exist, re-analysed on every pass.
Probed across all four plausible spellings against a real `.m4a`, only `tmpo` (the iTunes atom)
reads back; `BPM`, `TBPM` and `tempo` all yield `undefined`. `BPM_METADATA_KEY` overrides the key
per container rather than renaming it globally, because `BPM` is what the Vorbis family reads.

**`tmpo` covered one field of twelve (#1274).** The same muxer drops `key`, the seven perceptual
features and the three ids — and no `-metadata` spelling reaches them, not even
`----:com.apple.iTunes:NAME`. It also drops every freeform atom the *source* carried, so any retag
of an `.m4a` (a title fix, say) silently deleted the MusicBrainz ids another tagger had written. The
writer still returned `true`.

`mp4-freeform.ts` writes those atoms by hand after the remux. `writeFfmpegTags` reads the file's
existing `----` atoms first, lets ffmpeg rewrite the container, then `writeFreeformAtoms` puts the
carried set back with this write's own values replacing any of the same name — one atom per field,
however many passes. Names are the ones every other container uses (`Acoustid Id`,
`MusicBrainz Track Id`, `ENERGY`, …), plus Picard's `initialkey` for the key.

Two facts make this safe, and both are asserted rather than assumed. ffmpeg's output without
`+faststart` puts `moov` **after** `mdat`, so growing `ilst` moves nothing any `stco`/`co64` offset
points at; `withFreeformAtoms` refuses any other layout instead of patching sample tables. And a
faststart *source* is fine, because the remux lays out its own output. If the edit is refused, the
write reports `false` rather than claiming the fields.

The read side had a gap of its own: music-metadata maps no MP4 atom to `common.key` at all.
`keyFromParse` falls back to the native `initialkey` frame, and both `readAudioTags` and the scanner
use it; `featureTagsFromNative` matches the `----:com.apple.iTunes:` prefix beside `TXXX:`.

Worth noting how it was found and how it is now pinned. The gap was *measured on the written file*
while closing #1151 (the read side of the same asymmetry) — the read fix alone would have looked
complete. The test then pinned today's truth with an explicit `ext === 'm4a'` branch asserting
`bpm` is `undefined`, and closing #1177 **deleted that branch** rather than loosening it, so all
four containers now assert the same value. An exemption relaxed to "either is fine" would have gone
on passing after the fix and quietly become a lie.

`ID3_FRAMES_FFMPEG_DROPS` names the three — plus `conductor`, which ffmpeg keeps but renames: TPE3
becomes `performer`, so the carry writes `CONDUCTOR` and blanks the mislabelled `PERFORMER`; the
mirror table maps `CONDUCTOR` back to TPE3, since ffmpeg would otherwise write a TXXX node-id3 does
not read (#1083) — and `carriedMetadataArgs` emits them as explicit
`-metadata` during the encode. Not as a second `writeAudioTags` pass: that rewrites the whole
container again, and at whole-library scale a second rewrite per file is not free. They are appended
**after** `-map_metadata 0` so they win over anything it carried.

The download path re-writes canonical tags immediately afterwards and would not have noticed. The
library conversion job does not, which is why the carry belongs in the encoder rather than in either
caller.

#### The quieter failure: frames ffmpeg keeps but renames wrong

A dropped frame is at least visibly absent. Three more are **worse**: ffmpeg keeps the value and
writes it under a Vorbis comment name nothing reads. A `TXXX` user-text frame becomes a comment
named after its description, uppercased — spaces and all:

| ID3 `TXXX` description | ffmpeg writes | what readers look for |
| --- | --- | --- |
| `Acoustid Id` | `ACOUSTID ID` | `ACOUSTID_ID` |
| `MusicBrainz Track Id` | `MUSICBRAINZ TRACK ID` | `MUSICBRAINZ_TRACKID` |
| `MusicBrainz Album Id` | `MUSICBRAINZ ALBUM ID` | `MUSICBRAINZ_ALBUMID` |

The value is still *in* the file, so a "did the data survive?" check says yes while `music-metadata`,
and every other player, sees nothing. `acoustIdId` doubles as the "already fingerprinted" marker, so
losing it re-fingerprints that track forever; the two MusicBrainz ids are what match a file back to a
release.

**And the recording id is not in a `TXXX` at all.** MusicBrainz puts it in a `UFID` frame owned by
`http://musicbrainz.org` — that is the standard, and it is what real taggers write. Measured on the
library: 20% of files carry it there and **none** carries a `TXXX:MusicBrainz Track Id`. Reading only
the user-text frame meant `mbRecordingId` was always `undefined` for those files, so the conversion
had nothing to carry, and ffmpeg does not map `UFID` into a Vorbis comment either. The value simply
disappeared. `readMusicBrainzUfid` reads it, checking the owner and that the payload is a UUID rather
than trusting the namespace.

`ID3_TXXX_FFMPEG_MISNAMES` (`services/vorbis-keys.ts`) sets the canonical key **and blanks the
spaced one**. Setting only the canonical key also reads correctly, but leaves both in the file — six
comments for three values, which every later pass would carry forward.

#### The rest of the spaced names, and healing the files already written (#1250, #1231)

The same mechanism renames every *other* `TXXX` too — the MusicBrainz artist, album artist, release
group and release track ids, album type/status/country — and some source taggers write spaced names
of their own (`ALBUM ARTIST`). Measured on prod after the conversion, **74 of 400 sampled `.opus`
files** carried at least one: the seven MusicBrainz names on ~10%, `ALBUM ARTIST` on 4.75% (always
beside `ALBUMARTIST`). `UNMODELLED_SPACED_KEYS` lists the ones that have a canonical name
music-metadata's Vorbis mapper reads; the long tail (`RIP DATE`, `AB:HI:*`) has no reader either way
and is left alone. `AudioTags` does not grow fields for them — the fix is a pass-through.

`planVorbisKeyFixes` is the one planner, applied in three places:

- **at encode**, from the source's `TXXX` frames, in `carriedMetadataArgs`;
- **on every rewrite** — `writeFfmpegTags` asks `planVorbisKeyHeal` and appends its args, so a
  file is normalized the first time anything touches it;
- **once, library-wide**, by `normalize-vorbis-keys.ts` (dry run unless `--apply`), which re-plans
  each written file from disk and counts one that still has changes as failed.

**A disagreeing pair is not renamed.** 1 of 19 `ALBUM ARTIST`/`ALBUMARTIST` pairs on prod held
different values, and music-metadata maps *both* names to `albumartist` — so the spaced value may be
the one the app reads today. Picking the winner is a curation decision, so the planner reports the
pair and changes nothing. The exception is a write that sets the field itself: a curator's explicit
album artist supersedes both, and the spaced twin is deleted.

**What the first library-wide run found (#1283).** 442 pairs across 44 albums disagreed. Measuring
the values rather than counting them split them three ways:

- **Case only** (`Album`/`album`, `Official`/`official`) — 76 pairs. The planner now treats a
  case-insensitive match as agreement and keeps the canonical value. Artist and album ids are
  case-folded, so an album-artist pair differing only in case cannot re-mint an id.
- **`RELEASE TYPE` is not a release type.** 167 of its values were scene/store *edition* labels —
  `Limited`, `Retail`, `Deluxe`, `REDE` — not MusicBrainz's album/single/ep. It was mapped to
  `RELEASETYPE` by analogy and is now out of the table; nothing in the app reads either key. That
  first run had already moved ~84 edition labels into `RELEASETYPE`; `EDITION_LABELS` is the
  closed list of those values, and a `RELEASETYPE` holding exactly one goes back under
  `RELEASE TYPE`. Odd but release-type-shaped values other taggers wrote (`Album (Reissue)`) stay.
- **Real disagreements** — 178 pairs in 16 albums, settled by evidence: a MusicBrainz lookup for
  ids, country and status (in each case one side's ids belonged to the release and the other's did
  not), and the album-artist ones against the tracks and the library's existing artist.

A settled pair goes through `normalize-vorbis-keys.ts --resolve=<file>`: entries of
`{ dir, spaced, keep: 'spaced' | 'canonical' }`, matched on whole path segments under `musicDir`.
The same writer and read-back run as for every other file, and a resolution that matched nothing is
reported rather than ignored.

**An album-artist decision starts in the database, not the file.** music-metadata maps both names to
`albumartist`, and for every disagreeing album on prod the library was reading the *spaced* value.
Keeping the canonical one blindly would have re-filed `Kisses` and `Until Now` under Various Artists
on the next scan. Where the library's value was wrong, `fix_album_metadata` set it first (its
override survives rescans); the file resolution then matches it.

The encode-time fix is scoped to the ID3 path: FLAC and Ogg sources are Vorbis-to-Vorbis and their
keys pass through unchanged, which a separate FLAC case in `post-download-transcode.test.ts`
asserts. Spaced names that arrive in a Vorbis source are what the rewrite heal and the backfill are
for.

The tag test asserts **its own denominator**: `ALL_AUDIO_TAG_FIELDS` is a `Record<keyof AudioTags,
true>`, so adding a field to `AudioTags` fails the type-check until it is listed and a decision is
made about whether the transcode carries it. That is what surfaced these three — they were untested,
and the suite was green.

### Headroom preflight, and why it fails open

On `apply` with candidates present, the pass checks `musicDir` before starting, against
`TRANSCODE_DISK_MARGIN_BYTES` (500 MB, matching `IMPORT_DISK_MARGIN_BYTES`) plus whichever peak
applies. The run is long, unattended, and shares a disk that has filled to zero once and taken the
API down with it (#1021).

**Two filesystems, two different numbers.** `musicDir` always needs the same thing — the largest
candidate times `TRANSCODE_CONCURRENCY`, a bound rather than an estimate, since every encode frees
its own source as it finishes. musicDir *shrinks* over a run either way.

The quarantine is the other one, and it is where the first version of this check went wrong:

| what | where it lands | how much |
| --- | --- | --- |
| the Opus outputs | `musicDir` | transient, one per pool worker |
| every replaced original | the **quarantine** filesystem | the sum of their sizes, kept for the whole run |

The check used to probe `musicDir` for the *projected output*. Both halves were wrong when
quarantine was on: the bytes accumulate somewhere else entirely, and the originals are roughly twice
the size of the output. On kpc the consequences were concrete — `dataDir` is the host **root**
filesystem with 71 GiB free, against 78 GiB of originals, while the 743 GiB library disk being
probed was the one getting emptier. The preflight would have passed and then filled `/`.

So `quarantineDir` exists as its own option, defaulting to `dataDir`, and the preflight checks both
paths and names whichever is short.

`services/disk-space.ts` is the one place that probes free space. `StatfsFn` and `freeBytes` had
**three byte-identical copies** (the library import, the migration backup, `GET /api/system/disk`),
and the type was already being imported across module boundaries from whichever file happened to
declare it — the shape that precedes a fourth. Both names are registered in `nicotind/shared-helpers`,
so a fourth copy is now a gate failure rather than a discovery.

It lives in `packages/api`, not core, because core is deliberately free of `node:fs` so the Angular
build can import it, and all consumers are API-side.

**Unknown is not full.** Every probe returns `null` rather than `0` when the filesystem cannot
answer, and `checkHeadroom` reports `sufficient: true` with `free: null` in that case; the pass logs
that it skipped the check and proceeds. A preflight that refuses to run on a mount it cannot stat is
worse than no preflight — that exact failure once blocked an upgrade
(`migration-backup.test.ts`). A *genuinely* full filesystem reports `0`, which is an answer, and
does stop the run. A dry run is never preflighted: it writes nothing, and a full disk is when its
sizing report matters most.

**`bytesReclaimed` means the difference, on both paths.** On apply it is what was actually freed
(`oldSize - newSize`). On a dry run it is the *estimated* difference: `size - estimateEncodedBytes()`,
where a `bitRate`-kbps encode of `n` seconds costs `n * bitRate * 125` bytes.

It used to add the whole original size on the dry-run path, i.e. it assumed the Opus output would be
zero bytes. The figure an operator sized a run against was therefore always too high by the size of
every resulting file, and the CLI's `reclaimed≈` read as rounding rather than as a bug.

`estimateEncodedBytes` returns `null` when the duration is unknown (`0`, the column default when the
scanner could not read one). The pass then counts **no** saving for that file and increments
`unestimated`, so a non-zero `unestimated` means `bytesReclaimed` is a floor rather than an
estimate. Under-reporting is recoverable; over-reporting is the failure this exists to prevent. The
CLI says so explicitly rather than leaving the reader to infer it.

### One resolved setting, never a per-entry-point default

`downloads.transcodeLossless` is resolved **once** by `resolveTranscodeLossless()`
(`services/transcode-settings.ts`) against the exported `TranscodeLosslessSchema`, and
`LibraryOrganizer.transcodeLossless` / `TranscodeAllOptions.bitRate` are **required** options
— a caller that forgets is a compile error, not a silent divergence.

**The config value is the default, not the last word.** `services/downloads-settings.ts` stores an
operator's explicit choice in `app_settings.downloads` and overrides the resolved config value with
it. The store exists because the production image carries no config file, so the YAML value is
env-only and unsettable at runtime (#824) — which meant the onboarding wizard's
"convert lossless downloads to Opus?" question had nowhere to put its answer, and wrote the
unrelated `streaming` key instead.

It follows the stored-partial dialect from `radio-settings.ts`: an absent key means "nobody chose",
so a configured default can still move for installs that never answered, and a patch never stamps a
value the caller did not mention (#1121).

Consumers take `TranscodeLosslessSource` — either the value or a reader for it, normalized by
`readTranscodeLossless()`. Long-lived consumers (`LibraryOrganizer`, `MaintenanceDeps`) pass a
**reader**: a value captured at construction would ignore every runtime edit until the next restart.
Tests and offline scripts still pass a plain value.

This is a fix, not a style preference. Every offline entry point used to invent its own
fallback and all four disagreed with the shipped config:

| Site | Was | Effect |
| --- | --- | --- |
| `LibraryOrganizer` constructor | `?? { enabled: false, bitRate: 128 }` | transcoding **off** for any caller that didn't opt in |
| `reorganize-library.ts` | passed nothing | organized the whole library and left every lossless file as-is |
| `library-transcode.ts` | `opts.bitRate ?? 128` | 128 k, against a configured 192 k |
| `transcode-library` maintenance task | passed no `bitRate` | the Admin button quietly wrote a second quality tier |

Measured on prod 2026-08-30: 847 FLAC files / 27.3 GB had accumulated un-standardized.
The offline scripts don't build a full `NicotinDConfig` (it requires `jwt`, service URLs, …),
which is why they hand-rolled defaults; `resolveTranscodeLossless` takes the raw parsed YAML
and `safeParse`s just the one sub-schema, so a missing config file or a typo'd bitrate lands
on the shipped default instead of aborting the run.

### A destructive script previews before it writes (`reorganize-library.ts`, #840)

`reorganize-library.ts` is **dry run by default**; `--apply` is required before it moves a file,
rewrites a tag, deletes junk or prunes a directory. It matches `convert-library.ts`'s contract,
and adds `--limit N` so a first real run can be bounded to a small batch and inspected.

The irreversible half is separately gated. Once the organizer took a resolved
`transcodeLossless` (above), the script re-encoded every lossless file it moved — deleting the
source, which `reorg-moves.log` **cannot** revert (the log reverses moves, and the source no
longer exists). So the transcode needs `--transcode` *as well as* `--apply`; the header states
`enabled` + `bitRate` + `ffmpegAvailable` up front, because that is the part a curator fixing
folder structure did not ask for. It also only reaches files that actually *move* — an
already-placed FLAC is `skipped`, and `convert-library.ts` is the tool for those.

**A dry run has to be a real dry run**, which is why this is a refactor and not a flag.
Three effects hid on the read path and each had to be lifted out of the decision:

| Effect | Where it hid | Split into |
| --- | --- | --- |
| move / mkdir / transcode / tag rewrite / prune | `placeFile` interleaved them with the routing decision | `planPlacement()` decides, `placeFile()` performs |
| a `renameSync` before any decision | `flattenPhantomDir` moved the file to *find* its path | `phantomDirTarget()` computes, `flattenPhantomDir()` moves |
| `writeAudioTags` on an AcoustID hit | `readWithFallback` persists the fingerprint it looks up | `{ persist: false }` |

`planOrganizeFile()` returns a `PlacementPlan` (`outcome`, `kind`, `destDir`, `destPath`,
`wouldTranscode`) and calls none of the effect code — a dry run is safe because the writes are
never reached, not because a flag no-oped them. `placeFile` consumes the same plan, so the
preview and the real run cannot disagree; `library-organizer.test.ts` asserts exactly that, plus
a byte-identical tree after planning. Planned destinations accumulate in a `planned` set so the
preview's `(2)` collision suffixes and cross-edition folder consolidation match a real run —
nothing has moved, so disk alone cannot tell one planned file that another took its path.

### An addon's downloads dir belongs in a reserved path

**Resolved by [library-path-conventions.md](library-path-conventions.md)** — staging now lives at
`<musicDir>/.downloads`, which every walker skips, so one volume mount still gives an atomic
same-filesystem rename on ingest. The history below is why that convention exists.

#### The original failure

The transcode hook lives in `LibraryOrganizer.placeFile()`, so **a file that never reaches the
organizer is never standardized**. If an addon downloads *into* the tree `LibraryScanner`
walks, the scanner ingests the raw peer folder in place and the organizer never sees it — the
album then exists twice: once organized and transcoded (with an `acquisitions` provenance
row), once as the raw source (with none).

Prod hit exactly this: `SLSKD_ADDON_DOWNLOADS_DIR=/data/music` with the slskd container
mounting that same host dir `rw`. The fingerprint of the failure is a `library_songs` row at a
depth-2 path (`<peer folder>/<file>` rather than `<Artist>/<Album>/<Track>`) with
`acquisitions.relative_path` absent — 922 such rows / 27.5 GB, of which 173 were provable
duplicates of an already-organized copy.


---

## Album deletion (reliability)

`DELETE /api/library/albums/:id` (`packages/api/src/routes/library.ts`, delegating to
`deleteAlbum` in `services/library-deletion.ts` — extracted in issue #232 so the MCP
`delete_album` agent tool can call the same tested path instead of a third `rmSync` copy) is
**folder-first**: `tryDeleteAlbumFolder` recursively removes the album's `<Artist>/<Album>`
directory in one `rmSync` (taking cover art + sidecars with it) when all tracks share one
album-specific folder, guarded against the music root, bare `<Artist>` roots, shared `Singles`
folders, and folders holding foreign audio. Otherwise it falls back to the per-file `deleteOne`
chain (which sources the path from `library_songs`, with stale-path/renamed-folder fuzzy
recovery). `db`, `musicDir`, and the `ShareRescanScheduler` instance are explicit params to both
functions rather than closures, so the HTTP route and the MCP tool each wire their own.

It then **synchronously** deletes the canonical rows (`library_songs`, `library_albums`, `completed_downloads`) in one transaction. No tombstone/async-scan reconciliation needed: the native scanner reads disk directly and the files are gone, so a later rescan can't resurrect the album.

The same transaction also **prunes the now-orphaned aggregate rows** so a deleted album doesn't linger until the next *full* scan: the `library_artists` row (deleted if no releases/songs remain, else its `album_count` corrected — via the shared `pruneOrphanArtist`, `services/library-aggregates.ts`, also reused by the metadata-fix re-point), the album's `library_artwork` row, and an emptied `library_genres` row. So deleting an artist's only release also removes the artist from search and the empty artist page immediately.

**A single-song delete refreshes its album too (issue #774).** `library_albums.song_count` / `duration` are a scan-time snapshot, and `deleteOne` used to remove only the `library_songs` row — so an album kept reporting its pre-delete count until the next *full* scan. Measured on prod during the 2026-08-27 curation pass: deadmau5 `while(1<2)` listed 24 tracks under a header of 40 after 16 dupes were deleted, Ana Tijoux `Kaos` read 24 against 14, and `audit-library`'s `album_song_count_mismatch` rule went 0 → 1 catching exactly this. The count is not cosmetic — it is the `owned` side of the completeness dimension and feeds album cards, so a stale high count makes a freshly-deduped album look complete and hands a curator a wrong denominator.

`deleteOne` now captures the song's `album_id` before the row goes and calls the shared `pruneOrphanAlbum` (`services/library-aggregates.ts`) on both delete paths — the normal one and the already-gone-from-disk one. That helper recomputes the aggregates from the surviving songs and, when the album lost its last one, drops the `library_albums` / `library_album_artists` rows and prunes any artist it orphans — the same cleanup one level down from `pruneOrphanArtist`. It is the single shared form of a recompute that previously existed three times (the scanner's missing-file prune, the scanner's incremental persist, and the metadata-fix re-point), all now routed through `refreshAlbumAggregate` / `pruneOrphanAlbum`. Same family as #771 (`library_genres.song_count`): an aggregate whose refresh paths did not cover every mutation site.

**Keeping slskd's share index in sync.** Deleting a file from disk doesn't tell slskd — it keeps its own share index and only rebuilds it on an explicit `shares.rescan()` (otherwise a manual-only admin action, `POST /api/settings/shares/rescan`). Found in prod (2026-07-23): deleted tracks stayed in slskd's index indefinitely, so every peer download attempt against them failed with `File not shared`, spamming ERROR-level slskd logs with no way to stop except a manual rescan or restart. `ShareRescanScheduler` (`services/share-rescan-scheduler.ts`) debounces a `schedule()` call (default 5s) so an album/bulk delete coalesces into one rescan instead of one per file; `libraryRoutes` (and `mcpRoutes`, since #232) call `.schedule()` from every `deleteOne` success path and the folder-fast-path in album delete — a no-op when no slskd client is configured. Scoped to the live API's delete routes + the MCP delete tools; the offline maintenance scripts (`repair-pollution.ts`, `reorganize-library.ts`, etc.) that also unlink files run outside the server process and are unaffected — rerun the manual rescan after using one of those.

---

## Untracked downloads (legacy `relative_path`)

Rows predating the organizer have `relative_path IS NULL` and are invisible to deletion/tombstoning. `backfillRelativePaths` (`packages/api/src/services/untracked-backfill.ts`, CLI `scripts/backfill-untracked.ts`, dry-run unless `--apply`) indexes the music dir by basename and fills in unambiguous matches. `GET /api/library/untracked` (admin) lists rows still lacking a path.

---

## URL acquisition (yt-dlp / spotdl / archive.org)

> **Migration status (2026-08):** **every URL resolver is now an addon** — `POST /api/acquire`
> resolves a pasted URL to a `resolve`-capable **addon** via `resolveAddonForUrl` (priority-ordered
> `urlPatterns`); **no in-process resolve plugin remains.** **archive.org** is a *bundled* addon
> (`services/addons/bundled/archive/`); **yt-dlp** is the *external* `nicotind-ytdlp-addon` (the
> `priority:-10` `^https?://` catch-all); **spotdl** is the *external* `nicotind-spotdl-addon`
> (`spotify.com` at default priority). The descriptions in this section that name yt-dlp/spotdl/archive
> describe the historical in-process path; the current owners are the addons. See
> [acquisition-addon-protocol.md](acquisition-addon-protocol.md) "Resolve addons".

`POST /api/acquire` routes a pasted/shared URL to an enabled `resolve`-capable **plugin** via `registry.getEnabledForUrl()` — **no hardcoded backend detection** (the old `detectBackend` enum that special-cased `spotify.com → spotdl, else yt-dlp` is gone). The resolve plugins are **yt-dlp**, **spotdl**, and the pure-JS **archive.org** backend (pasting an `archive.org` item URL routes to the last). Plugins **stage files only**; `AcquireWatcher` (`packages/api/src/services/acquire-watcher.ts`) owns the job records + ingest, running staged files through the **same shared `LibraryOrganizer` + incremental scan** as Soulseek downloads. The route returns **503** when no enabled plugin can handle/serve the URL. → See [plugins.md](plugins.md) for the plugin model.

**Untagged sources carry their metadata out-of-band (archive.org).** Most resolve plugins embed artist/album into the files themselves (yt-dlp via `--parse-metadata`/`--embed-metadata`, spotdl via Spotify tags), so the shared `LibraryOrganizer` files them straight from tags. **archive.org streams raw bytes with no embedded tags** — the item's artist/album live only in the metadata API, not in the file. So a `resolve` may return a **`ResolveResult`** (`{ paths, meta: { artist, album } }`, `@nicotind/core`) instead of a bare `string[]`; `AcquireWatcher.ingest` attaches that `meta` to each `CompletedDownloadFile.jobMeta`, which `LibraryOrganizer.applyJobCanonicalName` already prefers over tag/folder-string guessing (`library-organizer.ts`). Without it, a tagless archive item had no discoverable artist, so the organizer dropped its files in `<dataDir>/unsorted` (outside the music dir, never scanned) **while the job still reported success** — the "download succeeded (toast) but the file is nowhere in the library or on disk" report (macOS/Electron, 2026-07-16). yt-dlp/spotdl still return bare `string[]` and keep tag-based filing unchanged.

**Honest status when nothing lands.** If `organizeBatch` files nothing — every track went to unsorted for lack of metadata, or was FLAC>MP3 dup-skipped — so `relPaths` is empty, `ingest` still marks the job `done` (any bytes that landed are real) but rides a warning on its `error` field (`"Downloaded, but no tracks were added to your library — they may already exist or lack the artist/album metadata needed to file them."`), reusing the same `error`-on-`done` channel as the truncated-download warning. This replaces the earlier clean green "Done" that hid an empty-library outcome, and it also catches any archive item still unidentifiable after the `jobMeta` fix above.

Availability is gated by **both** the plugin's enable-state **and** (for yt-dlp/spotdl) the binary being present on PATH (`isBinaryAvailable`, cached). The production **Dockerfile installs `yt-dlp` + `spotdl`** via pip.

Historical gotcha: the `enabled` flag used to be dead config — only binary presence was checked — and the image shipped neither binary, so acquisition always 503'd; both are fixed.

**Restart reconciliation**: `AcquireWatcher`'s constructor marks any job still `queued`/`running` as `failed` ("Interrupted by a server restart — use Retry"). The downloader child process dies with the server, so nothing can ever advance those rows; before this they sat as stuck-forever "running" entries in the Downloads feed after every redeploy (found in real use 2026-07-13: an 893-track spotdl playlist job frozen at 0/893 across restarts).

**Resume after truncation**: a job's staging directory is only deleted once its *full* pipeline (download → organize → scan) succeeds — a failed job (restart, crash, or any other mid-run death) leaves its downloaded files on disk. `retryJob()` resumes that same job id (and therefore the same staging dir, since `pluginStagingDir(pluginId, jobId)` is deterministic) instead of starting a brand-new job with an empty directory. This backend-generic mechanism applies uniformly to every acquisition plugin (yt-dlp, archive, spotdl); the spotdl plugin additionally passes `--overwrite skip` so already-downloaded tracks aren't re-fetched, turning a truncated 893-track retry into "pick up the ~200 remaining tracks." That `--overwrite skip` flag is spotdl-specific — yt-dlp has its own native skip/resume behavior for files already on disk, and archive's plain file-stream write means a resumed archive job still re-downloads everything into the same dir (harmless, but not a resume speedup). Staging dirs are swept on success, on manual `deleteJob`, and by the 7-day stale-job janitor, so nothing accumulates indefinitely.

### YouTube bot-check mitigation (PO tokens + cookies)

Found in real use 2026-07-13: **every** spotdl job failed with "Download produced no audio files". spotdl resolves Spotify metadata fine, but each YouTube fetch died on yt-dlp's `Sign in to confirm you're not a bot` — YouTube had bot-flagged the server's egress IP (all player clients + IPv4/IPv6 affected, so it's the IP, not the client fingerprint). Three stacked mitigations, all baked into the deployment. **Since the phase-4
cutover they live in the `nicotind-ytdlp-addon` / `nicotind-spotdl-addon` images
rather than core's** — the description below is of that stack, wherever it is
built; core stopped carrying any of it in issue #550, having stopped running the
downloaders that needed it.

1. **Deno in the image** (Dockerfile): yt-dlp needs a JS runtime to solve YouTube's player signature challenges; without one many downloads fail regardless of bot-flagging. The pip line also `--upgrade`s yt-dlp every image build (YouTube continuously breaks old versions) and installs `bgutil-ytdlp-pot-provider`.
2. **PO-token provider** (docker-compose `bgutil-provider` service): YouTube demands "proof of origin" tokens from unrecognized clients; the bgutil companion service generates them and the pip-installed yt-dlp plugin fetches them automatically (spotdl included — same python env). The service runs with `network_mode: "service:nicotind"` so the plugin's default base URL `http://127.0.0.1:4416` works with zero per-invocation config (extractor-args can't be threaded through spotdl).
**A fourth mitigation that was always assumed and never actually in place: running a current
yt-dlp (issue #588).** Both addon Dockerfiles said "yt-dlp is deliberately unpinned (latest) —
YouTube breaks older versions continuously", but the `RUN pip3 install … yt-dlp` layer is
**Docker-layer-cached**: the images were rebuilt on 2026-08-20 and still shipped `2026.07.04`
while PyPI had `2026.8.19`. Measured on kpc that day (with the transcripts #585 added): metadata
extraction and PO-token minting succeeded, then **every media fetch returned `HTTP 403`** — for
the plain `yt-dlp` CLI in both containers, PO token or not — and a 100-track playlist landed 1;
the same video downloaded at once in a throwaway container after `pip install -U yt-dlp`. The
addon CI now resolves the current yt-dlp version from PyPI at build time and passes it as
`--build-arg YTDLP_VERSION=…` → `pip install yt-dlp==…`, so the layer key changes whenever
the version does and the build log states which yt-dlp shipped. *Lesson:* "latest" in a
Dockerfile is a statement about build time, and with a cached layer build time can be weeks ago.

3. **Account cookies (`cookiesFile`)** — the only reliable unblock once an IP is *hard*-flagged (verified: valid PO tokens still got `LOGIN_REQUIRED`). Both plugins take a `cookiesFile` config (`acquire.ytdlp.cookiesFile` / `acquire.spotdl.cookiesFile`, also settable per-plugin via `PUT /api/plugins/:id/config`); empty config defaults to the convention path **`<dataDir>/youtube-cookies.txt`** (in Docker: `~/.nicotind/youtube-cookies.txt` on the host). The flag (`--cookies` for yt-dlp, `--cookie-file` for spotdl) is only passed **when the file actually exists**, so a missing/stale path can never break downloads — drop a Netscape-format cookies export there and the next job picks it up. Export from a logged-in browser (e.g. the "Get cookies.txt" extension); note downloads then run under that Google account.

### Playlists (yt-dlp)

A `watch?v=…&list=…` or `playlist?list=…` URL downloads the whole playlist. Two behaviors make this robust:

- **Partial failures don't sink the job.** yt-dlp runs with `--ignore-errors`, so unavailable/private/deleted videos are skipped instead of aborting at the first one. Crucially, **success is decided by whether audio files landed, not by the exit code** — yt-dlp exits non-zero whenever *any* item failed, even after downloading every other item, so the runner (`acquire/process.ts`) ignores the exit code when `collectAudioPaths` found files and only rejects on `0 files AND non-zero exit`. `AcquireWatcher.run` then marks the job failed only when the resolve produced zero files. A playlist where 40/41 items succeed ingests those 40. Earlier iterations that trusted `--ignore-errors` to yield a zero exit, or that keyed off the exit code, discarded all 40 — the staged files were cleaned up unused.
- **A truncated result still gets flagged, not silently absorbed.** The plugin's return value only carries the paths that landed — not the total the source reported (spotdl logs `Found 16 songs`; that's parsed by `parseSpotdlProgress` and persisted live to `acquire_jobs.progress` via `emitProgress`, same column the in-progress bar reads). Once `resolve()` settles, `AcquireWatcher.run` re-reads that last-known `progress.total` and compares it to `paths.length`: if fewer files landed than were expected, the job still finishes `state: 'done'` (the files that did land are real and worth keeping), but its `error` field carries a human-readable warning (`"Downloaded 1 of 16 tracks — the rest failed or were skipped."`) instead of staying `null`. Found in real use 2026-07-10: a 16-track Spotify album where spotdl only matched 1 track on YouTube read as an unqualified "Done" with no indication anything was wrong. The web's `error` display on `DownloadItemComponent` already renders regardless of stage, so no template change was needed there; `acquireJobToDownloadItem` was updated so `canRetry` also covers `state === 'done' && error` (not just `state === 'failed'`), giving the row a **Retry** button instead of forcing the user to re-paste the link.
- **The job label shows the playlist name.** yt-dlp emits `[download] Downloading playlist: <name>` at the start; `parseYtdlpPlaylistTitle` captures it and the plugin calls `ctx.emitLabel(jobId, name)` → `acquire_jobs.label`, so the Downloads row shows the playlist title instead of the raw URL. `emitLabel` is part of `PluginHostContext`. **This is the in-process lane, which no longer runs** (phase 4 moved yt-dlp/spotdl into external addons): an addon supplies the same thing through the protocol's `AddonJob.title` instead — see "Card titles" below and "What the addon split dropped" for what is still missing.
- **Actionable errors.** When a run does fail, the runner stores the captured `ERROR:` lines (the real cause) rather than the last 2 KB of download-progress spam.
- **Playlist URL submissions auto-generate a per-user native playlist.** When the URL classifier (`classifyAcquireUrl` in `@nicotind/core`) marks the submission as a playlist — Spotify `/playlist/<id>`, YouTube `/playlist`, YouTube `watch?v=…&list=…`, or archive.org with `as=playlist` — the post-ingest step materializes a `kind='user'` playlist owned by the submitter from the landed tracks in download order. The Downloads card then offers an "Open playlist" deep-link to `/library/playlists/<id>`. See [docs/playlist-from-acquisition.md](playlist-from-acquisition.md) for the full flow, the per-source behavior, and the dedupe / retry contract.

### Downloads UI integration

Completed (and in-progress/failed) acquire jobs appear in the **Downloads → Active** tab as a "URL Downloads" section alongside Soulseek transfers — same page, no separate UI. The lifecycle each row shows:

- **Queued / running**: progress bar (files done/total) or indeterminate pulse; cancel (×) button.
- **Done** (`"In Library"`): the files are already in the library. Dismiss (×) removes the job record; the library entry remains.
- **Failed**: truncated error text, **Retry** button (resumes the *same* job id/staging dir rather than starting a new job — see "Resume after truncation" below), Dismiss.

`AcquireJob` shape is exported from `@nicotind/core` so the web package can type-check against it without a cross-package dep on `@nicotind/api`. Done/failed jobs older than 7 days are pruned at startup (`AcquireWatcher` constructor) so the list stays bounded. The Downloads Active tab badge counts both slskd in-progress folders and active acquire jobs.

**Idempotent submit — one URL, one in-flight job.** `AcquireWatcher.submit()` first checks for an existing `queued`/`running` row with the same `url` and returns its id instead of inserting a new one, mirroring the hunt path's "one album = one download" guard. Without this, every re-click of **Get** (or re-paste of a link already in flight — the natural thing to try when a job silently under-delivers, see the partial-download flag above) queued a fresh row with no cap besides the 7-day janitor, so the same URL could accumulate an unbounded number of `acquire_jobs` rows. The guard only dedupes *active* jobs; a URL with a terminal (`done`/`failed`) job still gets a fresh submit via **Get** — **Retry**, by contrast, resumes the existing terminal job's id in place (see "Resume after truncation" above) rather than creating a new row.

**…and the same guard on the addon path (the duplicate-download regression).** The paragraph above describes the *in-process* engine. After the phase-4 cutover, yt-dlp and spotdl are external **addons**, so a pasted YouTube/Spotify link is matched by `resolveAddonForUrl` and never reaches `AcquireWatcher.submit()` — it took the addon branch of `POST /api/acquire`, which had **no** guard at all. Three things then compounded into "Get stays enabled and the same link downloads N times":

1. **No server-side dedupe.** Every click created a new addon job *and* a new `acquisition_jobs` row.
2. **The job was invisible to the surface that started it.** `GET /api/acquire/jobs` read `acquire_jobs`, which an addon job never gets a row in. The web link-intent card tracks its job by matching that list on `url` (`linkJob()`), so the card saw nothing, kept rendering an armed **Get**, and never showed progress. The only surface that *did* show the download was the Downloads tab (which reads `acquisition_jobs`) — hence "the downloads list gets populated too late", which is what prompted the extra clicks.
3. **No client-side re-entrancy guard.** Even with the two above fixed there is a round-trip during which no job exists yet, so a double-tap fired two submits.

The fix, in the same three places:

1. `acquisition_jobs.source_url` (additive column) records the submitted link for `kind='url'` jobs — `source_ref` can't, it holds the `addon:<id>:<jobId>` back-reference the poller keys on. `POST /api/acquire` then calls `findInFlightAddonUrlJob(db, url)` first and returns the existing job with **200 + `{ reused: true }`** instead of starting a second download (201 still means "created"). It also passes an `Idempotency-Key` of `url:<href>` to the addon so the addon's own guard engages, and treats an addon **409** as "already in flight" rather than an error the user would retry.
2. `services/addon-url-jobs.ts` **projects** those rows into the `AcquireJob` shape and `GET /api/acquire/jobs` returns them alongside the watcher's. It is a projection, never a second write path — the poller stays the only writer, so there is no state to keep in sync. `GET/DELETE /jobs/:id` and `POST /jobs/:id/retry` fall through to the addon equivalents (cancel + delete addon-side best-effort, retry = re-submit the stored URL, which the in-flight guard makes a no-op while the original still runs). `created_at` is converted to unix **seconds**, the unit `acquire_jobs` (and therefore `AcquireJob`) uses.
3. The web's `submitLinkIntent()` sets a `linkSubmitting` signal that disables **Get** for the duration of the request and bails when a `linkJob()` already exists.

Because the projection shares the job id with the unified feed row, `mergeAcquisitionJobs` would otherwise render an addon URL download as two cards. It now filters the acquire-lane item out for jobs whose `sourceRef` starts with `addon:`, so the **unified** lane stays authoritative for those (it carries the title chain below, the sources list and the job-scoped routes) while the acquire lane stays authoritative for in-process URL jobs (per-track list, destination albums, generated playlist id).

#### Card titles (`downloadTitleFor`)

Every acquisition backend lands in one feed, so **one deterministic, pure chain names every card**
(`packages/core/src/utils/download-title.ts`, shared by the API read model and the web adapter).
It replaced a per-lane guess whose answer for a URL acquire was the literal string
`"<Source> download"` — which duplicates the method chip rendered immediately to its left, so three
simultaneous YouTube links were three rows all reading "YouTube download", and a beatport link the
addon could not download said nothing about what had been asked for.

The rungs, first non-empty wins, ordered by **quality** rather than recency so a card's title only
ever improves as a job progresses instead of flapping:

1. `displayTitle` — the source's own name for the job (see the protocol field below), or an import's
   source folder / archive stem.
2. `albumTitle` (+ `artistName` as the subtitle) — what hunts, auto-acquire and track-search carry
   from Lidarr at enqueue time.
3. `destinationAlbums` — the albums the files actually landed in. One renders its title + artist,
   several render `"<first> +N more"`.
4. The **source folder**: the modal directory across the job's items, `cleanFolderName`d and skipped
   when it is a generic container (`music`, `downloads`, `CD1` — `isGenericFolderName`, now shared
   with `path-inference` rather than copied). For a Soulseek grab this is the uploader's own folder
   ("Los Tekis - (1995) Toque"), which is how they described the release; it deliberately outranks a
   bare artist name for that reason.
5. `artistName` alone.
6. The **pasted link**. Spotify and YouTube name their content only by opaque id, so those decline to
   a *structured* `{kind:'source', urlKind}` — "Spotify playlist", "YouTube video" — rather than
   humanizing a base62 blob, which would be worse than saying nothing. Every other host tends to
   carry a human slug: the deepest path segment that passes `isHumanSlug` (rejects pure digits, route
   words like `release`, ≤2-char locale prefixes, and separator-less mixed-case-with-digits ids) is
   run through `humanizeSlug`, so
   `beatport.com/es/release/rodopiado-veneno-feat-sophia-ardessore/7142216` reads **"Rodopiado Veneno
   Feat Sophia Ardessore"** with the host as its subtitle.
7. `{kind:'source'}` — rendered by the web from its own method label, so the one piece of English
   copy lives at the call site (`renderDownloadTitle`) and can be localized, instead of being baked
   into the derivation.

`sourceRef` and the job id are never rungs: the first is the opaque `addon:<id>:<uuid>` key or an
absolute server path, and leaking either as a title is what the chain replaces. Two feed fields exist
to feed it — `AcquisitionJobView.sourceUrl` (the column was already stored for the #509 idempotency
guard, just never shipped to the client) and `displayTitle`.

Unlike `artist_name`/`album_title`, the display title is **not** first-writer-wins: an addon
legitimately refines it (the bundled archive.org addon sets a placeholder from the URL identifier at
`createJob` and replaces it with the real item title once its background resolve lands), so
COALESCE-ing it would pin the card to the placeholder forever — the opposite of the upgrade the
whole chain is ordered around. Overwriting is safe precisely because it is display-only and the
addon owns it; the stored value is length-clamped like the error text, since both are untrusted
third-party output.

**`acquisition_jobs.display_title` is its own column, not an overload of `album_title`.** The latter
is *filing* metadata: `resolveJobAlbumId` turns it into an album id via `albumIdFor`, and the
poller's `jobMeta()` hands it to the organizer as the album to file under. A playlist name there
would mint a phantom album and mis-file every track in it. Same reason the protocol grew
`AddonJob.title` (1.1, optional) rather than reusing `AddonJob.album`; the bundled archive.org addon
is its reference implementation, setting it from the item identifier at `createJob` and upgrading it
to the real item title once the background resolve lands. Core degrades through the rungs above for
addons that don't send it.

#### The one case where the display title *is* the album (issue #997)

The separation above is right, and it has exactly one narrow exception: **a non-playlist album link
names one release**, so whatever the addon called that job is that album's name. `albumTitleForUrlJob`
(`@nicotind/core`) encodes it, and the poller applies it in `fillAlbumTitleFromLink` — at the job
row, not in the organizer, so every downstream reader (the Downloads card, `jobMeta()`, album
destinations) sees a job that knows its own album. It never overwrites an `album_title` an addon
actually reported, refuses anything `isUnknownLike`, and is gated on `classifyAcquireUrl(...).kind
=== 'album'` plus `is_playlist = 0`.

**It waits until there is something to file (#1735).** The poller adopts only once the addon job
is no longer `active` or has a `fileReady` item. While a job is still resolving, its title can be a
placeholder: the bundled archive.org addon shows the URL identifier (`MarinesHymn`) until its
background resolve reports the item's real title and album (`Marines' Hymn`). Adopting on the first
poll put the placeholder in `album_title`, and first-writer-wins then kept it over the real album, so
the files were tagged and filed under the identifier. `updateJobMeta` writes the addon's album before
the adoption runs, and before that tick's ingest, so a real album always wins and a fallback still
lands before the organizer reads `jobMeta`.

Why it was needed: spotdl reports `title` but never `album`, so `album_title` was NULL on **all five**
prod Spotify album acquires. `applyJobCanonicalName` is guarded on `albumTitle != null`, so it never
stamped the ALBUM tag; spotdl's own files carried the literal placeholder `ALBUM=Unknown`; the
organizer filed them under `<Artist>/Unknown/`; and `resolveTags` then hit the loose-single rule above
and rewrote each track's album to its own **title**. One 13-track release became twelve albums —
while the files' own tags said `track=N/13` throughout.

The self-titled case is why the tag write, not the folder, is the load-bearing half:
`inferFolderAlbum` deliberately refuses a folder whose name equals the artist, so
`Gondwana/Gondwana/` alone would still have scanned as loose singles. `placeFile`'s tag-rewrite step
replaces the `Unknown` placeholder on disk, which is what makes the rescan idempotent.

`classifyAcquireUrl` had to learn Spotify's locale prefix for any of this to fire:
`open.spotify.com/intl-es/album/<id>` put the type in the *second* segment, so all five links
classified as `unknown`. The latent half was worse than the reported one — an `intl-*` **playlist**
link would silently skip playlist generation, which keys on the same `kind`.

#### A link's identity is resolved beside the transfer, not by it (issues #989/#990)

A URL job used to learn its own name and size *from the download*. The addon accepts the link, the
row moves to `queued`, and both arrive later with the files — so five simultaneous Spotify
submissions rendered as five identical `Spotify download · 0 of 0 · 5m ago` rows for minutes, and the
denominator climbed as items were mirrored, making progress run backwards.

`AcquireMetadataPrefetch` (`acquire-metadata-prefetch.ts`) resolves identity on its own budget.
`startAddonUrlJob` fires it **before** the addon call — that call is the slow part (prod measured
46 s for a playlist) and is exactly the window the card sat nameless in. It is deliberately not
awaited (the response must not wait on Spotify) but it *is* tracked, with an `idle()` for tests:
an untracked fire-and-forget is how a scan race became an e2e flake (#655).

Two properties make it safe to run beside the addon:

- **It never overwrites.** Every write is `COALESCE`-guarded, so an addon that reports real metadata
  wins whenever it arrives.
- **It never fails a job.** Missing credentials, a private playlist or an upstream blip leave the row
  exactly as it was; the addon stays the authority and the card degrades to its old behaviour.

`SpotifySearchService.lookupRelease` is the only lookup today — the plugin already holds
credentials for the metadata lane, and `spotifyResourceFromUrl` reads the id off the path's *last*
segment, which is true with or without a locale prefix or a `?si=` share token. A playlist link sets
only `display_title`; an album link may also set `album_title`, for the reason
`albumTitleForUrlJob` exists.

**The denominator.** The tracklist is written to `canonical_tracks_json`, which the feed already
reads as the release's committed size, so it is fixed before the first byte instead of re-derived
from arrivals. Two consumers had to learn the difference:

- `jobPercent` divided by `progress.expected` — `COUNT(*)` over mirrored items — so the fill retreated
  each time the source enumerated more of its own tracklist. It now divides by
  `jobDenominator` = `max(expected, canonical)`, which #1067 made the card's *only* denominator.
- `hasCommittedTotal` marks a URL job with no canonical tracklist as *uncommitted*. Those cards show
  `N so far` and an indeterminate bar rather than a total they will have to take back. `network`
  (a peer's folder listing) and `import` (files counted off disk) enumerate up front and are exempt.

This is why yt-dlp playlists — which nothing in-repo can resolve ahead of time — get an honest
indeterminate state instead of a moving number.

#### What the addon split dropped (and where it is being put back)

Both external downloader addons spawn their tool with `stdio: 'ignore'` and then
glob whatever audio files landed, reporting exactly those as a complete job
(`nicotind-spotdl-addon/src/resolve.ts`, `nicotind-ytdlp-addon/src/resolve.ts`,
plus each repo's `job-store.ts` run loop). The bundled archive.org addon is the
exception — it resolves real metadata from an API rather than from stdout.

Discarding that stream costs three things the retired in-process plugins had,
and **only the source process can supply any of them**:

| Lost | Consequence |
| --- | --- |
| The playlist's name | Neither downloader exposes it any other way, so the card can only fall through to the source label ("Spotify download"). |
| The expected track count | A partial download becomes indistinguishable from a complete one: 1 track of 16 reports a clean `Done 1 of 1`. The old lane compared `progress.total` against what landed and raised "Downloaded 1 of 16 tracks — the rest failed or were skipped." with a Retry; that comparison lives on the `AcquireWatcher` path, which no longer runs. |
| Per-track events, in order | Files appear on disk in the downloader's output-template order (`{artist}/{album}`), never the playlist's. |

The parsers for all three were written for those plugins and now live in
**`@nicotind/addon-sdk` `downloader-output.ts`**, so the addons can adopt them
rather than re-deriving the regexes; core keeps re-export shims at the old
`plugins/acquire/process.ts` paths. `DownloaderTrackEvent` is deliberately not
called `TrackEvent`: that is a DOM global, and the bare name silently resolved
to the browser type in any file that didn't import it into local scope.

Core's own half of the same split: `classifyAcquireUrl` was read **only** inside
`AcquireWatcher`, so once that engine stopped running every Spotify/YouTube
playlist reached the addon as a bare `as: undefined`. `resolveAcquireAs`
(`@nicotind/core`) now owns that precedence for both lanes and the acquire route
sends the verdict.

**Measured on prod (2026-08-20, issue #585):** a Spotify playlist rendered
"Spotify download · Done 1 of 1" with one file in staging, while the spotdl
pot-provider sidecar had minted ~30 PO tokens for the same job — spotDL tried
the whole playlist and failed partway, and the addon kept **no evidence** (its
`docker logs` are empty by construction with `stdio: 'ignore'`). That is the
two bugs stacked: the source failing inside the container, which core cannot
see, and core losing the ability to say so, which it can.

**The addon-side contract** (what `nicotind-spotdl-addon` / `nicotind-ytdlp-addon`
emit once they pipe the stream — same protocol 1.1, no new fields):

- `AddonJob.title` ← the playlist/video title the moment the parser sees it
  (`parseSpotdlPlaylistTitle` / `parseYtdlpPlaylistTitle`); the card renames
  itself on the next poll through the title chain above.
- **One `AddonJobItem` per track, in the order the downloader reports them**
  (`downloading` → `completed` + `fileReady` once the landed file is matched).
  When the source announced a total (`Found 16 songs`, `Downloading item 3 of
  16`) and fewer tracks were ever reported, the remainder are emitted as
  `unavailable` placeholders — that is what makes the card read "1 of 16", since
  the feed counts items, and what lets `recomputeStage` close the row as a
  partial rather than a clean `done`.
- `state: 'partial'` with the captured `ERROR:` lines as `error` when some
  tracks landed, `failed` with the stderr tail when none did. The poller already
  turns an addon's terminal state into `unavailable` items + the error on the
  card (`applyAddonOutcome`), so no core change was needed for the count or the
  verdict — only for the URL classification above.
- The downloader's output is also written to the addon's own log, so the next
  "1 of N" has a transcript in `docker logs <addon>`.

Playlist **generation** for addon-run jobs (the native playlist built from the
landed tracks) is shipped (issue #587) — `materializeAddonPlaylist`, hooked into
the poller right after `applyAddonOutcome` closes a playlist-classified job. It
was built once the per-track order above was in place; see
[playlist-from-acquisition.md](playlist-from-acquisition.md) for the full design,
including the retry-continuity and ordering-precision caveats.

#### Direct grabs are the addon job's mirror (issue #586)

A raw-lane folder grab (`POST /api/downloads`) asks the slskd addon to create a
`browse-grab` job and records a feed row for it. Until #586 the route **threw the
returned job id away** and stored the peer name as `source_ref`; the poller,
meeting an addon job it had never mapped, minted its own mirror row. One grab
therefore rendered as **two cards**: the poller's twin got the files, the
`organized`/`scanned` items and the Remove button, while the route's twin — the
one the user saw first — was never updated and had no `addon:` ref for
`/jobs/:id/cancel` to proxy through, so Cancel 400'd ("cancel requested for a
non-addon job"). Prod: "Kaleo · Downloading 0 of 31" for four hours with all 31
FLACs long landed.

Now `ISearchProvider.download` returns a `DownloadReceipt { addonJobId }`, the
route records `addon:<id>:<jobId>` and pre-maps the poller (`mapAddonJob`, the
same pre-mapping `acquireAlbum` and the URL lane use), so there is exactly one
row and it is the one the poller updates.

**The #586 fix shipped without its provider half (issue #673).** Both the fix
commit and the squashed PR changed the interface, the route and these docs — but
in `AddonSearchProvider.download` only the type import landed; the body kept
discarding `client.createJob`'s result, so `receipt` was always `undefined` and
the twin came back (prod v0.4.8: one click on a folder → "BODAS 2024" twice).
Three nets missed it: `Promise<void>` satisfies the interface's
`Promise<DownloadReceipt | void>`; eslint flagged the then-unused import but the
#615 lint sweep deleted the import instead of the bug; and the route test stubs
a provider that returns a receipt the real one didn't. The provider now declares
`Promise<DownloadReceipt>` — non-void, so the compiler refuses a bare
create-and-forget — and `search-provider.test.ts` asserts the receipt itself.

**One card, but every file twice (issue #1540).** The route seeds one item per
file, keyed `transferKeyFor(username, filename)`, so the card counts its tracks
before the first poll; the addon then reports the same files under its own ids
(`addon:<id>:<itemId>`). `mirrorItems` matched only its own key, so it inserted
a second row per file: a 14-file album read "14 of 28", the seeded half frozen at
`downloading` until the close turned it `unavailable`. `mirrorItems` now adopts
the seeded row for the same peer and path, rewriting its key to the addon's, the
way it already adopts a re-source placeholder by title. An untitled track row
shows the file's own name, with the share path on hover (`trackLabel`).

**A folder's name names the card, not the album (issue #1540).** A grab with no album intent
guesses its identity from the peer's path, which is enough for the card and the duplicate guard. The
job marks that with `album_from_folder`, and `applyJobCanonicalName` then leaves a file's own album
tag alone; the guess only fills in for a file with none. Before this the guess overwrote the tag, so
the album filed under the peer's spelling of its folder and could not merge with the same album from
another lane. A Get with a real intent (a Lidarr album, or `album` from the client) still names the
album outright. A parent folder that is a genre shelf (`Elektronika`, `Rock`, `isGenreShelfName`) stores
no artist rather than a genre. It is not in `isGenericFolderName`, because a leaf with that name can be a
real album, such as U2's *Pop*.

**A junk path hint is worse than no hint (issue #674).** The route parses
best-effort artist/album display hints from the peer's folder segments; a peer
sharing straight out of their slskd transfer dir put "complete" in the artist
slot, and because `updateJobMeta` deliberately COALESCEs, a non-NULL junk hint
blocked the addon's real metadata forever. Generic segments
(`isGenericFolderName`, which now also knows slskd's `complete`/`incomplete`)
store NULL instead — NULL self-heals on the poller's next metadata backfill. And **Cancel on a row no addon owns
closes it core-side** (`cancelUnownedJob`: in-flight items → `unavailable`, job →
`failed` "Cancelled by user") instead of refusing — the row is core's, and a
refusal is what left "Cancel all" powerless against a stuck card; that path is
also what clears the pre-fix rows already on prod.

#### Addon job outcomes reach the card

**While the addon is active, its word sets the stage.** `recomputeStage` derives state/stage from
the mirrored items, which is right once the addon has closed and wrong before it: with failures
mirrored live (SDK 0.1.2) a 100-track playlist read **"Error · 0 of 3"** on track 4 and
**"Organizing 11 of 22"** on track 22 (prod, 2026-08-20). `applyAddonOutcome` therefore pins an
active job with items to `active/downloading` on every poll; an item-less one keeps its submit
stage (`queued`). When the addon closes, `queued` placeholders join `downloading` items in becoming
`unavailable` — an addon that knows the track count up front (spotDL's `Found 100 songs`, yt-dlp's
`Downloading item 1 of 100`) sends the full set as `queued` on its first poll so the card reads
"0 of 100" from the start instead of growing from "0 of 0".

The poller mirrors the addon's **own verdict** — `AddonJob.state` and `.error` — onto the feed row
(`applyAddonOutcome`). It used to read neither, deriving the row's lifecycle purely from mirrored
*items*; that works for a job that produces files and fails completely for one that does not.
`recomputeStage` deliberately no-ops on an item-less job (it derives stage *from* items, and every
URL job is legitimately item-less between submit and the addon's first resolve), and
`acquisition_jobs.stage` defaults to `downloading` — so a link the addon could never handle (yt-dlp
is the `^https?://` catch-all, and it has no beatport extractor) left a card reading **"Downloading
0 of 0" forever**, with no reason shown and no Remove button. The addon knew; core never asked.

Three rules make it hold:

- The call sits **after** `ingestReadyItems` (so files delivered on the same pass organize first and
  a genuinely finished job closes `done`, not a false partial) and **before** `maybeReleaseAddonJob`
  — which deletes the addon-side job and with it the only copy of `job.error`. Since #809 that
  whole ordered tail runs on the poller's serial background queue when there are files to fetch
  (`scheduleFinish`/`finishJob`) — the ordering guarantee is unchanged, it just no longer holds the
  tick hostage for the duration of an album ingest.
- A terminal addon job marks any item still `downloading` as `unavailable`, so the job closes as an
  honest partial instead of hanging on a track nobody is sending. An **item-less** terminal job is
  the case `recomputeStage` cannot rule on, and is never a success: `failed`/`cancelled` carry the
  addon's own text, `done`/`partial` with zero items reports "No downloadable audio was found at
  this link."
- `failOrphanedJob` writes `error = COALESCE(error, …)`. Releasing a terminal job is exactly what
  makes the later `getJob` 404, so without this the generic "stopped reporting this job" line
  would overwrite the accurate reason on every job that fails this way. The mirror is correspondingly
  **two-way** — an active job's error tracks the addon's current one, *including being cleared* —
  because a one-way write would let a transient note ("retrying: 429") outlive its condition and then
  be preserved by that very COALESCE as the job's permanent verdict.

An **import** card is excluded from the widened controls: it is a mirror row with no addon behind it
(`import_jobs` is authoritative and has its own routes), so the job-scoped cancel always 400s — and
that failure is now toasted rather than swallowed — and dropping the mirror mid-run would orphan a
live job.

`reconcileOnBoot` carries a backstop for the remaining case — an addon that never reports a terminal
state at all — closing an item-less job left `active` past the 24 h valve (the item-driven valve
cannot see it, and being non-terminal it was never pruned either). An addon URL job is now also
created at stage `queued` rather than taking the `downloading` default, since nothing is downloading
at submit; `canCancel` accepts `queued`, `canRemove` is unconditional (the delete route drops the row
at any stage), and a failed URL acquire finally offers **Retry**, which
`POST /api/acquire/jobs/:id/retry` has supported all along.

A host-side blocklist of unsupported sites was considered and **rejected**: the protocol makes URL
support the addon's own declaration (`urlPatterns`), yt-dlp's extractor set changes every release so
a baked-in list would produce false rejections with no override, and beatport is one host — the same
ghost card appeared for a private video, a geo-block or a rate-limit. Core's obligation is to stop
discarding the answer it is already given.

#### Unified Active feed (`DownloadItem`)

The Downloads → **Active** tab is one feed, not two sections: slskd album groups and URL acquire jobs both map into a normalized `DownloadItem` (`lib/download-groups.ts` — `groupToDownloadItem` / `acquireJobToDownloadItem`, merged + stage-sorted by `buildDownloadFeed`). Admin imports (`kind='import'`, [docs/import.md](import.md)) also surface here through their item-less `acquisition_jobs` mirror row — an "Imported" method badge, progress read from `import_jobs`, and the same Open-in-Library link for a single-album import. (The badge arm was in fact unreachable until `methodForBackend` learned `'import'`: every import rendered "? Unknown source" with its absolute source path as the title.) Each row (`components/download-item/`) shows the four facets the redesign called for — **how** (method badge from `lib/acquisition-method.ts`), **what stage** (`components/pipeline-stage-badge/`, label/tone from the pure `lib/pipeline-stage.ts`), **when** (started), **where** (storage path, behind a "Where?" toggle) — plus retry / cancel / remove that the component emits and the page dispatches by `item.kind`. slskd method is always `slskd` and its stage derives from the group's transfer state (job-level — organize/scan run as a batch); acquire rows read `method`/`stage`/`storage_path` straight off the job. Rows carry `data-testid="download-item"` + `data-method`/`data-stage` for e2e.

Once a row is complete, it also offers an **"Open in Library"** deep-link to the destination album (`data-testid="download-open-album"`), so "Done" is an action, not a dead end. The target is the deterministic `albumId` the API already ships — `dir.albumJob.albumId` for slskd hunts, `job.albumId` for URL acquires — plumbed through `AlbumGroup` → `DownloadItem` and resolved to `/library/albums/:id` via `resolveAlbumRoute` (`lib/route-utils.ts`). The gating predicate `canOpenInLibrary(item)` (exported from `components/download-item/`, unit-tested since the JIT harness can't render a required `input()`) shows the link only when `stage === 'done'` **and** an `albumId` is present, so direct (non-hunt) slskd downloads — which carry no id — show no link. **The id is no longer a bare name derivation (issue #468).** `albumIdFor(artistName, albumTitle)` is a *guess*: those names sit on the job whether or not anything was ever filed — including the `unfiledWarning` path, where a job completes having filed nothing — so the card offered a link that could not work under any timing. Measured on prod: **20 of 431** named `album_jobs` derived an id for an album that does not exist, **19** of which never landed at all. The feed now calls `resolveJobAlbumId(db, jobId, artistName, albumTitle)`, which prefers **what the server observed** over what a read-time re-derivation infers — the same correction #261 made for card identity. Order: the album the job's own scanned items point at (`acquisition_job_items.song_id` → `library_songs.album_id`, which also stays right when the names were only ever approximate), then the derived id **but only if that album actually exists in `library_albums`**, then `null` so `canOpenInLibrary` renders no link at all. Note this needs no schema column — `song_id` was already on the item rows; the missing piece was reading it instead of re-deriving. A residual name/tag divergence still lands on the album-detail page's existing "Album not found → back to library" fallback rather than erroring.

**Multi-album acquire jobs — "View N albums".** A URL acquire job's files no longer collapse to a single (possibly wrong) album link. `AcquireWatcher.ingest()` groups every organized file by its destination directory, derives each distinct dir into an `AcquireAlbumDestination` (`{ albumArtist, albumTitle, albumId }` via the pure `deriveAcquireAlbum`, `services/acquire-album.ts` — last two path segments, `null` for a loose single with no album wrapper), and persists the full distinct set as `dest_albums_json` (`setDestAlbums`). `mapRow` exposes it as `AcquireJob.destinationAlbums`, and only sets the singular `albumId`/`albumArtist`/`albumTitle` convenience fields when that array has **exactly one** entry — a multi-album job (e.g. a large spotdl playlist spanning several releases) leaves them `null`, so `canOpenInLibrary` naturally goes false (no extra code needed there) instead of silently linking to just the first album. `acquireJobToDownloadItem` carries `destinationAlbums` through onto `DownloadItem`, and once `stage === 'done'` with more than one entry (`hasMultipleDestinationAlbums(item)`, `components/download-item/`), the row instead renders a **"View N albums"** trigger (`data-testid="download-view-albums"`) opening the shared `MenuPanelComponent` (viewport-safe dropdown, `components/menu-panel/`) with one row per album (`data-testid="download-album-row"`), each linking to its own `/library/albums/:id` via `resolveAlbumRoute`.

#### Byte progress — the bar moves before the first file lands (#805)

The count chip (`delivered = completed+organized+scanned`) counts **whole files on disk**, so a
9-track album with every track mid-transfer read a frozen "0 of 9" for as long as the first file
took — which is how a healthy 2-CD FLAC download got cancelled as "stuck" (2026-08-29). The
protocol always carried the missing signal (`AddonJobItem.bytesTransferred` + `size`);
`mirrorItems` now stores both (`acquisition_job_items.size_bytes` / `bytes_transferred`) and
`listJobFeed` aggregates them (`jobByteAgg` + the exported `byteProgress`) into
`progress.bytesTransferred/bytesTotal`:

- **Deliverable states only** (queued/downloading + on-disk) on *both* sides of the fraction —
  failed/unavailable bytes will never arrive, and the bar measures "of what can still land",
  matching how `delivered/expected` renders an honest partial.
- **Null over a guess**: any deliverable item without a positive `size_bytes` nulls both fields — a
  partially-known denominator misreports worse than counts do — and the client falls back to
  whole-file `delivered/expected`.
- On-disk items count at full size, in-flight bytes are clamped per item in SQL, and `createJob`
  now stores enqueue-time `files[].size` so slskd jobs have totals before the first mirror.

The client's `jobPercent` (`lib/download-groups.ts`) renders it, **capped at 99 while
`downloading`** — rounding up on the final chunk must not read 100% with files still un-organized;
the count chip is what says "all landed". The two deliberately disagree: "0 of 9" + a 43% bar *is*
the truthful state. Set only for stage `downloading`; the bar disappears once nothing is in
flight. External dependency: the poll cursor filters `updatedAt > since`, so an addon must bump
`job.updatedAt` as bytes advance (kevinch3/nicotind-slskd-addon#3) or the card degrades to count
mode — by design, no core coupling.

#### Cancel is a request, not a state change (#806)

For an addon-backed job the cancel route used to be a bare proxy: no DB write, a 502 on addon
error, and `applyAddonOutcome` re-pinning the still-active job to `downloading` every tick — so a
click produced **no visible change for up to ~45 s** (addon RTT + poller tick + the client's idle
cadence) while staying infinitely re-clickable. The durable marker inverts that:

- `POST /jobs/:id/cancel` stamps `acquisition_jobs.cancel_requested_at` **before any addon I/O**
  (`requestJobCancel`). A repeat request returns `{ok, pending: true}` without re-notifying the
  addon; an unreachable addon returns `{ok, addonNotified: false}` — the old 502 muted the click
  and left the row untouched.
- While the addon still reports `active` and the marker is set, the poller **freezes the mirror**
  for that job (mirroring would overwrite closed item states and re-derive a live-looking stage)
  and the re-pin gains `AND cancel_requested_at IS NULL`. The addon's own terminal verdict still
  flows through the full outcome path.
- `sweepStaleCancels` (poller tick, 90 s grace) closes a request the addon never acted on via the
  existing `cancelUnownedJob` funnel — an ignoring addon cannot strand a "Cancelling…" card.
- The feed ships `cancelRequested`; the card renders a **"Cancelling…" chip** in place of the ✕
  (instant via the component's `cancelling` request-set, durable across reloads via the marker),
  and "Cancel all" targets only `canCancel && !cancelRequested` rows instead of re-firing at
  post-download jobs that have nothing left to cancel. The client keeps the fast 3 s poll through
  every live stage (`jobKeepsFastCadence`) instead of dropping to 30 s the moment the stage moves.
- **"Cancel all" asks first, from a slot of its own (#1506).** It fired with no confirm, and the
  header rendered it and "Clear finished" conditionally in one row — when the last download ended,
  Clear finished slid under the cursor, so a double-click landed on the other action. Both buttons
  now always render in fixed slots (Clear finished first, Cancel all last as a danger pill), hidden
  in place with `invisible` + `disabled` when they do not apply. `requestCancelAll` opens the shared
  confirm with the count it would act on (`cancellableFeedCount`, the same `canCancel &&
  !cancelRequested` rows); only the confirm runs `cancelAll`. Re-queuing a cancelled album means
  re-searching it, and album-hunt cards have no Retry yet (#1511).

#### A cancelled partial is a decision point, not an opaque card (#810)

Cancelling a download that already landed tracks used to strand them: the card's Remove deleted
only the feed row, and a plain acquirer had no legal path to remove the files at all (library
delete is curator-gated while cancel is acquirer-gated). Now the decision has two entry points
sharing one job-scoped primitive:

- **`POST /jobs/:id/discard-partial`** deletes exactly what this job landed —
  `jobPartialContents` (scanned `song_id`s + organized-but-unscanned `relative_path`s) through the
  shared `deleteSongs` (per-song `deleteOne`: album survives unless emptied, genre facets refresh,
  share-rescan debounces) — **never** the destination album, which a `complete_album` job only
  added tracks to. Gate: the job's own `user_id` or a curator (docs/roles.md); audited as
  `download.discard_partial`. `markPartialDiscarded` is stamped first, and `ingestReadyItems`
  checks it, so a fileReady item mid-flight on the poller cannot land afterwards and resurrect the
  album.
- **Cancel-time**: when the card shows anything landed, cancel becomes a confirm with an opt-in
  "also discard the N downloaded tracks" checkbox (default off — keep leaves them in the library);
  a nothing-landed cancel stays a friction-free single click.
- **On the card**: a cancelled job with landed tracks carries a Discard action
  (`download-discard-partial`) beside its landed count, so the partial names itself instead of
  reading as a finished job.

#### The denominator is the release, not the source's offering (#745)

`listJobFeed` derives `expected` from item rows — *whatever the source itemized*. Nothing read
`acquisition_jobs.canonical_tracks_json`, the tracklist resolved from Lidarr **before** downloading,
so the source's offering silently became the album's size. Prod 2026-08-26: *El salmón* is a real
5-CD/103-track release whose peer offered 100 files; the card read `98 of 100` and the 3 tracks that
peer never had were invisible.

`progress.canonical` (`canonicalTrackCount`, null-not-zero — a URL grab is not short of zero tracks)
now ships alongside the tallies. The pure `canonicalShortfall` turns it into the card's
`canonicalTotal` + `notOffered`, **set only when there is a shortfall**, so an ordinary complete album
renders exactly as before and a source offering *more* than the tracklist (bonus tracks) is not
mistaken for one. The card reads `98 of 103 · 2 unavailable · 3 not offered` — an accounting that
sums to the release.

`unavailable` and `notOffered` are deliberately distinct: the first is a track the source *had* and
could not deliver, the second one it never listed. Collapsing them would re-hide the thing this fixed.

**A job the source has not itemised yet has no shortfall** (#1937). While a Get waits in the hunt
queue, `expected` is 0, so `canonical - expected` printed the whole tracklist as missing. Prod
2026-11-15: 22 resolving cards read `· 64 not offered` (R.E.M. *Monster*) before their hunt had run.
`canonicalShortfall` returns null at `expected === 0`, which is the gate the server's
`notOfferedTitles` already applies (`live.length === 0`). Without it, the card listed tracks as not
offered while `canResource` said there was nothing to re-source.

#### One denominator, and `expected` is not it (#1067)

Whether a job may *grow its own scope* mid-flight — attach the not-offered titles to a second peer —
turns entirely on what the denominator means, so that is ruled on here rather than decided inside
whichever route grows first.

**`progress.expected` keeps meaning "what this job is itemising right now."** It is
`COUNT(*)` over the non-superseded item rows, a live fact about arrivals, and it is *allowed* to
move. Freezing it would be the wrong fix: a `COUNT(*)` pinned to its first value is a field that
lies, and it is what forces the #990 climbing-total shape onto any later scope change.

**The displayed denominator is the release's commitment whenever there is one.** `jobDenominator`
(`lib/download-groups.ts`) is `max(expected, canonical)`, and it is the *only* number the card
divides by or prints — the progress bar through `jobPercent`, the count text through
`DownloadItem.progress.total`. Those were two separate expressions of the same rule and only one of
them had learned it: the bar took the `max` (the #990 fix), while the card text still divided by raw
`expected`. One helper, two call sites, so they cannot drift apart again.

What this buys: inserting rows for K not-offered titles walks `expected` 12 → 14 while the printed
total stays 14, `delivered` climbs toward it, and `notOffered` decays 2 → 0. Every one of those is
true at every instant, and the number the user is reading never moves — the #990 class is *removed*
rather than avoided. `canonicalShortfall` therefore needed no change at all. The regression test is
that the printed total is identical either side of the attach.

The card is also still the same acquisition once its scope has grown: card identity is the job id
recorded at enqueue (#261), and the canonical tracklist never changed — only the source set did.

The attach path is #1146 — see "Reaching the not-offered titles" under re-sourcing below.

#### Which tracks, not just how many (#746)

The card reported counts and never names, so "2 unavailable" on a 103-track release was
unanswerable short of diffing the folder by hand. Every input already existed client-side:
`DownloadItem.tracks[]` carried `{title, status}` for every track across the full `TrackStatus`
union, and `TransferService` holds the raw `AcquisitionJobView[]` in a signal — so **no API change
was needed**, only a render path. Per-item `username`/`filename` were reaching the browser and being
narrowed away in `mergeAcquisitionJobs`; they are now kept.

A `<details data-testid="download-tracks">` (the same idiom as "Sources") lists every track with its
status and peer, summarised while collapsed as `Tracks (98/103, 2 failed)` from the pure
`trackBreakdown`. Rows carry `data-status` for e2e. An untitled item falls back to its filename —
that is precisely the item whose identity the user most needs.

Two deliberate choices:

- **`failed` and `skipped` stay separate** in the breakdown. They answer different questions — "the
  source tried and could not" vs "we chose not to fetch it" — and merging them re-hides the
  distinction the drilldown exists to show.
- **The list is shown for slskd**, which `canShowNowNext` suppresses. That suppression is right for
  "Now:", where the last-downloading title is arbitrary across parallel peers; a full list has no
  such ambiguity, and slskd album hunts are exactly the jobs whose per-track outcome is otherwise
  undiscoverable.

#### "Now: / Next:" track display

Job cards also show what's currently downloading and up to two upcoming tracks, uniformly across every acquisition backend. The shared `TrackStatus` union (`'pending' | 'downloading' | 'done' | 'skipped' | 'failed'`, `@nicotind/core`) and a `PluginHostContext.emitTrack(jobId, { title, status })` method (`host-context.ts`, alongside `emitProgress`/`emitLabel`) are the plumbing: `emitTrack` upserts by title match (`upsertTrackStatus` — replace the existing entry's status in place, or append) into `acquire_jobs.tracks_json`, wired in `index.ts`'s `HostContextDeps.emitTrack` closure. `mapRow` exposes the column as `AcquireJob.tracks`.

Each backend populates it differently:

- **archive.org** — knows its full file list *and* title upfront from the `/metadata/<id>` API response (no stdout to parse), so `emitLabel` fires once title is known, and each file is emitted `'downloading'` then `'done'` in turn as the sequential download loop processes it (`services/plugins/archive/index.ts`). The emitted title strips the file extension (`trackTitleFor`, extension stripped via `node:path`'s `basename`/`extname` before `safeSegment`) so the card reads "Now: track01", not "Now: track01.mp3".
- **yt-dlp** — needed new instrumentation: two `--print` flags (`before_dl:TRACK_START::%(artist)s - %(title)s` / `after_move:TRACK_DONE::%(artist)s - %(title)s`) emit lifecycle markers on stdout, parsed by `parseYtdlpTrackEvent` (`plugins/acquire/process.ts`) into `'downloading'`/`'done'` events.
- **spotdl** — needed only output parsing, no new flags: `parseSpotdlTrackEvent` matches its existing plain-log lines (`Downloaded "Title"` → `'done'`, `Skipping "Title"` → `'skipped'`); `parseSpotdlPlaylistTitle` similarly lifts the playlist name off `Found N songs in playlist: <name>` into the job's `label`. **Known limitation:** spotdl's plain-log output has no "track starting" line, so `parseSpotdlTrackEvent` never produces a `'downloading'` event for it — a spotdl job's `tracks` array only ever contains `'done'`/`'skipped'` entries, so the live "Now:" line (which needs a `'downloading'` entry) never fires for spotdl in practice, unlike yt-dlp/archive.org. Accepted for this PR; see `docs/spotify-fallback.md`.
- **slskd hunts** expose no `tracks_json` at all — they already track a per-item tracklist in `acquisition_job_items` (populated at enqueue time, see [acquisition-jobs.md](acquisition-jobs.md)); `AcquisitionJobView.items` maps each item's `AcquisitionJobItemState` onto the same `TrackStatus` union (`itemStateToTrackStatus`, `acquisition-job-store.ts`) so the frontend renders both sources through one code path — but the UI still doesn't show a "Now:" line for slskd (see below).

The frontend unifies both onto `DownloadItem.tracks` (`lib/download-groups.ts`). The pure `currentAndNextTracks()` (`lib/track-status.ts`) takes the **last** `'downloading'` entry as "Now" (deliberately no fallback to another status, so a stale/finished title never shows) and scans forward for up to two `'pending'` entries as "Next". The job card (`download-item.component.ts`) only renders the block when `canShowNowNext(item)` — gated on `item.kind === 'acquire' && item.stage === 'downloading'`, not merely on `tracks` containing a `'downloading'` entry. The `stage` half also mitigates a known archive.org limitation: a download that fails mid-file leaves that track's status stuck at `'downloading'` forever (the loop never emits a terminal status on error), so gating on the job's overall stage hides the block once it moves on regardless of what the stale per-track array still says. The `kind === 'acquire'` half **suppresses the block entirely for slskd hunts**: a hunt downloads multiple tracks in parallel from different peers, so several `acquisition_job_items` rows can be `'downloading'` at once, and "the last one" is an arbitrary, jumpy title rather than a meaningful "current track" — unlike the URL-acquire backends, which download one track at a time. slskd's `tracks` field is still populated (harmless, and kept for potential future per-item UI); it's just not rendered today.

**Current limitation:** no shipped backend or the slskd item store ever actually emits a `'pending'` status today — `acquisition_job_items.state` defaults to `'downloading'` at insert time and no plugin parser produces `'pending'` either — so `currentAndNextTracks`'s `next` array is exercised in unit tests with synthetic data but is effectively always empty against real jobs; only "Now:" renders in practice until a data source starts pre-listing not-yet-started tracks.

#### Quality chip ("· 320 kbps" / "FLAC · 1411 kbps")

Every download card surfaces the dominant bitrate + codec as a small inline chip next to the method badge (`data-testid="download-bitrate"`). Two source paths feed the chip:

- **slskd** — captured at enqueue time from `SlskdFile.bitRate` (already on the search response), threaded through every `createJob({ files: [{ ..., bitRate, audioFormat }] })` call site: `album-acquire.ts` (auto-acquire), `track-hunter` callers, and `album-fallback.service.ts` (the cross-peer fallback's `repointOrAttachItem` updates the row when a track gets repulled from an alternate peer). Stored on `acquisition_job_items.bit_rate_kbps` / `audio_format`. **Upgraded post-scan** by `enrichWithBitrate` (`routes/downloads.ts`) which `LEFT JOIN library_songs ON path = relative_path` — once the scanner ran, the `library_songs.bit_rate` value wins (the authoritative, post-transcode bitrate, e.g. 192 kbps Opus on a downloaded FLAC after lossless→opus).
- **URL-acquire (spotdl / yt-dlp / archive)** — once the incremental scan returns, `AcquireWatcher.ingest` reads `library_songs.bit_rate` / `suffix` for the landed paths (`recordLibraryBitRate`), computes the mode (`dominantProbe`), and writes `acquire_jobs.bit_rate_kbps` / `audio_format`. That is the scanner's music-metadata parse, so it is the post-transcode value (a FLAC that became Opus shows the Opus bitrate) and needs no ffmpeg. It used to be one ffprobe per staged file before organize (#1304). Only a job whose files never reached the library (organize threw, or every file was unfiled or dup-skipped) falls back to `probeAudioFile()` on what is still staged (`probeStagedBitRate`), so those cards keep their chip too. The chip is empty during the organizing/scanning stages. URL-acquire jobs have no `acquisition_job_items`, so the item rollup below does not apply to them.

The pure `formatQuality(bitrateKbps, audioFormat)` helper in `lib/download-status.ts` decides the chip's display: `"FLAC · 1411 kbps"` for lossless codecs (always show the codec since lossless without kbps is ambiguous), `"320 kbps"` for lossy. Missing both → empty string → chip hidden. The dominant rollup logic lives in `acquisition-job-store.ts listJobFeed` (for the unified feed) and `routes/downloads.ts enrichWithBitrate` (for the slskd live feed); `lib/download-groups.ts collapseJobMembers` collapses a job's multi-peer folders to one chip via the unified-job rollup, falling back to mode-across-members when no job-level value is known yet.

---

## A pasted link must appear in Downloads at once (issue #595)

`TransferService`'s adaptive timer is `hasActive ? 3_000 : 30_000`, and at submit
nothing is active yet — so the next feed refresh is up to **30 seconds** away.
`kickPoll()` exists for exactly this ("call after initiating a download") and is
called by `AutoHuntService`, the album-hunt modal and the eight Downloads-page
mutations; the **URL/link lane was the one omission**, so a pasted
Spotify/YouTube/archive link bumped the nav badge — which then read
`acquire.activeJobs()`, refreshed by the submit itself — while the Downloads
card stayed up to half a minute stale. (Since #1938 the badge reads the same
merged feed as the card, so the kick is what moves both.) `submitLinkIntent()` and `retryLinkJob()`
now kick the poll too, and only on success: a rejected submit has no job to show.

Separately, a playlist card that walks `0 of 1 → 2 of 14 → 7 of 32` is the
**addon** half of the same contract, not this one — see "What the addon split
dropped" below and #590, which made core render `queued` placeholders correctly
so an addon that knows its track count up front can announce the whole set on
the first poll.

## The state vocabulary says what is actually happening

Three defects (#667, #711, #714) shared one root: a state that genuinely occurs had no word, so it
collapsed onto a word that meant something else. A vocabulary too small to describe reality does not
produce missing information — it produces **confident wrong information**.

### `resolving` — accepted, contents unknown (#711)

`PipelineStage` had no member between "submitted" and "downloading", so a link whose addon was still
resolving it rendered as `queued`, which elsewhere means "waiting behind other work". Prod measured
a 117-track Spotify artist page sitting at **`Spotify download · Queued · 0 of 0` for 46 seconds** —
honest work, described as either an idle queue or an empty result. `0 of 0` is the same defect shape
as the "Done 1 of 1" class #585 closed: a placeholder presented as a measurement.

`resolving` is now its own stage, set at row creation and cleared by `attachAddonRef` when the addon
answers. The card renders "Resolving link…" and the count is **suppressed** rather than shown as
zero-of-zero (`showProgressCount`) — a denominator we do not have yet is not a denominator of zero.

### `queued` on items — waiting behind a peer's slots (#667)

`AcquisitionJobItemState` had no `queued`, so `mapItemState` flattened the addon's `queued` onto
`downloading` and a file waiting behind **0 free slots** was reported as progress. A stalled queue
looked identical to a live download.

`queued` is now a real item state, threaded through `NON_TERMINAL_STATES` (so the idle valve can
still reap it), `REPOINTABLE_STATES` (a queued file can still be re-sourced to another peer),
`cancelUnownedJob`, `dominantItemState` and `recomputeStage`. In the stage chain it is ranked
**below** `downloading` deliberately: with one file moving and ten waiting, "Downloading" is the more
informative word, so `queued` wins only when nothing is moving at all.

### The row is reserved before the source is called (#714)

`startAddonUrlJob` read the in-flight guard, `await`ed the addon, and only then wrote the row — so
the guard was blind for exactly as long as the addon took to resolve. Prod measured **three jobs
created in the same second** for one Spotify album URL, each downloading it separately, because the
user clicked Retry during that window.

The fix inverts the order: the row is written first in `resolving`, and the addon ref is attached
afterwards. The guard is a DB read, so it can only work if there is something to find — which makes
this the same change as #711's, not a second one.

Two details this forced:

- `findInFlightAddonUrlJob` must match `source_ref IS NULL` as well as `addon:%`. Requiring a ref is
  what made the guard blind during the reservation window.
- A reservation must not outlive the attempt it stood in for. `failReservedJob` closes it with a
  reason when the addon call throws — closing rather than deleting keeps the failure visible *and*
  frees the link immediately, since the guard only matches `state = 'active'`.

The web half was a separate defect with the same effect: the template asked
`retrying().has(item.key)` while the handler registered the bare job id, and a network-lane item's
key is `job:<id>`. The two namespaces never matched, so Retry stayed enabled throughout — which is
what made the server race trivially reachable by an ordinary user.

## An addon's crash is reduced to a readable line (issue #601)

`clampAddonText` only truncates, so whatever an addon puts in `AddonJob.error` is
what the Downloads card shows. Prod showed a user Rich-formatted Python traceback
(`│ /usr/lib/python3.13/json/__init__.py:346 in loads │`) when spotdl's YouTube
Music preflight was rate-limited and died inside `ytmusicapi` — which calls
`json.loads(response.text)` *before* its `status_code >= 400` check, so a
throttled non-JSON body raises a bare `JSONDecodeError` rather than a clean HTTP
error.

`sanitizeAddonError` (pure, exported, unit-tested) strips ANSI escapes and, when
the text looks like a traceback, reduces it to the trailing exception line —
`JSONDecodeError: Expecting value: line 1 column 1 (char 0)`. Text that isn't a
traceback passes through untouched, so the addon's own summaries ("Downloaded 7
of 32 tracks — the rest failed or were skipped", plus the per-track reasons) keep
their full detail. It narrows **formatting**, never *which* error is reported, so
`applyAddonOutcome`'s mirror-the-addon's-current-error rule still holds. Applied
at the three `job.error` sites only; the `job.title` sites keep plain clamping.

The **cause** of that crash is not core's: the addon runs several `spotdl`
processes concurrently against one IP, which YouTube rate-limits — measured 9.5 %
success (134 downloads vs 793 search misses + 485 yt-dlp errors) over 12 h of
prod logs, with `yt-dlp` current and a direct fetch of a "failed" URL succeeding.
Tracked in #601 against `nicotind-spotdl-addon`.

## Re-sourcing from another peer (#1065)

A hunt commits to one peer's folder. When that peer never uploads, the card sits at
`0 of 14 · PENDING` — prod carried exactly that for ten hours (*Romances* / Luis Miguel) —
and the only verbs were cancel, discard-partial and delete. The fix was to throw the job
away and re-download the tracks that had already landed.

Re-sourcing hands **only the still-pending titles** to a different peer, on the **same
card**.

### Why it needs a fresh hunt

Core retains no candidates after a job starts: `candidateRef` is opaque, addon-side and
short-lived, and `album_jobs.alternates_json` has had no writer since the addon cutover. So
`POST /jobs/:id/resource/search` re-runs `AddonClient.albumsSearch`, which costs tens of
seconds (#1049: two search lanes at ~28 s). That cost is why the action says what it is doing
while it searches and names the peer before it switches. An action that spins for a minute and
then reports a choice the user never saw is not an improvement on being stuck.

### Automatic by default, a picker on request

The first UI was a **search then a modal picker**, with the best row preselected. Almost every
use confirmed that row, so the dialog was a step with no decision in it. It also had a deadline
nobody could see: the list's `candidateRef`s expire addon-side, and a dialog left open past
that answered Confirm with "run the search again", after the stuck job had already been
released.

Now `ResourceService` (`packages/web/src/app/services/resource.service.ts`) runs it without
asking first:

- The card's button reads "Finding another peer…" while the search runs. No dialog opens.
- The result is a **5 s countdown toast** naming the pick (peer, coverage, format), with
  **Switch now**, **Cancel** and **Choose peer**. Left alone, it switches.
- The pick is `autoResourcePick` (`lib/resource-auto-pick.ts`): the first row of
  `rankAlternates`, whatever it covers. Returning `null` there sends a result to the picker
  instead, which is the one place to change when automatic should stop being automatic.
- **Choose peer** opens `ResourcePickerComponent` on the search already run (`seed`), so
  choosing costs no second hunt.
- An empty search is a toast saying so (offline and "nobody has it" stay separate, #1040). A
  countdown dropped at the toast cap opens the picker, so the choice is never nobody's.

The picker no longer dead-ends on an old list. A refused pick that is not a 409 makes it search
again by itself and keep the chosen peer, matched by username and folder because tokens are
re-minted per search. Confirming then sends a selection the source will honour. A 409 still
reports the conflict and searches nothing (#1069).

A re-source keeps a countdown where a Get has none (docs/album-hunt.md "A Get is a server job"):
switching releases the peer the download was waiting on, which cannot be undone.

The search subtracts the peers already on the card (`activePeers`): an alternate that is the
peer we are already waiting on is the same dead end. Candidates are ranked by coverage of
the wanted titles first, then by peer availability (`freeUploadSlots`, `queueLength`,
`uploadSpeed`) — availability second because it is what was actually wrong. Format is
carried on every row but **not ranked on**: which encode you want is a taste call, so the
countdown names it and the picker is one tap away.

### No protocol change

`AddonJobRequest.wantedTracks` already means "the subset that actually gets acquired", so
`intent: 'album'` + `candidateRef` + `wantedTracks` says "give me these four titles from
that peer's folder" in protocol v1 as it stands. `POST jobs/:id/retry` appears in the
addon-protocol endpoint table but has no client method and no implementation — do not build
on it.

### One card, two addon jobs

`AddonJobPoller.ensureCoreJob` resolves `jobmap:<addonJobId> → coreJobId` from `plugin_kv`
before creating anything, so `mapAddonJob` pointing a *second* addon job at an *existing*
core job makes its items mirror into the same card.

That breaks an invariant nothing wrote down. Every job-terminal sweep said `WHERE job_id = ?`
because one card meant one addon job; with two, the abandoned peer's job going terminal would
mark the replacement's live downloads `unavailable` and close the card as a partial while the
new peer was still uploading. `acquisition_job_items.addon_job_id` records provenance and
`OWNED_BY_ADDON_JOB` scopes `applyAddonOutcome` and `failOrphanedJob` to the job reporting.
NULL reads as "mine" — correct for rows written before the column existed, since that card
had one addon job — and `claimUnattributedItems` stamps a card's stragglers at the one moment
a second job is about to join it.

### Superseded, not repointed

`repointItem` looks like the hook and is deliberately **not** used. Rewriting a row's peer in
place needs a fuzzy title match to choose the row, loses the abandoned attempt, and — because
the old addon job keeps reporting on an item id whose row now describes someone else — lets a
late delivery from the dead peer overwrite the new one's progress.

Instead the old rows are kept and marked `superseded`. They are excluded from
`progress.expected`, `recomputeStage`, `byteProgress`, the quality rollup, the sources
breakdown and the feed's `items`; `mirrorItems` refuses to write to one, so the abandoned
peer cannot resurrect it; and because a superseded row can never be `completed`,
`ingestReadyItems` will never fetch its file — which is what stops a slow old peer's late
delivery becoming a duplicate file (the #951 class).

`recomputeStage` skips superseded rows when counting, so the window between superseding and
the replacement job's first poll leaves the card on the stage it had rather than ruling
"nothing landed" and flashing Error.

### Release the stuck job first (#1069)

The stuck addon job is cancelled **before** the replacement is created, and this ordering is not
a preference. slskd allows one active job per `(artist, album)` and answers a second with **409**
(`JobConflictError`); since the job being re-sourced is by definition still active for that
release, creating first made every re-source fail — with "Selection expired", which names the
wrong cause and sends the user back through a 45 s hunt.

Cancelling clears the guard (it counts only `state = 'active'`) and does **not** delete what
already landed — only `deleteJob` does that. What it does end are the transfers that were not
moving, which is the situation being fixed.

This ordering is also why **the new peer takes everything still pending** rather than a ticked
subset. Once the stuck job is released there is no second source left to split the remainder
with, so a split would only be a slower way to lose tracks. Ticking tracks is therefore a
*requirement* on which peers are offered — "only show me ones that have these" — not a narrowing
of the request. Titles the chosen peer does not have stay on the released job and settle as
`unavailable`: visible on the card, and re-sourceable again.

**"The stuck job" is whichever addon job holds the pending rows now, not `source_ref`** (#1878).
`source_ref` names the card's *first* addon job and never moves, so after one re-source it points
at a job already released. Re-source, Cancel and Remove all resolve their targets through
`addonJobIdsOf`, from the items' `addon_job_id`. Re-source and Cancel take the jobs still owning a
`queued`/`downloading` row. Remove takes every job the card ever had, because releasing them is
what frees their files. Before this, a second re-source cancelled the dead first job, collided with
the live replacement and answered 409 on every click. #1069's spec had never re-sourced one card
twice.

A 409 and an expired `candidateRef` are reported separately (`resource_conflict` /
`resource_expired`). Only one of them is fixed by searching again.

**This shipped broken in v0.6.30 and the e2e passed**, because `fixture-addon.ts` accepted any
job creation. A test double more permissive than the real addon cannot fail the way production
does; the fixture now models the guard behind `conflictOnActiveAlbum`, and any spec putting a
second job on one album must enable it.

### Reaching the not-offered titles (#1146)

`· K not offered` counts canonical titles the addon never itemised — they have no item row at
all, so handing existing rows to another peer could never reach them. `notOfferedTitles` names
them: the canonical tracklist minus every live (non-superseded) item title, matched with the
shared `normalizeTitle`/`titlesOverlap`. It answers only when the card itself prints a shortfall
(canonical > live items) and the source has itemised at least one track — a job not yet itemised
has not *declined* anything. `resourceableTitles` appends them after the pending rows, so the
search measures coverage over both and the picker's chosen peer is asked for both, through the
same `wantedTracks` route. A peer offering the full 14 when the first offered 12 is the common case.

Once the addon accepts the replacement job, `reserveResourcedItems` inserts a **placeholder row**
for every title handed over — not-offered and superseded alike — owned by the new addon job
(`addon_job_id`) with no peer, file or transfer key. Without it the card would keep reading
"not offered" (and keep offering the action) for tracks already requested, until the addon's first
report. `mirrorItems` adopts a placeholder by (addon job, exact title) rather than inserting a
second row; exact is safe because the addon reports the wanted title verbatim. A placeholder the
new peer never itemises is swept to `unavailable` when that addon job goes terminal — honest, and
re-sourceable again.

The denominator does not move: `expected` climbs 12 → 14, `jobDenominator` was already 14, and
`notOffered` decays to 0 (#1067 above). A card that had closed as a `done` partial reopens as
`queued` — `recomputeStage` never treats `done` as terminal — and settles again when the new peer
does. Cancelling the first addon job first still applies: when it is already terminal or released
the cancel is a harmless no-op / 404.

No e2e covers this path: a canonical tracklist is only recorded by `hunt-download` and the
auto-acquire lane, both of which read it from Lidarr, and the e2e environment has no Lidarr. The
route, the placeholder adoption and the terminal sweep are covered by `bun:test`
(`routes/downloads.test.ts`, `acquisition-job-store.test.ts`, `job-poller.test.ts`); the existing
re-source e2e (`download-resource.spec.ts`) asserts the reserved row is adopted by the replacement's
report rather than joined by a second one.

### Where the rules live

`canResourceJob` (`acquisition-job-store.ts`) is the single verdict, published on the feed as
`AcquisitionJobView.canResource` so the web never re-derives it. It requires an
`album-hunt`/`auto-acquire` job with an artist, album and canonical tracklist — a `direct`
folder grab has none of them to hunt with, and a `url` acquire has no peers — plus no cancel
intent and at least one item still `queued`/`downloading`/`failed`/`unavailable` **or** at least
one not-offered title (`notOfferedTitles`, #1146).
`coveredTitles` and `rankAlternates` (`download-resource.ts`) are pure and match filenames
with the shared `normalizeTitle`/`titlesOverlap`, so a peer judged to have a track here is
judged to have it everywhere else too.

### A partial completes itself (#1879)

**What prompted it.** On prod, 2026-11-13, *The Final Countdown* (Europe) closed as
**Done · 8 of 16 · 8 unavailable**. Clicking the button then found **Kwekerij · 8 of 8 · FLAC**
at once: the rest of the album was one search away, and only a click asked for it.

**Why nothing else asked.**
1. The slskd addon's fallback ran out of attempts, and `jobClosed` marked every incomplete item
   `unavailable`.
2. `recomputeStage` calls a card `done` once one item is scanned and nothing is in flight.
3. `maybeReleaseAddonJob` then deletes the addon job, so the addon's own `reviveExhausted` finds no
   owner.
4. `/jobs/:id/retry` takes only `failed` cards.

So a `done` partial was a dead end without a person.

**What happens now.** `AutoCompleteService` (`auto-complete.service.ts`) does what the button does,
with no click. Both share `job-resource.ts`: `resolveResourceTarget`, `searchAlternates` and
`switchToPeer`, so the pick and the hand-over have one home.

- **Trigger.** `AddonJobPoller` calls `onJobClosed` from `maybeReleaseAddonJob`, once a closed job
  has nothing left to ingest and **after** its release, because the addon allows one *active* job
  per album.
- **Eligibility.** `autoCompleteCandidates` requires:
  - the card is `done` and its kind is `album-hunt`/`auto-acquire`;
  - no cancel was requested;
  - `resourceableTitles` is non-empty;
  - it is under `AUTO_RESOURCE_MAX_ATTEMPTS` (2);
  - it is not `auto_resource_exhausted_at`.

  A card that landed nothing closes `failed`, which is Retry's job, not this one.
- **Run.** One search at a time, in the service's own `HuntQueue`, lane `resource-auto`, with the
  unattended 120 s budget. It takes `alternates[0]`, the same rule as the button's `autoResourcePick`.
  Eligibility is re-checked after the search, because someone may have cancelled, removed or
  re-sourced the card meanwhile. The card reopens as **Queued** on the new peer, as a manual switch
  does.
- **Stops.**
  - No alternate covers anything: the service stamps `auto_resource_exhausted_at`, and the card says
    "No other peer had the rest when we looked" (`autoResourceExhausted`) beside the button. The
    button stays, since a peer may come online later.
  - Offline or throttled: the search is retried on `albumGetRetryDelayMs`, without being called
    exhausted.
  - A search that throws, or a refused hand-over: one attempt spent, so a broken source cannot loop.
- **Restart.** `resumePending` queues the eligible partials updated in the last 24 h.
- **Toggle.** `downloads.autoCompletePartial` / `NICOTIND_AUTO_COMPLETE_PARTIAL`, on by default.

### A stalled download asks another peer too (#2048)

**What prompted it.** On 2026-11-18 several cards sat at *Descargando · 7 of 8 · 3h ago* with no
byte progress, and the manual button usually finished them straight away. The trigger above fires
only when a card **closes**, and a hung card does not close until the 24 h idle valve
(`ITEM_IDLE_VALVE_MS`) writes it off. The slskd addon's fallback also blocked every
alternate while the first peer held any file in an active state, moving or not. Since addon #38
a recorded alternate overtakes a primary still for 5 minutes
([album-hunt.md](album-hunt.md#album-hunt--cross-peer-fallback-duplication-fix)), and this
trigger is the second line behind it, with a fresh search.

**What happens now.** `AutoCompleteService.sweepStalled` runs every minute. A running album card
that `stalledResourceCandidates` returns goes through the same queue, search and `switchToPeer`
as a closed partial. Only the missing titles move; landed tracks stay.

- **The clock.** `acquisition_job_items.progress_at` moves only when `mirrorItems` sees more bytes
  or a new state. `updated_at` cannot answer this question, because the mirror rewrites it on
  every report. A row with no clock yet falls back to `updated_at`: the addon reports a job only
  when it moves (a state flip or a ≥1 % file advance), so that write is when the row last moved.
  `reserveResourcedItems` starts a fresh hand-over's placeholders at *now*, so a new peer gets a
  full window.
- **The rule.** `isCardStalled` decides from the card's age and each live item's `progressAt`,
  leaving superseded rows out. Its tests in `acquisition-job-store.stall.test.ts` pin the cases:
  - one item still moving keeps the card;
  - a peer that never started counts as stalled;
  - organizing keeps the card;
  - a card younger than the window is never stalled.
- **Budget.** The same 2 attempts per card, in the same lowest `resource-auto` lane. A search that
  finds no peer spends an attempt but marks the card exhausted only once the budget is gone,
  because the first peer may still deliver. A card is asked at most once per stall window
  (in-memory `stallAskedAt`), so an empty search does not spend the second attempt a minute later.
- **Setting.** `downloads.autoCompleteStallMinutes` / `NICOTIND_AUTO_COMPLETE_STALL_MINUTES`,
  default 10, `0` off. `downloads.autoCompletePartial` still switches both triggers.

## A partial download says why, and can be retried

The reporting fixes above made a partial playlist *honest* (`5 of 89 · 84 unavailable`)
without making it *actionable*. Prod on 2026-08-23 showed the gap: the card stated 84
failures, offered no Retry, and rendered one arbitrary truncated reason standing in for all
of them.

### A partial reads Partial, not Done (#1939)

A card that closed `done` with tracks missing wore the same green **Done** as a complete one.
On prod on 2026-11-15, Divididos *Canciones de cuna al palo* read `Done · 1 of 14 · 13 not
offered` beside "No other peer had the rest when we looked". `isPartialDone`
(`lib/pipeline-stage.ts`) marks a done card whose committed total is larger than what landed, and
its badge reads **Partial** in the warning tone (`partialBadge`, `.status-warn`). This needed #1936
first: the total is the edition the job is for, so a standard edition that landed whole stays
Done. A total the source never committed (`10 so far`) cannot be judged, so that card stays Done.

### Retry reaches the jobs that actually partial

`canRetry` is derived twice — once per lane. The acquire lane
(`acquireJobToDownloadItem`) had the right rule, `state === 'failed' || (state === 'done' &&
!!error)`, with a comment describing the partial-playlist case exactly. But an addon-run URL
job renders through `mergeAcquisitionJobs`, whose rule was `stage === 'error'` — so the rule
written for partials never reached the jobs that partial. Retry is worth offering there
because the downloader addons resume rather than restart (spotDL is spawned
`--overwrite skip`).

The unified lane now matches: `kind === 'url' && (stage === 'error' || (stage === 'done' &&
!!error))`. The `stage === 'done'` half is load-bearing — the addon error mirror is
**two-way**, so an *active* job carries the addon's current error (a transient
"retrying: 429"). Gating on `!!error` alone would offer Retry mid-download.

### Failure breakdown (`download-failure.ts`)

`@nicotind/addon-sdk`'s `download-failure.ts` is the pure chain (moved from core in issue
#651 item B, re-exported from `@nicotind/core` unchanged — see the compatibility-shim
pattern `title-match.ts`/`hunt-queries.ts` already use — because a spotdl-addon retry
controller needs the identical verdict the Downloads card uses, and a second copy would
drift): `parseJobFailureSummary` pulls
the `<url> - <Error>: <detail>` lines out of the addon's closing summary (anchored on a real
URL, so the header sentence and any free prose can never parse as a track; `[]` for a
whole-job crash, which keeps the card on its single-line rendering), `classifyTrackFailure`
buckets each reason, and `summarizeFailures` groups them commonest-first with a
representative example. The web derives this from the `error` string it already receives —
no API or DTO change — and renders `61 may work on retry · 23 reason unclear`, keeping the
verbatim reasons on the hover title.

**There is deliberately no `permanent` class.** Only two reasons measured on prod are
recognized as `transient`: `JSONDecodeError` (ytmusicapi parses the body before checking
the status, so a throttle surfaces as a decode error) and `AudioProviderError` (yt-dlp's
media fetch refused). Everything else is `unknown` — including the largest bucket, `no
results`, which is ambiguous *by construction*: under throttling YouTube Music search
returns nothing, so the line a genuinely-absent track produces is the line a rate-limited
one produces, and #601 confirmed tracks failing that way (Katy Perry, Lizzo) do exist there.
A `permanent` tier nothing could return would be a declared-but-never-written value, the
defect shape `MbidSource`'s `'user'` tier already cost us once. Widen the union when a
reason is *measured* that warrants it.

This also constrains #651: because the classifier declines to disambiguate the biggest
bucket, it can never be the adaptive rate-limiter's feedback signal — that controller has to
read the overall success rate, or it would be tuning against a signal the throttling itself
distorts.

> **Adding a core export the web uses**: `packages/web` aliases `@nicotind/core` to the
> curated `src/types/core.ts` shim (both `vitest.config.ts` and `tsconfig.json`), because the
> real barrel exports Bun-specific utils Angular cannot compile. A new core module is
> invisible to web until it is re-exported there, and the failure signature is a runtime
> `TypeError: X is not a function` across every test that renders the component, not a type
> error.

### An "Error" card always states a reason

`recomputeStage` derives `error`/`failed` when no item scanned, and `applyAddonOutcome` wrote
`null` when the addon reported no error — so prod showed two `Error · 0 of 12` cards that
declined to say why. `applyAddonOutcome`'s terminal-with-items branch falls back to
`allItemsFailedMessage` (mirroring `emptyOutcomeMessage`'s voice for the item-less case)
whenever the recomputed stage is `error` and the addon gave no reason.

**The invariant is enforced in `recomputeStage`, not at each call site (#749).** Patching the
components that close a job left the guarantee only as strong as the list of components someone
remembered: prod job `b573cff5` reached `state='failed' / stage='error'` with `error IS NULL`
because the 24 h idle valve closed it, and the valve is not `applyAddonOutcome`. It *does* call
`recomputeStage` — and so do `cancelUnownedJob` and the poller. That single funnel is where the
fallback belongs, so a future closer inherits the guarantee instead of having to re-earn it.

`allItemsFailedReason` supplies the text, classified from item counts (all-`unavailable` reads
"No source had these tracks", all-`failed` reads "No file from this source could be downloaded").
It is distinct from the poller's `allItemsFailedMessage`, which keys on the *addon's* job state
and can therefore say "cancelled" — by the time the store is asked, the addon is out of the
picture and counts are the only evidence left.

**Ordering rule that falls out of this:** a component that knows *why* must write `error` **before**
calling `recomputeStage`, never after. Both writes are `COALESCE`-guarded, so writing second means
the generic fallback wins and the specific reason is discarded. `cancelUnownedJob` records
"Cancelled by user" first for exactly this reason.

### A single stalled item cannot pin a job to "Organizing" forever (#710)

The stage precedence chain was a pure "any of these exists" walk with no time component, so **one**
item stuck at `completed` outranked a `scanned` majority indefinitely. Prod's `Old-School Reggaeton`
read "Organizing…" with all 73 of its songs landed, `landed_at` set and the playlist already
generated, because a 74th item never advanced.

`stalledItemStillRules` adds the missing time component. A mid-pipeline state stops speaking for the
whole job only when **both** conditions hold: nothing in it has moved for `ITEM_STALL_MS` (30 min),
**and** the `scanned` items outnumber it. Both are required deliberately — age alone would abandon a
job that is slow rather than stuck (a large FLAC set organizing on a busy HDD), and a majority alone
would close a card seconds after the first tracks scanned while the rest are legitimately moving.

The 24 h valve remains the backstop that *writes the item off*; this only stops it dictating the word
the user is shown. Note `ITEM_STALL_MS` and `ITEM_IDLE_VALVE_MS` are deliberately different
constants answering different questions: "may this item still speak?" versus "is this item dead?".

### The idle valve runs on the tick, not only at boot (#710)

#710 was diagnosed as the valve sampling staleness **once per process lifetime**, because
`reconcileOnBoot` is only called from `packages/api/src/index.ts` (see the correction below: that
file also runs it on a 60 s timer). On that reading a *stable* host was the worst case: the two
prod jobs that prompted the issue were 12.3 h old at the only boot (correctly under the threshold),
crossed 24 h with the server up, and would have stayed stranded until the next restart.

`reapIdleItems` is the valve split out of `reconcileOnBoot`, called from the 60 s processor tick
alongside the daily backup/prune hooks — and deliberately **not** marker-guarded like those, since
frequent sampling is the entire point. It sits before the `enabled` check for the same reason they
do: a stranded download must not depend on background enrichment being switched on. `reconcileOnBoot`
keeps the item-less ghost sweep and the TTL prune, and calls `reapIdleItems` for the valve half.

Despite its name, `reconcileOnBoot` is **not** boot-only: since #496 the 60 s `jobHygieneTimer` in
`packages/api/src/index.ts` calls it every minute, as well as once at startup. So the item-less sweep
(an `active` job with no items and no `updated_at` movement for 24 h is failed "never started")
fires within a minute of crossing the threshold on a long-running host, not at the next restart.
The one item-less job it deliberately never reaches is one the addon still reports as `active`:
`applyAddonOutcome` refreshes the row's `updated_at` on every poll, because while the addon is
working its word outranks core's guess. An addon that has forgotten the job (404) is failed by
`reconcileOrphanedJobs` instead; one stuck at `active` forever is the addon's bug, and its card
stays cancellable and removable on the Downloads page.

The 404 is the only signal, so a bundled addon must speak it too. The archive.org addon keeps its
jobs in memory, and a deploy empties that store mid-download — but its `getJob` threw a plain
`Error`, which the reconcile treats as a network blip and retries forever, so every archive job
caught by a restart sat at "Queued · 0 so far" until the 24h valve (measured on prod 2026-11-13:
2 of 3 archive cards, created 20 s before a deploy). A bundled addon now throws
`BundledJobNotFoundError`, and `LocalAddonTransport.getJob` reports it as `AddonRequestError` 404,
the same shape an HTTP addon's missing job takes.

### A released job is not an orphaned one (#744)

`maybeReleaseAddonJob` deletes the addon-side job once every file is fetched and stamps
`released:<jobId>` in `plugin_kv`. Releasing is precisely what makes `getJob` 404 — so
`reconcileOrphanedJobs` was reading **its own cleanup** as evidence the addon had lost the job, and
failing a healthy row. The marker existed from the start and was written-but-never-read;
`wasReleasedByUs` is the read, and a released job is skipped so `recomputeStage` keeps ownership
(the 24h idle valve remains the backstop for one that genuinely stalls).

The core row is still `active` at release time more often than it looks: items are `organized` but
not yet `scanned`. Measured on prod 2026-08-26: a 5-CD, 103-track
album whose 98 files had all landed *and scanned* was shown as `Error · 98 of 100 · 2 unavailable`,
blaming a restart of an addon that had `RestartCount=0` and seven days of uptime.

Two supporting rules came out of the same incident:

- **`failOrphanedJob` states what it observed, not why.** The poller cannot tell a restart from a
  crash, a janitor sweep, or an addon that never stored the job, so it no longer names a cause it did
  not witness.
- **Its item sweep is an allowlist (`state = 'downloading'`), not `NOT IN ('scanned','organized')`.**
  `completed` and `organized` mean the file is on disk; relabelling those `unavailable` reported
  missing tracks we were in fact holding — the phantom "2 unavailable" above. An allowlist also forces
  a new item state to be considered deliberately rather than swept by default.

### A removed card is not a poll failure, and one job is not the poll (#1081)

`ensureCoreJob` trusted the `jobmap:` entry. Remove deletes the card's rows and leaves the map
(deliberately — it is what stops the poller minting a twin), and its addon-side delete is
best-effort. When that delete does not land the addon keeps listing the job, and mirroring its
items into a row that no longer exists is a throw: the DB runs `PRAGMA foreign_keys=ON`. One
`catch` wrapped the whole poll and logged at `debug`, so the throw aborted every job after it,
the cursor never moved, and 11 finished albums sat at "Downloading 0 of N" for 16 h on kpc with
their files already waiting in the addon's `.downloads/`.

Three rules came out of it:

- **A mapped id whose row is gone means the person removed the card.** The poller neither re-mints
  it nor inserts into it — it releases the addon job (`releaseRemovedJob`: cancel if still active,
  delete, stamp `released:`) and skips it. The map stays, so a release that fails cannot mint a
  twin next tick.
- **Each job is mirrored in its own `try`** (`mirrorAddonJob`), logged at `warn` with the addon
  job id when it fails. The cursor still advances past a failed job: re-running it every 5 s is the
  same wedge in another form, and the addon's next update brings it back anyway.
- **The test DB enforces foreign keys** the way prod does. A test DB that does not never sees this
  throw, which is how the class stayed invisible to 54 passing poller tests.

### A mapped id names a JOB, not a slot — reissued ids need a tiebreaker (#1018)

The first rule above has a qualifier the original wording didn't state: **a mapped id whose row is
gone means the person removed the card, *provided the addon is still talking about the same job*.**
`jobmap:<addonJobId>` is keyed on the addon's own id string, and nothing guaranteed that string is
unique across the addon's whole lifetime — an in-memory job store (the yt-dlp/spotdl addons are;
`reconcileOrphanedJobs`'s own comment already notes a restart drops the job) with a counter that
resets on restart reissues `job-1` for a completely different job. `ensureCoreJob` then read
"mapped id, row gone" and concluded "removed card" for a job nobody had touched — silently
released and skipped, forever, with no card and no error.

The fix is `mapAddonJob`'s optional `addonCreatedAt`, stored alongside the core id
(`JobMapValue`). `ensureCoreJob` now applies the first rule **only when the timestamp still
matches** (or is unknown — a pre-fix row, or a caller that never had it, which is the existing
behaviour and stays the safe default). A different `createdAt` means the id survived a restart
naming a new job: the removed card really was removed, but the id is not the same slot, so the
job falls through and mirrors into a fresh row instead. `releaseRemovedJob`'s `released:<id>`
tombstone is cleared on that fall-through too — it was stamped for the *old* job under this id
and must not silently swallow the new one.

`album-acquire.ts`'s pre-mapping call site (`auto-acquire`, before the poller ever sees the job)
passes `addonJob.createdAt` the same way the poller's own auto-mint path does, so a Lidarr-driven
acquire gets the same protection as one discovered by polling.

### The replacement peer lands on its own row (#1084)

A re-source maps a second addon job onto the **same** card and supersedes the titles it takes
over (#1065). Item ids are title-derived, so the replacement's transfer keys collide with the
superseded rows, and a lookup by `(job_id, transfer_key)` alone found the abandoned peer's row for
the replacement's report too. The `superseded` guard then swallowed it, no row was ever written for
the new peer, `maybeReleaseAddonJob` read "nothing pending" and released the job — and the addon,
honouring the release (#1052), deleted the files before core had fetched one. Measured on kpc the
first time a re-source was polled after #1081: 23 files gone.

Every key lookup in the poller is now scoped by `OWNED_BY_ADDON_JOB` with the reporting job's id:
the abandoned peer's stale report still lands on its own superseded row and is skipped; the
replacement's report inserts a fresh row stamped with its `addon_job_id`, and the release waits for
ingest as designed. The `addon_job_id` column existed for exactly this; the mirror was the one
query not using it.

### A promoted job drops a stale reason

`failOrphanedJob` writes `failed/error` plus its generic reason, then a later
scan promotes the row back to `done` — leaving a success card carrying a failure message.
`recomputeStage` now clears `error` when a job closes `done` with **no** failed or
unavailable items. The rule is stated as "fully delivered", not "is the orphan message", so
it needs no knowledge of addon copy; a partial keeps its reason, because there it is what
explains the missing tracks.

## Download list metadata (`AlbumJobMeta`)

`GET /api/downloads` annotates each in-flight folder whose `(username, peer directory)` matches an **active `album_jobs`** row with `albumJob: { artistName, albumTitle, canonicalTrackCount, albumId, jobId }` (`enrichWithAlbumJobs` in `routes/downloads.ts`; type in `@nicotind/core`). This lets the Downloads UI show "Artist — Album · N of M tracks" instead of the noisy peer folder name (e.g. "(1995) Toque"). `albumId` is the deterministic `albumIdFor(artistName, albumTitle)` for the destination library album, so a completed download can **deep-link straight to its album page**. The URL-acquire side mirrors this: `AcquireJob` carries `albumId`/`albumArtist`/`albumTitle` derived from the organized `storage_path`'s last two `<Artist>/<Album>` segments via the pure `deriveAcquireAlbum` (`services/acquire-album.ts`; null for loose singles with no album wrapper) — but only when the job's files landed in exactly one album; a job spanning several albums instead carries the full `destinationAlbums` array and surfaces a "View N albums" menu (see "Multi-album acquire jobs" above).

The web groups transfers via the pure `lib/download-groups.ts` (`groupByAlbum`/`albumGroupTitle`/`albumGroupTotal`), which prefers the hunt metadata and falls back to the peer folder name + file count for **direct (non-hunt)** downloads that have no job.

`jobId` is the card's identity in the feed (issue #261): the server has always known which acquisition job enqueued a folder, but the client used to discard it and re-derive grouping from `albumId`, which is why one hunt kept splitting into several cards. See [docs/acquisition-jobs.md](acquisition-jobs.md) "One job = one card".

**Feed order** (`byFeedOrder`): active stages first (downloading, organizing, scanning, then resolving and queued), with terminal stages last. Inside a stage the newest card comes first, except for waiting rows: `resolving` and `queued` sort **oldest first**, because the hunt queue is FIFO. The next card to start heads its block, and a row only ever moves up. Newest-first used to put it at the bottom, so on a 25-album Get the list reshuffled about every 20 s, each time a hunt finished (#1938). `isUnfinished` is the one predicate behind the header's "N in progress" and every nav badge.

**Method badge mapping covers the slskd addon (issue #532)**: `methodForBackend` (`lib/download-groups.ts`) normalizes addon ids to their base method (`ytdlp-addon`→`ytdlp`, `bundled-archive`→`archive`, and — the cutover regression — `slskd`/`slskd-addon`→`slskd`); anything unmapped renders the `unknown` "?Unknown source" badge, which is exactly how every album-hunt card looked post-cutover while `BADGES.slskd` existed unused. Unmapped no longer means unnamed: `DownloadItem.backend` keeps the raw id, and `methodBadge(method, name)` names a third-party addon by its manifest (docs/source-agnostic-acquisition.md "Sources are named by their manifest").

**Every feed row is removable (issue #533)**: `DELETE /api/downloads/jobs/:id` deletes the core `acquisition_jobs` row unconditionally, proxying cancel/delete to the owning addon **only** when `source_ref` parses as `addon:<id>:<jobId>` and best-effort at that. It used to 400 ("use the transfer routes" — routes that no longer exist since phase 3) for every pre-cutover row (peer-username refs), `kind:'direct'` grab and url mirror row, and the web `.catch(() => {})`-ed the 400 — Remove and "Clear finished" silently no-opped, the user-visible "old downloads I can't remove". The web now surfaces a failed removal as an error toast (one aggregate toast for Clear finished); `POST /jobs/:id/cancel` keeps its 400 for non-addon rows (nothing is in flight to cancel) but logs it. The 7-day `FINISHED_JOB_TTL_MS` boot prune remains the history bound.

**Remove is audited (issue #1086)**: both `DELETE /api/downloads/jobs/:id` and its twin `DELETE /api/acquire/jobs/:id` (addon-run URL jobs) write a `download.remove` audit row (`target_kind: 'acquisition_job'`, the job id), whose `detail` says what happened addon-side: `released addon job <addon>:<job>`, `addon delete of … failed (best-effort): <error>`, the addon being unavailable, or `no addon job` for legacy/url-mirror rows. Before this a deleted card could only be inferred by elimination once container logs rotated (#1081). In-process watcher jobs on the acquire route are not `acquisition_jobs` rows and are not audited.

> **Unified acquisition jobs** ([docs/acquisition-jobs.md](acquisition-jobs.md)): every enqueue path now also records an `acquisition_jobs` + `acquisition_job_items` row pair storing the exact `username::filename` transfer keys and the hunt's Lidarr metadata at enqueue time. This is the stored replacement for the string matching described above; the downloads feed's legacy `enrichWithAlbumJobs` `(username, directory)` match has been **retired** in favor of the stored-key `enrichWithAcquisitionJobs`.

---

## Clearing a download actually removes it (issue #265)

"Clear" / "Cancel" used to only *hide* a transfer: the route called slskd's
`DELETE /transfers/downloads/{user}/{id}`, which **cancels** but leaves the row
in slskd's list forever, then recorded the id in `hidden_transfers` so it fell
off screen. Nothing pruned that table. Prod reached **1,682 transfer
directories in slskd and 19,845 `hidden_transfers` rows to display 11 visible
directories** — every `GET /api/downloads` paid for the full payload and
filtered ~99.3 % of it away in memory.

- **`TransfersApi.cancel(username, id, { remove })`** appends `?remove=true`,
  which is what actually drops the transfer from slskd's list. All three
  clear paths pass it (`DELETE /:username/:id`, `DELETE /finished`, cancel-all
  `DELETE /`). The **retry** path (`downloads.ts`, `download-retry.service.ts`)
  deliberately does *not*: that is the "stop this and re-enqueue" case, where
  the row should stay.
- **`TransfersApi.removeCompleted()`** wraps slskd's bulk
  `DELETE /transfers/downloads/all/completed`, used by `DELETE /finished` — one
  call instead of N round trips, with a per-transfer fallback if the endpoint
  is unavailable.
- **`hidden_transfers` survives as a fallback, not the mechanism.** slskd's
  `Downloads.Remove` filters on `TransferStateCategories.Completed` and
  **silently returns false** otherwise — no error — and `TryCancel` only flips
  an in-flight transfer's state to `Completed|Cancelled` *asynchronously* (it
  calls `cts.Cancel()` and the transition lands on the download task). So a
  removal issued for a still-moving transfer can race and miss. Hiding locally
  is what keeps those off screen until the removal takes.
- **Pruning** (`services/hidden-transfers.ts`) keeps the fallback from becoming
  a permanent ledger. The pure `planHiddenTransferReconciliation(hiddenIds,
  groups)` diffs the ledger against slskd's live list and returns
  `{ prune, remove }`: an id slskd no longer reports is stale (drop the row); an
  id still reported **in a completed state** is a removal slskd can now honour
  (re-ask); an id still in flight is left strictly alone, because removing it
  would be a no-op and the hide is the only thing keeping it hidden.
  `GET /api/downloads` runs the prune half inline (the diff is over data already
  in hand, and it writes only when something is actually stale);
  `reconcileHiddenTransfers` runs both halves at boot, which is what mops up the
  cancellations whose removal raced. Both are best-effort — an unreachable slskd
  never blocks startup or the list.

`download-retry.service.ts` and `enrichWithAcquisitionJobs` / `enrichWithBitrate`
all walk the same payload, so they get cheaper for free once the list is bounded.

---

## Acquisition provenance (`acquisitions` table)

Every acquired file records **how / where-from / when** it arrived, so a library track can answer "where did this come from?" without fragile after-the-fact guessing. The `acquisitions` table (`db.ts`) is keyed on the file's final on-disk `relative_path` — the **same join `library_songs.path` already uses** — with `method` (`AcquisitionMethod`: `slskd`/`ytdlp`/`spotdl`/`archive`/`unknown`), `source_ref` (slskd peer username or the acquire URL), `stage`, `started_at`, `completed_at`. It follows the `library_artwork` / `library_release_meta` side-table pattern (survives full rescans/prunes; not owned by the scanner).

Writes happen **at download time** in the two places that already produce the final path — no fuzzy timing reconstruction:

- **slskd** — `download-watcher.ts` `recordSlskdAcquisition()`, called in the post-organize loop right beside `updateRelativePath` (method `slskd`, `source_ref` = peer username).
- **URL** — `acquire-watcher.ts` `ingest()`, one row per organized file (method = `methodForBackend(pluginId)`, `source_ref` = URL).

Both go through `acquisition-store.ts` (`recordAcquisition` upsert / `recordAcquisitionIfMissing` for backfill / `getAcquisitionByPath` read), which swallows DB errors so provenance is never able to break the pipeline. **Caveat:** a file moved by a later rescan changes its path and orphans its acquisition row — the same fragility `library_songs.id` already carries.

### Pipeline stage on acquire jobs

`acquire_jobs` gains `stage` (`PipelineStage`: `queued → downloading → organizing → scanning → done`, or `error`) and `storage_path` (the canonical album dir the files landed in). `AcquireWatcher` sets `stage` at each transition (`setStage`) and records `storage_path` once organize completes (`setStoragePath`); both surface via `mapRow` on `GET /api/acquire/jobs`. Note `state` (`done`) is set when the *download* succeeds — **before** the organize/scan ingest — so `stage` is the finer-grained signal (it reaches `done` only after the full pipeline finishes). slskd transfers organize/scan as a debounced **batch**, so their live stage is derived job-level at read time rather than stored per file.

### Surfacing provenance on a track + backfill

`GET /api/library/songs/:id/acquisition` (`routes/library.ts`) joins the song's `path` against `acquisitions` and returns `SongAcquisition` (`{ method, sourceRef, acquiredAt, storagePath }`) — `404` for an unknown song, `null` for a song with no recorded provenance (legacy imports). The web surfaces it as an **"Acquisition" section** in the existing `track-info-sheet` bottom drawer (between File and Processing history), with a method badge from the pure `lib/acquisition-method.ts` (`methodBadge`) and `ApiService.getSongAcquisition`; an unrecorded song reads "Source not recorded".

Songs that predate the table are filled in once at boot by `acquisition-backfill.ts` (`backfillAcquisitions`), wired into the post-scan path in `index.ts` and guarded by an `acquisitions_backfilled` `library_sync_state` marker (idempotent; `{ force: true }` for tests). It joins `library_songs.path → completed_downloads.relative_path` and derives the method from the recorded `username` (`acquire:<jobId>` → the job's `backend`, else `slskd`). Songs with no `completed_downloads` link are left unrecorded (shown as "Unknown source") rather than guessed.
