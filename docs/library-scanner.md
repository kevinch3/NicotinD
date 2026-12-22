# Library Scanner, Streaming & Cover Art

## Native library scanner

`LibraryScanner` (`packages/api/src/services/library-scanner.ts`) replaces the old `NavidromeSyncer`. `scanFull()` walks the music dir and reads tags via `music-metadata` (loaded through the optional-dep `music-metadata-loader.ts`, degrading to path inference if absent); `scanPaths()` does an incremental scan of a just-organized batch. It writes `library_albums`/`library_songs`/`library_artists`/`library_genres` directly.

**Incremental tag cache (skip re-parsing unchanged files)**: tag reads are the dominant scan cost, and a naïve `scanFull` re-parses the entire library on every boot. `readTracks` now stats each file, then partitions against the `scan_cache` table (`scan-cache.ts`): a file whose `size` **and** `mtime` match its cached row reuses the stored **raw** `ScannedTrack` (no `parseFile`); the rest are tag-parsed with bounded concurrency (`mapPool`, ~core count) and written back to the cache. Crucially the cache stores the _raw_ IO-derived tags, **not** the resolved `library_songs` values — so `resolveTags`/`buildLibrary` still run identically each scan and metadata overrides (keyed on the raw album id) keep surviving rescans. Any on-disk edit bumps `mtime`, forcing a re-parse. Result: an unchanged restart parses ~zero files.

**Database performance (`db.ts`)**: `applyPerformancePragmas` sets `synchronous=NORMAL` (safe under WAL, much faster for the big scan-write transaction), a ~64 MiB `cache_size`, a 256 MiB `mmap_size`, and `busy_timeout=5000` (wait out the background scan's writer instead of erroring). The default `/albums` grid — `WHERE hidden = 0 AND classification IN (...) ORDER BY created DESC` — is covered by a composite `idx_library_albums_grid (hidden, classification, created DESC)` so the filter + sort come from one index; it also serves every bare `hidden = ?` probe, which is why there is no single-column `idx_library_albums_hidden`. **Redundant indexes are dropped, not kept** (#1306): `applySchema` runs `DROP INDEX IF EXISTS` for `idx_song_artists_song`, `idx_album_artists_album` and `idx_song_genres_song` (each duplicated the leading column of its table's `PRIMARY KEY`, whose autoindex serves the same `song_id = ?`/`album_id = ?` lookups) and for `idx_library_albums_licence`/`idx_library_songs_licence` (the rolled-back licence column, #683, which nothing filters or sorts on). Every full scan deletes and re-inserts the song-artist and song-genre rows, so each redundant index was an extra B-tree write per row. **Download-suppression cache**: `downloadingExclusion` (`routes/library.ts`) only scans `library_albums` when a download is active; that scan is now memoized per-db by `albumIdsByGroupKey` (a short-TTL `WeakMap`, cleared via `__resetDownloadSuppressionCache`), turning a per-request full-table scan + normalization into an O(active-keys) lookup.

**WAL size and planner statistics** (#1307): `applyPerformancePragmas` also sets `journal_size_limit=67108864`, so the WAL a full scan's single large transaction grows is truncated back to 64 MiB after a checkpoint instead of keeping its high-water size forever. `optimizeDatabase` (`PRAGMA optimize`) runs at the end of every `scanFull()` and in `src/main.ts`'s graceful shutdown, so the planner's statistics follow the library's shape; it is best-effort and only logs on failure.

**A full scan builds off the event loop (#1313).** `scanFull` hands `buildLibrary` to a worker (`buildLibraryOffThread`, body in `build-library-worker.ts`). The aggregation is pure but whole-library: on a snapshot of prod (21,693 tracks) it is ~1.2 s of CPU locally and was the largest part of a ~4.9 s event-loop stall at every boot on kpc. On the worker the main thread pays only the structured clone of its inputs (~60 ms measured); wall time grows ~1.2 → ~1.5 s. The DB context (overrides, split authority, genre context, known paths) is still loaded on the main thread before the hand-off, so an edit landing during the build is picked up by the trailing run `coalescedRun` queues for it. A worker that fails falls back to the inline call. `scanPaths` and `reconcileAlbums` build a batch, not the library, and stay inline. `persist` (~0.5 s on the same snapshot) still runs on the main thread.

**The sync cycle yields between steps (#1313).** With the build off-thread, kpc still logged one ~3.9 s stall per boot, ending ~2 s *after* `Full scan complete`. The loop-block monitor only sees gaps between timer ticks, and `runSyncAndCurate` chained `persist` → `reclassifyAll` → `backfillAcquisitions` → the enrichment kick (whose pending counts and first selections are synchronous SQL) through `await`s that never gave a timer a turn: one block. Replayed on the prod snapshot it was a single 817 ms gap (persist 495, reclassify 41, enrichment kick 281). `runLibrarySyncCycle` (`library-sync-cycle.ts`) runs the same steps in the same order with `yieldToEventLoop` between them, and `processOneBatch` yields before each task; the replay's longest gap is then `persist` alone (~510 ms).

**Deterministic IDs**: `songId = sha1(relPath)`, `albumId = sha1(albumGroupKey(artist, album))`, `artistId = sha1(normalizeArtistForGrouping(artist))`. Artist IDs use `normalizeArtistForGrouping` (diacritics + case + whitespace only — punctuation preserved) so "Miranda!" and "Miranda" remain distinct; album IDs use `normalizeForGrouping` on the title (also strips punctuation so `¡Bang!…` variants collapse to one card). Edition and punctuation-variant folders collapse to one album at scan time — the duplicate-card merge is inherent to grouping, not a post-hoc reconciliation.

**`landed_at` = first seen**: `library_songs.landed_at` (epoch ms) records when a song was first scanned. The scanner stamps it in `persist()`'s **INSERT column list only** — do not add it to the `ON CONFLICT … DO UPDATE SET`, so a rescan preserves the first-seen value. Landing is instant (no listing filters on the column); it is the `fillNewAlbumMetadata` watermark and the recent-songs ordering key. A marker-gated backfill in `applySchema` (`library_sync_state` key `landing_backfill_v2`) stamps rows a pre-instant-landing build left NULL. Full mechanics: [library-processing.md](library-processing.md) "Landing is instant".

Curation columns (`hidden`/`classification`/`manual_override`/`starred`) are keyed on the stable id and preserved across rescans; a full scan prunes rows whose paths no longer exist on disk. The whole flow is synchronous from the caller's view, so the former async-scan races are gone. The full sync + curate cycle (`runSyncAndCurate` in `index.ts`, reached from `POST /api/library/sync`, the maintenance `library-sync` task and boot — curation fixes re-bucket instead, see **Scoped re-bucket** below) is wrapped in `coalescedRun`: one run in flight, at most one trailing run queued behind it, so a burst of N triggers costs two full scans instead of N overlapping ones (#1303). **A full scan writes only what changed (#1309).** `persist` used to upsert every song (maintaining every `library_songs` index) and delete + re-insert every song's `library_song_artists`/`library_song_genres` rows, even when nothing on disk had changed. It now reads the stored rows once (`loadStoredSongs`, whole-table on a full scan) and skips any song `songUnchanged` says the upsert would leave as-is — mirroring its COALESCE columns, so a tag-less rescan that would have kept an enriched genre counts as unchanged. Credit and genre sets are compared per song (`loadLinkKeys` vs `linkKeysOf`, with the table's primary key deduping repeats the way the upsert does) and only a differing set is rewritten; they are compared directly rather than inferred from the song row, because an alias or split decision can move credits while the file stays put. The prune and its repoint helpers still tell survivors from vanished rows by `synced_at`, so a full scan stamps every found row in one statement (`… WHERE id NOT IN (json_each(vanished))`); an incremental scan stamps nothing it did not rewrite. Measured on a synthetic 20k-song library, a no-change full rescan's `persist`: WAL bytes 22.3 → 7.9 MiB, wall time ~540 → ~380 ms. `ScanResult.unchangedSongs` reports the skip count. **An album reconcile loads only its own batch (#1309).** `reconcileAlbums` (the download seam) and `scanPaths` pass `readTracks(…, 'paths')`, which loads just the batch's `scan_cache` rows (`loadScanCache(db, paths)`), and `knownRelPaths(tracks)` asks only about the batch's paths — `buildLibrary` never consults any other. Before, every download batch parsed the whole cache (~33 ms on a synthetic 20k library, more on prod's wider rows) and loaded every song path to look up a dozen. A full scan still loads both whole: it needs every row. The remaining context loads (overrides, split authority, genre context) measured under 1 ms and were left alone. **A song delete no longer triggers it at all**: `deleteOne` removes the row with `deleteSongRow` (its `library_song_artists`/`library_song_genres` links, plus any primary or featured artist nothing references any more — what the full scan's prune would have swept), `pruneOrphanAlbum` handles an emptied album, and `DELETE /songs/:id` / `POST /songs/bulk-delete` reclassify only the surviving albums (`curator.reclassify(albumIds, 'song-delete')`) — the same no-rescan contract album delete already had. So a delete can change a release type: an album with no catalog type that drops from 7 tracks to 6 is an EP and leaves the Albums grid, and putting the file back on disk changes nothing until a scan reads it (the download seam's album reconcile or a full sync; pinned in `library.delete-restore.test.ts`, #1713). One thing still waits for the next full scan: the whole-table `fragment_of` recompute. `classification` is the **release type** (`album`/`ep`/`single`/`compilation`/`unknown`) — set by `LibraryCurator` metadata-first (Lidarr `albumType` from the `library_release_meta` side table, keyed on `albumId` like `library_artwork`) with a track-count heuristic fallback. See [download-pipeline.md](download-pipeline.md#release-type-model--albums-eps--singles-spotify-style).

**Scoped re-bucket (#1521).** A curation fix used to await the whole sync cycle: measured on kpc, a one-song artist split took **15.4 s**, of which `scanFull` was 15.3 s over 22,491 songs (22,488 unchanged, 3 written), `reclassifyAll` 76 ms, and the scan blocked the event loop 1.7 s. `LibraryScanner.rebucketArtists(names)` now does the work the fix touched: the songs owned by, credited to, or naming any of `names` (the raw-text arm catches a compound credit that fell back to its owner, #817), widened to their whole albums because album aggregates are built from the whole album; it rebuilds them from cached tags (`readTracks(…, 'paths')` only stats the files) through the same incremental `persist` downloads use — which already moves songs off a re-minted album and prunes the album they left (#874) — after clearing those albums' `library_album_artists` so the album credit set is replaced, not merged. It then repairs what an incremental `persist` leaves as batch-only snapshots: `refreshArtistRow` per touched artist (drop when nothing references it, else recount owned + album-credited albums exactly like `buildLibrary`; a song credit keeps the row, so a split member that owns nothing survives — unlike `pruneOrphanArtist`) and `refreshGenreCounts`; `index.ts`'s `rebucket` then reclassifies only those albums (`'curation-fix'`). **It shares a mutex with `scanFull`**: a scan builds from split/alias authority it loaded up front, so a fix persisted mid-build would be overwritten by the scan's stale result — a fix that arrives mid-scan waits for it. Callers: the identity route, MCP `merge_artist` (one call per batch), the artist genre set/reset routes, and the curator-triage `artist-merge` effect, which previously re-bucketed nothing and stayed invisible until the next full scan. `POST /fragments/missplit-merge` retags files, so it reconciles those albums' folders via `scanIncremental` instead. No automatic full rescan follows a fix — it would mask a scoped-path bug rather than expose it. Each route falls back to `runSync` when no `rebucket` is wired (tests, embedded callers).

**A scan replaces a changed credit set for songs and albums alike (#1073, #1598).** `persist` compares each row's stored links with what the build derived and rewrites only the ones that differ, so an unchanged library writes none. Album links used to be upsert-only, which left a split album linking to its hidden compound beside its members; prod held 172 such rows, and the next full scan clears them.

**Manual full rescan (`POST /api/library/sync`)**: the `runSync()` route is admin-only and rebuilds the canonical `library_*` tables from disk (the same path the daemon uses on boot). It's surfaced in the web UI by the **"Sync library"** button in Admin → Library maintenance (`LibraryMaintenancePanelComponent.syncLibrary()` → `LibraryApiService.resyncLibrary()`). The route runs the rescan on the shared maintenance runner (#622) and answers **202 `{ started: true }`** at once, so the panel says it *started* and leaves progress and the outcome to the maintenance block that every pass shares; a 409 reads "a pass is already running", and the button is disabled while any pass runs (#1448 — it used to announce "complete" the moment the walk began). Only the no-runner fallback (tests, embedded callers) answers 200 after the walk, and says complete. Handy when files were dropped into the music dir out-of-band (no download trigger), or to force the prune of stale rows.

**Loose singles**: `resolveTags` calls the exported pure `isLooseSinglesBucket(dir, album)` (whose directory half, `isSinglesBucketDir`, is exported separately for readers — see [library-audit.md](library-audit.md) on folder art) — a track with no usable album (`Unknown Album`) or one in the synthetic `<Artist>/Singles/` bucket gets `album = title`, so each loose track mints its own single album (`albumIdFor(artist, title)`) and surfaces as its own card rather than collapsing into a hidden per-artist bucket. Format-dups of the same single still merge via the shared title group key.

**A loose single never keeps a `Various Artists` album artist (issue #593).** When the collapse above fires and the album artist is VA, `resolveTags` adopts the already-resolved `trackArtist`. A single release has exactly one performer by construction, so VA there means only that the *source* tagged a playlist — not that the release is a compilation. Measured on prod: **34 of 34** albums sitting in the review queue were one-track "Various Artists" releases named after the song, with the real performer (Paulo Londra, Marshmello, Becky G, …) stranded in the track artist and unreachable from the Artists grid, which filters `name != 'Various Artists'`. All 34 traced to a single spotdl-addon Spotify **playlist** job; `ffprobe` confirmed the files carry `ALBUMARTIST=Various Artists` + `ALBUM=Unknown` as written by the downloader, so core was mapping them faithfully — the defect was what it did with them afterwards. A genuine multi-track compilation carries a real album name, never reaches this branch, and stays grouped under VA (both cases are pinned in `library-scanner.test.ts`).

**Metadata overrides (user-confirmed corrections)**: `resolveTags` also consults a `library_metadata_overrides` map (loaded by `scanFull`/`scanPaths`, threaded through `buildLibrary`/`selectLibraryTracks` as a pure `overrides` parameter). After deriving the raw artist/album from tags, it computes the raw `albumIdFor(artist, album)`, looks up an override, and substitutes the corrected `artist`/`album`/`year` **before** the artistId/albumId are minted — so a fix re-buckets the album under the correct artist. The key is the _raw_ (tag-derived) id, which the scanner reproduces every scan (tags never change), so corrections survive full rescans without moving files. See [metadata-optimize.md](metadata-optimize.md) "User-driven fix".

**A track's identity within an album is `(disc, title)`, not title (issue #747).** `albumIdFor(artist, album)` deliberately collapses every disc into one album row — that part is correct, and a two-disc release is one album. But nothing below it carried the disc, so `selectAlbumTracks` keyed every file on the normalized title alone, and a release that legitimately repeats a title across discs (an interlude, a reprise, "Intro" on both halves) collapsed two real files to one key. The loser was dropped at selection time: it never became a `library_songs` row, the file stayed on disk with nothing pointing at it, and `library_albums.song_count` simply read low. No error, and no report surfaced it — `/api/library/untracked` is about `relative_path IS NULL` acquisitions, a different thing. Measured on prod at 67 multi-disc albums.

The key is now `t:${disc}:${title}` (and `c:${disc}:${canonical}` on the canonical branch, since Lidarr's canonical list is titles-only and the same entry is chosen for both discs). **An absent disc means "the only disc", not "disc zero"** — so every single-disc album keys on `1` and behaves exactly as before, which is why the format-duplicate collapse and the canonical foreign-drop are unchanged. Disc adds a dimension to selection; it never switches it off.

**`selectAlbumTracks` has two callers, and the second one deletes.** The scanner's copy of the rule only decides which files become rows; `album-reconcile.ts` — the auto-dedupe pass `LibraryOrganizer` runs with `apply: true` over every album folder a download touched — feeds the same function and then `unlinkSync`s everything it did not keep. It built its `SelectableTrack`s with no `disc`, and `readFolderTracks` never read `common.disk.no` at all, so on that path both discs' "Intro" keyed on disc 1 and one real file was removed *from disk* rather than merely left unreferenced. `ReconcileFile` now carries `disc`, read from the tag exactly as the scanner reads it. The change is monotone: a disc term splits keys, it never merges them, so the reconciler can only keep more files than before and no existing dedupe behaviour regresses. The 2026-09-03 prod re-measure (75 multi-disc albums, 0 titles repeated across discs) is consistent with the second copies already having been deleted, not with there being nothing to lose.

**MusicBrainz's canonical tracklist carries every disc.** `getCanonicalTracklist` picks the release whose track count summed over *all* media is largest, and then returned only `media[0]` — so the release chosen for being complete resolved to disc 1. It now flattens every medium in order, each `MBCanonicalTrack` carrying `disc` and its per-disc `position` (never renumbered across discs). Its one caller is the curator route `GET /api/library/musicbrainz/release-groups/:rgid/tracklist`; a cached entry from before the change has no `disc` and is re-fetched rather than served. The organizer's matching filename rule (`D-NN - Title`) is in [download-pipeline.md](download-pipeline.md#where-a-file-lands-on-disk).

Surfacing it is the same rule end to end: `SONG_SELECT` carries `s.disc`, album detail orders `COALESCE(s.disc, 1), s.track ASC NULLS LAST`, and the web page sorts through `compareDiscThenTrack` and marks disc boundaries with `discGroups` (`lib/disc-order.ts`) rather than sorting on `track` alone, which interleaves the discs and shows two rows both labelled "1". `COALESCE` is load-bearing in the SQL: NULL sorts first in SQLite, so an untagged track would otherwise jump the whole album — the same trap the MCP album-tracks route carried.

**Clean tracklist (one best file per track)**: before building rows, `buildLibrary` runs every album's files through `selectAlbumTracks` (`library-track-select.ts`) so the _consumed_ library is always one best-quality file per track regardless of on-disk mess — Soulseek folders routinely accumulate flac + mp3 + m4a + wav copies of the same songs, plus foreign/mislabeled rips.

- **With a canonical Lidarr tracklist** (from `album_jobs`, mapped by `albumIdFor` in `canonicalByAlbum()`): each file is keyed to the canonical track it matches (diacritic-insensitive `titlesOverlap`), the best format wins (`formatQuality` lossless > lossy, bitrate breaks ties), and files matching **no** canonical track are **dropped** ("as Lidarr proposes" — foreign tracks don't pollute the album).

**The tracklist ranks duplicates; it never deletes the only copy (issue #968).** A file the canonical list does not name keys by its own title and is **kept**. It used to be dropped as foreign, and that was wrong in the one way that costs music: the list is pinned from an acquisition job, so it routinely describes a *different edition* than the files that landed. Measured on prod 2026-09-07 — Lidarr's Taylor Swift "1989" is the Chinese release (`Style 型` vs the file's `Style (Taylor's version)`), Juanes' is the 2022 remaster (`Un Día Normal (Remastered 2022)` vs `Un Día Normal`, 0 of 10 files matching), and Rosalía's `RENIEGO (Cap.5: Lamento)` differs from `Reniego (Cap. 5 - Lamento)` only in punctuation, which `normalizeTitle` renders `cap5` vs `cap 5`. The asymmetry is the tell: extra tokens on the *canonical* side sink `titlesOverlap`, so `clean` matches `clean taylors version` but never the reverse. 121 tracks were unreachable and 199 files were being dropped across 63 albums. The drop was also a **ratchet** — `knownRelPaths` is read from `library_songs`, so a dropped file never becomes known and every later scan drops it again; one bad match is permanent. Retention costs a genuinely foreign rip in a mixed folder now surfacing in the album, which is curation's job to remove: the scanner cannot tell the two apart from titles, and on prod 133 of the 134 files it was dropping carried the album's own artist tag (the one exception was a spelling variant of it). This matters most in `chooseFolderKeepers`, which `unlinkSync`s what it does not keep — there the old rule did not hide music, it destroyed it.

**A copy of another length is another recording, and the reconcile keeps it (issue #2059).** `chooseFolderKeepers` keys on disc + title, so a live take named like the studio track won the FLAC-first ranking, and the studio file was deleted. Since #2032 that file's likes, plays and curation would also have been carried onto the live take. Now, when the two files of a pair both report a header duration and those durations differ by more than `DIFFERENT_RECORDING_S` (10 s), both files are kept and the pair is left out of `supersededBy`, so nothing is carried. The scanner still selects one of them for the album, and `disk.sameTrackDuplicates` counts the other. If either duration is unknown, the pair collapses as before. The guard shipped without waiting for `disk.replacementDurations` to fill up: three days after #2067 the tally still read `null`, and the guard can only keep a file the old rule would have deleted, never delete one. A wrong "different" costs one extra file. A wrong "same" loses a recording.

**A file binds to its *best*-matching canonical track, not the first one over the line (issue #1034).**
`titlesOverlap` admits at 70% word overlap, and two alternate mixes of one song share far more than
that in boilerplate. Measured on prod: Carl Cox's `Second Sign` lists both
`If I Fall (Would You Let Me?) (Phats and Small mix)` and `… (Drum and Latin version)`, which
normalize to an 8-of-11 word overlap — 0.727, over the threshold. `canon.find` returned whichever
entry came *first*, so the Drum mix bound to the Phats mix's entry, both files keyed to
`1:if i fall would you let me phats and small mix`, and the pair collapsed to one. The `06 -` path won
the quality tie-break on smallest name, so track 15 was **dropped from the library while staying on
disk** — present, fully parsed into `scan_cache`, and invisible in the UI. `canonicalEntryFor` now
takes an exact normalized match outright and otherwise the highest overlap, ties to the earlier entry
for determinism. Admission is unchanged (still gated on `titlesOverlap`), so this only ever changes
*which* passing entry is chosen. **Residual limit:** when the canonical list names only one of two
mixes present on disk, both still bind to that entry and one is still dropped; fixing that needs a
one-to-one assignment between files and entries, which this does not attempt. The exposure is any
album carrying alternate mixes, remixes or radio edits of the same song — routine on electronic and
reissue releases.

**A file the library already holds bypasses canonical keying entirely (issue #776).** A file listed in `knownRelPaths` is keyed by title like the no-canonical case, so a curator's correction is never re-keyed to the canonical wording it deliberately moved away from; only disappearing from disk removes it (`pruneAlbumOrphans`). The tracklist is pinned in `album_jobs` at *download* time and consulted on every rescan forever, so without this rule it silently vetoed later curation: `titlesOverlap` counts how many **canonical** words survive in the file's title, and a cleanup *removes* words. Cleaning `Es Por Tí (Remastered 2022)` to `Es Por Ti` scores 3/5 = 0.60, under the 0.7 threshold, so the retagged file was discarded from the scan, never reached `persist`, and `library_songs` kept the pre-edit title — while `fix_song_metadata` reported success. Measured on prod 2026-08-27: the tag was correct on disk *and* in `scan_cache`, only the canonical filter stood between them and the row; 407 of 5235 albums are pinned, and they are precisely the hunted albums a curator works on. The scanner supplies the set from `library_songs.path` (`LibraryScanner.knownRelPaths()`) at all three `buildLibrary` call sites.
- **Without one**: files collapse by normalized title (format-dups merge; nothing dropped as foreign).

**A leading digit in a tag title is not always a track-number prefix to strip (issue #1089).**
`normalizeTitle` (shared with the hunt engine, matching peer *filenames*) strips any leading
`\d+[\s.\-]+` unconditionally — right when a file's tag title still carries its own track prefix
("04 Quieto"), wrong when the number is part of the song's name ("7 Steps"). Both shapes are common
and indistinguishable by regex alone in the no-canonical-tracklist branch above, which keys purely on
normalized title. Measured on prod: Guy J's "Esperanza" carried `11 - 7 Steps.opus` and
`05 - 2 Steps.opus` — both stripped to `steps`, collided into one key, and the `7 Steps` files (both
healthy, fully scanned) lost the tiebreak and were never assigned a `library_songs` row, re-dropped on
every rescan since the drop is deterministic. Swept all 21k `scan_cache` rows: the strip is doing its
intended job in 12 of 14 title collisions it creates; only 2 (both this album) are harmful. The
library layer now strips a leading digit only when it equals the file's own tagged `track` number
(`normalizeTrackTitle` in `library-track-select.ts`) — the hunt engine's `normalizeTitle` is
unchanged, since it has no comparable per-file track number to check against.

**Ingest applies the same rule before it rewrites a title (issue #1876).** The organizer's tag-title
cleanup (`readWithFallback`) and filename inference (`inferMetadataFromPath`) strip a leading number
only when no track number is known yet or it equals that number (`isTrackPrefixOf`). Before this, both
stripped unconditionally, and the organizer wrote the result back to the file: Gorillaz's `19-2000`
(track 11) landed as `2000`, and filenames like `03 - 99 Luftballons` or `02 - 5-4` inferred
`Luftballons` and `4`. `01-Demasiado` on track 1, or with no track at all, is still cleaned. A bare
`19-2000.flac` with no other track evidence stays ambiguous and is still read as track 19.

**An ID3v1 trailer must not outvote ID3v2 on the track number (issue #1077).** music-metadata maps
`track` without its tag-priority check, so on an MP3 carrying both tags the ID3v1 trailer — parsed
last — overwrites `common.trackNumber` with its own value. Every ID3 writer here (node-id3) updates only
ID3v2, so `fix_song_metadata({track})` landed TRCK on disk and the rescan read the untouched ID3v1
byte back: prod's *With the Beatles* stayed at track 63 through 15/15 retags while
title/artist/album (which *do* honour priority) applied cleanly. The scan cache was faithful, not
stale — it recorded exactly what the parser said. Both tag readers (`parseTrack`,
`readFolderTracks`) now take the number from `trackNoFromParse` (`music-metadata-loader.ts`), which
prefers APEv2/ID3v2 frames whenever an ID3v1 tag is present; `scan_cache_version` 4 flushes the
cache once so rows already holding an ID3v1-clobbered number are re-read.

**Composer and conductor (#1083).** `library_songs.composer` / `conductor` hold TCOM / `COMPOSER` /
`©wrt` and TPE3 / `CONDUCTOR` / a `----:CONDUCTOR` freeform atom, several credits `; `-joined
(`joinCredits`). Before them, classical files filed the composer in `artist` — *The People's Tenor*
carries fourteen composers as artists — and retagging `artist` to the performer would have deleted
the composer rather than moved it. Both are file-derived like `title` (the upsert takes the tag, no
`COALESCE`), written only through the file by `mutateSongMetadata` / `fix_song_metadata`, which can
set `composer` and `artist` in one call. `scan_cache_version` 5 flushes the cache once so every
existing file gains them — one full re-parse on the next scan.

**Work and movement (#1369)** follow the same path: `work`, `movement`, `movement_number` from Vorbis
`WORK` / `MOVEMENTNAME` / `MOVEMENT`, ID3 `TXXX` under those same names, and MP4 `©wrk` / `©mvn` /
`©mvi` (`workTagsFromParse`, shared with `readAudioTags`: music-metadata maps Vorbis `WORK` and the
MP4 atoms, and since 13 the Vorbis movement keys too, but not the ID3 `TXXX` spellings, so those fall
back to the native map). ID3 uses `TXXX` because node-id3 silently drops the iTunes `MVNM`/`MVIN` frames —
measured — though those are still read through `common` when another tagger wrote them; the
payoff is that ffmpeg already writes a Vorbis `WORK` into exactly that `TXXX` across a family
change, so no carry table entry is needed. `scan_cache_version` 6 flushes once.

**music-metadata 13 (#2089).** 13.0 camel-cased `common` (`albumartist` → `albumArtist`, `track.no`
→ `trackNumber`, `disk` → `discNumber`/`discTotal`, `genre` → `genres`, `composer`/`conductor` →
`composers`/`conductors`, `movementIndex` → `movementNumber`, `acoustid_id` → `acoustId`,
`musicbrainz_*` → `mb*`), and it stopped copying a lone `ARTIST` into `artists`. Every parse goes
through `getMusicMetadata`, but readers type `common` with this repo's own `MMCommon`, so the bump
**type-checked while every file lost its album artist, track, disc, genre, composer and conductor**
(measured on 15 tagged files across FLAC, Opus, ID3v2.3, ID3v2.4 and M4A). After migrating the
reads, master on 11 and the branch on 13 stored identical `library_songs` and `library_song_artists`
rows for every fixture. `artistFieldsFromParse` needed no change: its one-entry-list rule now only
meets an explicit `ARTISTS` equal to the credit, and 13 still cuts an ID3v2.3 `TPE1` at `/`.
`library-scanner.tag-fields.test.ts` scans committed fixtures (`test-fixtures/tagged/`) per
container, so the next rename fails a test rather than a library.

**Stacked ID3v2 tags: the last one wins (music-metadata 13.5.1).** An MP3 can carry two ID3v2 tags in a
row. Older versions merged their frames, so a retagged file read as a two-artist list
(`Old Name`, `New Name`); now a frame in the last tag replaces the same frame in the earlier one, and
frames only the earlier tag has are kept (`stacked-id3-tags.test.ts`). Cached rows change only when
the file does. The 13.0.5 → 13.6.2 comparison found no artist, album, title, track or duration change on
148 real MP3s. An Ogg Vorbis file now reports its measured bitrate, not the nominal one.

`scan_cache_version` was deliberately **not** bumped. The derived fields are identical, so a flush
would re-parse the whole library and rewrite every artist row for nothing; cached rows and fresh
parses agree. The one value that does move is Opus `bit_rate`: 13 reads it from the audio payload,
where 11 read it about 3.5 % low (96/128/160k files: 64.2/87.7/108.7k true, 62.0/84.7/105.0k on 11,
exact on 13). Because the cache is kept, the library holds **both** figures from now on: an Opus file
scanned before this change keeps its low 11-era `bit_rate` until the file itself changes, while a new
or edited one stores the accurate value. So two identical files can disagree by about 3.5 %, and the
low-bitrate health flag's 96k Opus floor can flag an older copy and not a newer one sitting at the
same real rate. That was judged cheaper than a full re-parse for one column. If it ever matters,
deleting the Opus rows from `scan_cache` re-reads only those files on the next scan.

Non-destructive: unselected files stay on disk but get no `library_songs` row, so a full scan's prune makes them invisible. Physical cleanup is `scripts/repair-album-folders.ts`. Incremental `scanPaths` selects within its batch; the full scan is authoritative.

**An incremental retag orphans the album it left, not just the file it moved (issue #874).** A song's own id is path-derived and survives a pure tag edit, but its `album_id` is not — an ALBUMARTIST retag re-mints it, and the song moves via `persist()`'s `ON CONFLICT(id) DO UPDATE SET album_id = excluded.album_id` upsert. The incremental branch only refreshed the aggregates for `built.albums` — the albums *this batch touched* — so the album a song moved *out of* was never revisited: it kept a stale `song_count` with zero real songs until the next full scan (which prunes by `synced_at` and so happens to catch it). `persist()` now reads each about-to-be-upserted song's *previous* `album_id` before the upsert runs, and afterwards calls the existing `pruneOrphanAlbum` for any that differ from the song's new album and weren't independently touched by this batch — the same refresh-or-drop logic a single-song delete already uses, just reached from a different direction. Measured on prod: 22 empty ghost album rows after retagging 32 songs across 3 clusters, which `checkMisSplitAlbums` then over-counted as mis-split singles.

**Album card de-duplication (inherent to the scanner)**: the pure helpers in `album-grouping.ts` (`normalizeForGrouping` strips diacritics, punctuation, a curated set of edition qualifiers — remaster/deluxe/anniversary/expanded/`(2 CD)`/trailing disc number — and standalone 4-digit years like `(2014)`) feed `albumIdFor(artist, album) = sha1(albumGroupKey(...))`. Every edition/punctuation-variant folder of one release resolves to the **same album id**; songs aggregate onto one `library_albums` row. Display name is the shortest member title (base edition wins over "(Deluxe Edition)"); `song_count`/`duration` are recomputed. Genuinely distinct titles ("Greatest Hits" vs "Greatest Hits II") stay separate — only curated edition keywords are removed, never bare words/numbers.

**VA / compilation handling — the credit and the owner are different questions (issue #817)**: `resolveTags` returns three artist values, not two. `albumArtist` groups the album and owns it; `trackArtist` is the **credit** stored in `library_songs.artist`; `trackArtistOwner` is the name `library_songs.artist_id` is minted from. `library_songs` also keeps `album_artist`/`album_artist_id` for the album level.

The per-track `artist` tag is honoured **always**, not only on a compilation. It used to be read only when `albumArtist` matched a VA pattern (`isVariousArtists` from `compilation-tagger.ts`) and discarded otherwise — so a collaboration credit was unwritable on a normal album: the tag write landed on disk, the rescan read it, `resolveTags` overwrote it with the album artist, and the #760 verify-on-write guard then correctly refused with `Tag write did not persist`. Green Velvet's *Unshakable* is credited with 13 different collaborators and stored all 13 as bare `Green Velvet`.

What stays pinned is **ownership**. A differing per-track artist is usually a `feat.` variant, and minting an artist id from it is precisely the fragmentation `splitArtists` and `library_artist_identity` exist to prevent. So on a normal album the credit follows the tag and `artist_id` follows the album artist. On a compilation the performer *is* the owner, and `trackArtistOwner` resolves to them — pinning it to the album artist there would hand every compilation track to "Various Artists", which the `/artists` grid deliberately hides.

`library_artists` rows come from album ownership plus confirmed split credits. `library_song_artists` means *confirmed performers*, so it is not a back door: `splitCredits` is confirmation-gated, and an **unsplit** compound credit falls back to the owner rather than being linked verbatim. Linking it would mint an `album_count = 0` artist named "Green Velvet, Riva Starr", and the `/artists` query filters on `split_compound = 0` with **no album-count floor** — so it would render as a real tile, one per unconfirmed collaborator. The verbatim credit is not lost either way (it stays on `library_songs.artist`), and once the collaborator is independently in the library the gate opens and the real split lands on the next scan.

**Compilation detection** (`compilation-tagger.ts`): `classifyFolder` uses first-match-wins heuristics — COMPILATION flag or VA `albumArtist` in tags → compilation; coherent album + single artist → leave-alone; single-artist consensus → single-artist; folder name matches VA patterns → compilation; coherent album + ≥3 distinct artists → compilation; ≥5 distinct artists → compilation; large untagged dump → compilation. The "coherent album + multi-artist" rule is the key fix for well-tagged VA compilations (all tracks share one album name but have different artists). Distinct-artist counting is exact-string (lowercased only, no fuzzy/prefix matching), so it trusts whatever `artist` value each track resolved to — see the `inferMetadataFromPath` note below for why that value must already be clean.

**The compilation flag must be readable on the format it is written to.** The organizer's tag-rewrite step is guarded by `if (folderTags.compilation && !currentRaw.compilation)` and documents itself as idempotent, so a repeated pass cleans junk tags without churn. That guard is only as good as `readAudioTags`: its Vorbis/m4a branch did not return `compilation` at all, so the guard was permanently true and every pass re-wrote `COMPILATION=1` — and on that family a tag write is a full ffmpeg remux of the user's audio file, which `reorganize-library.ts --apply` performs across the whole library. `compilation-tagger.ts` had always read `common.compilation` correctly in its own private reader; the shared one was the outlier. A write-side capability with no matching read is not idempotent, it is a loop (issue #916). The ID3 half was dead in both directions and was removed rather than pretended (issue #917) — but that diagnosis was half wrong, and **the flag now works on mp3 too (#1256)**. node-id3 0.2.9 has no *typed* `TCMP` field, which is what #917 measured; it nonetheless passes an unrecognised four-character frame id straight through, so `{ TCMP: '1' }` writes a real frame. The **read** is the half that genuinely does not work — node-id3 cannot see `TCMP` at all, not even under `raw` — so the ID3 branch reads this one field through music-metadata, with `duration: false` + `skipCovers: true` to keep it to the tag header.

The generalisable part is why it stayed broken: a capability was declared absent on the strength of an API surface rather than a measurement, and nothing re-tested it. #1256 only found it because a per-format tag round-trip test, run against every entry in `LIBRARY_FORMATS`, reported `compilation` among seven fields lost converting into mp3.

**Why mp3 never had the loop, and what would bring it back.** The dead ID3 read and the dead ID3 write cancelled out. `deriveFolderTags` short-circuits for a *single* file — it does not call `classifyFolder`, it reads `compilation` straight off the tag — so on ID3 that read was always false, `folderTags.compilation` was false, and the organizer never asked for the write at all. Measured: organizing a 3-artist mp3 folder and then re-organizing each placed file rewrites **0 of 3**. That makes the safety accidental, not designed: give ID3 a working compilation read (a node-id3 upgrade, or moving mp3 onto the ffmpeg writer) and the write side re-enables with it, reproducing the Vorbis loop on mp3. `library-organizer.test.ts` carries a characterization guard for exactly that.

**Track-number-prefix stripping in path inference** (`path-inference.ts`, `inferMetadataFromPath`): when ID3 tags are missing and a filename only splits into two `-`-delimited parts (e.g. `"01. Los Tekis - Escondiditos.mp3"`), the first part is normally used as-is for `artist`. A permissive regex strips a leading track-number token (`"01. "`, `"12) "`, `"5_"`, …) from that first part before it's assigned, mirroring the strip already applied to `title`. Without this, each track in an untagged folder mints a distinct garbled "artist" (`"01. Los Tekis"`, `"02. Los Tekis"`, …), which both pollutes the artist list with zero-album ghost rows _and_ trips the ≥3/≥5-distinct-artists compilation heuristic above, silently reclassifying a single-artist album as VA (breaking the `album_jobs` → `library_albums` `albumId` match used by the downloads-feed deep-link, since that id is a pure function of `artist`+`album` — see [download-pipeline.md](download-pipeline.md#unified-active-feed-downloaditem)).

### A placeholder can never key an artist alias (issue #950)

`library_artist_aliases` is durable and rescan-surviving, and `source='user'` rows are never
overwritten by the background identity task — so a bad row does not self-correct. Two prod rows were
keyed on a string that identifies no particular artist: `[traditional] → Luciano Pavarotti` and
`me → &ME`.

`[Traditional]` is what folk, classical and choral rips carry when there is no known composer. Any
future file tagged that way would have been re-bucketed into Pavarotti's discography at scan time
with no signal, and **no audit rule could see it**: the artist resolves cleanly, the album is
well-formed, and `fragmented_artist` sees one artist rather than two. This library actively ingests
Latin American folklore and classical, so the trigger is realistic. The `me` row is the same shape
from the other direction — `normalizeArtistForGrouping("&ME")` strips the ampersand, leaving the bare
English word as the key for a real artist.

`upsertArtistAlias` now refuses a placeholder-shaped `alias_norm` and returns `false`. It is a
write-time guard only; the two existing rows need a delete.

## Music dropped into the folder shows up on its own (issue #1740)

Copying files into the music dir (scp, Samba, Syncthing) is how most self-hosters add music, and
until #1740 nothing noticed: a scan ran at boot and on "Sync library" only. `startLibraryPickup`
(`services/library-pickup.ts`) now runs two things:

- **A watcher** (`MusicDirWatcher`, on by default, `NICOTIND_LIBRARY_WATCH=off` disables it). New
  or changed files are batched until 3 s pass with no event, so a copy in progress is reported once
  it's finished. Their album folders then go through the same album-scoped reconcile the
  acquisition seam uses (`reconcileAlbumDirs`). A removal (file or folder) runs the coalesced full
  sync instead, because `reconcileAlbums` only rebuilds albums that still have audio and cannot
  prune one that is gone. It uses **one non-recursive `fs.watch` per directory**, not one recursive
  watch: Bun's `{ recursive: true }` on Linux reports nothing inside a directory created after the
  watch started, so a new album under an existing artist, the everyday case, produced no event. A
  new directory gets its own watchers and is walked, because files can land before they attach.
  Staging dirs and hidden files (Syncthing temp files, `._` forks) are skipped by the
  `library-paths` rules. Hitting the inotify watch limit logs one warning naming
  `fs.inotify.max_user_watches`. The organizer's own moves also fire it; the resulting reconcile of
  an album it just reconciled is cheap (~10 ms) and idempotent.
- **A periodic full sync** (`NICOTIND_LIBRARY_RESCAN_MINUTES`, default 0 = off) for network shares:
  inotify sees local writes only, not one made by another machine on NFS/SMB. Off by default so a
  spun-down disk is never woken on a timer.

Covered by `music-dir-watcher.test.ts` (real `fs.watch` on a temp dir, including the new-album
case and a scanner-backed "dropped file is in the library" test) and `library-pickup.test.ts`.

## The scanner announces what changed

`persist()` computes which of the built songs are new rows before the upsert and emits one
`songs.landed` (ids + album ids) for them; a rescan of existing rows announces nothing. The full
scan's prune and the incremental album-orphan prune emit `songs.deleted` for the rows they drop.
That is how an open client learns a download arrived or a file vanished without polling — see
[cache-invalidation.md](cache-invalidation.md) "Live invalidation".

## Text and identity are decided once, not by walk order (issues #958, #961, #968)

Three defects with one shape: the scanner treated *whichever file it happened to reach first* as
authoritative, and `readdir` imposes no order.

**The album's displayed artist was a first-seen pick (#958).** The accumulator seeded
`artist: albumArtist` and the merge branch for every later track deliberately did not touch it,
while every sibling field was reduced — `name` across all tracks, `genre` by `mostCommonGenre` under
a comment saying it replaced "whichever genre the first-processed track happened to carry first"
(#222). The artist column was left behind by that same fix. Measured on prod: **178 albums across 54
artists** display a different spelling from the artist row they point at, so the Albums grid and the
page that card opens disagree; 16 artist tiles drop an accent their own tags carry, and
`Cultura Profetica` is displayed while **126 of 126** of its song tags are accented.

It was *unstable*, not merely arbitrary: `persist` clobbers unconditionally and `scanPaths` builds
from only the passed paths, so one loose single scanned four hours after a full scan renamed a
23-track album to `GIGI D'AGOSTINO`.

`pickDisplayName` (`album-grouping.ts`, beside the fold its candidates share) reduces them: most
common, then more diacritics, then not-ALL-CAPS, then `localeCompare` with an **explicit** locale —
code-point order is an encoding artifact and an implicit locale would make the answer depend on the
host, reintroducing the instability. `artistId` never changes; every candidate folds to the same id
by construction (measured 0/294 divergence), so this is purely which spelling is shown.
`ensureArtist` also ranks an album-primary credit above a split off a compound string, which is what
mis-named Cultura Profética.

**The second half is load-bearing.** `refreshAlbumArtistDisplay` recomputes the spelling from the
album's *current* songs, on the scanner's incremental path. `scanPaths` passes only the touched
files, so a reduction inside `buildLibrary` alone is a reduction over the batch — a one-track
incremental would still write a one-sample answer and the Gigi D'Agostino flip would survive the
fix. A unit test asserts exactly that by removing the call.

**It hangs off the scan path, not off `refreshAlbumAggregate`** — which is where #958's own text
proposed putting it, and that is wrong. `applyMetadataFix` calls the aggregate refresh too, and it
updates `library_songs.artist` while deliberately never touching `album_artist` (the scanner is that
column's sole writer), so the recompute read the *stale* spelling and silently reverted a curator's
explicit rename. An e2e caught it. **A derived value must never overwrite a deliberate correction**,
so the recompute belongs only where the input really is the files' own tags.

The unit regression for that has a detail worth keeping: the fixture must set `album_artist`. Without
it the reduction falls back to `library_songs.artist` — which the fix *does* update — and the test
passes with the defect present.

**Tag text was stored exactly as read (#961).** macOS decomposes, so *The Don* entered the library
as 7 NFD rows and 1 NFC — identical on screen, unequal in SQL. Catalogues are **not** fragmented
(`normalizeArtistForGrouping` folds both forms), which is why it stayed invisible; what it breaks is
every *exact* comparison, where the difference cannot be seen in a log, a query result or the UI:
`completeness`/`titleMismatch` counts an NFD title as unmatched, and any `GROUP BY artist` splits one
artist into two rows that print the same. `nfc()` normalises at `parseTrack`, the single boundary
where tag text enters, so nothing downstream has to think about it.

**The tag boundary was not the only door (#1440).** Curator text reaches `library_artist_identity`
and `library_artist_aliases` from the HTTP route and MCP tools, and a macOS client sent
`Anyma & Rebūke` decomposed. The row's `artist_key` folded both forms, so the scanner honoured it;
but `pendingArtistIdentityRows` compared `raw_name` byte-for-byte, so the NFC song name stayed
pending and the artist-identity task asked Lidarr about it every minute (~1,440×/day), each answer a
silent no-op under the `source='user'` row. Three changes: `upsertArtistIdentity` and
`upsertArtistAlias` store NFC (an alias's `canonical_name` becomes the stored artist name, so an NFD
one would bypass `nfc()`); the pending set is judged on `artist_key`, one name per uncovered key, so
no spelling variant — Unicode form, case or accent — can sit pending beside a row that covers it;
and `repairArtistIdentityNfc` composes the rows written before, once, behind the
`artist_identity_nfc_v1` marker. On the 09-28 snapshot that was 2 of 1,074 identity rows (both
`user`), 0 of 187 aliases, no key changed.

**A partial walk pruned everything it did not reach (#968).** `walk` caught a `readdir` failure,
logged a warning and returned `[]` — indistinguishable from an empty directory — and the full scan's
prune is `DELETE FROM library_songs WHERE synced_at < ?`. So one unreadable directory silently
deleted every row beneath it: **496 files on disk with no library row**, whole albums (Radiohead
*Pablo Honey*, Fred again *Actual Life*, Juanes *Un Día Normal*) unreachable from the app, and
~150–170 more per firing of the automated pass.

Orphaning is destructive to visibility, so it now requires positive evidence a file is gone: the
walk records the directories it could not read, and `scanFull` skips the prune when that list is
non-empty. `recoverPresentOrphanedCacheRows` additionally clears `orphaned_at` on any `scan_cache`
row whose file the walk just found, so its cached tags survive.

That stamp is **not** a bug signal, and it no longer feeds the health report (#1479). The nightly
prune stamps every cache path with no song row, which includes a live file the selector dropped
as a same-album duplicate — so the old count of "stamped but present" rows fired on by-design
dedupe (an album merged across two folders, identical rips) and read N on the first full scan
after the prune, then 0 on the next, for the same state. `recordUnindexedFiles` now measures a
level from the scan itself: walked files with no song row, minus the build's
`sameTrackDuplicates` (dropped files whose same-album keeper has the same `trackIdentityKey`,
`disc:normalizedTitle`). What remains is music the library cannot serve — a fuzzy canonical
binding of two recordings (#1034), a title collision (#1089). It is written to
`library_sync_state` and surfaced as the health report's `disk` dimension, because a disk rule
that only `audit-library.ts` reports is a dimension no curation pass ever works (#955).

The same dimension carries two measurements for open decisions. `sameTrackDuplicates`
(`recordSameTrackDuplicates`, every full scan): how many walked files a same-track keeper serves,
and how many **indexed** songs the scan pruned because a keeper newly took their place. Such a prune
keeps only the playlist and genre re-match, so the second count is how often a song's history is
dropped on this path (#2061). `replacementDurations` (cumulative, written by `carryReplacedSongs`):
each replacement the folder reconcile made, bucketed by how far the new copy's duration is from the
old one's, within 2 s, within 10 s, or beyond. The reconcile matches on disc and title, so the
beyond-10 s bucket estimates how often a different recording, such as a live take, replaced a song
(#2059). Both are read over MCP (`get_library_health`, `disk`) before either path changes.

**This clears the symptom and measures it; it does not claim the cause.** The unreadable-directory
path is a proven mechanism for the shape, not proof it produced these particular 496 rows — #968
stays open for that.

**Compilations in the UI**: The main `/albums` grid excludes compilations (`classification = 'album'` only). Compilations have a dedicated `GET /api/library/compilations` endpoint and a "Compilations" tab in the library view. "Various Artists" is hidden from the `/artists` list. Artist pages show an "Appears On" tab listing compilation albums where the artist has tracks (`GET /api/library/artists/:id/appears-on`).

## Search matching (tokenized + diacritic-insensitive)

The user-reported trigger — searching **"C. Tangana Ídolo"** returned individual **Songs** but no album card, even though the release is a clean, visible `library_albums` row (`classification='album'`, `hidden=0`) — was primarily a **search-matching** bug, not fragmentation or classification. `LibrarySearchProvider.search()` used to pass the _entire query as one `LIKE '%…%'`_ substring against each column, relying on `COLLATE NOCASE`. Two failures fell out of that (both **verified against the prod DB**):

- **Multi-token queries never matched.** "C. Tangana Ídolo" is not a substring of the artist (`C. Tangana`) _or_ the title (`Ídolo`) alone, and no column holds both → **0 album hits**. Typing the artist and album together (the natural query) always failed.
- **Accents were significant.** `COLLATE NOCASE` folds case but **not diacritics**, so "Idolo" (no accent) missed "Ídolo" and instead matched an unrelated "Idolo De Multitudes".

**Fix:** matching moved into JS (`tokenize` / `matchesAllTokens`, now in the shared `services/search-tokens.ts`). The query is **folded** (NFD → strip combining marks → lowercase, so "Ídolo"→"idolo", "niño"→"nino") and split into tokens; a row matches only when **every** token is a substring of its folded haystack (`name + artist` for albums, `title + artist + album` for songs). SQLite still does the cheap `hidden`/`landed_at` gating; the JS scan over the visible rows (a few thousand) is a few ms. This makes "C. Tangana Ídolo", "idolo tangana" (reordered), and "idolo" (un-accented) all resolve to the right album — matters for an accent-heavy (Spanish) library. The `/search` **"In your library"** album section (below) is what renders those hits.

**Every search surface now shares it (issues #706, #719).** Two lanes were still matching in SQL long after the fix above: the MCP agent's `search_library` (`routes/mcp.ts`) and the Library **Songs** tab's free-text `?q=` (`GET /api/library/songs`) — the latter sitting in the same file as the cross-type find bar, which already folded. Both used `LIKE ? COLLATE NOCASE`, and that collation is worse than "case-only": it is ASCII-only, so `LIKE '%AMÉRICO%'` misses `Américo` too. Both now route through `search-tokens.ts`. The Songs tab pays for it in paging — matching in JS means slicing in JS, measured on prod (16,253 landed songs) at ~40–55 ms against ~16–22 ms for the SQL version; if that stops being affordable the answer is a stored folded column with an index, not a return to ASCII matching. Two behaviour changes fell out and are asserted in `library.all-songs.test.ts`: per-token AND matching finds strictly more (a query matches across title/artist/album, not as one substring of one column), and a punctuation-only query (`%`, `...`) now matches **nothing** rather than needing a LIKE-wildcard escape. `nicotind/search-matching` is the gate that keeps a third lane from drifting back. → [quality-gates.md](quality-gates.md)

**Catalog lane shares the same matcher (the "La bifurcada" fix).** `CatalogService.search` (`catalog-search.service.ts`) scopes album cards to a matched artist when their own releases appear, but a **pure title search** (no artist matched) previously fell through to Lidarr's raw fuzzy `album.lookup` unfiltered. Lidarr ranks anything whose title _fuzzily_ matches, so a multi-word query with a rare second word ("La bifurcada") collapsed to the common first token and flooded the ALBUMS grid with unrelated "La"/"Là" albums — the second word looked _stripped_ even though nothing in our code splits the query. Fix: the fall-through now runs `filterAlbumsByRelevance(allAlbums, query)`, keeping only albums whose `title + artist` contains **every** query token (same folded, AND-semantics matcher extracted to `search-tokens.ts` and reused by `library-provider.ts`). Junk drops out; the network/folder acquisition lane still carries anything filtered. Unit-tested pure (`filterAlbumsByRelevance`) + as a `search()` regression.

## Fragmentation diagnostic

A **separate**, less common integrity problem (the search fix above already handles the reported Ídolo case): the same logical release split into multiple `library_albums` rows, or a full album that the grid hides. The detector (`services/library-fragments.ts`, `checkFragments`) is **calibrated against real prod data** so it stays a short, actionable list rather than a false-positive firehose — on the ~3.7k-album prod library it reports **4** clusters and **18** hidden rows (an earlier title-only / any-non-`album` design reported 23 mostly-false clusters and 1906 legitimate singles/EPs).

**Search-page surface — "In your library" album section.** The web's `/search` page used to render album cards only from the Lidarr `catalog()` lane (hidden for the **listener** role); `LibrarySearchProvider`'s `local.albums[]` was bound to nothing. `search.component` now owns a `libraryAlbums` signal populated from `res.local?.albums` with an "In your library" section above Songs, visible to every role. Click → `/library/albums/:id`. The provider selects `song_count` + `classification` (LIMIT 10→20) so EPs/singles render with a type chip + track count.

**Detector 1 — same release, artist-spelling variants (`detectDuplicateAlbums`).** The scanner already auto-merges rows whose artist _normalizes identically_ (`albumGroupKey` uses `normalizeArtistForGrouping`, which strips diacritics/case but **preserves punctuation/spacing**), so the only fragments that survive are punctuation/spacing variants: "La Konga" / "La K'onga", "Mr Gato" / "Mr. Gato". Detection groups by `normalizeForGrouping(title)`, **sub-clusters by an alnum-only artist fold** (`artistFold`), and flags a sub-cluster only when its rows share that fold but differ in raw spelling or artist id. Sub-clustering by folded artist is what keeps genuinely-different same-title albums apart — "Off the Wall" (Michael Jackson vs Pink Floyd), "Greatest Hits" (six artists) — which the old title-only grouping wrongly flagged. **Fix:** alias the spellings via Admin → Library → Artist identity ("merge into"), then rescan (`POST /api/library/sync`).

**Detector 2 — full album wrongly hidden from the grid (`detectHiddenByClassification`).** The grid's `classification = 'album'` filter drops singles/EPs _by design_, so flagging every non-`album` row is noise. A real defect is a row whose track count contradicts its class — decided by `contradictsTrackCount`, the **same predicate the curator uses** (`library-curator.ts`), so the report can never flag a row the corrector deliberately keeps (e.g. "Future Nostalgia" tagged `single`, 18 tracks). Also flagged: `classification = 'unknown'` and `hidden = 1` rows (both low-volume). Legitimately-short singles/EPs and compilations are **not** flagged. Each finding carries `songCount` so the UI shows the tell ("18 tracks, tagged single"). **Fix:** reclassify or unhide via the album row menu.

**Combined detector:** `checkFragments(db)` runs both detectors (plus the orthogonal one-track-per-title `checkMisSplitAlbums` from `library-audit.ts`) into one report shape consumed by:

- the **API endpoint** `GET /api/library/fragments` (admin-only — surfaced in the Admin panel as "Check fragmentation"),
- the **CLI script** `scripts/check-fragments.ts` (read-only; exit code 1 when any defect exists, so a scheduled run can alert),
- and unit-tested with the in-memory sqlite (`library-fragments.test.ts`).

**The CLI gate had never run in a Docker deployment.** Its local `expandHome` copy returned `''` for any path not starting with `~` instead of the path itself — one of 30 copy-pasted copies, and the only one that had drifted. With `NICOTIND_DATA_DIR=/data/nicotind` the data dir collapsed to `''` and the script exited `Database not found at nicotind.db`. It survived because local development uses the default `~/.nicotind`, which takes the other branch: the bug was reachable **only** with an absolute path, i.e. only in production. The helper now lives in `@nicotind/core` `utils/expand-home.ts` with tests and every script imports it (issue #306) — plus a `nicotind/shared-helpers` CI gate, since the drift had no way of being prevented while each script carried its own copy. First run against prod after the fix reported 4 duplicate albums, 19 hidden-by-classification and 6 mis-split — findings that had been unreachable the whole time.

### The two thresholds had to be made one (issue #314)

That first prod run is also what exposed a **permanent false-positive class**. The reporter flagged a `single` with >2 tracks; the curator's `contradictsTrackCount` (issue #315) deliberately trusts a catalog `single`/`ep` below **10** tracks, naming real maxi-singles by name — prod's "Alejandro" (8) and "Paparazzi" (7), which genuinely *are* singles with remixes. So three rows were reported as defects forever and correctly never fixed, which is how a diagnostic loses its operator.

The reporter now calls `contradictsTrackCount` instead of keeping a second opinion, and the two agree by construction. This is safe precisely because of what can *produce* a long single: the scanner's own heuristic only ever mints a `single` at <=1 track and an `ep` at <=6, so anything longer is **always** metadata-sourced — the exact case #315 decided to trust. Note the two files had also drifted to two constants both named `EP_MAX_TRACKS` with **different values** (6 in the curator, 7 in the reporter); only the curator's survives.

Measured on prod: hidden-by-classification **19 → 10** once #315's guard had rescanned, then **10 → 7** with this change. The remaining 7 are all genuine — DJ-pool watermark pollution (`djdownloadme.com`, `LOSERPOWER.ORG`, `ElectronicFresh.com`) and unresolved `unknown` rows.

### The report is actionable in-app (issue #314)

An operator-facing report whose only remedy is SSH surgery is not a product feature — every
self-hosted library accumulates the same defect classes, so the Admin fragments report now carries
its remediation inline (all curator-gated, each action refreshing the report so the operator
watches the list converge):

- **Duplicate-albums cluster**: a per-spelling "Merge into" button — for each other spelling it
  calls the existing `POST /api/library/artists/identity` merge (the human-gated
  `library_artist_aliases` path; nothing new server-side), which rescans synchronously.
- **Hidden row**: inline **Reclassify as album** / **Unhide** (the curator `manual_override`
  writes) and a two-click-armed **Delete** for the watermark-junk class (the same
  `DELETE /albums/:id` the album page uses — folder-first + share-rescan).
- **Mis-split cluster** — the one class that had no fix pathway at all:
  `services/fragment-remediation.ts` + two new curator routes. `POST
  /fragments/missplit-preview` lists **every** album sharing the cluster's normalized title
  (`missplitClusterMembers` — deliberately wider than the detector's singles-only clustering, so
  2-3-track credit-variant fragments are mergeable too) with a suggested target
  (`suggestAlbumArtist`: the dominant ≥3-track member's artist, else `Various Artists`); the
  curator **deselects false positives** before anything is written — a title-only cluster can sweep
  in different artists' albums that merely share a generic name (prod's "20 Grandes Exitos" is four
  artists' own best-ofs; the preview-then-select shape is the config-import dry-run discipline
  applied to tags). `POST /fragments/missplit-merge` then writes the unified `ALBUMARTIST` into the
  selected albums' **file tags** via `writeAudioTags` (VA merges also set the `COMPILATION` flag so
  `classifyFolder` recognizes the merged row; per-track artist credits are untouched — the
  scanner's albumArtist-groups/trackArtist-performs split is exactly why this works), audits, and
  rescans synchronously. A failed tag write is counted, never aborts the batch.

## Multi-genre support

**One song, many genres.** File tags are multi-valued in practice — multiple ID3 genre frames and `;`/`,`/`|`-joined strings ("Alternative Country;Alternative Pop;…"; a prod dry-run found 1,355/9,791 tagged songs with semicolon lists). The scanner keeps the FULL set: `ScannedTrack.genre` holds every frame (old single-string scan-cache rows remain valid input), `buildLibrary` runs each value through the pure `splitGenres` (`genre-split.ts`), writes the ordered set to **`library_song_genres`** (`song_id, genre, position`; position 0 = primary) and mirrors the primary into `library_songs.genre` for zero-breakage single-value reads. `library_genres` counts a song under **every** genre it has.

**`splitGenres` derives the alias canonicals once per alias table (#1386).** The `/`-split rule needs every alias *value* keyed and normalized (`canonicalDisplay`); it used to be rebuilt on every call, and `buildLibrary` calls `splitGenres` twice per track, so a full scan rebuilt the same map ~43k times. It is now cached in a `WeakMap` keyed on the `aliases` map object (`canonicalDisplayFor`) — `loadGenreContext` fills a fresh map before returning it and nothing mutates it after. On a replay of prod's DB, `buildLibrary` went 3.95–4.05 s → 1.29–1.32 s with a byte-identical result (sha256 of the whole `BuiltLibrary`); it is the bulk of the boot scan's synchronous block.

**Every genre reader must match that same set.** A reader that consults the mirrored
`library_songs.genre` when it means the full set counts genres it cannot list — that was #769,
measured at 397 of 764 prod genres opening to an empty page. The reader-by-reader table, the
`primaryGenreOnly` opt-in and the facet-count semantics live in
[genre-model.md](genre-model.md); add a row there when you add a genre reader.

**splitGenres rules (deterministic, unit-tested):**

- `;` `,` `|` always split; whitespace collapsed; case-insensitive de-dupe preserving order.
- `&` **never** splits (R&B, Drum & Bass, Melodic House & Techno).
- `/` splits **only when every side is a known genre** (library vocabulary ∪ aliases ∪ alias canonicals) — "Nu Disco / Disco" and "Pop/Rock" split; "Deep House / Vinyl" stays whole for the alias table.
- Display casing = the alias canonical, else the most common casing in the library (`buildKnownFromRaw` in-batch vocabulary merged under the db-loaded context so incremental scans behave like full scans).

**Genre aliases (`library_genre_aliases`, human-gated).** Everything the rules can't fix safely goes through propose→review→apply, exactly like artist aliases: `scripts/reclassify-genres.ts --propose` emits reviewable suggestions (junk drops like "Other"→'' — the genre goes NULL and the Lidarr enrichment refills it; punctuation/casing variant merges; **segmentations of no-separator concatenations** like "RockPunk"/"LatinWorld", see below; known-side extraction from unresolved `/` joins), `--apply` writes the rows, `--backfill` applies them to the stored sets immediately (else the next rescan does). Canonical may be a `;`-joined **list** (one alias → many genres) or `''` (drop). Side table — survives rescans; applied by `splitGenres` in `buildLibrary`, so messy files never need retagging.

**Concatenation segmentation (`segmentConcatenatedGenre`).** Mashed tags like `"LatinWorld"` or `"Tech-HouseDowntempoTechnoMinimal TechnoHouse"` match nothing but other identically-mis-tagged tracks, which starves radio's candidate pool — the root cause of the José Larralde incoherence (see [radio.md](radio.md) → "Case study"). The splitter walks the value **longest-known-segment first with backtracking**, so multi-word genres win over their own prefixes ("Soft Rock", not "Soft"), and matches the vocabulary **punctuation/space-insensitively** so a `Tech-House` fragment lands on the library's `Tech House`. Two rules keep it safe enough to propose:

- **Cuts only at an uppercase letter directly preceded by a letter or digit.** A space or hyphen protects a compound, so `Pop Rock` (781 songs), `Dance-Pop` (433) and `Singer-Songwriter` (237) can never be torn apart — this guard was added _after_ a dry run against the real vocabulary proposed exactly those splits.
- **Every segment must resolve to a known genre** (all-or-nothing, mirroring the `/` rule) and be ≥3 characters, so `BritPop`, `Neo-Psychedelia`, `Moogsploitation` and `RnBSwing` produce no proposal.

Still propose-only: `splitGenres` never segments at scan time, it only expands reviewed alias rows. Against the real 657-genre vocabulary this yields 10 proposals covering ~200 songs, with zero false positives.

**Backfill without a rescan (`backfillGenresFromAliases`).** A newly-applied alias would otherwise wait for a full rescan. The backfill re-runs `splitGenres` over each song's _stored_ set and `setSongGenres` on any that changed — idempotent, and rescan-safe because `buildLibrary` applies the same aliases anyway. This is the one genre write that legitimately **replaces** a primary instead of appending to it (the append-only rule below exists to protect _detected_ genres from clobbering each other; a human-reviewed alias re-minting `"LatinWorld"` → Latin/World is exactly the intended override).

**Scan-cache flush (one-time).** Pre-multi-genre cache rows stored only the first genre frame, so `applySchema` bumps a `scan_cache_version` marker and flushes `scan_cache` once — the next scan re-parses all files and recovers multi-frame extras. Never re-runs.

**Out-of-scan writes.** `setSongGenres(db, songId, genres)` (`genre-split.ts`) is the single mutation path outside the scanner (genre enrichment task, admin `POST /songs/:id/genre` — which accepts a `;`-joined list, `backfill-genre.ts`): replaces the join rows, mirrors the primary, refreshes the touched `library_genres` counts. File-tag writes always write the full set joined `"; "`. Consumers: filters match via `EXISTS` on the join table, radio scores `genreSetCloseness` over the sets (see [radio.md](radio.md)), recipe `where` fragments are rewritten by `expandGenreWhere` (curated-playlists.ts) so `s.genre LIKE …` sees every genre, and `GET /songs/:id` ships `genres: string[]` for the track-info sheet's chips.

**Container technical details.** `library_songs` carries additive `sample_rate` / `bit_depth` / `channels` `INTEGER` columns. The scanner reads them straight off `MMFormat` (`sampleRate` / `bitsPerSample` / `numberOfChannels`) in `parseTrack` — no DSP, the same cheap tag-read lane as `bit_rate` — and surfaces them on the `Song` type via `rowToSong` / `SONG_SELECT`. Unlike `bpm`/`key`/the perceptual features these are **purely file-derived**, so `persist()` overwrites them on every rescan (`= excluded.…`, no COALESCE preservation): re-reading the file is always at least as authoritative as the stored value, and there is no enrichment or curator write to protect. Lossy formats that report no `bitsPerSample` store `NULL` for `bit_depth`, so "lossless" is distinguishable from "unknown".


**Every route that serves a song to a player carries its credits (#1597).** The player links `song.artists` and falls back to the raw credit string with no links, so a route that forgets them shows `A/B` as plain text and a curator's split never reaches it. Radio and recent plays both did. `song-credit-contract.test.ts` fails on a `rowToSong` mapping with no `attachSongArtists` right after it; a stored poll snapshot and the admin duplicates report are its recorded exemptions.

**Multi-artist support**: Songs and albums can have multiple artist associations via join tables (`library_song_artists`, `library_album_artists`). Each link carries a `role` (`primary` or `featuring`) and a `position` for ordering. The parser (`artist-split.ts`) extracts featuring credits (`feat.`, `ft.`, `featuring`, `with`, `w/` — always, unconditionally) and detects primary-artist delimiters (`;`, `&`, `, `, `/`, `+`, `and`, `x`, `y`, `con`, `vs`). Semicolon is a known acquisition divider (it mirrors `genre-split`'s separators, and Soulseek/URL sources join co-artists with it) — like every delimiter it only splits when **every** part is a confirmed artist, so a stray `;` never mangles a name. Dash is intentionally **not** a delimiter (a real-library scan found only junk like `BUR - BUR`).

**Confirmation-gated splitting (the "works out of the box" fix).** Splitting is **conservative**: `splitArtists(raw, { confirmedArtists, canonicalWhole })` splits a compound into individual artists **only when every part is a confirmed real artist**, and otherwise keeps the string whole — so a band/duo name is never mangled. The old guard was the inverse and _self-defeating_: it added _every_ raw artist string (including the compound ones themselves) to a `knownArtists` set and kept a string whole only if the whole string was "known" — but a compound is always self-referentially present, so nothing ever split (verified against the real library: 105/10,476 songs had >1 artist and 49 of those were garbage `Bob Marley` + `Bob Marley & The Wailers` prefix pairs). The two sets are assembled offline by `loadSplitAuthority` (`artist-identity-store.ts`):

- **`confirmedArtists`** — every artist string that appears **atomically** (no delimiter, no featuring — `isAtomicArtist`) anywhere in the library, ∪ resolved members from the authority table below. A compound can never confirm _itself_. `buildLibrary` also folds in atomic names from the current batch (so a full scan is self-contained), and the caller loads the whole-library set from the DB (fixing the old per-batch incremental inconsistency).
- **`canonicalWhole`** — compound strings Lidarr/MB says are **one act** (bands/duos like "Wisin & Yandel"); kept whole even when both members are independently confirmed.

**Cached authority (`library_artist_identity`).** So the _synchronous_ scanner never makes a network call, split decisions are cached in a side table (like `library_artwork`, keyed on `artistIdFor(rawCompound)`, survives rescans/prunes): `decision` ∈ `single` (→ `canonicalWhole`), `split` (→ members feed `confirmedArtists`; a **user** split is also applied verbatim via `explicitSplits`, see below), `unknown` (recorded to avoid re-query, contributes nothing — library-only logic decides). It's populated by the **`artist-identity` windowed enrichment task** (Lidarr `artist.lookup`; see [library-processing.md](library-processing.md)) and seedable up-front by `scripts/resolve-artist-identity.ts` (dry-run default, `--apply`). **With no Lidarr the table stays empty and splitting still works** via library-atomic confirmation alone (e.g. "Charly García y Luis Alberto Spinetta" splits when both appear solo in the library). The Lidarr resolver (`makeLidarrArtistIdentityResolver`, `enrichment/tasks.ts`) widens the `single` decision past a strict exact match (issue #211): on a miss, it accepts a Lidarr hit whose `artistName` contains the compound as a whole-token subsequence AND has `albumCount > 0` (corroboration that the hit is a real MusicBrainz-established artist, not a stub the same-name hazard could match). The per-part check that drives `split` stays exact — the documented `ME`-style false positive is exactly the trap a subsequence widening would re-open for collaborators (a member named "ME" would otherwise token-match a long list of other artist names and corrupt the split authority).

**List credits need one confirmed name, not all of them (#1526).** A `;` or a bare `/` is a list far more often than a band name: spotDL writes artists as an ID3v2.3 list, the Opus conversion leaves `A/B` as plain text, and collaborators rarely appear solo. Requiring every part to be confirmed reached 580 of 1,922 songs on prod; requiring one reaches 1,813. So `splitArtists` tries `listCreditSplit` first, and `/` and `;` split once any name in the credit is a known artist. Three things keep real names whole:

- a `single` decision wins, so `AC/DC` stays one act even if `AC` were an artist;
- a slash between two-letter fragments is never a list (`AC/DC`, `Au/Ra`, `VE/RA`);
- with no known name the credit stays whole and goes to a human (`jointCredits`, decision `human`), which also protects `HUNTR/X`.

The list is cut first, so a member with its own delimiter survives (`Wisin & Yandel/ROSALÍA`) and splits further only if each of its parts is confirmed. `,` and `&` keep the all-confirmed gate, because `Medeski, Martin & Wood` and `Bob Marley & The Wailers` are real names. `confirmAtomicNames` stops a list credit confirming itself, while a slash name with no known side still may.

**What a split does and does not move.** Album ids stay put, because the album is still keyed on the raw album artist: a playlist file's `Gramatik/Luxas` keeps its album, and its compound row stays with `split_compound = 1` while the members take the links. `library_songs.artist_id` moves when the *owner* is the compound, to the compound's first artist, since radio counts a song under this id. The album's own `library_albums.artist_id` moves too, to the compound's **first known** member (owner ruling, #1804): *El Que Espera* (`Anitta/Maluma`) is owned by Anitta, and every member is credited through `library_album_artists`, so it lists under Anitta and under Maluma. The compound row then owns nothing, so the album floor hides it even where `split_compound` alone did not reach. `library_songs.album_artist_id` keeps the compound's id, which is what keeps that row through a scoped re-bucket: `refreshArtistRow` counts it as a reference, as a full scan does. A song on someone else's album keeps that owner: `Travis Scott/GloRilla` on a JACKBOYS album still appears on JACKBOYS' page.

**The file's own artist list (#1601).** A file can hold the credit as a list: an `ARTISTS` tag (Picard) or ID3v2.4 values. `artistFieldsFromParse` keeps it as `ScannedTrack.artistList`, and `buildLibrary` links those names over any guess from the credit's text, because the file states them. A person's decision still wins. The displayed `artist` and the song's owner do not change, so `KAROL G` still reads `KAROL G` while linking both artists. Listed names also count as known artists for the list rule.

ID3v2.2 and 2.3 keep one string, so music-metadata cuts it at each `/` and `common.artist` is only the first piece: `Hugo Fattoruso/Ruben Rada` reads as `Hugo Fattoruso`, and `AC/DC` as `AC`. That cut is not a list, so the text is put back and goes through the list rule like any other credit.

Rows cached before this have no list, and reading every file at once would be a heavy pass, so the `artist-list` task reads them at one batch per tick, about 16 hours for prod's library. It writes only `scan_cache`, never a file, and links change on the next full scan.

**An `unknown` never replaces a decision (#1607).** The identity task re-checks Lidarr weekly, and `unknown` only means it found nothing this time, so `upsertArtistIdentity` keeps a stored `split` or `single` and just marks it checked. A real answer still replaces the last one.

**Deploying the rule is the backfill.** A full scan runs at boot, so review `joint-credits-dry-run.ts` before merging any change to this rule. It builds from the scan cache with the real `buildLibrary`, writes nothing, and reports credit changes, album ids that would move, and curated artist rows that would go. It also lists every album the fold below would move (`albumFolds`, each with what a person attached to the row that goes) and every fragment a guard kept apart (`blockedFolds`, with the reason). Measured before this shipped: [joint-credits-dry-run-2026-11.md](measurements/joint-credits-dry-run-2026-11.md). It reads no file, so its input is the cache as stored: pass `--music-dir` to leave out rows for files deleted since the last scan, which a live full scan never sees. That only checks that each cached path still exists: a file on disk with no cache row, or tags edited since the last scan, are still not seen, and boot reads them, so its fold list can still differ. Before taking that copy, run a sync on the currently deployed version and let it finish, so the cache reflects the library; take the database and the music folder together, and redo the dry run on fresh copies if the library changes before rollout. Run it against that disposable copy before relying on it to approve the rule. For each fold it reports every row the fragment's files are stored under today, the duplicates selection drops included, one entry per row with what is attached to it (`removedRows`), so a row an alias has since mapped away is still named.

**Delimiter-less mash segmentation (`segmentConcatenatedArtist`, issue #212).** Some tag strings run several acts together with **no delimiter at all** — the prod case was `2 MinutosTruenoDie Toten Hosen` (three bands mashed). `splitArtists` only splits on real delimiters, so the mash stayed whole and any Lidarr lookup fuzzy-matched it to a junk artist ("2"). The fix is a direct mirror of the genre segmenter (`segmentConcatenatedGenre`): after the delimiter gate fails, `splitArtists` tries `segmentConcatenatedArtist(primary, resolveConfirmed)`, which walks the string **longest-segment-first with backtracking** and cuts **only at an uppercase letter directly preceded by a letter or digit** (a space or hyphen protects a compound, so `Die Toten Hosen` and `Wu-Tang Clan` have no legal internal cut). It splits **only when every segment is a confirmed real artist** — the exact same all-or-nothing discipline as the delimiter gate — so a real single act (`DaBaby`) is never carved up unless both halves are independently confirmed artists. Unlike the propose-only genre segmenter, this one **applies at scan time**, safe because of the confirmation gate; the resulting >1-primary compound is flagged `split_compound` and hidden from the artists grid (members become the tiles), reversible by an admin via the identity modal. **Garbage-artist provision guard (issue #212 direction 2).** The segmenter is confirmation-gated, so a mash whose members appear **nowhere else in the library** is deliberately left whole — and that whole string still reaches the Lidarr lookup in `resolveOrAddArtist`. (Measured on prod: the flagship `2 MinutosTruenoDie Toten Hosen` was in fact resolved by a **human** identity override, `source='user'`; replaying the shipped segmenter with that override removed returns `null`, because `Trueno` / `Die Toten Hosen` exist in no other tag. The segmenter is working as designed — this is the case it is designed to decline.) So `resolveOrAddArtist` now refuses to provision an uncorroborated hit rather than adding junk like `"2"`.

The policy lives in **`services/lidarr-confidence.ts`** (`corroboratesLidarrHit`) — one home for "is this Lidarr hit trustworthy?", rather than a service reaching into `enrichment/tasks.ts`.

**Why it is name-only.** The natural corroboration signal is "the candidate actually has albums", and the first draft used `albumCount > 0`. Measured against prod: **`/api/v1/artist/lookup` populates neither `albumCount` nor `statistics`** (they exist only on `/api/v1/artist`, the monitored-library endpoint). A guard built on it silently degenerates to bare string equality — precisely what re-breaks #211/#217. Replayed over prod's 365 existing discography links, that draft rejected **16**, including the flagship `Eduardo Miño` → `Luis Eduardo Miño Naranjo`. So corroboration is purely lexical and calibrated against real prod pairs.

**The algorithm** is a *junk filter, not a match validator* — on names alone it cannot adjudicate `teacha tom` → `Teacha`, and blocking a real artist costs a user their discography page, so it errs toward accepting. Checks run cheapest-first and short-circuit:

1. **Exact clean-key match** (`cleanArtistKey`: accent-fold, lowercase, strip *all* non-alphanumerics) — collapses `Tru La La` / `Trulalá` for free. Punctuation-only names (`!!!`, real in prod) clean to `''` and fall back to a punctuation-preserving fold.
2. **Coverage floor** (`MIN_COVERAGE` 0.34) — the decisive junk signal. `"2"` explains 3 % of `2minutostruenodietotenhosen`; the weakest legitimate prod drift (`NPR Music` → `NPR`) explains 37 %.
3. **Containment either direction** — canonical drift is overwhelmingly containment (`Eduardo Miño` ⊂ `Luis Eduardo Miño Naranjo`, `Zamy Juárez Abad` ⊃ `Zamy Juárez`).
4. **Banded edit distance** for spelling variants (`Riki` / `Ricky`), gated behind an 8-char floor so a distance-1 edit on a short name can't match (`ME`/`Âme`, `Telzen`/`Tenzen` are both distance 1 and both wrong).

> **Do not substitute Lidarr's `cleanName` for `cleanArtistKey`.** It is normalized under different rules — it strips English stopwords (`Bob Marley & The Wailers` → `bobmarleywailers`, `Agents of Time` → `agentstime`) — so mixing the two rejected *identical* names. Both sides must go through the same normalizer. Regression-tested.

`boundedEditDistance` is Ukkonen-banded with early abandon: an O(1) length-delta pre-check, a `2k+1`-wide band per row, and a row-minimum bail, giving **O(n·k)** instead of O(n·m) with two rolling rows and no matrix. Budget derives from the similarity floor, so `k` stays 1–7 for real names. Measured ~1.2 M evaluations/sec.

**No existing link ever regresses.** On an uncorroborated hit, if `artist_discography_links` already holds a link the service **keeps it** (refreshing `checked_at`) instead of throwing — a stale cache means the artist resolved before, possibly to a correct-but-name-unguessable canonical (`El Puma Rodriguez` → `José Luis Rodríguez`). The guard therefore only ever blocks **new** provisioning, which is the pollution #212 is about. Replayed over prod: 6 links are uncorroborated (all genuinely wrong matches — `ME`→`Âme` is the documented false pair), and **0 break**. Only when there is no prior link does it log a warning and throw `No confident Lidarr match for "<name>"`, which `routes/discography.ts` already surfaces like the neighbouring `Lidarr found no artist matching` throw.

**Not built — measured null result.** Issue #212 direction 3 proposed surfacing mash candidates in the fragmentation diagnostic (`library-fragments.ts`). Replayed over the full prod library (2 471 artists), a prefix-coverage heuristic — "a legal cut whose prefix is a confirmed artist" — produced **2 candidates, both false positives** (`CANNIBALE` → `CAN` + `NIBALE`, `MEDUZA` → `ME` + `DUZA`) and **zero** true positives. The looser "mash-shaped" screen (uppercase preceded by alnum) matches 196 unsplit names that are overwhelmingly legitimate (`ABBA`, `KAROL G`, `LCD Soundsystem`, `RÜFÜS DU SOL`). A diagnostic on either signal would ship as pure noise, so it was deliberately not built.

**Per-candidate segmentation (issue #860).** A mash joined to a third act by a *real* delimiter fell through both gates. The prod string was `J. BalvinDua LipaBad Bunny & Tainy`: ` & ` splits it into `J. BalvinDua LipaBad Bunny` + `Tainy`, the all-confirmed delimiter gate fails on the mash, and the fallback then segmented the **whole** primary — whose only legal cuts are inside the mash, so the tail `Bad Bunny & Tainy` has to be one confirmed artist and is not. `segmentEachCandidate` now runs the segmenter on **each delimiter candidate** instead, with the same all-or-nothing discipline: a candidate contributes its confirmed segments, or itself when it is confirmed as-is, and one candidate that is neither abandons the split and keeps the raw string whole. Segmentation is tried *before* the confirmed-as-is check because a mash is `isAtomicArtist` and therefore confirms itself (the same reason `segmentConcatenatedArtist` skips the whole-value cover). The old whole-primary attempt is kept as a fallback, so no split that landed before can be lost. A candidate in `canonicalWhole` short-circuits before segmentation, so the curator escape hatch reaches this path too — otherwise `Bad Bunny, MEDUZA` shreds into `Bad Bunny` / `ME` / `DUZA` the moment `ME` and `DUZA` are both confirmed artists, and the obvious repair (mark MEDUZA canonical) would not work.

**A 2-char segment must carry a digit (issue #1427).** Segments are at least 2 chars so `U2` stays splittable (`MetallicaU2`), but prod's only two segmentations were both false covers built on a *letters-only* 2-char piece: `IDEMI` → `ID` + `EMI` (live; `ID` is confirmed only because DJ-mix tracks use it as the "unidentified track" placeholder) and `AMEME` → `AME` + `ME` (latent). `isSegmentLongEnough` rejects those; a letters-only 2-char act (`MØ`, `YG`) run into a mash now stays unsplit, the conservative failure. Measured in [artist-segmentation-2026-09.md](measurements/artist-segmentation-2026-09.md).

**The safety evidence does not cover this population.** #212's null result — 2,471 prod artists, zero with a full confirmed cover — was measured over **whole artist names**. This change newly exposes the *delimiter-candidate* population: every piece of every compound credit in the library, which is a much larger and shorter-stringed set, and it has never been measured. Short confirmed names are what make a false cover possible. **Measured 2026-09-27** ([artist-segmentation-2026-09.md](measurements/artist-segmentation-2026-09.md)): the only segmentation live on prod was false (`IDEMI` → `ID` + `EMI`, #1427), and the only other cover in either population was also false (`AMEME` → `AME` + `ME`, latent). Both rest on a 2-character segment, while the known genuine mashes have no segment under 6 characters. The digit rule above removes both.

**Why the repair stops at the join rows.** #860 also asked a successful segmentation to rewrite `library_songs.artist` / `library_albums.artist` and re-mint the album id, so the mash's duplicate album bucket disappears. It still does not, and the missing piece is a *decision*, not a mechanism: the rewrite hook already exists (`aliasFix`, applied to `albumArtist`/`trackArtist`/`trackArtistOwner` immediately before `artistIdFor`/`albumIdFor`). `normalizeArtistForGrouping` does not reduce a compound to a member, so rewriting `albumArtist` to the joined display `Los Nocheros, Los Tekis` mints a *third* album id — the duplicate bucket is renamed, not merged. Merging needs one **owner** segment, and the segmenter returns N names with no basis to pick one: on prod `MalumaCosculluela` sits on a Maluma album (first segment) while `J. BalvinDua LipaBad Bunny` sits on Dua Lipa's (second). That choice is a human one and already has a path — `merge_artist` writes `library_artist_aliases`, `aliasFix` applies it before any id is minted, and `carryArtistCuration` moves the artwork/bio/genre override at the same site. One shape does have a basis to pick, and is merged at scan time: a compound whose member already owns an album of the same title (see **A fragment folds into the album it is a piece of**, below).

**The display is repaired at read time (#860, owner decision 2026-11-09).** A segmented album or song still carried its raw text (`Los NocherosLos Tekis`) in `artist`, so every tile showed the mash even though its credits had split. `attachAlbumArtists`/`attachSongArtists` now pass the response's `artist` through `unmashDisplay(raw, creditNames)`, which re-runs `segmentConcatenatedArtist` on each delimiter candidate against **that entity's own credited names** and puts `, ` back at each glue point (`J. BalvinDua LipaBad Bunny & Tainy` → `J. Balvin, Dua Lipa, Bad Bunny & Tainy`). A cut opens only between two credited names, so a credit that is not a mash comes back unchanged. The stored columns are never written: the identity pass and `loadSplitAuthority` read them raw, and rewriting them is the riskier option the owner declined.

The existing `artist`/`artist_id` columns on songs/albums remain as the primary artist for backward compat; the join tables provide the full multi-artist picture. Artist-detail and songs queries use `OR id IN (SELECT ... FROM library_song_artists WHERE artist_id = ?)` to include multi-artist associations. The API attaches an `artists` array (`{ id, name, role }[]`) to song and album responses via `attachSongArtists`/`attachAlbumArtists` (batch helpers in `artist-attach.ts`) — wired into `/artists/:id`(+`/songs`,`/appears-on`), `/albums`, `/singles`, `/compilations`, `/albums/:id`, `/songs/:id`(+`/similar`), `/random`, `/recent-songs`, `/genres/songs`, playlist songs, **and the unified-search `library-provider`**. The frontend renders linked names via `ArtistLinksComponent` (clickable `routerLink` per name; `&` for primaries, `feat.` prefix for featuring), used by the shared `TrackRowComponent` (search/genre/playlist/artist/album pages) + the album/artist headers. (Whole-card album-grid tiles and the queue-row buttons keep a plain string on purpose — an inner `routerLink` inside an `<a>`/`<button>` would nest interactive elements.) Backfill is a full rescan (`POST /api/library/sync`), which repopulates the join tables through `buildLibrary → persist` and prunes the old garbage links. `persist` **replaces** each rescanned song's `library_song_artists` set (delete-then-insert, full and incremental alike) rather than upserting into it: an upsert-only write kept a retag's superseded credit beside its successor (`090` next to `Bad Bunny`), visible in artist browse until a full scan happened to prune the old artist row, and never cleared if that row survived through another song (#1073).

**Acquisition→library artist cohesion (shipped).** Acquisition persists the canonical artist identity the moment a download is decided, so the scan that lands it already knows the artist — no background-window latency. `recordAcquiredArtistIdentity` (`artist-identity-store.ts`) writes (1) a `library_artist_identity` row `decision='single'`, `source='lidarr'` — the Lidarr canonical artist name is one act by definition, so a compound canonical like "Bob Marley & The Wailers" is instantly protected as `canonicalWhole` — and (2) the artist's MBID into `artist_discography_links` (keyed on the same deterministic `artistIdFor` id the scanner will mint; preserves any existing `lidarr_id`). Call sites, all best-effort try/catch beside the equivalent artwork write: the interactive `hunt-download` route (`routes/discography.ts`), and the shared unattended `acquireAlbum` core (`album-acquire.ts`, on the enqueued path) with the MBID threaded from the watchlist poller (`watchlist.artist_mbid`) and the auto-acquire sweep (Lidarr `artist.foreignArtistId`).

**Spelling-variant aliases (`library_artist_aliases`).** `artistIdFor` is a pure string hash, so "Snoop Dog" and "Snoop Dogg" mint two separate entities that never merge. The alias side table (`alias_norm` → `canonical_name`, survives rescans) fixes this _before_ ID minting: `buildLibrary` rewrites `trackArtist`/`albumArtist` **and each split-member credit** through `SplitAuthority.aliases` (loaded by `loadSplitAuthority`) before any `artistIdFor`/`albumIdFor` call, so variants collapse into one entity on the next rescan and the full-scan prune drops the orphaned rows. Alias pairs also feed the split-confirmation set (an MBID-matched variant is a confirmed real artist). Accepted trade-off: albums under an aliased-away spelling get new deterministic album IDs (their old per-album artwork overrides/stars are lost) — one-time, per merged variant.

**Alias derivation is human-gated — do not automate it.** `deriveMbidAliases` groups `artist_discography_links` by MBID and _proposes_ merging spellings that share one MusicBrainz id — but it deliberately does **not** run unattended (not in the `artist-identity` window task), because the MBID cache is only as trustworthy as its writer: `DiscographyService.upsertLink` stores Lidarr's **top fuzzy lookup hit** (`candidates[0]`) with no name verification. Verified against the real library: the only live MBID-equal pair was **"Âme" vs "ME"** — two different artists whose lookups fuzzy-matched to the same MusicBrainz id; an automatic merge would have corrupted the library. Flow: `scripts/resolve-artist-identity.ts --aliases` prints the proposals (dry run), a human reviews, `--apply --aliases` writes the reviewed set (`source='mbid'`); admin-driven merges write `source='user'` rows, which task/script writes never overwrite (`upsertArtistAlias` conflict guard).

**The grid lists artists with an album (#1526).** `GET /artists` requires `album_count > 0`. A guest credited on someone else's song keeps a working page, reached by its link or by search, but no tile. A member of a split album counts as owning it, so it keeps one.

**Split compounds hidden from the artist grid (`split_compound`).** After a collab splits, the compound entity still exists — `song.artist_id`/album grouping key the whole raw string for backward compat — which would leave a "Charly García y Luis Alberto Spinetta" tile in the grid _next to_ the two member tiles. `buildLibrary` flags every artist entity whose name resolves to >1 primary credit, `persist` writes it to the **scanner-owned** `library_artists.split_compound` column (deliberately separate from the user-curated `hidden`, which the scanner never touches), and `GET /api/library/artists` adds `split_compound = 0`. The row stays fully functional for direct navigation/search, member pages still list the collab album via the `library_album_artists` join, and the flag is recomputed every scan so it self-corrects when the split authority changes (e.g. a user later marks the compound one act). Zero-album artists with loose songs are untouched — they're real artists, not pollution (verified on the live DB: all 102 zero-album artists own ≥1 song).

**The other direction — a compound that could NOT split (`fragment_of`, issue #864).** `splitArtists` is all-or-nothing, so `Luciano Pavarotti, Herbert von Karajan` yields one primary credit, `split_compound = 0`, and a tile of its own right beside the base row that already represents the same music. The rule that hides it is a **signal, not a size threshold** (owner ruling, 2026-09-03): hide a fragment only when the base whose name it extends **owns an album with the same title key**. A threshold would have to sit inside the same measured 4→14 cluster gap the audit rule refuses to guess at, and would hide genuine two-way collaborations — five of the six clusters `fragmented_artist` found on prod are real. "The same album" is the same album *title key*, never the same album *row*: `albumGroupKey` embeds the artist, so a compound album artist always mints its **own** album row for the shared release, and the row reading could never fire on the shredded shape the rule exists for. A fragment is matched through its per-track credits as well as the albums it owns, because a credit-only fragment has `album_count = 0`.

`findRepresentedFragments` (`library-quality.ts`, pure — the caller pre-normalizes the title keys) decides it, `persist` writes the base artist's id into the scanner-owned `library_artists.fragment_of`, and `GET /api/library/artists` adds `fragment_of IS NULL`. The row stays reachable by search and direct link, the same contract `split_compound` has. Unlike `split_compound` this is **not** a `buildLibrary` per-batch value and cannot be: the signal is relational and an incremental scan sees only the touched tracks, so a batch-local computation would clear the flag for every fragment whose base is not in the batch (`artistStmt` writes `split_compound = excluded.split_compound`). `refreshFragmentFlags` therefore recomputes over the **whole** `library_artists` table at the end of every `persist`, after the prune, writing only the rows whose value actually changed. **Known blind spot:** a base that owns no album represents nothing, so a shredding whose base row is credit-only (on prod, `Sentimental Animals`) stays visible — the advisory `fragmented_artist` rule still reports it → [library-audit.md](library-audit.md).

**A fragment folds into the album it is a piece of (`planAlbumFolds`).** `fragment_of` hides the *artist tile*. The album row stays, so the library showed two albums with one title: `Vicentico – Vicentico 5` (10 tracks) and `Vicentico & Valeria Bertuccelli – Vicentico 5` (1 track), from one download whose track 2 carried the collaboration as its credit. The organizer now settles the album artist before a download lands (→ [download-pipeline.md](download-pipeline.md)), and this is the scan-time half: it heals the rows that were already split and covers files that reach the library without a job.

`planTrackFolds` reads every track's album identity **from the tags alone**, before overrides and aliases, and `planAlbumFolds` (`album-fold.ts`, pure) folds an album into another when all of these hold:

- its album artist is a longer credit that names the other's as a whole member (`memberOfCredit`: list sides and delimiter parts, never a substring, never a `feat.` guest), and both have the same title key;
- **exactly one** member owns such an album. Two owners is a choice, and a choice stays with a person;
- the compound is not recorded as one act (`canonicalWhole`, also through an alias: `Alpha & Beta → The Duo` with `The Duo` one act stays apart), and no album- or song-scoped override, and no album-scoped genre override, applies to the fragment. Each is how a person opts an album out, and a fold would otherwise dissolve the album a genre decision is keyed on;
- neither side is a loose single, whose "album" is its own track title;
- the fragment is the smaller piece, every one of its tracks is numbered, and it brings **no track number and no title the base already has**, nor two of its own on one number. Two copies of one title numbered differently both count, so the outcome does not depend on which copy is read first: the fold is blocked as ambiguous. A fragment fills gaps. Two real releases that share a title (`Ike & Tina Turner – Greatest Hits`, `Tina Turner – Greatest Hits`) both number from 1, so they collide and stay apart. Titles are compared with and without their bracketed qualifiers, so `Song (feat. X)` meets `Song`; Those slots and titles are counted per **final** album, against everything that is or could be stored there: every album that resolves to it (two bases a correction or an alias merge share it), every track a song-scoped correction moves into it (counted per file, so the order copies are read in does not matter), and every other fragment aiming at it, whether or not that one folds. When the destination has a canonical tracklist, a track no copy of which is indexed yet also claims the entry it matches there, the key selection groups it by, so two distinct titles that would collapse into one row block the fold. The answer therefore does not depend on the order fragments are taken in, and two fragments that collide with each other both stay apart. A base that is itself a candidate fragment is never folded into (`chained`).
- their years are not more than one apart, when both carry one. A lead single is often dated the year before its album.

A fold is applied in `resolveTags`, as if the fragment's files were tagged with the base album artist: `albumArtist` and the owner become the base, and `trackArtist` is untouched, so the song still reads `Vicentico & Valeria Bertuccelli` and no second artist row is minted. It is applied **before** the overrides, so a correction made to the base album carries the folded tracks with it, and before selection, so the tracks dedupe as one album. No file is written.

**A fold is relational, so a partial scan widens itself.** The poller reconciles one folder per tick. A batch holding only the fragment's folder would see no base and un-fold it; one holding only a newly landed base would leave a stored fragment split until the next full scan. `withFoldSiblings` adds the related stored albums, read from the scan cache. It works from the batch's **raw tags**, never the stored names, so a correction to the base (`Vicentico 5` → `Cinco`) does not hide it: each member of a credit gives the raw id it would own under that title, followed through aliases and corrections. It also adds a same-title album whose artist, or one of whose song credits, names a batch artist, which finds a fragment already folded into another owner's album. It reads every live file in those albums' folders, not only indexed ones, because a duplicate selection dropped still holds a track number the planner must see. It repeats on what it added, so every possible owner is in the batch and the unique-owner guard decides as a full scan would. `scanPaths`, `reconcileAlbums` and `rebucketArtists` all go through it, so each decides exactly as a full scan does. Marking the compound one act and re-bucketing un-folds it. One limit: discovery starts from stored song rows, so a same-title album that is on disk but not yet scanned is invisible to it, and a partial scan can fold what the next full scan keeps apart for having two owners; that full scan restores the split. A partial scan therefore never folds away a fragment whose album row carries curation (a star, a manual classification, artwork, user stars or an open curation flag): it blocks with `curated`, because the fold would drop that row and the full scan that restores the split cannot restore its curation. Only a full scan, which sees every owner on disk, decides that fold. **On incomplete evidence nothing is re-decided.** Any scan whose walk missed a folder (sibling discovery included), or that could list a file but not `stat` it, prunes no row for a missing file (an album a moved song leaves empty is still dropped, as on any scan), decides no fold, and leaves out of the build every track whose stored album differs from the one its tags alone make (`pinnedTracks`: a fold in effect, a correction, a retag), so each keeps its row and its destination. A missed folder can hide a fold's other owner, its base, or a file a prune would call missing, and a decision on partial evidence would move or delete rows. Files nothing has decided yet are still indexed, so a download that landed beside an unreadable sibling gets the catalog rows the acquisition seam counts on; the next complete scan decides its fold. A file that vanished before its `stat` (`ENOENT`/`ENOTDIR`) is simply gone and does not make the evidence incomplete, but only while the music root exists: with the root missing, every path counts as unread, so a re-bucket against an unmounted share reports `complete: false` instead of a rebuild it never made. Any other `stat` error makes the evidence incomplete. The same holds for a subfolder whose `readdir` fails with `ENOENT`/`ENOTDIR` (a stale stored sibling folder that was deleted), but only while the music root exists: a missing root, such as an unmounted share, stays a failure and prunes nothing. **One contract for every write path (#2123).** `scanFullNow`, `scanPaths`, `reconcileAlbums` and `rebucketArtists` decide none of this themselves. `assessEvidence` turns what a path read and what it failed to read into one `Evidence` value: the tracks to build from (pinned ones removed), the build options (`foldsOnly` on incomplete evidence, `curatedRows` on any partial scan), whether the evidence is complete, and whether a row may be pruned. Each path builds from that value alone and writes through `persistEvidence`, which derives `persist`'s flags. `prune` is a complete full scan only, because it also selects the whole-table mode; an incomplete full scan persists like an incremental one. On incomplete evidence, a built album that still holds a song the build left as stored merges its links instead of replacing them, so a credit only that song carried is not dropped; a complete build replaces them, so a retag still clears a stale credit. `library-scanner.evidence.test.ts` runs every failure scenario through every path, with each expected outcome derived from the scenario's completeness and the path's declared scope and pruning. A new path or rule is checked by that table, not left for review to catch. A re-bucket clears album-artist links only for albums holding no stored song it left unrebuilt (unread, unstatable or pinned), and returns `complete: false`; the curation routes pass that on as `rebuilt: false`, so a saved decision is not reported as a rebuilt catalog. The stored decision reaches the pinned rows at the next complete scan. Each operation keeps its own failure record, so a full scan running meanwhile cannot hide them. **What a scoped reconcile may prune**: rows in the albums its requested files resolve to, both folded and as tagged, read before selection, so an album whose every requested file lost to a copy in another folder is still checked; outside the requested folders, only rows of an album those files own unfolded. Folding a requested fragment into its base does not hand the reconcile the base's other folders, and an album pulled in only to plan folds is never a target.

**What a fold does not carry.** Song ids are path-derived, so plays, playlists and song-scoped overrides are untouched, and a download card's "View N albums" reads `library_songs.album_id` and corrects itself. What a person attached to the *fragment's album row* is not moved to the base: its star, a manual classification, an artwork override, open review flags. That is the same accepted loss as an alias merge, and the dry run names each such row so it is a decision rather than a surprise. `findSameAlbumKeepers` resolves each unindexed file to the album a full scan would put it in (`planLibraryFolds`, shared with `buildLibrary`: folds planned over the live files' cached tags, never a row whose file is gone, then aliases and corrections), and takes a keeper only from that album, in any folder; indexed songs are placed by the same resolution, never by the album id an earlier scan stored. It only covers files with cached tags: a file never scanned has no cache row and is reported as an orphan even when its album holds the track. The audit passes its disk walk, so an indexed row whose file is gone neither shapes a fold nor serves as a keeper. A blocked fold, a song-scoped override and a corrected base all resolve as the scan does, rather than by guessing from the file's folder. The dry run reports, for each fold, every row the fragment's files are stored under today (`removedRows`, falling back to `fromRowId`, the unfolded id after aliases, when none is stored) and where its tracks were built (`landsIn`, after the base's corrections).

**User-fixable splits, merges & renames (shipped).** Admins can correct any wrong identity decision; a user decision is the highest authority and permanent. `POST /api/library/artists/identity` (admin) accepts four shapes — `{rawName, decision:'single'}` (keep the compound as one act), `{rawName, decision:'split', members:[...]}` (force-split, ≥2 members — `loadSplitAuthority` turns a `source='user'` split into an `explicitSplits` entry that `splitArtists` applies to that exact compound with no delimiter or member confirmation needed; before #1520 it only *confirmed* the members, so a compound the lexical pass cannot see, like the unspaced-slash "Gordo/Feid", was stored, answered `200`, and never split), `{rawName, mergeInto}` (spelling-variant alias onto a **different** artist), and `{rawName, rename}` (fix this one artist's own spelling/name) — then re-buckets the named artists **synchronously** (see **Scoped re-bucket**) and returns `200` once the change has landed — or `422 { error, applied: false }` when reading the library back shows it did not (`verifyIdentityApplied`), so the UI never shows success over an unchanged library (#1520) — instead of racing a background job (the old fire-and-forget `202` gave no feedback). Both `mergeInto` and `rename` reuse `library_artist_aliases` (`source='user'`), which `aliasFix` applies to every credit's display spelling **before** `artistIdFor` mints the id — both **allow** an equal-normalized target, because an accent/case-only fix (e.g. "Los Áutenticos Decadentes" → "Los Auténticos Decadentes", both normalizing to the same id) is exactly the point — same id, corrected display. `mergeInto` used to reject that shape as a no-op merge; measured on prod it was **12 of the 13** real duplicate identities in the 2,000 most recent tracks, so it now routes to the rename path and reports `kind: 'renamed'` rather than refusing (issue #707, → [mcp-agent.md](mcp-agent.md)). Only a **byte-identical** target is refused, which is a true no-op. A `rename` whose normalized form differs mints a new id (a genuine rename, e.g. "[traditional]" → a real name). Precedence is enforced twice: `upsertArtistIdentity`/`upsertArtistAlias` conflict guards mean a background (lidarr/mb/library) write can never overwrite a `source='user'` row (only another user decision can), and `pendingArtistIdentityRows` excludes user rows regardless of TTL so the window task never re-resolves them (same contract as `library_metadata_overrides`: user confirmation is canonical, survives rescans). UX entry points, both admin-gated and both opening the shared `ArtistIdentityModalComponent` (radio _one act / separate artists / rename this artist / same as another artist_, member chips + rename field prefilled by the client-side `splitArtistParts` mirror of `splitOnDelimiters` — server re-validates): the artist page header's pencil button (`data-testid="artist-identity-fix"`) and the track-info sheet's "fix" link next to the artist line (`data-testid="track-artist-identity-fix"`), which acts on the song's **raw tag artist string** and so covers compounds without their own artist page.

**Post-fix navigation + cache invalidation (the change wasn't showing up).** The route returns `{ ok, resynced, kind, artistId }` where `kind ∈ 'renamed'|'merged'|'single'|'split'` and `artistId` is the deterministic id the scanner minted for the resulting name (`null` for a split, which hides the compound and has no single destination) — the web bundle can't run `artistIdFor` itself, so the server must hand it back. The modal emits that result on `saved`; hosts navigate deterministically instead of blindly bouncing to the grid: rename/merge/single → the resulting artist's page (a merge lands on the target artist, as it should), except an **equal-normalized** rename (same id) → `loadArtist(id)` **reloads in place** since Angular won't re-run the route for an unchanged URL and the corrected name would otherwise stay stale; a split → the artists grid. Two prior bugs this fixed: (1) the client-cached artists/genres lists (`createCachedObservable`) were **never invalidated** after an identity change, so the grid kept showing the old name — `fixArtistIdentity` now `tap`s `invalidateLibraryReads()` on success; (2) the **track-info sheet ignored `saved` entirely**, so a rename/merge from there refreshed nothing — it now navigates to the resulting artist (or grid) and closes. The artist-page genre modal keeps the same id, so it has its own `onGenreSaved` that reloads in place rather than navigating.

---

## Genre overrides (curator-correctable genres) — issue #187 task A3

**The problem.** Genre enrichment could only ever _append_ (`appendSongGenres`), so a wrong **primary** genre was unfixable: the primary is `library_song_genres` position 0, mirrored into `library_songs.genre`, and it is what the radio scorer leans on. José Larralde — Argentine folk — sat at primary `Latin`, so his radio surfaced Shakira and Enrique Iglesias.

**Why a side table and not a `genre_source` column.** The obvious per-song-column shape does not work here. `persist` **deletes and rebuilds every rescanned song's `library_song_genres` rows from the file tags** ("Replace (not merge) each rescanned song's genre set"). `library_songs.genre` is COALESCE-preserved, but the join rows — the multi-genre set `genreSetCloseness` actually reads — are not. Under the old design, enrichment survived a rescan _only_ because it mirrored the merged set back into the file tag; if that tag write failed (read-only file, unsupported container, permissions) the enrichment was silently reverted. Overrides therefore live in a side table applied at scan time, like `library_genre_aliases`/`library_artist_aliases`. **This inverts the durability contract: the DB is authoritative and the file-tag mirror is now best-effort, not load-bearing.**

**`library_genre_overrides`** — `(scope, key)` primary key, where scope is `artist` | `album` | `song`:

| scope    | `key`                                 | why                                                          |
| -------- | ------------------------------------- | ------------------------------------------------------------ |
| `artist` | `normalizeArtistForGrouping(name)`    | matches `artistIdFor`'s input; move-proof                    |
| `album`  | `albumGroupKey(albumArtist, album)`   | edition-collapsing; matches `albumIdFor`'s input; move-proof |
| `song`   | the song id (`sha1("song:"+relPath)`) | **not** move-proof — the exception, not the default          |

Rows are keyed **at the granularity the source provides** (MusicBrainz gives genres per release-group, Lidarr per artist, the Essentia audio-inferred fallback per track — see "Audio-inferred genre fallback" below), so one row fixes every song it covers and is inherited automatically by tracks downloaded later. `genres` is a `;`-joined ordered list, primary first; `''` suppresses every genre (junk drop, same convention as a `library_genre_aliases` empty canonical).

**The `song` scope's "not move-proof" is a real hazard, and every id-remint site must repoint (issue #856).** A file move re-mints the song id, and the code deleting the old `library_songs` row used to do so with nothing repointing the override keyed on it first — measured on prod at **290/953 (30%) of song-scope overrides orphaned**, 173 of them curator `mode:'replace'` decisions. Three sites delete or re-mint a song id and all three now carry the row across: `scanFull`'s prune (`repointGenreOverridesBeforePrune`), the incremental `pruneAlbumOrphans` (the download seam, per doomed row via `repointGenreOverrideForSong`) and `transcodeLibraryToFormat` (which knows both ids outright). Fixing only the full scan left the fix unreachable — the incremental path runs first and deletes the row before any full scan can see it. See [cache-invalidation.md](cache-invalidation.md) "Genre overrides survive a song-id change" for the full mechanics and for why the prod orphan *count* cannot be the close criterion. **A repoint is not a cure for the loss mode it compensates for**: where the file was *replaced* rather than moved (a re-encode), the tag mirror carries nothing to restore either, which is why a failed tag-mirror write is surfaced to the curator instead.

**Merge semantics differ by source, and this is load-bearing.** `applyGenreOverride` (pure, `genre-overrides.ts`) resolves `song > album > artist` — the most specific scope wins outright, scopes are never merged with each other — then:

- **A curator row carries an explicit `mode`** (`replace` | `append`, issue #260) — the combine rule is the curator's call, because neither answer is right for every artist and the code cannot tell the two cases apart:
  - **`replace`** is needed when the tag genres are broad and wrong. `genreSetCloseness` is a position-blind **MAX** over every genre pair, so leaving one broad genre in place keeps scoring 1.00 against everything in it and completely masks the correction. Measured: overriding Larralde to `Folclore;Chacarera` while retaining his `Latin` tag still surfaced Enrique Iglesias and Babasónicos at genre 1.00 — his rows carry exactly `Latin` + `World`.
  - **`append`** is needed when the tag genres are specific and right, and it is the **default**. Measured the other way on prod: an artist-scope replace on Ana Tijoux flattened 34 songs (Hip Hop / Trip Hop / R&B / Alternative Rock per track) onto one 8-genre list. Replacing is the destructive option, so it is never what an unspecified request gets.
- **automated sources prepend and keep the rest**, correcting the primary without destroying what the file carried — the right trade-off when a machine picked the genres.
- **`mode IS NULL` = the pre-#260 rule** (`source='user'` replaces, automation prepends). The column is deliberately nullable with no default and is *not* backfilled: an existing row must keep the semantics it was applied under, or every curator decision ever made silently changes meaning.

**Review queue is a `status` column (`applied` | `pending` | `rejected`), not a review file.** `reclassify-genres.ts` is the wrong precedent to copy: it grades a 66-row _vocabulary_ once. The closer precedent is `library_artist_identity` — per-entity human decisions carrying `source`, where `source='user'` is permanent and automation never overrides it (enforced in `upsertGenreOverride`). The decisive reason is that a file flow **has no memory of rejection**: re-running `--propose` over 2,474 artists would re-propose everything already declined. `--out`/`--apply <file>` still exist as transport for bulk editing; the table is the state.

**Applying without a full scan.** `backfillGenreOverrides` re-applies every applied override to the stored genre sets, the same role `backfillGenresFromAliases` plays for aliases — a full scan of a large library is minutes for what is otherwise an instant edit. Measured 464 ms across 14,469 songs. It computes keys with the real `albumGroupKey`/`normalizeArtistForGrouping` (a SQL `LOWER()`/`TRIM()` approximation would miss every diacritic case and silently no-op). The artist-genre route calls it before the synchronous rescan; a **reset** needs the rescan, since the backfill can only add an override's effect, never undo one.

**Artist genre editor is hidden (2026-10-21, #1522).** The header button is gated behind `ArtistDetailComponent.genreEditorEnabled = false` until the editor is redesigned: on a phone its title and close button sat under the app header, and the user found the radar + append/replace explanation hard to follow. Everything below still works and is unchanged — the component, the `/api/library/artists/:id/genre` routes, the MCP genre tools (`set_song_genre`, `set_genre_alias`) and existing overrides. To bring it back, flip the flag and re-enable the `genre-radar.spec.ts` modal tests. What a redesign should settle first: one obvious action (most corrections are "this artist is X", not a multi-genre list), and whether the before/after radar earns its height on a phone.

**UI (hidden, see above).** Artist page header, beside the identity pencil: `data-testid="artist-genre-fix"` opens `ArtistGenreModalComponent` (`requireCurator`). It shows the genres currently in effect **with their provenance** ("from file tags" / "set by you" / "from musicbrainz") — the cue that makes a wrong genre obvious — a `;`-separated editor with a live primary-first preview, and an **Add to existing / Replace existing** choice (`data-testid="artist-genre-mode"`, defaulting to add) that spells out the trade-off at the point of decision. The modal prefills the radio from the stored `mode`, reading a legacy `NULL` as `replace` so it shows what is actually in effect rather than the new default. `POST`/`DELETE /api/library/artists/:id/genre` write `source='user'`, `status='applied'`, the requested `mode` (`append` unless `replace` is asked for), re-bucket the artist synchronously (same choice as the identity route: immediate feedback), and `recordAudit`. Song scope is reachable via `POST /api/library/songs/:id/genre` with `mode: 'replace'` (default stays `append`, so existing callers are unchanged). **Album-level UI is deferred** — the data model and `resolve-genres.ts` support album scope already.

**Client cache invalidation (issue #210).** Because the route re-scans synchronously, the client-cached `getArtists()` / `getGenres()` lists become stale the moment a curator saves or resets an artist-genre override — the Genres tab keeps showing the old aggregate counts. `LibraryApiService.setArtistGenre` / `clearArtistGenre` `tap` `invalidateLibraryReads()` on success, mirroring the fix on `fixArtistIdentity` (same cache-staleness class; the genre path was the one left out). Pinned by `library-api.service.spec.ts` tests that prime the cache, flush a save/clear, and assert the next read re-hits the network.

**A reconcile gap fixed alongside.** `reconcileAlbums`'s `buildLibrary` call passed neither the genre context nor the overrides, so an album reconcile rebuilt genre sets from raw tags — reverting reviewed **aliases** as well as overrides for the touched albums until the next full scan. Both are now passed.

---

## Trusted-metadata genre (MusicBrainz) — issue #187 task A1

`scripts/resolve-genres.ts` (`--propose` / `--apply` / `--status` / `--reject` / `--reconsider` / `--revert`) resolves genres **by MBID only**, never fuzzy-by-name, writing proposals into `library_genre_overrides`. MBIDs are persisted first in `library_mbids` (`(scope, key)`, side table for the same prune-survival reason as above; `upsertMbid` keeps the better-sourced id so a fuzzy `mb-search` can never downgrade one read from a file tag).

**Resolution is album-first.** Measured on the prod library (2026-07-23, 25 sampled artists owning genre-less songs):

| source                               | artists resolved                                 | songs fixable                           |
| ------------------------------------ | ------------------------------------------------ | --------------------------------------- |
| Lidarr artist genres                 | 2 / 25                                           | 60 / 1,946 (3%)                         |
| MusicBrainz **artist** genres        | 2 / 25                                           | 60 (byte-identical — Lidarr proxies MB) |
| Spotify artist genres                | 0 — API requires a premium sub for the app owner | 0                                       |
| MusicBrainz **release-group** genres | 8 / 12                                           | 371 in that sample alone                |

So artist-level lookup buys ~3% and **Lidarr is not an independent source**; release-group level covers ~6× more and is far more specific (`chacarera`, `cumbia`, `progressive house` vs a flat `Latin`). Do not re-litigate artist-level-first — this is the same kind of recorded null result as the radio embedding weight.

**The confidence gate exists because of a real false pair.** An exact-name Lidarr lookup for "Emilia" (Argentine, 26 songs) returned the _Swedish_ Emilia, genre `hip hop`. Exact name equality is therefore not sufficient to auto-apply:

| resolution                                                                                       | confidence | status    |
| ------------------------------------------------------------------------------------------------ | ---------- | --------- |
| MBID from the file's own tags                                                                    | 1.0        | `applied` |
| album: artist **and** album title match                                                          | 0.8        | `applied` |
| artist: exact name **and** ≥1 library album title corroborated in the candidate's release groups | 0.8        | `applied` |
| exact name only, uncorroborated                                                                  | 0.5        | `pending` |
| fuzzy / top-hit                                                                                  | 0.3        | `pending` |

`verifyGenre`'s existing `hits[0]` fallback is exactly the uncorroborated path and must never feed an auto-applied override. **Empty MB genres produce no row at all** — not a `pending` row — or the queue fills with thousands of empty non-decisions.

**What A1 cannot do.** MusicBrainz has _no_ genres for José Larralde at artist level and only 3 of 25 release groups carry any. The Larralde case is closed by a **user** override, not by A1; A1's realistic yield on this library is a few hundred songs. The remaining lever, if that disappoints, is a folksonomy source (Last.fm / Discogs) with much better Latin coverage — deliberately not built, since #187 prefers curated genres over folksonomy tags.

---

## Audio-inferred genre fallback (Essentia) — issue #187 task A2

Fills the 13% of the library (1,946 of 14,469 landed tracks, measured 2026-07) A1 cannot touch at all — songs with **no genre from any tag/MusicBrainz/Lidarr source**. The `genre-audio` enrichment task (`services/enrichment/tasks.ts`) runs the sidecar's `genre_discogs400` classification head (`docs/audio-ml-enrichment.md` "D6") on the same EffNet embedding `audio-features` already computes, and writes a confident hit as `library_genre_overrides` `source='essentia'`, `scope='song'` — the first real writer of that source (reserved by a doc comment in `genre-overrides.ts` since PR #188/A3).

**Strictly a fallback, never a primary source.** The task's pending predicate requires `genre` to have already tried and ledgered the song as unresolved (`EXISTS (... task = 'genre')`) — without that, an audio-only guess could win a race against the authoritative MusicBrainz/Lidarr source for a song `genre` simply hasn't reached yet, since writing a genre clears `library_songs.genre` and permanently removes the song from `genre`'s own pending set. See [library-processing.md](library-processing.md) for the full task predicate and ledger behavior.

**One analysis, not two (#1312).** The sidecar's `/analyze` returns the genre head's answer alongside the features and embedding, and the `audio-features` task used to discard it — so `genre-audio` decoded and inferred the same file a second time. `audio-features` now stores it as `library_embeddings.genre_json`, and `genre-audio` reuses it (`storedGenrePrediction`) when the row's `file_size` still matches the song, asking the sidecar only when there is none or the bytes changed. A stored `null` (a sidecar build without the genre head) is not reused, so the task behaves exactly as before for it.

**Confidence-gated.** A hit below `NICOTIND_GENRE_AUDIO_CONFIDENCE` (default 0.5) is ledgered via `NoConfidentResultError`, never written — this fallback is deliberately weak on regional genres (Chamamé/Argentine folclore is exactly the case A1 can't close either), so a low-confidence guess must stay auditable-and-reversible rather than silently poisoning `genreSetCloseness`.

**Combine semantics inherit the automated-source rule above** (line 137): `essentia` prepends the inferred genre and keeps whatever tag genres the song already carries — it does not replace, and per `upsertGenreOverride`'s permanence contract it can never overwrite an existing `user` override.

---

## Native streaming + cover art

`streamingRoutes` (`packages/api/src/routes/streaming.ts`) serves `GET /api/stream/:id` straight from disk via `Bun.file` with HTTP `Range`/`206` support (path looked up from `library_songs.path`, traversal-guarded under the music root). Optional **ffmpeg transcoding** is gated by admin streaming settings (`streaming-settings.ts` in the `app_settings` table; `transcode.ts` spawns ffmpeg, probing availability once). Two client requests override `transcodeEnabled`, because the alternative is not the original file but something worse: `?vocals=off` (the karaoke mute) and **`?noOgg=1`** (#1254) — an `<audio>` element that cannot open the Ogg container (Safari below iOS 18.4 / macOS 15.4) gets its **Ogg sources only** converted, to mp3 when the chosen format would have been Opus. The web decides with a capability probe, never a user-agent sniff (`probeOggOpus`, `ServerConfigService.oggUnsupported`), and says so once per device, and again at the point of failure — see [opus-library-conversion-plan.md](opus-library-conversion-plan.md) "The iOS floor".

`GET /api/cover/:id` resolves a **manual artist override first** (see "Artist images" below), then **canonical artwork** (see below), then folder art (`cover.jpg`/`folder.jpg`/…), then embedded art, caching extracted/fetched images under `dataDir/cover-cache`. For an **album** id with no canonical art, the disk fallback picks the album's **first track** (`ORDER BY disc, track`) as the representative — _not_ an arbitrary `LIMIT 1` row — so the album shows track 1's folder cover (the real album art) rather than a wrong thumbnail from a mislabeled sibling file.

**Artist ids never fall back to a track's album art.** `resolvePath` has _no_ `artist_id` branch: an artist id (a distinct sha1 namespace, never matched by `album_id`) with no override and no canonical poster resolves to **404**, so `CoverArtComponent` shows the neutral initial-on-gradient tile. A representative track's cover is a _wrong_ face for an artist (often an old/misleading release) — worse than the clean placeholder.

Successful cover responses carry `Cache-Control: public, max-age=86400` (a versioned `v=<cover_rev>` URL gets `private, max-age=31536000, immutable` instead — see [cache-invalidation.md](cache-invalidation.md#cover-identity-travels-with-the-entity-1666)) so the browser caches them and navigation stops re-requesting every tile — the connection-pool pressure that otherwise stalled album pages. The remote canonical fetch (`fetchRemoteCover`) is bounded by `AbortSignal.timeout` (6 s) so a slow/dead Lidarr URL can't hang a request (and a browser connection slot); on timeout it falls through to on-disk art. Negative (artless) results are still short-circuited by the module-level `noArtCache` (10 min TTL, `services/cover-negative-cache.ts`).

**The cover's identity is `coverRev`, not just the id (#1666).** Because a cover URL is cached for a day and built from the id-stable `coverArt`, a changed image needs a changed URL. `library_albums.cover_rev` / `library_artists.cover_rev` are bumped by `bumpCoverRev` (`services/cover-rev.ts`) from the service-layer art writers — `setArtwork` on a new URL, `deleteArtwork` when a row went, the artist-override writers when the bytes change, `applyAlbumCover` (picker, embedded-art pick and the `PUT /albums/:id/cover` upload, which is its `upload` mode), and the identity moves that carry art onto an existing album or artist (`metadata-fix` merges, `carryArtistCuration`). The bump evicts `noArtCache` and emits `artwork.changed {changes: [{kind, id, rev}]}`; the DTOs carry it as `coverRev` (a song carries its album's). Full writer list and what it does not cover yet: [cache-invalidation.md](cache-invalidation.md) "Cover identity travels with the entity".

**On-disk art is cached by source, not by id (#1310).** The scanner gives every song `coverArt = <songId>`, and the cache used to key on that id — so a 12-track folder-art album stored its one image 13 times (each song plus the album), plus up to five sizes each, and the orphan prune could never reclaim the copies because every owner was alive (prod: 3.6 GB). The image is now stored once as `d_<sha1 of its bytes>` (+ `d_<sha1>@<size>`), and each song/album id keeps a tiny `<id>.ref` pointer `{ stamp, key }` (`services/disk-art-cache.ts`). The **stamp** is `kind|path|mtime|size` of the source `extractCover` would pick — the album folder's image when `folderArtBelongsToAlbum` says the folder is one album's (#978), else the audio file itself — so a request costs a stat and a pointer read, never a picture read or a hash; only a new id or a moved stamp reads and hashes the source. Content hashing keeps an album whose tracks carry *different* embedded art per-track correct, and lets identical art share a file. Measured on the test fixture: 13 ids × 3 variants = 39 files before, 3 after (13×, i.e. track count + 1). Folder art is still copied into the cache rather than served in place — once per album now, so the copy no longer costs anything worth the path-confinement risk.

Invalidation needs no per-id bookkeeping, because a stale answer can only come from a pointer:

| Change | What makes the next request right |
| ------ | --------------------------------- |
| folder image replaced (upload, cover from track, a new download) | its mtime/size move the stamp for every song **and** the album — previously only the album id was purged and song ids kept the old image |
| tags rewritten (metadata fix, enrichment) | the audio file's mtime moves the stamp |
| folder image appears/disappears, folder becomes a bucket | the chosen source changes, so the stamp does |
| `purgeDiskArtCache(id)` (album cover set, artist override removed) | deletes `<id>.ref` (plus legacy `<id>` / `<id>@size` files); the shared `d_` image is left, as it is never stale for the ids still pointing at it |
| `clearCoverNegativeCache(id)` / `clearAlbumCoverNegativeCache(db, albumId)` | unchanged — the negative cache is still keyed by the requested id, so an album cover change evicts the album id and all of its song ids (#1336); `bumpCoverRev` calls them, so every rev bump evicts (#1666) |

`GET /api/cover/:id?embedded=1` is a special mode that serves **only** the file's embedded picture — skipping both canonical and folder art — for a _song_ id, cached under a distinct `<id>~emb` key. It backs the Fix-metadata cover picker (so a user can preview/choose the artwork baked into a specific track); extraction is the shared `extractEmbeddedPicture` (`services/cover-sources.ts`), which the normal `extractCover` also delegates to for its embedded fallback. See [metadata-optimize.md](metadata-optimize.md) "Cover picker".

The album/EP **detail track list omits the per-track thumbnail** (every row shares the album cover): `TrackRowComponent`'s `showCover` input is `false` there, cutting ~12–20 identical cover requests per page. Mixed-album lists keep it `true`.

**Sized thumbnails (the "covers load super slow" fix)**: the cover route used to serve the _full-resolution_ source image for every slot — a multi-MB album cover shipped to render a 40px player thumbnail — because it ignored the `size=` the web already sends. It now snaps `size=` to a small bucket set via `bucketCoverSize` (`services/cover-thumbnail.ts`, `{40,80,160,320,640}`; absent/over-max ⇒ original) and serves a resized **WebP** (`resizeCover`, lazy `import('sharp')`) cached at `<baseKey>@<size>.<ext>` in the shared `cover-cache` dir (`baseKey` is `c_<id>`, `r_<hash>`, or the `d_<sha1>` source key above) — so repeat thumbnail hits are one small file read (`respondCachedCover` checks the `@size` variant *before* the original, so a hit never reads the full-size image only to discard it, #1302), and a resize failure transparently falls back to the original. `purgeCanonicalCache` (`artwork-store.ts`) prefix-deletes every `c_<key>@<size>` variant too, so a corrected cover leaves no stale thumbnails. **Revalidation (#1329)**: every cover response carries a content-hash `ETag` (`Bun.hash` of the bytes, so identical art revalidates across ids and restarts), and a `/cover/*` middleware turns a matching `If-None-Match` (weak comparison, `ifNoneMatchHits`) into a bodiless 304 — once `max-age=86400` lapses the browser revalidates instead of re-downloading. It saves the wire, not the disk read. Covers still carry `&token=` in the URL, so a token rotation is a new URL and a full miss; moving cover auth off the query string is the remaining half of #1329. Frontend: `CoverArtComponent`'s `<img>` is `loading="lazy"` (`coverLoadingAttr`, override with the `eager` input) + `decoding="async"`.

**Transcoded streams are seekable**: on-the-fly transcoding used to be a sequential ffmpeg _pipe_ (status 200, no `Content-Length`/`Accept-Ranges`), so far seeks did nothing (the iOS/Firefox "seek to the end does nothing" bug — acute because the Opus standardization means iOS _needs_ transcoding to play at all). `transcode-cache.ts` (`getTranscodedFile`) now transcodes the whole file **once** to a disk cache (`<dataDir>/transcode-cache`, keyed on source path+**mtime**+**size**+format+bitrate+a `novox|v<n>` variant marker (the vocal mute + its filter-recipe version, so a changed recipe cannot be served from the old entry — #1042) so a same-mtime file replace or a vocal-mute variant both invalidate naturally; concurrent plays de-duped via an in-flight map; least-recently-used eviction over a 2 GiB soft budget — a hit stamps the entry's **atime** (`markUsed`) and the prune sorts by it, so the most-played tracks are the last to go rather than the first (#1327); atime, never mtime, because mtime feeds the stream's ETag and moving it would invalidate a player's `If-Range` mid-playback), and **both** the transcode and passthrough paths serve through the shared `serveFileWithRange()` helper — so every stream advertises ranges and seeks correctly. `transcode.ts` `transcodeToFile()` writes atomically (temp + rename) and **validates the output** (see "Transcode cache integrity" below) before promoting the temp file into the live cache. First play warms the cache; replays are instant and seekable.

**Transcode cache integrity (the "plays 1-2 s then advances" bug)**: a too-short transcode cache file is a worse failure than no cache at all — the browser believes it's a valid media file, plays for the short duration, fires `ended`, and the queue advances. Defense in depth at every boundary:

- **Cache key includes source size** (`transcodeCacheKey`, `transcode-cache.ts:39`). A file replacement with the same mtime (1-second filesystem resolution) can't silently reuse a stale transcode.
- **Hit guard with a 1 KiB size floor** (`isUsableCacheFile`, same file). `existsSync` was the only check; a zero-byte or sub-floor final-named file used to be served verbatim. Unusable files are removed + re-transcoded.
- **In-use pin during pruning** (`pinTranscodeCacheFile` + `inUse` map, same file). The streaming route pins the cache file before serving; the pruner skips pinned entries, so a fire-and-forget eviction can't yank a file out from under a streaming response. The pin is released by a **grace timer** (`schedulePinRelease`, 60 s), **not** at response end: observing response end required wrapping the Blob body in a ReadableStream (`wrapWithRelease`, now removed), and Bun serializes an unknown-length stream as `Transfer-Encoding: chunked`, silently dropping the `Content-Length` the route set — a chunked 206 is exactly the response shape Firefox's **and iOS Safari's** media loaders stall on forever (the same failure class as the `nativeAppCors()` bug below), so every transcoded stream loaded its metadata and then never finished loading. The grace timer is sufficient on the POSIX deployment targets because Bun opens the file when it starts sending and holds that fd for the whole transfer (verified empirically: a 64 MiB Blob response survives an `unlink` mid-send byte-perfect) — the only window the pin must cover is the gap before Bun opens the file. The wire contract (`Content-Length` present, no `transfer-encoding`) is pinned by a real-socket `Bun.serve` regression suite in `streaming.test.ts`, because Hono's in-process `app.request()` cannot see the drop — it happens at Bun's wire serialization.
- **ffprobe post-check + strict ffmpeg flags** (`validateTranscodeOutput` in `transcode.ts`). After ffmpeg exits 0, the output's ffprobe-reported duration is compared to the source's `music-metadata` duration; a successful-but-short output (within a 1 s tolerance) is rejected and the temp is cleaned up. The ffmpeg command is invoked with `-xerror` + `-fflags +discardcorrupt` + `-err_detect explode` so a damaged source fails fast instead of silently producing a partial output.
- **Same integrity contract in the ingest-time Opus transcode** (`post-download-transcode.ts`): strict ffmpeg flags, a post-check vs source duration (in-process from the last Ogg page for Opus, #1305; ffprobe otherwise) that fails closed, original file left untouched on rejection. Without this, a short lossless→Opus file would land **in the library itself** (not just in a cache) and the user would have no easy way to tell one track in their library is short without playing it.
- **Negative cache for permanently-unusable sources** (`transcode-failures.ts`, issue #317). The rejection above is correct, but nothing remembered it, so a damaged file re-ran its doomed ffmpeg pass and logged a fresh ERROR on **every** play (prod: `04 Desesperada 2004…mp3`, 227.1 s source → 219.4 s output, 4 plays in a week). The route now consults `isKnownUntranscodable(abs)` before attempting a transcode and falls straight through to the original. Three decisions carry the design:
  - **Only a deterministic verdict is cached.** `validateTranscodeOutput`'s rejection throws a typed `TranscodeOutputRejectedError`; every other throw (ffmpeg exit != 0, an OOM kill, a failed rename, a full disk) stays a bare `Error` and remains retryable. Caching those would turn a recoverable outage into a permanent no-transcode until restart — the cache's blast radius must equal its evidence.
  - **Keyed on `path + size + mtime`, not path.** The whole point of a corrupt file is that someone eventually replaces it; a repaired re-download then transcodes normally with no manual eviction. Same content-identity discipline as `scan_cache` and the transcode cache key itself.
  - **In-memory, not a table.** Mirrors the `noArtCache` negative cache the cover route reads (`services/cover-negative-cache.ts`). A persistent table plus migration plus prune wiring is disproportionate for a handful of damaged files, and a restart re-testing one is harmless — it fails once more and re-learns. Bounded at 500 entries, oldest-first.
- **Frontend false-ended guard** (`PlayerComponent.isFalseEnded` + `startRecovery`): if the browser fires `ended` while `currentTime` is < 70 % of the API-known `track.duration` — or the browser's reported duration is far off the API one (the 5 s / 70 % gate in `browserDurationIsAcceptable`) — the queue does NOT advance. The track is paused, `recoveryState` is set to `awaiting-duration`, and the player waits for a real `durationchange` (or `canplay` with a sane duration) before resuming playback from the audio element's current position. A 5 s safety-valve timer is the fallback if no sane duration ever arrives.

**Suffix ranges (`Range: bytes=-N`) used to serve the WRONG bytes — the iPhone-PWA "metadata loads, song never finishes loading" bug.** `serveFileWithRange`'s parse treated an empty first half as `start=0`, so `bytes=-500` (RFC 9110: the **last** 500 bytes) returned the **first** 501 bytes under a `Content-Range` that didn't match the request. iOS Safari's media loader (CoreMedia) probes container tail metadata with exactly this form; handed head bytes labelled as the tail, it parses garbage and re-requests forever — the track row shows all its metadata, the buffering spinner never resolves, the song never plays. Desktop Chrome/Firefox mostly issue explicit or open-ended ranges, which is why the failure concentrated on iPhone (and why the auto-preserve queue masked it: `PreserveService.fetchTrackBlobs` is a plain range-less `fetch()`, and blob playback never touches HTTP ranges). Fixed in `serveFileWithRange`: `bytes=-N` now maps to `start = size - N` (clamped), `bytes=-0` is 416 per RFC 9110 §14.1.2, and the malformed `bytes=-` is ignored (full 200) instead of being misread as the whole file in 206 clothing. Regression-tested at both the parse level and over a real socket in `streaming.test.ts`.

**A file rewritten mid-playback served mixed-version ranges — the "plays 3-4 s then silently stalls" bug.** Stream responses carried **no validator** (no `ETag`, no `Last-Modified`), so a browser's media loader had no way to notice the resource changing between its range requests. A library file rewritten while someone is playing it (a tag write from enrichment, an in-place transcode landing — and on the transcode path a changed source mints a new cache key, so consecutive requests can even hit two *different* transcode outputs) handed the browser byte ranges from two different file versions, spliced into one buffer: a corrupt stream that decodes for the first buffered seconds and then dies with no error and no event the recovery UI can key off. Captured in a prod HAR as two consecutive 206es for one track whose `Content-Range` totals disagreed (`…/2499707` then `…/2501194`, ~2 s apart, each with a fresh multi-second server wait). Fixed in `serveFileWithRange`: every 200/206 now stamps a **strong `ETag`** (`"<size hex>-<mtimeMs hex>"` — the same size+mtime identity the transcode cache keys on) plus `Last-Modified`, and a `Range` accompanied by `If-Range` is honoured only on a strong match (exact ETag equality, or second-exact date equality; a weak `W/` tag or unparseable value never matches) — otherwise the Range is ignored and the full current file goes out as a 200, which media loaders treat as a clean reload (RFC 9110 §13.1.5). Regression-tested in `streaming.test.ts` (`validators + If-Range` block), including the rewrite-then-stale-`If-Range` scenario from the HAR. The frontend's false-ended recovery valve reloading the source (see [web-ui.md](web-ui.md)) is the client half of the same defense.

**Firefox "never plays" bug — `nativeAppCors()` was silently stripping `Content-Length` off every stream response.** `serveFileWithRange` always sets an explicit `content-length` header, but `hono/cors`'s built-in middleware appends its post-request `Vary: Origin` header via `c.header()` — which, once a route has already returned a `Response` (`Context#finalized`), rebuilds that `Response` from `res.body`. Reading `.body` on a `Bun.file()`/Blob-backed `Response` converts it into a generic `ReadableStream`, and Bun writes an unknown-length stream as `Transfer-Encoding: chunked`, dropping the declared `Content-Length` — for **every** `/api/stream` response, 200 or 206, verified live with `curl -D -`. Chrome's `<audio>` tolerates a chunked, length-less 206 range read; Firefox's does not, and gets stuck endlessly re-requesting/stalling — which the buffering-spinner UI (see [web-ui.md](web-ui.md) "Playback loading feedback") then faithfully renders as a spinner that never resolves and a track that never actually plays. Fixed by hand-rolling `nativeAppCors()` (`packages/api/src/middleware/cors.ts`) to mutate `c.res.headers` directly instead of calling `c.header()` after `next()`, so the Blob body — and its real `Content-Length` — reaches Bun untouched. Pinned by a wire-level regression test (`cors.test.ts`, real `Bun.serve` + `fetch()`, since Hono's in-process `app.request()` doesn't reproduce it) that fails on the old `hono/cors`-based implementation.

---

### Portrait coverage in Admin (issue #250 gap 3)

Portraits are the biggest visual signal in the Artists grid, and a library could sit
half-placeholder indefinitely with **no in-app way to see it** — prod measured **980 of 2,472**
visible artists with a portrait (39.6 %). `artistImageCoverage` (`services/artist-image-fill.ts`)
feeds an `artistImages` slice on `GET /api/admin/review` — added **by name** through `allNamed`, per
the #274 ServiceReview convention, so it's one polling lifecycle and not an Nth loader — rendered as
an Admin row plus a coverage bar, hidden entirely once nothing is missing.

Two decisions worth keeping:

- **`missing` reuses `NEEDS_PORTRAIT_SQL`** rather than restating the predicate, so the number an
  admin reads is by construction the number an operator's fill would act on. Restating it is how the
  fragment reporter and the curator ended up disagreeing (issue #314). It ignores the task's retry
  TTL (below): an artist tried last week still has no portrait.
- **`withPortrait` is computed directly, never as `visible - missing`.** A curator upload is served
  from `<dataDir>/artist-overrides` and has **no `library_artwork` row at all**, so subtraction
  reports 138 real prod portraits as missing. "Has a portrait" is `manual_override = 1` **or** an
  artwork row; the two buckets partition `visible` exactly, which a test asserts (and which holds on
  prod data).

`visible` is `a.hidden = 0` and nothing else: the scanner-owned `split_compound` / `fragment_of`
rows the *grid* drops are still counted in every bucket, so coverage measures the artist table
rather than the grid. Threading the hide flags into `NEEDS_PORTRAIT_SQL` would also stop the fill
task fetching portraits for those rows — a behaviour change, not a doc fix, so it is deliberately
not done here.

**Still open on #250**: gap 4 (an Add-photo affordance on the Artists grid itself; today upload /
copy-from-album is reachable only from an individual artist page).

### Add-photo from the Artists grid (issue #250 gap 4)

Upload / copy-from-album lived **inline in `artist-detail.component`**, so the only way to give an
artist a photo was to open that artist's page — with prod at 60 % placeholder that is a lot of
navigation. The control is now `ArtistImageMenuComponent`
(`components/artist-image-menu/`), used by **both** the artist page and each Artists-grid tile
(curator-gated), which is what the issue asks for: *one component, not a copy*. A second
implementation would have drifted on the two easy things to get wrong here — the busy-guard and the
cover rev. Every action answers the artist's new `coverRev`, which the menu hands to
`CoverRevisionsService`, so every portrait of that artist re-keys at once and the hosts keep no
cache-bust of their own (#1666; the page-local counters it replaced reset on the next mount).

It also adds **Fetch automatically**, which calls the already-existing
`POST /artists/:id/auto-fetch-image`. That route shipped with gap 1 but **no web client ever called
it** — it was reachable only from the enrichment window or the backfill script.

`albums` is an optional input, and the asymmetry is deliberate: the artist page already has its
albums loaded and passes them (no extra request), while a grid tile has nothing, so the component
fetches them **lazily on first open** of the picker. Eagerly loading albums per tile would mean N
requests for a menu almost nobody opens.

## Canonical artwork

Soulseek rips often carry missing/low-res/wrong embedded art; audio files carry no artist photo at all. Fix: the `library_artwork(id, kind, cover_url, updated_at)` table stores canonical URLs keyed on the **same deterministic ids the scanner mints** (`albumIdFor`/`artistIdFor`) — kept off the scanner-managed tables on purpose, so it survives full rescans/prunes untouched and can be written at hunt time _before_ the album is scanned onto disk.

`artwork-store.ts` exposes:

- `resolveArtwork` — direct album/artist hit, or song→album mapping so a per-track request (e.g. the player) resolves the album cover
- `setArtwork` — upsert + purge stale `c_<key>` cache when the URL changes
- Lidarr image pickers

The cover route prefers `resolveArtwork` → lazily fetches the remote URL into a `c_<key>` cache namespace → serves it; only if no URL exists or the fetch fails does it fall back to on-disk art.

**A stored `cover_url` is not always a URL (#1062).** Lidarr's `remoteUrl` stops being one the moment it has cached the art locally: it then reports the file's path *inside its own container* — `/config/MediaCover/1819/poster.jpg` — and `fetch()` rejects that outright. Because the pickers preferred `remoteUrl` unconditionally, that string was stored verbatim, and every layer above it reported success: `setArtwork` wrote the row, `fillArtistImages` counted it `applied`, the auto-fetch route answered `{ filled: true, source: 'lidarr' }`, and the toast said "New portrait from … → lidarr" — while nothing in the chain had ever tried to *fetch* the value. The failure surfaced only at render, as a silent fall-through to the placeholder. Worse, the row satisfied `NEEDS_PORTRAIT_SQL` (`NOT EXISTS (… library_artwork …)`), so no backfill ever revisited the artist: the miss was permanent, not retried. Measured on prod: **667 of 1,331 artist rows (50.1%)** and 10 of 3,622 album rows. Both reported symptoms — "the portrait never updates" and "artwork doesn't persist" — were this one defect; a 60-row sample of the *absolute* stored URLs fetched 60/60 OK, so no CDN flakiness was involved. Which artists got a portrait was decided at write time by whether Lidarr happened to have cached that image.

The fix is at both ends, because each alone leaves a real gap:

- **Write** — `lidarrCoverPath` (`services/remote-cover.ts`) reduces a raw Lidarr image value to something fetchable: an absolute `http(s)` URL passes through, anything else is kept only for the `/MediaCover/…` suffix Lidarr actually serves (backslash paths from a Windows host included), and an unreadable value yields `undefined`. `pickAlbumCover`/`pickArtistImage` run **both** `remoteUrl` and `url` through it, still preferring a genuine CDN original. Declining to store is deliberate: no row is better than one that pins the artist as done and renders a placeholder forever.
- **Read** — `absolutizeLidarrCoverUrl(raw, lidarrBaseUrl)` resolves a stored `/MediaCover/…` path against the configured Lidarr before fetching, which heals the existing rows in place with no migration and no provider re-fetch (verified against prod: **80/80 sampled poisoned rows healed and served, 200, ~183 KB avg**). It is deliberately *not* `resolveRemoteCoverUrl` — that one guards an attacker-supplied `?u=` with an SSRF host allowlist, and the canonical store legitimately holds provider URLs outside it (discogs, theaudiodb, wikimedia), which the allowlist would blank.

The scanner sets album `coverArt = albumId` and artist `coverArt = artistId` (songs keep their own id) so requests key the store correctly.

**Population**:

1. `hunt-download` writes album + artist artwork from the Lidarr payload.
2. The **`artist-image` windowed enrichment task** auto-fills artist posters in the background — see [library-processing.md](library-processing.md). It's the standing population path; the script below remains for one-shot/manual runs.
   **An empty answer is remembered (issue #1581).** The queue is "the 25 portrait-less artists with the most albums" and the task runs every 60 s processing tick, so an artist no provider could resolve was asked again every minute — on prod the same compound names (Gramatik/Luxas, Chet Baker & Strings, …) cost a full `GET /artist` plus MBID lookups each tick. `recordPortraitAttempts` stamps `artist_portrait_attempts` for every artist the batch left without a portrait, and the task's selection and `countPending` skip artists stamped within `PORTRAIT_RETRY_TTL_MS` (7 days) — so the queue moves on through the backlog and the task idles once everyone has had a turn. A batch during which Lidarr failed (its breaker's `lastFailureAt` falls inside the batch) records nothing: an outage is not an absence. Failures inside the Spotify/Discogs providers are swallowed below this layer and do count as a miss — the worst case is a portrait a week late. The backfill script and the on-demand route ignore the ledger.
3. `scripts/backfill-artwork.ts` (dry-run default, `--apply`) backfills the existing library by matching artists via `artist_discography_links`/name and albums via edition-stripped group key against the monitored Lidarr list (`artwork-backfill.ts`).

Two opt-in passes widen coverage when the artist isn't monitored:

- `--album-lookup`: targeted per-album `album.lookup("<artist> <album>")` for substantial albums (default >3 tracks, `--min-tracks N`) still missing art — skips Singles/Various-Artists junk.
- `--lookup-missing`: slow per-artist lookup for every non-monitored artist (pathological on a large library, hence off by default).

The web renders artist thumbnails via `CoverArtComponent` (gradient+initial fallback preserved) in the artists grid and artist-detail header.

### Artist images (auto + manual override)

Artist photos come from two layers, both keyed on `artistIdFor(name)` so they survive rescans:

- **Auto (canonical)** — a real portrait resolved through a **priority-ordered provider chain** (`services/artist-image-providers.ts`): **Lidarr poster first, Spotify portrait next, Discogs artist image last** (see [spotify-fallback.md](spotify-fallback.md), [discogs-plugin.md](discogs-plugin.md) — Discogs joined in issue #422; last because its images are community uploads of variable framing), the result a `library_artwork(kind='artist')` URL the cover route fetches. `buildArtistImageProviders(deps)` assembles the chain (skipping unconfigured sources); `resolveArtistImageUrl(providers, artist)` (`services/artist-image.ts`) walks it and returns the first non-null hit with its (open-`string`) `source`. Each provider **contains its own deps** — the Lidarr one closes over the `db` handle + the per-batch monitored index (so `artist_discography_links` coupling never leaks into the generic chain); the Spotify one closes over its name→URL lookup. **Adding a third source is one entry in `CHAIN`** — the resolver, the source union, and the `artist-image` task's `available` gate (now `configuredArtistImageSources(ctx).length > 0`, not a hand-maintained `lidarr || spotify` disjunction) are all open-ended. The manual-override short-circuit deliberately stays at the call site (the task's `manual_override = 0` SQL predicate), not in the chain. Shared by the manual backfill script and the windowed `artist-image` task (the CLI script passes `null` plugin lookups — it has no running registry; use the task/route for Spotify/Discogs coverage).
  The Discogs seat (issue #422) is the plugin-kernel bridge `services/artist-image-plugin.ts` `makePluginArtistImageLookup({db, lidarr, plugins})`: it queries `getEnabledWithCapability('artist-image')` **per call** (so a live plugin toggle needs no restart), resolves the artist MBID exactly the way `fetchAndStoreArtistInfo` does (`library_mbids` cache → corroborated Lidarr fallback, persisted — never a Discogs name search, per the Âme/ME discipline), and returns the plugin's primary artist image. A thrown source error yields null without tombstoning anything.
  **The web "Fetch automatically" entry is availability-gated (issue #422)**: `GET /api/library/artist-image/sources` computes the live source list (Lidarr configured / spotify plugin enabled / each `artist-image`-capable plugin enabled **and** `isAvailable()`), deliberately NOT from `configuredArtistImageSources` — the chain's spotify/discogs closures are wired always-non-null (their enable check runs at call time), so config presence would report every source live forever. Web-side, the session-cached `ArtistImageSourcesService` feeds `ArtistImageMenuComponent`, which disables the entry (visible, greyed, explanatory tooltip) when the list is empty; while the request is unresolved the entry stays enabled (the server fill is safe to call regardless).
- **On-demand fill + bulk backfill (issue #250)** — the auto path used to be reachable *only* through the windowed enrichment task, which runs inside the daily window **and is default-off in the `gates` set**, so a fresh library could sit placeholder-only indefinitely with no in-app way to fix it. Two triggers now share one implementation with that task:
  - `POST /api/library/artists/:id/auto-fetch-image` — **auth-gated but never curator-gated** (a listener looking at a portrait-less artist should be able to get one), and never a 5xx, so a failure cannot break the page.

    It was originally written to mirror `auto-fetch-info`: a silent one-shot, gated on *no portrait*, returning a bare `{ filled: false }` because "an auto-trigger must never toast". But no auto-trigger for images was ever wired — unlike the bio, whose `artist-info.component` effect really does fire on first visit. The route's only caller is the explicit **Fetch automatically** menu item, and against that caller both halves of the design were wrong (#988): it no-opped on exactly the artists someone asks it about (the ones whose photo they want *replaced*), and one boolean stood for five outcomes, so the client could not tell "nobody had a photo" from "Discogs timed out" from "this artist is curator-locked" — which is why it reported none of them.

    It now **replaces** an existing portrait (fill-if-empty still governs the bulk backfill, which has its own `NEEDS_PORTRAIT_SQL` predicate) and returns a discriminated outcome: `{ filled: true, source, coverRev }` (#1666) or `{ filled: false, reason }` over `manual-override` / `no-candidate` / `no-cache-dir` / `not-found` / `error`. A curator override is still never overwritten — that is the one refusal that is *correct*, and now the one that says so. Every reason is returned on **200**: `HttpClient` throws on error statuses, which would discard the very distinction the change exists to provide. `autoFetchToast` maps each outcome to its message, exhaustively, so a new reason cannot silently fall back to saying nothing.
  - `scripts/backfill-artist-images.ts` — the bulk one-shot (`--apply`, `--limit N`, dry-run by default), matching the established `analyze-bpm.ts` pattern. It runs Lidarr-only: the Spotify provider needs the live plugin registry, which a CLI has no access to, and the chain simply skips an unconfigured source.
  - **The shared core is `services/artist-image-fill.ts`** (`fillArtistImages` + `selectArtistsNeedingPortrait`/`countArtistsNeedingPortrait`, the latter two owning the `NEEDS_PORTRAIT_SQL` predicate). Before it, the resolve→persist sequence — build the Lidarr index, build the chain, skip placeholder/VA names, `setArtwork`, **evict the cover negative-cache** — lived only inside the task's `run`. Copying five coupled steps twice invited the worst variant of the bug: forget `clearCoverNegativeCache` and the portrait is stored while the UI keeps showing the placeholder until the entry expires. The enrichment task was refactored onto the same core, so there is genuinely one implementation, not three. A Lidarr blip yields an empty index and the batch continues on the remaining providers — a portrait backfill must never be what fails a processing window.
- **Curation follows an identity fix (issue #305)** — artist ids derive from the name, so a rename or merge-variant mints a **new** id, and every artist-scoped side table is keyed on the old one with no FK to notice. The curator's portrait, uploaded file and bio were silently detached by the very action meant to tidy the library. Measured on prod before the fix: **88 of 1011 artist artwork rows dead (8.7 %)** and **2 of 140 uploaded portrait files orphaned** — the uploads being user work, since somebody chose that image. `carryArtistCuration` (`services/artist-curation-carry.ts`) runs at the identity-fix site, which is the only place that knows the old→new mapping (a prune-time guess could not), and **never clobbers**: a merge lands on an artist that may already be curated, and the destination's choice is the more deliberate one. **Artwork and bio move by id; the artist genre override moves by normalized NAME** — `library_genre_overrides (scope='artist')` keys on `normalizeArtistForGrouping(name)`, not the id (prod's single row is `key = "ana tijoux"`), so a rename orphans it on a different key. Same class as the song-id churn handled in `library-transcode.ts` and `playlist-repoint.ts`.
- **Manual override** — a user (admin) can **upload** a photo or **copy one of the artist's album covers**, stored as _bytes_ in the persistent `<dataDir>/artist-overrides/<artistId>.<ext>` dir (`services/artist-image-override.ts`) — bytes because an upload has no URL and a disk-only album cover has no public one. Routes (`routes/library.ts`): `PUT /api/library/artists/:id/image` (multipart upload, JPEG/PNG/WebP ≤ 8 MB), `POST …/image/from-album` (`{ albumId }` → copies that album's resolved cover bytes), `DELETE …/image` (revert). An override sets `library_artists.manual_override = 1` so the auto task leaves the choice alone, and is served **ahead of** canonical artwork by the cover route. `DELETE` clears the flag → the artist reverts to auto/placeholder. Writing different bytes, or removing an override, bumps the artist's `cover_rev` and emits `artwork.changed` (#1666) — from `writeArtistImageOverride` / `deleteArtistImageOverride` themselves, so no route has to remember. The web edit affordance lives on the artist-detail portrait (`artist-image-*` testids), admin-gated.

## Artist MBID resolution + homonyms (issue #610)

Everything artist-level that isn't read from a file tag — bio (Discogs, reached
MBID-first through MusicBrainz url-relations), origin country, Discogs genres,
artist image — resolves *by MBID*, from one cached row in `library_mbids`
(`scope='artist'`, `key` = the normalized artist name). One wrong id therefore
makes every one of those surfaces resolve the wrong artist **correctly**, which
is why the prod symptom read as several unrelated bugs.

### The homonym hazard

`resolveMbidViaLidarr` asks Lidarr's `/artist/lookup`, which returns *every*
artist carrying the name. For "Emilia" that is ten hits, all named exactly
"Emilia": a Swedish MC, Emilia Rydberg, a Macross character, a Toronto singer,
a Polish vocalist, …, and — at index 7 — the Argentinian Emilia Mernes whose
records the library actually holds. The original `pickMbidHit` took
`hits.find(exact normalized match)`, i.e. **index 0**, and stamped it
`MBID_CONFIDENCE_EXACT` (0.8).

Exact name equality is precisely the case where a collision looks perfect, so
that confidence was asserted on a 1-in-10 coin flip. The #211 corroboration
(`albumCount > 0`) guards only the *widened* subsequence path — and Lidarr's
lookup payload ships no `albumCount`/`statistics` at all, re-measured on prod.

### Three stages

1. **Exactly one** exact-name hit → that MBID, confidence 0.8. Unchanged.
2. **Several** exact-name hits → `pickMbidHit` returns null. Ambiguity is
   reported as "I don't know", never as the first hit. Falling through to the
   widened stage would be wrong too: every one of those hits matches it just as
   ambiguously.
3. **Corroboration** (`services/mbid-corroboration.ts`): the caller may supply
   the artist's own album titles (`libraryAlbumTitles`) plus a MusicBrainz
   release-group lookup. `pickByDiscographyOverlap` breaks the tie on the one
   signal the name doesn't carry — which releases are on disk. Confidence 0.7:
   stronger than a bare subsequence guess, weaker than an unambiguous name.
   One MB call per homonym, only ever on the ambiguous path.

`pickByDiscographyOverlap` commits only on a **strict** winner carrying at
least `MIN_CORROBORATING_TITLES` (2) shared titles. One shared title is
deliberately not enough: generic release names (`.mp3`) and covers collide
across unrelated artists, and the pick is *cached*, then feeds bio, origin,
genres and artwork. The cost is that a thin library can leave a homonym
unresolved forever — accepted, because no bio beats another artist's bio. A tie
returns null for the same reason the ambiguous stage does.

The Emilia case is decisive under this rule: the Swedish MC has a single
release group ("Alla mot alla") matching nothing, while Emilia Mernes' 52
overlap the library heavily. Both are captured as replay fixtures in
`mbid-corroboration.test.ts`.

Corroboration is optional everywhere — an MB blip, a missing lookup or an
inconclusive comparison all degrade to null, which leaves the artist
*unresolved* rather than wrong. No bio is a better outcome than another
artist's bio.

### Stale rows re-resolve once (issue #1008)

The three stages above are **forward-only**: `getMbid` returned a row and every
caller stopped there, so an id the old picker coin-flipped stayed cached
forever and kept feeding origin, bio, artwork and genre. `checked_at` was
written on every upsert and read by nothing. Prod symptom: "Gondwana" cached
the *Australian* band (`26962985-…`) for the Chilean reggae band the library
holds (`c3af32d2-…`) — and `pickByDiscographyOverlap` would have picked the
Chilean id all along (self-titled + `Crece` + `Made in Jamaica` clear
`MIN_CORROBORATING_TITLES` against the Australian candidate's zero, the fixture
in `mbid-corroboration.test.ts`). Nothing was wrong with the tie-break; nothing
ever ran it again.

#### A detach must be a tombstone, not a delete (issues #1112, #1114)

`PUT /api/library/artists/:id/mbid` used to clear an override with `deleteMbid`,
described as "reopening the artist to resolution". That is the defect, not the
feature: `library_mbids` caches a *resolution*, so an absent row reads as "not
looked up yet" and the next automatic pass runs the same Lidarr lookup and
re-attaches the same homonym. "Rocky" resolves to the Israeli psytrance producer
every time, however often a curator clears it.

`mbid: null` therefore writes a **tombstone** — `source: 'user'` with
`confidence: 0`, which `isMbidTombstoned` recognises. The pair is used rather
than a nullable `mbid` because `library_mbids.mbid` is `NOT NULL` and the table
is referenced too widely to rebuild; no automatic writer uses `source: 'user'`,
and a curator *setting* an id writes `confidence: 1`, so it cannot be
manufactured by accident. The rejected id stays in the row as provenance — which
id was wrong is what a later investigation needs — and is never handed out,
because **every reader goes through `usableMbid`**, which returns `null` for a
tombstone as well as a miss.

That "every reader" is load-bearing, not tidiness. A tombstone honoured by some
readers and not others leaves the curator believing the identity is detached
while the portrait, the bio, the origin and the release list keep using it —
which is exactly how genre and origin came to be patched per-field while the
cause stayed live. Note also that a reader seeing `usableMbid() === null` must
check `isMbidTombstoned` before falling back to a *live* lookup, since a
tombstone and a miss read alike: skipping that check re-resolves the homonym and
the correction undoes itself. `artistInfoTask`, `artistOriginTask`,
`makePluginArtistImageLookup`, `fetchAndStoreArtistInfo` and
`scripts/resolve-genres.ts` all do.

The write is `services/artist-mbid-mutate.ts` (`mutateArtistMbid`), shared by the
HTTP route and MCP's `set_artist_mbid` — the sixth instance of the one-tested-write
doctrine. It evicts the source-derived bio and origin on a **detach** as well as a
set, which the route did not: clearing used to leave the wrong person's biography
and the inherited country sitting on the page.

The trade-off is deliberate: a curator can no longer say "forget my override and
try automatically again". They can pin the right id instead, and the homonym case
— where no correct id is known and the wrong one keeps returning — is what this
surface exists for.

#### A bio needs more confidence than a candidate does (issue #1114)

`artistInfoTask` was MBID-first and confidence-blind: whatever
`ctx.lookupArtistInfo(mbid)` returned was stored. So the widened
whole-token-subsequence match (#211, confidence 0.5) could publish a biography,
and Rosalía's page told every listener that a living artist died in 2021 —
sourced, with links, under a correct portrait and a correct genre spread.

A bio is not a label on a song. It asserts a birth date, a death date and a
career about an identifiable real person, on a page presented as factual. So the
bar is `BIO_MIN_MBID_CONFIDENCE`, derived from `MBID_CONFIDENCE_EXACT` rather
than restated: an exact match (0.8) or a curator's `set_artist_mbid` (1) may
publish; the widening (0.5) and a fuzzy `mb-search` (0.3) may not. The widening
still *resolves and persists* the id — it is usually right, and candidate pooling
wants it — it just no longer speaks for a person. The gate sits **before** the
fetch, so a stranger's prose is never retrieved, and the doubtful case is
tombstoned rather than retried: the same widened match will not improve on its
own, and leaving it pending re-asks the same question every window.

`library_artist_meta.mbid` records which identity produced the prose. Without it
a bio outlives the identity behind it: "Rocky" rendered `France` and `Pop 100%`
from a curator's correction with the Israeli producer's biography directly
underneath, because nothing connected the two. `POST /artists/:id/refresh-info`
applies the same gate — it is the button a curator presses *after* fixing an
identity, so it is the one path where bypassing the gate would be worst.

Two of #1114's suggestions are **not** implemented here: a bio/origin
country-contradiction heuristic (needs country extraction from free prose, with a
real false-positive class), and a "this bio is the wrong person" curator action in
the web UI. Also unmeasured: how many of prod's 4,045 `library_artist_meta` rows
describe the wrong person — #1114 is one sampled pair, not a rate.

`isMbidReResolvable` (`services/mbid-store.ts`) is the whole policy for
*re-resolution*, and it is deliberately narrow — a row is resolved again only
when **both** hold:

- **Its source is at or below `lidarr` in `SOURCE_RANK`.** A `user` row is a
  correction and is never re-derived; a `tag` row outranks anything a
  re-resolution could write, so re-querying it would spend a Lidarr call to
  change nothing.
- **Its `checked_at` predates `MBID_AMBIGUITY_FIX_AT`** — the first UTC
  midnight after #611 (commit `e9aa00e9`) stopped `pickMbidHit` stamping 0.8 on
  the first of N same-name hits. Rows written after it were already decided by
  the ambiguity guard, so re-asking would only re-roll the same answer.

The enrichment tasks (`artist-info`, `artist-origin`) then resolve exactly as a
cache miss does, and a null answer keeps the cached id rather than clearing it.

**Why this is bounded, and why there is no TTL.** The population is finite and
strictly shrinking: a successful re-resolution writes `checked_at = now`, which
puts the row past the cutoff for good — including when it re-confirms the id it
already had. A row that resolves therefore costs *one* extra Lidarr lookup,
once. A row whose re-resolution answers null keeps its old `checked_at`, so it
stays in the stale set — but the task's own pending predicate is the outer
bound, and a stale row alone never schedules work: `artist-info` tombstones the
artist on that pass and never revisits it, and `artist-origin` only reopens
after `ORIGIN_RECHECK_TTL_MS` (30 days). A TTL on the id itself was considered
and rejected: it would put every automatic row back
through Lidarr forever, and issue #757 has origin lookups already returning 502
under load. Re-resolution is worth one pass over a known-bad population, not a
standing load.

Two limits are deliberate. An artist whose derived surfaces are already filled
is not pending, so this never reaches it — that is the curator route's job
below. And when a re-resolution *does* change the id, only the task that
changed it re-derives its own surface; the other MBID-derived rows still hold
what the old id produced, and nothing evicts them unattended.

### Curator repair — `PUT /api/library/artists/:id/mbid`

`MbidSource` always declared a `'user'` tier ranked above `tag`, but nothing
ever wrote it, so a curator could only repaint the symptoms (hand-edit the bio,
set the origin) while the wrong id stayed cached and kept feeding every other
MBID-derived enrichment. The curator-gated route writes that tier and evicts
what the wrong id produced — `library_artist_meta` rows with
`manual_override = 0` and `library_artist_origins` rows with `source != 'user'`
— so they re-derive from the corrected id. A curator's own bio/origin survives,
mirroring the background tasks' own override discipline. `mbid: null` deletes
the override rather than tombstoning it: an ambiguous name now resolves to null
instead of a guess, so reopening the artist to automatic resolution is safe.
Audit-logged as `artist.mbid`.

### Known limitation

`artistIdFor(name) = sha1('artist:' + normalizeArtistForGrouping(name))`, and
the MBID cache keys on that same normalized name, so two homonyms **merge into
one artist row and share one cached id** by construction. Correcting the MBID
does not separate them; if both Emilias were ever imported they would be one
artist page. Splitting homonyms is a distinct, unsolved design question.

## Artist bios

Artist biographies and related links come from a `library_artist_meta` side table (like `library_artwork`, keyed on `artistIdFor(name)` so they survive rescans). Two sources populate and override this data:

- **Auto (Discogs via plugin)** — the `artist-info` enrichment task resolves artist bios + external links through a plugin (currently Discogs via a Discogs-Client wrapper); available when an artist-info-capable plugin is configured. The resolution path is **MBID-first**: `getMbid(db, 'artist', normalizeArtistForGrouping(name))` looks up a cached MusicBrainz id from `library_mbids`. On a cache miss, if Lidarr is configured the task itself resolves the id via `resolveMbidViaLidarr` and persists it (`source: 'lidarr'`) before proceeding; the resolved id is then cached permanently in `library_mbids`, so this Lidarr call happens at most once per artist (issue #207 — nothing else populates artist-scoped `library_mbids` rows automatically). The Lidarr lookup is **two-stage (issue #211)**: an exact-normalized-name match is always tried first (the same discipline that has always guarded the bio + identity flows, to avoid the documented `Âme`/`ME` same-name false pair); on a miss the helper widens to a **whole-token-subsequence** match — the library name is a contiguous, in-order, no-gaps whole-token subsequence of the Lidarr hit's `artistName`, e.g. library `Eduardo Miño` → Lidarr `Luis Eduardo Miño Naranjo` (real prod case where the canonical name is a _superset_ of the library's tag-derived name). The widened path is **gated on `albumCount > 0`** (MusicBrainz-known catalog size, corroboration that the hit is a real, established artist — a stub artist the same-name false-positive could match never has zero) and reports a lower confidence (0.5 vs 0.8 for exact). A `library_mbids` write therefore carries the exact-subsequence provenance forward: an existing exact-match row can never be downgraded by a later fuzzy pass (`upsertMbid`'s `SOURCE_RANK` makes a `tag`/`user` row a wall; the lidarr-source rank stays level at 2 regardless of confidence). Then `ctx.lookupArtistInfo(mbid)` returns a `{ bio, urls, source }` struct. If no MBID can be resolved (no cache row and no widening-safe Lidarr match, or Lidarr unconfigured) or the lookup yields no result, a **tombstone row** (`bio=NULL, urls='[]'`) is written to signal a confident miss — its presence prevents the background task from re-querying every enrichment window. Most-prolific artists are prioritized (`ORDER BY album_count DESC`).
- **Manual override** — an admin can set a custom bio + links server-side via `PUT /api/library/artists/:id/info` (`curator`-gated), writing `source: 'user', manual_override: 1`. Like artist-image, a manual row is never overwritten by background enrichment (protected by the `upsertArtistMeta` WHERE clause). There is currently no route to clear a manual override — `POST /artists/:id/refresh-info` is the only other route, and it 409s while `manual_override` is set. The web surface is the `ArtistInfoComponent`, an inline section (not a modal) on the artist detail page showing bio + linked-icon external links with a curator-gated Refresh button that re-fetches from the plugin (`POST …/refresh-info`, 409 if manually overridden). The component is read-mostly display + Refresh only — no UI currently calls `PUT …/info`, so the manual-edit route above has no consumer yet.
- **Interactive refresh must resolve the MBID like the task does (issue #207 follow-up; #211 widening).** `POST /artists/:id/refresh-info` originally only read the `library_mbids` cache and immediately tombstoned on a miss, so — since nothing populates artist-scoped MBID rows automatically in production — the "Try fetching from Discogs" button _never_ fetched a bio: it always returned `{bio:null,urls:[]}`, wrote a tombstone (which then also blocked the background task from retrying), yet still showed a **success** toast. The route now applies the **same two-stage Lidarr MBID fallback as `artistInfoTask`** (`resolveMbidViaLidarr`, exported from `enrichment/tasks.ts`: exact first, then the whole-token-subsequence + `albumCount > 0` widening — see the Auto bullet above), persisting the resolved id to `library_mbids` with `source:'lidarr'` and the matching confidence (0.8 exact, 0.5 widened), and tombstoning only when Lidarr also can't resolve. Web behavior corrected to match the user's mental model: **no success toast** (the inline bio appearing is the confirmation), an **error toast when the refresh returns no bio and no links** ("No bio found for this artist."), and an error toast on HTTP failure. Because the refresh does a synchronous Lidarr + rate-limited Discogs round-trip, `Bun.serve`'s `idleTimeout` was raised to 60s (the 10s default was aborting these Lidarr-backed requests mid-flight, so the bio never came back); since #644 the global is 30s and `/api/library` writes keep 60s through `applyIdleBudgets`.

The `library_artist_meta` row and its contents (`bio`, `urls`, `source`, `manual_override`, `fetched_at`) are shipped to the web via `GET /api/artists/:id`; the component surfaces them inline and gates the Refresh button on `auth.canCurate()` (refiner and above, per the role ladder — see [roles.md](roles.md)).

**Presentation polish (issue #213).** The raw Discogs `profile` is a BBCode-ish mishmash (`[url=…]Label[/url]`, entity refs, `[b]`/`[i]`/`[u]` formatting tags, `''` escaped quotes, trailing bare URL lists) that would render as garbage verbatim. The server stores the raw text as-is and the web reformats on render via `formatArtistBio` (`packages/web/src/app/lib/artist-bio.ts`) — a pure renderer-agnostic helper that strips the BBCode tokens (keeping `[url]` labels), unescapes quotes, and pulls bare trailing URLs out into the Sources list.

**Discogs ref forms — both shapes matter (follow-up to #213).** Discogs's API returns entity refs in **two** shapes, and the original #213 formatter only handled the `=name` shape — so `[a=Name]` (whole member lists like `[a=Ricardo Mollo] - Guitar`) and `[b]`/`[i]`/`[u]` tags leaked through as literal garbage on the majority of real bios. `formatArtistBio` now handles both: **named** refs (`[a=Ricardo Mollo]`, `[l=Jive]`) **keep the embedded display name** — no Discogs call needed, it's right there — while **numeric id** refs (`[a1006851]`, `[l12345]`, `[m27117]`, `[r90]`, and the `=`-form-with-a-numeric-body `[m=27117]`) are **dropped** (no name to show), with a whitespace-cleanup pass so a dropped mid-sentence ref doesn't leave a stray space before punctuation (`lyricist [a1006851], between` → `lyricist, between`). `[b]`/`[i]`/`[u]` (and closers) are dropped keeping their inner text (they head member lists, e.g. `[b]Members:[/b]`). **Test fixtures are real prod bios** — the original #213 fixtures encoded the editor-*input* `=name` form rather than the API's stored form, so the suite was green while real bios rendered broken; the regression tests now use verbatim `library_artist_meta` profiles. This means existing rows reformat without a refetch, and a future markup change can't leave rows stuck with old garbage. The web's `ArtistInfoComponent` then combines those extracted URLs with the API's `urls` field (deduped case-insensitively) into a "Sources (N)" disclosure (the original "always-inline" row is gone — the external links are "normally not so interesting" per the issue). The **show-more / show-less** toggle is now driven by actual `scrollHeight` vs `clientHeight` measured on the bio element (via `ResizeObserver` + `ngAfterViewInit`) rather than a char count — so a 280-char bio that fits in 4 lines never shows a no-op toggle (the Britney bug), and a 280-char bio wider than 4 lines always does (the ABBA bug).

**Auto-fetch on first visit (issue #213), now the on-visit completion (#1855).** `GET /artists/:id` ships `metaExists` + `manualOverride`, distinguishing _never fetched_ (`metaExists=false`) from _tombstoned_ (`metaExists=true && bio=NULL`). The bio fetch used to fire from `ArtistInfoComponent` on its own; the artist page now makes **one** `POST /artists/:id/complete` call when the header has any gap (`needsCompletion`: no bio fetched, no origin row, or no portrait), and the server (`completeArtist`, `services/artist-complete.ts`) runs only the steps still due, by the same predicates the background tasks use. The bio still goes through `fetchAndStoreArtistInfo` (same core as `refresh-info`) and runs first, because it resolves and stores the MBID that the origin step (`fillArtistOrigin`, shared with the `artist-origin` task) then reads. The portrait step (`fillArtistImages`) runs alongside the origin step. Concurrent calls for one artist share a run, and the response carries the header fields the page patches in place. Same guarantees as before: a `manualOverride` bio, a `user` origin and a curator portrait are never touched; a miss is stamped (bio tombstone, 30-day origin tombstone, 7-day portrait attempt) so the next visit does not re-ask; an outage stamps nothing (#1581); the call never 5xxes or toasts. Curators only on the client, as #213 was. `auto-fetch-info` stays on the server for already-installed app builds that still call it.

**Where each header value came from (#1855).** `GET /artists/:id` and the `complete` answer carry `sources` (`artistSources`): the bio's and the origin's recorded `source`, and `portrait`: `'user'` for a curator-set portrait, else the recorded provider. The About block lists them (`artist-sources`, country first), so a wrong value can be reported to the place it came from. A tombstone names no source (nothing to attribute). An automatic portrait names the provider its writer recorded in `library_artwork.source` (#1860): `fillArtistImages` stores the chain's `resolved.source`, and the Lidarr-only writers (hunt/Get artwork, `artwork-backfill`, single enrichment) store `lidarr`. It is never guessed from the URL, because Lidarr's cover paths are rewritten. `setArtwork` keeps a recorded source when the same URL is re-set without one and clears it on a new URL without one, so older rows and unknown writers name none. The column moves with the row when `carryArtistCuration` re-keys it. A curator's own origin edit patches the source to `user` on the spot. A bio refresh or edit clears the bio's source until the next read, because the event does not say which of the two happened.

**The client stops waiting after `AUTO_FETCH_TIMEOUT_MS`** (`library-api.service.ts`), unlike the POSTs the auth interceptor deliberately leaves unbounded (rescans, bulk re-fetches, uploads). Nothing on the page is waiting to render on it, while the route behind it resolves an MBID through Lidarr, corroborates it against MusicBrainz and then asks the metadata plugin — any of which can hang for as long as those hosts take. A browser allows only a handful of connections per origin and the audio stream needs one of them every time the media element re-opens its range request, so an enrichment request parked on a third party is one a page visit can starve playback with (see docs/web-ui.md "A stream that dies is reloaded, not abandoned"). Giving up on the *response* costs nothing: the server still finishes and stores (or tombstones) the bio, and the next visit reads it.

## On-demand track analysis (BPM + genre)

The `track-info-sheet` drawer exposes an **Analysis** section that fills in per-track metadata the rip didn't carry.

**Reading stored values.** The sheet renders BPM/genre from its `effectiveSong()` — the caller's `Song` input when given, else one lazily fetched via `getSong(songId)` (`GET /api/library/songs/:id`) on init. This fetch matters because the player opens the sheet with only a `songId` and display strings (no `Song`); without it, already-stored `bpm`/`genre` (e.g. from the windowed enrichment) would render as "Unknown" even though the columns are populated.

**BPM.** `library_songs` has an additive `bpm INTEGER` column. The scanner reads it from tags (`music-metadata` `common.bpm`), and `persist()` updates it via `bpm = COALESCE(excluded.bpm, library_songs.bpm)` so a rescan of a file whose tags lack BPM never wipes an analyzed value. `POST /api/library/songs/:id/analyze`:

1. returns the existing tag value immediately (`source: 'tag'`) when present;
2. otherwise `track-analysis.ts` `analyzeBpm()` decodes a ~90 s mono PCM slice via ffmpeg (`-ar 44100 -ac 1 -f f32le`, the rate `music-tempo`'s onset detection expects) and runs `music-tempo` (lazy-imported, degrades to `null` when absent);
3. on a value it **writes the tag back** (`audio-tags.ts` now emits `TBPM` for ID3 and Vorbis `BPM` for FLAC/Opus/M4A) _and_ sets `library_songs.bpm`, so the result is durable across rescans.

**Genre.** `GET …/genre-suggestion` runs `verifyGenre()` — a Lidarr `artist.lookup` (diacritic/punctuation-insensitive name match via `normalizeForGrouping`, reading the artist's `genres`), returning `{ current, suggested, candidates, source }` and degrading to `source: null` when Lidarr is unconfigured or has nothing. Admin-only `POST …/genre` applies a chosen value: writes the file tag and updates `library_songs.genre`. The web gates the **Apply** button on `AuthService.role === 'admin'`.

All ffmpeg-dependent paths are guarded by `ffmpegAvailable()`. Response types (`BpmAnalysisResult`, `GenreSuggestion`) live in `@nicotind/core` (re-exported to the web via `packages/web/src/types/core.ts`).

### Bulk backfill scripts

The per-track buttons only touch one song at a time, so batch scripts fill the whole library — the same offline-vs-Lidarr split as `backfill-years.ts` (offline) vs `optimize-metadata.ts` (needs Lidarr). Both are **dry-run unless `--apply`**, write to the canonical column **and** the file tag (so a rescan keeps the value), append to `<dataDir>/*.log`, and **resume on re-run** (selection is "still missing", writes are incremental). The thin selection/grouping logic is the pure, unit-tested `services/track-backfill.ts` (`resolveSongAbsPath`, `groupSongsByArtist`, `planGenreBackfill`); the heavy lifting reuses the already-tested `analyzeBpm` / `verifyGenre`.

**`scripts/analyze-bpm.ts` — offline** (ffmpeg + music-tempo, no Lidarr). Walks every `bpm IS NULL` song; per song it prefers a BPM already on the file tag, else runs `analyzeBpm()`. Each `analyzeBpm` is a ~90 s ffmpeg decode, so work runs through a bounded worker pool (`--concurrency`, default 3); `--limit N` takes a test slice. Aborts early if ffmpeg isn't on PATH.

```bash
bun run packages/api/src/scripts/analyze-bpm.ts                 # dry run
bun run packages/api/src/scripts/analyze-bpm.ts --apply         # write DB + tags
bun run packages/api/src/scripts/analyze-bpm.ts --apply --limit 50 --concurrency 4
```

**`scripts/backfill-genre.ts` — needs a live Lidarr** (genre comes from the artist's Lidarr/MusicBrainz metadata). Walks songs with no genre, groups them by artist, and looks each artist up **once** (`verifyGenre`), fanning the suggested genre out to all of that artist's genre-less songs. It **replaces** the empty set with Lidarr's (`setSongGenres`). Lidarr config + `secrets.json` fallback mirror `optimize-metadata.ts`; exits non-zero if no API key. The `library_genres` facet counts are **not** recomputed here — they refresh on the next full scan (matching the per-song genre route).

```bash
bun run packages/api/src/scripts/backfill-genre.ts             # dry run
bun run packages/api/src/scripts/backfill-genre.ts --apply     # write DB + tags
```

**`scripts/append-genre-backfill.ts` — needs a live Lidarr**, the **append** counterpart: it runs over the **whole** library (not just empty-genre songs) and **unions** Lidarr's genres into each song's existing set via `appendSongGenres` (case-insensitive dedup → idempotent, safe to re-run), writing the merged set to the DB + file tag. Use it to enrich songs that already carry tag genres without clobbering them; the dry run previews only the songs that would actually gain a genre. `--limit N` bounds the pass.

```bash
bun run packages/api/src/scripts/append-genre-backfill.ts               # dry run
bun run packages/api/src/scripts/append-genre-backfill.ts --apply       # write DB + tags
bun run packages/api/src/scripts/append-genre-backfill.ts --apply --limit 500
```

**`scripts/normalize-titles.ts` — applies `cleanDisplayTitle` to titles already in the library** (issue #775). The cleaner only ever ran on the way *in* (the organizer at ingest, and the advisory `suggested` field of `lookup_song_metadata`), so anything that landed before #722 — or was imported rather than organized — kept its junk title forever. The pure `planTitleNormalization` selects only the rows the cleaner actually rewrites; `--apply` puts each one through `mutateSongMetadata`, the same write `fix_song_metadata` uses (tag write → rescan → **verify**), never a direct `UPDATE` — a title lives in the file, so a DB-only write is reverted by the next scan. Counts only a change that verified, and appends every applied change to `<dataDir>/normalize-titles.log`.

`shouldStopAfterFailures` is the apply loop's circuit breaker, and both of its halves are load-bearing: it aborts only once failures pass an absolute floor (5) **and** exceed a strict majority of attempts. A run can cover thousands of songs, and #776 proved a whole *class* of write can fail silently and systematically — 407 albums pinned to a canonical tracklist vetoed every retag on them — so grinding on would achieve nothing and bury the signal. The floor alone would abort a good long run on one missing file; the ratio alone would fire on the first two failures of a short one. Neither fires without the other.

Run it **before** any dedupe sweep: normalizing is what makes `El Sucu Tucu (Official Video) 'The Visitor' Album` and `El Sucu Tucu` comparable at all — after it, Matias Aguayo showed four identical `El Sucu Tucu`.

```bash
bun run packages/api/src/scripts/normalize-titles.ts                     # dry run
bun run packages/api/src/scripts/normalize-titles.ts --apply
bun run packages/api/src/scripts/normalize-titles.ts --apply --limit=50
```

**Vocabulary (`services/title-clean.ts`).** A bracketed segment or `- X` / `| X` tail is removed only when **every** word in it is junk and at least one is CORE, which is what keeps `(Remix)`, `(En Vivo)`, `(feat. X)` and mixed segments like `(Official Video Remix)` intact. CORE names the artifact itself (video/audio/visualizer/lyric/letra/videoclip/hd/hq/4k/1080p/720p, plus `remaster`/`remastered`/`remasterd`/`remastering`); MODIFIER only ever qualifies one (official/oficial/music/full/version/edition) and a four-digit year. The year had to become a MODIFIER rather than CORE: `(Remastered 2009)` tokenises to `remastered` + `2009`, so a bare year would otherwise make the segment non-junk — but a year alone must never strip, so `(1999)` and `- 2003` survive. Apostrophes are dropped before tokenising so `Remaster'd` is one token instead of `remaster` + a bare `d`.

This conservatism is load-bearing, not incidental. Evanescence carries *Bring Me To Life* four times distinguished **only** by the suffix — `- Remastered 2023`, `- Demo / Remastered 2023`, `- AOL Session / 2003 / Remastered`, `- Live On Triple M's Garage Session / 2020 / Remastered 2023`. Because `demo`/`session`/`live` are not junk, only the first collapses and the four stay distinct; stripping the whole tail would turn them into four identical titles that a later dedupe pass would read as duplicates. Segments stay atomic for the same reason: `Fallen (Deluxe Edition / Remastered 2023)` is left whole rather than reduced to `Fallen`, because an edition marker can carry bonus tracks. `title-clean.test.ts` holds the Evanescence cluster as the regression.
