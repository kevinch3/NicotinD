# Library processing (background enrichment)

A single, extensible background processor that fills derived per-track metadata
(BPM, genre — and whatever comes next) for songs that are missing it. It runs
continuously while enabled, and it is **resumable** and **logged**.

> **Removed:** this used to run only inside a configurable daily window, and to
> expose a "compute regulator" (concurrency, batch size, and a yield-above-N%-GPU
> threshold). The window was a no-op in practice — the reference deployment ran a
> 23 h 45 m window — and issue #224's own measurement found the GPU yield changed
> neither throughput nor GPU memory. `batchSize` is now the constant
> `PROCESSING_BATCH_SIZE`; how much runs at once is the
> [`parallelJobs`](#paralleljobs--how-much-cpu-a-run-takes) setting. Standing down
> for another tenant on the card is `paused`'s job.

## Why

`bpm`/`genre` are only ever *read* from a file's tags at scan time; nothing
derives them. The manual scripts (`scripts/analyze-bpm.ts`,
`scripts/backfill-genre.ts`) can fill the gap but are one-off, never scheduled, and
new downloads regress (they land un-enriched). This subsystem makes enrichment a
continuous, hands-off background process while keeping the download pipeline fast
(transcode + tag + scan stay inline; everything slow is deferred to the background).

## Pieces

| Concern | File |
| --- | --- |
| Shared types | `@nicotind/core` `types/processing.ts` (`ProcessingSettings`, `ProcessingStatus`, `ProcessingTaskId`) |
| Settings store | `services/processing-settings.ts` (`app_settings` key `processing`) |
| Task registry | `services/enrichment/tasks.ts` (`ENRICHMENT_TASKS`) |
| Scheduler | `services/library-processing.service.ts` (`LibraryProcessingService`) |
| Admin routes | `routes/admin.ts` (`/api/admin/processing*`) |
| Web panel | `pages/admin/` (`AdminComponent`) + DI-free `lib/processing-progress.ts` |

## The task registry — the extension point

Each enrichment task implements `EnrichmentTask`:

```ts
interface EnrichmentTask {
  id: ProcessingTaskId;
  label: string;
  available(ctx): true | string;   // true, or a human reason it can't run
  countPending(db): number;        // COUNT(*) of the NULL-predicate — drives resume + progress
  run(db, ctx, limit): Promise<{
    applied: number;
    labels: string[];
    failed: number;                // items attempted (file present, work needed) but errored
    errorSample: string | null;    // one representative reason (ffmpeg stderr tail / sidecar error)
  }>;
}
```

The `analyzeBpm` / `analyzeKey` / `analyzeLoudness` primitives on `EnrichmentContext`
take an optional `onError(err)` callback; a decode failure fires it (returning null),
which the worker folds into `failed`/`errorSample`. A quiet null (e.g. audio too short
to lock a tempo) is **not** a failure. The audio-features task distinguishes a per-file
sidecar rejection (counted) from a whole-sidecar outage (not counted — songs just stay
pending).

Launch tasks:

- **bpm** — `WHERE bpm IS NULL`, available only when `ffmpegAvailable()`. Reads a
  tag BPM if present, else detects one **sidecar-first**: `ctx.analyzeRhythm`
  (the analysis sidecar's `POST /rhythm`, Essentia RhythmExtractor2013) when a
  sidecar is configured, falling back to `analyzeBpm()` (ffmpeg decode →
  `music-tempo`) when it isn't or is unreachable. Why: music-tempo makes
  frequent octave errors — it locks onto half- or double-tempo beat agents (a
  prod sample showed ~50% of stored BPMs off by 2× in *both* directions, e.g.
  AC/DC "Shoot to Thrill" stored 73 vs real ~141, ska tracks stored 175–182 vs
  real ~88), and the errors go both ways so no one-direction heuristic can
  repair them locally. A sidecar 422 (un-decodable file) is ledgered without
  attempting the local fallback (same bytes would fail again); a transport
  error falls back. Runs a bounded worker pool (`settings.concurrency`).
  Writes `library_songs.bpm` and the file tag (analyzed values only). Repairing
  historical octave errors: `scripts/analyze-bpm.ts --recheck` (below); repairing
  the ones that are a perceptual call rather than an error: the candidate chips
  (below).
- **genre** — `WHERE unresolvedGenreSql()`, available only with Lidarr. Uses
  `planGenreBackfill` so an artist is looked up **once** and fanned out to all their
  pending songs. Writes the **full Lidarr genre list** (best-first) by **appending**,
  not replacing: `appendSongGenres` unions Lidarr's set into whatever the song already
  has (existing first, so the current primary is preserved; case-insensitive dedup),
  writing the merged set to `library_song_genres` + the mirrored `library_songs.genre`
  primary and the `"; "`-joined merged list to the file tag. The pending filter is
  still empty-genre songs, so in practice this appends onto nothing — but the union is
  the invariant everywhere genre is detected (see below), and means a genre step never
  clobbers tag genres. Songs whose artist Lidarr can't resolve are
  `recordAnalysisFailure`d (not tallied — see the exclusion section below) so they drop
  out of the pending set after the attempt cap instead of being re-queried every batch
  forever.

  **A junk genre is not a resolved genre** (issue #694). The pending predicate is
  `unresolvedGenreSql()` (`genre-split.ts`), derived from `JUNK_GENRES` so the SQL and
  `isRealGenre` cannot drift, and it also `TRIM`s (a whitespace-only genre used to count
  as resolved). Before this, "has any genre at all" meant done, so yt-dlp writing
  YouTube's *category* — `Music`, `Entertainment` — into the genre tag made a song
  permanently invisible to **both** genre tasks: it satisfied `countPending`, and no
  amount of waiting would improve it. Measured on prod: **803
  songs across 440 albums** (of 15,939) were stuck this way — 485 `Music`, 261 `Other`,
  the rest `Genre`/`<Desconocido>`/`Entertainment`/`default`/whitespace. `Other` was
  already in `JUNK_GENRES` and ignored by radio, but the pending predicate had never
  consulted that vocabulary.

  `appendSongGenres` drops junk from **both** sides rather than preserving it in front,
  because appending onto `Music` would leave it at position 0 — still the primary — and
  the re-queue would achieve nothing. It falls back to keeping the placeholder when
  nothing real is found, since blanking the song is worse.

  The landing **gate** deliberately does *not* adopt this stricter predicate: a junk
  genre is good enough to let a download be seen, just not good enough to stop looking
  for a better one. Tightening the gate here would risk re-creating #687.

  Genre detection **always appends** (`appendSongGenres`), never overrides: the
  track-info sheet's "detect genre" apply (`POST /api/library/songs/:id/genre`), this
  task, and the on-demand `scripts/append-genre-backfill.ts` (dry-run unless `--apply`,
  optional `--limit`; runs over the **whole** library, not just empty-genre songs, and
  is idempotent via the dedup) all add rather than replace. Distinct from
  `backfill-genre.ts`, which only *fills* empty-genre songs and *replaces* their set.
  A curator **removing or reordering** a chip in that sheet is the one path from the UI
  that sends `mode: 'replace'` — "exactly this set, in this order" is only expressible
  as a song-scoped override (issue #684, see [web-ui.md](web-ui.md)).
- **key** — `WHERE key IS NULL OR key = ''`, ffmpeg-gated, **offline**. Reads a tag
  key if present, else `analyzeKey()` → the pure Krumhansl–Schmuckler estimator in
  `services/key-detection.ts` (chromagram via per-semitone Goertzel filters → KS
  major/minor profile correlation → key + Camelot code). Writes `library_songs.key`
  (e.g. "C major") and the file tag (ID3 `TKEY` / Vorbis `KEY`). **The estimator runs on a
  worker thread** (`services/analysis-worker.ts`, #1394), as does `analyzeBpm`'s music-tempo pass:
  the decode was already off-thread, but the chroma pass is seconds of pure CPU per track, and a
  `key` backlog on prod blocked the event loop ~4 s out of every ~4 s until it moved. Bulk script:
  `scripts/analyze-key.ts`. **Confidence-gated** (issue #187 task B5):
  `chromaToKey` always picks *some* key for any non-flat chroma — even white
  noise correlates ~0.5–0.6 with one of the 24 profile rotations — so a raw
  non-null result isn't reliable on its own. `isConfidentKey`
  (`key-detection.ts`, floor `MIN_KEY_CONFIDENCE = 0.5`, measured against 60
  real library tracks: ~33% self-consistency below the floor, climbing past
  70–90% above it) gates the result; below it, `analyzeKey` ledgers via
  `NoConfidentResultError` exactly like "too short"/"no tonal content" — same
  ledgered-not-tallied treatment, so an unreliable detection drops out of the
  pending set instead of writing a confidently-wrong key.
- **energy** — `WHERE energy IS NULL`, ffmpeg-gated, **offline**. Reads an
  `ENERGY` tag if present, else `analyzeLoudness()` (`loudness-analysis.ts`:
  ffmpeg `ebur128` → integrated LUFS + loudness range → derived 0..1 energy).
  The filter runs as `EBUR128_FILTER` (`framelog=verbose`), so ffmpeg prints only the Summary the
  parser reads: a 4-minute track's buffered stderr drops from ~300 KB to ~1 KB (#1312).
  Writes `library_songs.energy` + `loudness` and the `ENERGY`/`LOUDNESS_LUFS`
  file tags. Bulk script: `scripts/analyze-energy.ts`.
- **audio-features** — `WHERE danceability IS NULL`, gated on the **analysis
  sidecar** (`packages/analysis/`, configured via `NICOTIND_ANALYSIS_URL` /
  `analysis.url`; availability = live cached health probe, so the Settings row
  shows "not configured" vs "unreachable"). Tag-first: a file already carrying
  all five feature tags is adopted without a sidecar call. Otherwise `POST
  /analyze {relPath}` returns danceability/valence/acousticness/instrumental/
  mood + the EffNet embedding; the task writes the five columns + a
  `library_embeddings` row in one transaction, then the file tags. Concurrency
  is capped at 2 (the sidecar serializes inference). A sidecar loss mid-batch
  aborts the batch; songs stay pending. A **422** (un-decodable file) throws
  `AudioFileRejectedError` → ledgered + tallied so corrupt files auto-skip after
  `MAX_ANALYSIS_ATTEMPTS` (mirrors bpm/key/energy); a 404/503 stays `null` and
  un-ledgered (environmental — see the exclusion section below). Bulk script:
  `scripts/analyze-audio-features.ts`. See
  [audio-ml-enrichment.md](audio-ml-enrichment.md).
- **embeddings** (issue #1485) — `embeddingPendingClause`: features filled but no
  `library_embeddings` row under `EMBEDDING_MODEL`, or one whose `file_size` no longer matches
  the file (#258). Covers what `audio-features` cannot: tag-first adoption writes no vector, and
  the Opus conversion changed sizes under existing ones. Writes **only** the vector — no feature
  overwrite, no tag write — one worker (the sidecar serializes `/analyze`). **Default off**: it is
  ~9k songs of shared-GPU time, so the owner opts in. Measured on prod (2026-10-06): of 6,109
  stale rows, 3,442 had grown by ≤16 KB (our own tag writes) and 2,656 shrank >16 KB (transcode);
  only 6 of 6,114 stamps matched. Hence `rebaseAnalysisFileSize` also moves the embedding and
  descriptor stamps when they matched the pre-write size — without it every re-embed is re-staled
  by the next tag write and the pool never drains.
- **descriptors** (issue #641) — songs with no usable current-version row in
  `library_song_descriptors` (`descriptorsPendingClause`: no row, an older
  `DESCRIPTOR_VERSION`, or a stale `file_size`), gated on the sidecar's
  **`/health.descriptors` flag** rather than its model status — `POST
  /descriptors` needs no model files, so a models-less build still serves it.
  Stores the 40 raw timbre/groove/band values as one JSON row; not
  tag-mirrored (~5 s CPU per track), concurrency
  capped at 2, same 422-ledgered / 404-503-pending contract as audio-features.
  Bulk script: `scripts/backfill-descriptors.ts` (runs the same task body). See
  [audio-descriptors.md](audio-descriptors.md).
- **genre-audio** (issue #187 task A2, an audio-inferred genre fallback) —
  `WHERE (genre IS NULL OR genre = '') AND EXISTS (... task = 'genre')`, gated
  on the analysis sidecar like `audio-features` (and reuses its
  `ctx.analyzeAudioFeatures` call — the `genre_discogs400` head rides along on
  the same `/analyze` response). The `EXISTS` clause is load-bearing: it only
  fires once `genre` has already tried and ledgered the song as unresolved —
  without it, an audio-only guess could win a race against the authoritative
  Lidarr/MusicBrainz source for a song `genre` simply hasn't reached yet
  (writing a genre clears `library_songs.genre`, permanently removing the
  song from `genre`'s pending set). A Lidarr-less install never populates that
  ledger, so `genre-audio` never fires there — an accepted limitation, since
  this is a fallback, never a primary source. A confidence below
  `NICOTIND_GENRE_AUDIO_CONFIDENCE` (default 0.5 — **measured, not guessed**:
  the rejected-inference distribution peaks at 0.10-0.29 with no cluster under
  the cutoff, so relaxing it buys noise, and a genre-audio write is durable
  → [measurements/genre-audio-confidence-2026-08.md](measurements/genre-audio-confidence-2026-08.md))
  is ledgered via
  `NoConfidentResultError` (not tallied — the classifier ran and found
  nothing confident, mirroring an unresolvable genre); a build without
  the head (`genre: null`) is treated the same way. A confident hit is
  written via the provenance-tagged `library_genre_overrides` path
  (`source: 'essentia'`, scope `song`) — never `appendSongGenres` — so it can
  never overwrite a `user` override and combines non-destructively with any
  existing tag genres. See
  [audio-ml-enrichment.md](audio-ml-enrichment.md) and
  [library-scanner.md](library-scanner.md) "Multi-genre support".
- **genre-discogs** (issue #194, the #187 A1 _second_ provider) — album-scoped,
  same `EXISTS (... task = 'genre')` gate as `genre-audio` (runs over what the
  Lidarr `genre` task left behind). Groups the pending songs **by album** and
  runs one `ctx.lookupGenreForRelease` (the Discogs `genre` capability) per album
  — release-scoped because #187 measured album coverage at ~67% vs artist ~3%, so
  it can't ride the artist-scoped `genre` fan-out. A confident match
  (`confidence ≥ 0.8`) is written `library_genre_overrides` (`source='discogs'`,
  scope `album`, `status='applied'`) **and applied inline** so genres appear
  without a rescan; a lower one is `status='pending'` for curator review.
  Re-query is prevented by the override-existence skip + the per-song ledger; a
  lookup that **throws** (provider outage) is separated from a confident miss
  (`erroredAlbums` in `planDiscogsAlbumGenres`) and left unledgered so it retries.
  **Off by default** (`tasks['genre-discogs'] =
  false`) since it needs the consent-gated Discogs extension. Discogs' comma/slash
  top-level vocab is mapped separator-free (`discogs-genre-vocab.ts`) before it
  reaches `splitGenres`. See [discogs-plugin.md](discogs-plugin.md) "Genre
  enrichment".
- **artist-image** — per *artist*, not per song: artists with no
  `library_artwork(kind='artist')` row, `manual_override = 0`, `hidden = 0`, and a
  non-placeholder name (`isPlaceholderArtist`), most-prolific first (`album_count DESC`).
  Available with **Lidarr or Spotify** configured. Resolves a real portrait via
  `resolveArtistImageUrl` (Lidarr poster → Spotify fallback, one `artist.list()` per
  batch), writes the `library_artwork` URL via `setArtwork`, and evicts the cover
  route's negative-cache (`clearCoverNegativeCache`) so the portrait shows at once. It
  never touches a manually-overridden artist. The auto path for the artist grid — see
  [library-scanner.md](library-scanner.md) "Artist images" and
  [spotify-fallback.md](spotify-fallback.md). Its context carries `coverCacheDir` +
  `lookupArtistImageSpotify` (the Spotify portrait lookup, null when unconfigured).
- **artist-info** — per *artist*: artists with no `library_artist_meta` row,
  `hidden = 0`, most-prolific first (`album_count DESC`). Available when an
  artist-info-capable plugin is configured (currently Discogs). Resolves artist bios +
  external links via MBID-first lookup (`getMbid` for a cached MusicBrainz id →
  `ctx.lookupArtistInfo(mbid)`), writes the result to `library_artist_meta` via
  `upsertArtistMeta`, or writes a tombstone (bio=NULL, urls=[]) on no MBID / no result.
  A lookup that could not answer (Lidarr or MusicBrainz down) writes nothing, so the artist stays
  pending: `resolveMbidViaLidarr` reports `unavailable` apart from `no-match` (#1582).
  Skips `manual_override = 1` rows entirely (writes never run; pending predicate excludes
  them). See
  [library-scanner.md](library-scanner.md) "Artist bios".

- **artist-identity** — per *compound artist string*, not per song. Resolves whether a
  delimited artist like "Bob Marley & The Wailers" (one act) vs "Bob Marley, Peter Tosh"
  (two artists) should be split, and caches the decision in `library_artist_identity` so
  the **synchronous scanner** can split with zero network calls (see
  [library-scanner.md](library-scanner.md) "Multi-artist support"). Pending = distinct
  delimited `artist`/`album_artist` strings lacking a fresh (7-day TTL) authority row, judged
  on `artist_key` so one row covers every spelling of the compound (#1440).
  Available with **Lidarr** configured (`ctx.resolveArtistIdentity`, a memoized
  `artist.lookup` wrapper). Per compound it records `single` (the whole string is a
  canonical artist → keep whole), `split` (every part resolves to a real artist →
  members feed the confirmed set), or `unknown` (Lidarr has no confident opinion —
  recorded anyway so it drops out of the pending set until the TTL lapses; the scanner's
  library-atomic confirmation then decides). Like `artist-image` it's per-artist, so it
  has no per-song "done" column. One-shot seed:
  `scripts/resolve-artist-identity.ts` (dry-run default, `--apply`).

- **popularity** (issue #220) — `WHERE popularity IS NULL`, always available (ListenBrainz
  needs no credentials). The first *extrinsic* signal: it reads each pending song's
  `mbRecordingId` tag, **batches** all the MBIDs into one `ctx.lookupPopularity`
  (`ListenBrainzClient` → `POST /1/popularity/recording`), and writes a log-normalized 0–1
  `library_songs.popularity` + `popularity_source='listenbrainz'`. Three misses are distinct:
  no-MBID-tag and LB-confirmed-no-data are confident misses ledgered-not-tallied
  (`NoConfidentResultError`); a transient 429/outage (the MBID absent from the response map)
  is **not** ledgered so it retries. **Not tag-mirrored** (extrinsic + drifts), so the scanner
  omits it from its upsert entirely and it survives rescans without a COALESCE. Default-on.
  Full detail in [popularity.md](popularity.md).

### Durability vs. the periodic full scan

The scanner runs frequent full scans. A plain `col = excluded.col` upsert would
revert any **DB-only** enrichment to the (tag-less) file value before the task's
slower/failable file-tag write lands. So `genre`, `bpm`, `key`, and all seven
perceptual columns (`energy`, `loudness`, `danceability`, `valence`,
`acousticness`, `instrumental`, `mood`) are written
`COALESCE(excluded.col, library_songs.col)` in `library-scanner.ts`: a file tag that
*carries* the value still overrides, but a tag-less rescan keeps the enrichment.
This is why a backfill that writes only the DB (e.g. a script killed mid-run before
its tag writes) reverts, while the background task — which completes tag+DB per song —
sticks.

### Enrichment tag writes are coalesced per song (issue #1311)

Several tasks mirror a new song's results into its file (`bpm`, `key`, `energy`,
`audio-features`, and the three genre fills). Each write is a container rewrite — on Opus a
picture read, a remux and a re-attach — and each moves the file's mtime and size, which are in
the transcode-cache key (`transcodeCacheKey`), the waveform-cache key and the scanner's stat
cache. Up to five writes per new song meant five invalidations of each and five re-parses.

So the DB write stays immediate and the **file** write is queued: with `deferTagWrites` set on
the context (the production `createEnrichmentContext` sets it), `writeTagsRebased` calls
`enqueueTagWrite`, which merges the field names into the song's row in
`library_pending_tag_writes`. `LibraryProcessingService` calls `flushPendingTagWrites` at the end
of every batch — after every task has run over the batch's songs — so a new song gets one write
carrying every field. A tick with enrichment disabled or paused still flushes what is queued: it
mirrors values already in the DB rather than doing new enrichment.

- **Per song, never a timer.** The queue is a table keyed by song id and the flush walks it; there
  is no debounce slot for one song's flush to cancel another's. A song's failure is logged and
  dropped for that song alone.
- **Persisted.** A restart loses nothing: the first batch (or disabled tick) after boot flushes
  the rows the previous process left.
- **Values are re-read, never stored.** The row holds field names only; the flush reads every
  value from `library_songs` / `library_song_genres` as it is at flush time. A curator edit made
  between enqueue and flush is therefore what gets written — a stale derived value cannot
  overwrite a correction. An edit that lands *while* the write is in flight is caught by
  re-reading after the write: the row is kept and the next flush mirrors the newer value.
- **Same write path.** The flush calls the context's `writeTags` (`writeAudioTags`), so picture
  preservation (#1280), the refusal on an unreadable picture and the mp4 freeform carry all
  apply unchanged; then it re-anchors the ledger via `rebaseAnalysisFileSize` exactly as the
  per-task write did (#690, below).
- **A vanished song is dropped, not carried.** A row whose song is gone gets no write and is
  deleted. It is `SONG_CARRY_EXEMPT`: a re-minted song was rebuilt from file tags that never got
  the values, so its columns are NULL and the tasks re-run and re-queue on the new id.
- **A failed write is best-effort, as before.** It is logged and the row dropped — the DB is
  authoritative and the tag a mirror, the same contract as the per-task write it replaced.

Scripts and fakes that leave `deferTagWrites` unset keep the immediate write.

All IO-heavy primitives come from the injected `EnrichmentContext`
(`ffmpegAvailable`, `readTags`, `writeTags`, `analyzeBpm`, `lookupGenre`,
`fileExists`), so tasks are unit-tested with fakes — no real ffmpeg/Lidarr.

### Not for operator-triggered whole-library passes

`ENRICHMENT_TASKS` is for *unattended, per-song* enrichment. Destructive library-wide passes an
admin starts and watches — metadata-optimize, the Opus standardization, a full rescan — live on the
separate `MaintenanceService` registry (`services/maintenance/`, issue #622), which mirrors this
one's vocabulary deliberately. `runNow()` here drains **every** runnable task and this scheduler
runs in the background, so putting them here would both over-trigger and auto-run them; see
[metadata-optimize.md](metadata-optimize.md) "Running it in the background" for the full four-reason
rationale.

### Adding a future task (e.g. mood)

1. Add the storage column + scan-time read (mirror `bpm`).
2. Add the id to `ProcessingTaskId` (and the web `core` shim).
3. Append one `EnrichmentTask` to `ENRICHMENT_TASKS` with its NULL-predicate
   `countPending`, an `available` gate, and a `run` that reuses a primitive on
   `EnrichmentContext` (extend the context if it needs a new one).

The scheduler, settings, status, SSE, and UI pick it up generically (the per-task
checkbox renders from `settings.tasks`/`status.availability`).

## Scheduler behaviour

Modeled on `WatchlistService` (interval + a `busy` guard so runs never overlap):

- **`tick()`** (periodic, default 60 s): when disabled (`phase: disabled`) or paused
  (`phase: paused`, see below) it does nothing; otherwise runs **one bounded batch per
  runnable task**. The short interval + guard make the work effectively continuous.
- **`runNow()`** (admin "Run now"): drains batches in a loop, overriding `paused`,
  until nothing is pending or a batch makes no progress.
- **`cancelRun()`** (admin "Stop"): aborts the current run between tasks/batches
  **without** disabling the scheduler. The cancellation token is reset at the start
  of every run.
- **`stop()`**: full shutdown (clears the interval + aborts). Wired into SIGTERM/SIGINT.
- **`enrichNewSongsNow()`** (eager, out-of-band): the post-scan nudge. `scanIncremental`
  (`index.ts`) fires it fire-and-forget after every organize+scan so a new download's
  analysis starts immediately instead of waiting for the next tick. It shares the `busy`
  guard (no-op while a run is in flight — the tick picks the songs up), and it never
  decides visibility: the songs are already landed.

## Landing is instant; `landed_at` = first seen

A scanned song is in the library the moment the scanner commits it. Enrichment is
something that happens *to* a landed song, never a condition of landing — the
surfaces that need analysis (radio, recommendations) hold un-analysed tracks out
themselves through the shared eligibility predicate ([radio.md](radio.md) "Feed
eligibility"), which is a per-surface question with a per-surface answer, not a
library-wide hold.

- **`landed_at`** (`library_songs`, `db.ts`): epoch ms of the song's **first scan**. The
  scanner stamps it in `persist()`'s INSERT column list and leaves it out of the
  `ON CONFLICT … DO UPDATE SET`, so a rescan preserves first-seen; nothing else writes
  it. No listing filters on it. It is the `fillNewAlbumMetadata` watermark ("albums with
  a song newer than the last pass") and the `list_recent_songs` / `/recent-songs`
  ordering key, indexed for both.
- **`landing_backfill_v2`** (`library_sync_state`, `applySchema`): a database written by
  a gated build can hold rows still `NULL` at upgrade time; the marker-gated one-shot
  stamps them once so the column has the same meaning for every row. (`landing_backfill_v1`
  is the historical marker from when the gate first shipped; kept so marker semantics stay
  stable.) The retired hold-for-review marker is swept in the same block.
- **Why the gate went** (#687 strand, #466 deep links, #807 stuck cards, #901 mid-batch
  race — one defect class each time: a visibility predicate answering an easier question
  than "is this song in the library"). The decisive number: on prod, quarantine lasted ≤1 min
  for 4,989 of 14,974 songs but **>24 h for 7,195** (mean ~14 h), so an invisible download
  was the common path. Deleting the mechanism also removed the review inbox, the
  `processing` pipeline stage, per-task gates and the escape-hatch env var — a download
  now has nothing to be stuck *behind*.

### Failure diagnosis, feedback & Sentry

Both ffmpeg call sites (`track-analysis.ts` `decodePcm`, `loudness-analysis.ts`
`analyzeLoudness`) **capture stderr** and fold its tail into the thrown/logged error
via `summarizeFfmpegStderr`, so a decode failure reports *why* (e.g. "Invalid data found
when processing input") instead of a bare "exited with code 183". why: a real bug where
every decode failed opaquely and the reason was thrown away.

Each run tallies `failed`/`lastError` into `ProcessingStatus` (persisted + streamed over
SSE). At a run boundary the scheduler calls `flushFailures`, emitting **one aggregated
event per failing task** through an injectable `reportFailure` sink — defaulting to
`captureProcessingFailure` (`observability/sentry.ts`), which is a no-op when Sentry is
unconfigured and uses a task+sample `fingerprint` so a broken decoder collapses into a
single Sentry issue rather than one event per file. `runNow` reports once for the whole
drain; `tick` once per batch.

A "run" for the tally spans one **continuous drain**: consecutive batches that still
find work continue accumulating `processed`/`failed`/`lastError`; the first batch that
finds work *after the queue ran dry* — or an explicit `runNow`, a `disabled` phase, or a
**process restart** — resets them. why: the tally is persisted + reloaded across
restarts, so without a session boundary a long-resolved failure banner ("38 failed —
ffmpeg …") stayed on the panel forever, even after the offending files were excluded by
the ledger below.

The drain boundary (`drained` in `LibraryProcessingService`) replaced a **window
session** when the processing window was removed. `phase === 'idle'` cannot stand in
for it: `finishRun()` sets `idle` after *every* batch. And a batch that finds nothing
must **not** reset, or the "Processing complete — N enriched" summary would be wiped by
the very next tick, 60 s after finishing — so the boundary fires on work *re-appearing*
(`wasDrained && total > 0`), not on the queue emptying.

The restart boundary exists because a restored tally belongs to the *previous* process —
a deploy once carried 2,300 pre-fix sidecar failures into a perfectly healthy run's
display. The restored counts remain visible until the new process's first batch (so the
panel still shows last-known state after a reboot), then reset.

`processOneBatch` leaves the phase `running` between batches; a run's terminal `idle` is
set exactly once by `finishRun`, so an SSE client sees a single `running → idle`
completion (not one per batch). The Settings panel uses that transition to toast the
outcome (see Web).

### Corrupt/undetectable-file exclusion (stop retrying files that can't yield a result)

Without this, a permanently-broken file (e.g. a truncated download that ffmpeg rejects
with "Invalid data") stays `NULL` forever, so it's re-attempted — and re-alerted — on
*every* run. `enrichment/analysis-failures.ts` + the `library_song_analysis_failures`
table (keyed `(song_id, task)`) fix that:

- On a hard per-item failure the worker calls `noteItemFailure`, which both tallies the
  run and `recordAnalysisFailure`s it (incrementing `fail_count`, storing the file `size`
  + a truncated reason).
- **Undetectable results are ledgered too, but not tallied.** `analyzeBpm`/`analyzeKey`
  signal a deterministic "analysis ran, found nothing" outcome (signal too short/quiet to
  lock a tempo, no tonal content) via `NoConfidentResultError` on the `onError` callback.
  `noteItemFailure` records those in the ledger — otherwise the same undetectable files
  head the `created DESC` selection and are re-decoded every batch forever, starving
  everything queued behind them (in prod this wedged the bpm task on ~95 files and kept
  the corrupt ones from ever reaching the ledger) — but does **not** count them as run
  failures: nothing is broken, so they must not trip the panel banner or Sentry.
  Environmental nulls (music-tempo module unavailable) deliberately stay un-ledgered so
  files remain pending until the environment is fixed.
- Once `fail_count` reaches `MAX_ANALYSIS_ATTEMPTS` (3), the task's `countPending`/`run`
  SELECTs exclude the file via `notPermanentlyFailedClause` (a bare correlated
  `NOT EXISTS`, threshold + task inlined so it drops into an existing `LIMIT ?` without
  new params). So `total`/"remaining" comes to mean *analyzable* remaining.
- **Reset is content-based**: the clause matches on `file_size IS library_songs.size`, so
  a re-download (which changes the size) re-includes the file automatically. A *success*
  calls `clearAnalysisFailure` to wipe the row outright.
- **An un-ledgered failure must still stamp an attempt** (issue #851). Several modes are
  deliberately never ledgered, so an outage cannot permanently exclude a song. That rule
  is right; combined with a `LIMIT`-bounded pool ordered on a fixed key it livelocks —
  the window is refilled from the very rows that just failed, so the frontier never
  advances. On prod that froze `popularity` with 12,309 of 17,622 songs never examined
  once. Every un-ledgered path therefore calls `noteAnalysisAttempt`, which upserts
  `last_attempt` and *only* `last_attempt` (touching `fail_count` there would let a
  genuinely broken file evade the cap forever), and every song pool orders on
  `leastRecentlyAttemptedOrderSql`: never-attempted first — newest-first among them, so a
  fresh download still enriches promptly — then least-recently-attempted. A task that
  writes no attempt rows sorts entirely on NULLs and keeps its old `created DESC` order.
  `artistOriginTask` solved the same class earlier with a TTL tombstone
  (`ORIGIN_RECHECK_TTL_MS`); the ledger stamp generalises it.

  **"Every un-ledgered path" was aspirational until #1048.** The #851 fix was only ever
  wired into `popularity`; `audioFeaturesTask`'s two un-ledgered branches — the transport
  throw (which includes the client-side `ANALYZE_TIMEOUT_MS` abort) and the sidecar-returned-
  no-result 404 — stamped nothing. One 8 h 35 m track that could not finish inside the 120 s
  timeout therefore sat at the head of every window forever: 96 of 96 recent `audio-features`
  failures on prod were that one file, while the sidecar burned ~100% CPU re-running analyses
  whose results were always discarded. The lesson is about the *shape* of the claim: a rule
  stated universally ("every un-ledgered path") is worth a gate or a test per path, because a
  single unconverted call site reproduces the whole defect and the prose keeps reading as true.
  → [popularity.md](popularity.md), [audio-ml-enrichment.md](audio-ml-enrichment.md)
- **A confident negative is terminal, not a strike** (issue #689). A
  `NoConfidentResultError` means "we asked, no such data exists for this recording" — a
  final answer. It sets `terminal = 1` on the ledger row, and both clauses read
  `terminal = 1 OR (fail_count >= MAX AND size matches)`, so the task settles on the first
  answer instead of after three. When the task was still a landing gate, a track whose licence was
  definitively unobtainable had to fail three times before it was allowed into the
  library, which stranded 261 songs across 220 albums on prod (#687). `terminal` is deliberately *not* size-guarded — the answer is a property of
  the recording, not of the bytes — and `countSkippedFiles` deliberately ignores it, since
  those files are not broken.
- **Our own tag writes must not look like a re-download** (issue #690). Enrichment writes
  its results back into the file, moving its size by a few hundred bytes; the ledger then
  read that as new bytes and reset `fail_count` to 1, so the file could never reach the
  cap. Tasks therefore write through `writeTagsRebased` — or its deferred flush, which does
  the same — which calls `rebaseAnalysisFileSize` to move `library_songs.size` and every
  ledger row for the song to the post-write size together. A *genuine* outside change — which nothing rebases —
  stays the only thing that resets a counter. On prod this livelocked 62 songs and
  half-landed whole albums, landing 7 of 10 tracks and hiding the album entirely.
- **Scope now covers the decode + metadata-resolution tasks**, each
  provenance-aware so environmental outages never get ledgered:
  - `bpm`/`key`/`energy`: an ffmpeg *decode* failure reliably means the *file*
    is bad (corrupt / truncated) — ledgered + tallied as run failures.
  - `audio-features`: the sidecar throws `AudioFileRejectedError` on HTTP **422**
    (it reached + tried to decode the file but the bytes are unusable —
    "Invalid data" / "decoded audio too short"). That's a per-file condition
    mirroring the decode tasks, so it's ledgered + tallied. A **404** (file not
    visible to the sidecar — usually a `MUSIC_DIR` mount mismatch that 404s
    *every* file) and a **503** (models not loaded) stay `null` and are **not**
    ledgered: those are environmental, and permanently skipping on them would
    leave the whole library excluded even after the sidecar is fixed. This was
    the prod stall: ~32 sub-10 KB junk/AppleDouble files 422'd every run, the
    task had no ledger so they stayed pending forever, tripping `runNow`'s
    `applied === 0` early-exit after one batch.
  - `genre`: a song whose artist Lidarr can't resolve is ledgered (so it stops
    being re-queried every batch — a real prod backlog of ~1100 songs across
    ~150 Lidarr-unknown artists starved the queue) but **not** tallied as a
    failure: nothing is broken, Lidarr simply has no genre. A re-tag/re-download
    changes the size and re-includes it.
- `artist-image` (per-artist; failures there are metadata-service issues, not
  audio-file problems) is **not** ledgered.
- `countSkippedFiles` (distinct files at the cap) surfaces as `ProcessingStatus.skipped`,
  shown in the panel as "N files skipped: unreadable or not analyzable (re-download to
  retry)".
- **A retired task's rows are swept, and its settings key with it** (issue #779). The
  ledger is keyed `(song_id, task)` and nothing dropped a task's rows when the *task* was
  removed: the rolled-back licence feature (#683) still owned **16,063 rows — 62% of the
  whole table** — that no code path could read or clear, distorting the first read of
  every ledger-shaped question. `PROCESSING_TASK_IDS` (core) is now the single runtime
  list of live tasks, with `ProcessingTaskId` *derived* from it so the two cannot drift,
  and `applySchema` deletes any ledger row whose `task` is not in it. Deliberately **not**
  marker-gated: the sweep derives its denominator from the live registry, so a task
  retired later is swept without a new migration, and on a ledger of live tasks it is a
  no-op. The same list filters the persisted settings blob — `getProcessingSettings` read
  its *top-level* fields one by one precisely so a retired one could not survive, but
  `tasks`/`gates` were bare spreads, so `licence: true` sat in `app_settings.processing`
  and was re-written on every save. The filter allowlists the live **task ids**, not the
  gates defaults: gating a task the defaults do not gate is a legitimate admin choice.

### Runtime hardening — ffmpeg timeouts

Each ffmpeg decode is spawned with a wall-clock **kill timer** (`DECODE_TIMEOUT_MS` 120s
for the bpm/key head-slice; `EBUR128_TIMEOUT_MS` 180s for the full-file energy pass). A
90 s slice decodes far faster than realtime, so the timer only trips on a hung/pathological
file — where it `SIGKILL`s ffmpeg and surfaces a "timed out" error (counted like any other
failure, so it feeds the exclusion ledger). Without this, one file that makes ffmpeg hang
would leave a worker's `Promise` unresolved, wedging the whole run (and the `busy` guard)
indefinitely.

### Resume & logging

Resume is inherent: each task selects by its `… IS NULL` predicate and writes
incrementally, so an interrupt/restart simply continues with whatever is still
pending. Run progress (`processed`/`total`/`lastItems`/`phase`) is persisted to
`app_settings.processing_status` so the UI shows last counts after a restart. Every
enriched item is appended to `<dataDir>/library-processing.log`
(`<iso>\t<task>\t<label>`) and emitted as a `ProcessingStatus` snapshot on the
service's `'status'` EventEmitter (the SSE source).

**Pending counts are cached, not recounted per emit (#1356).** A snapshot carries every task's
`countPending`, and a batch emits after each task — so an idle tick used to run ~17 full passes over
all 13 tasks' pending predicates (~190 ms a pass on a replay of prod's DB), measured on prod as two
1–1.5 s event-loop stalls every minute with no request in flight. Now a batch counts once at its
start (`countAllPending`) and recounts only a task whose `run` applied or failed something; emits
outside a batch reuse the cache for up to `PENDING_CACHE_TTL_MS` (60 s, the tick interval); the admin
`getState()` always recounts, so opening the panel shows fresh numbers.

## Admin API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/admin/processing` | `{ settings, status }` (status has per-task pending counts + availability reasons) |
| PUT | `/api/admin/processing` | Update settings (enable, pause, `parallelJobs`, per-task flags) |
| POST | `/api/admin/processing/run` | `runNow()` (overrides `paused`) |
| POST | `/api/admin/processing/stop` | `cancelRun()` |
| GET | `/api/admin/processing/stream` | SSE status snapshots (progress bar + snippets) |

All admin-only; `503` when the service isn't wired.

## Web

Admin-only **Library processing** panel in Settings (`data-testid="processing-panel"`):
enable and pause toggles, the parallel-jobs select (`data-testid="processing-parallel-jobs"`),
per-task checkboxes (greyed with the
availability reason when ffmpeg/Lidarr is missing), a progress bar + live snippet
list driven by an `EventSource` on the stream endpoint, and Run now / Stop. Percent
and phase-label math is the DI-free, unit-tested `lib/processing-progress.ts`.

**Feedback (this change):** "Run now" is disabled while a run is starting or in progress
(`runNowDisabled()`, label flips to "Running…"); "Stop" is disabled unless a run is
active. A failure count + reason renders in the progress area (`data-testid="processing-failed"`).
When a *user-initiated* run settles, the panel toasts the outcome via `ToastService`
(error with the reason if any item failed, success otherwise) — gated on having seen a
`running` frame so background runs and the priming frame stay silent. The pure
`runOutcomeToast` / `isRunning` helpers in `lib/processing-progress.ts` carry that logic
and are unit-tested.

## Runtime load controls + sidecar status

Prod host `kpc` shares one **P4000 8 GB** across NicotinD analysis, Immich ML and Ollama, so
processing load is a shared-resource concern, not just a throughput knob.

There used to be a "compute throttle" panel here exposing `concurrency`, `batchSize` and a
`gpuBusyPercent` courtesy yield (issue #224). All three were removed: the yield changed neither
throughput nor GPU memory. `PROCESSING_BATCH_SIZE` (25, tracks claimed per pass) stays a
constant in `library-processing.service.ts`; `LibraryProcessingDeps.batchSize` exists only as a
**test seam** — no route, config file or UI writes it.

### `parallelJobs` — how much CPU a run takes

On a small CPU-only host (a four-core NAS) the decodes of one run can occupy the whole machine,
so the number of songs a task works on at once is a setting: a whole number from 1 to 8, default 3.
It is read for every batch, so a saved value applies from the next batch without a restart.
`PUT /api/admin/processing` rejects anything else with a `400`. The retired `concurrency` key is
still ignored, so a blob that carries it cannot bring an old value back.

Tasks run one after another, so the number is not multiplied across tasks. What it governs:

| Work | Effect |
| --- | --- |
| BPM, key (ffmpeg decode + analysis worker thread) | up to `parallelJobs` songs at once |
| Energy and loudness (ffmpeg `ebur128`) | up to `parallelJobs` songs at once |
| Genre from audio, descriptors (sidecar requests) | `parallelJobs`, capped at 2 |
| Audio features, embeddings (sidecar requests) | always 1 |
| Tag writes after a batch | always 1 |

It is not a hard CPU limit:

- ffmpeg and ffprobe children also share the process-wide `NICOTIND_FFMPEG_SLOTS` pool
  ([configuration.md](configuration.md)). Batch work holds at most one slot fewer than its size
  (the core count by default), so on four cores no more than 3 decodes run, whatever the number.
- One ffmpeg child runs several threads of its own: an `ebur128` pass measured about two cores
  (ffmpeg 8.1), and `-threads 1 -filter_threads 1` barely changed that. At 1 the energy task can
  therefore still keep two cores busy.
- The analysis sidecar is a separate process with its own threads.
- Streaming, downloads, scans and maintenance passes are not processing runs and are unaffected.

`paused` below is the other lever, and is also the way to stand down while another tenant needs
the card.

### `paused` — a runtime throttle, not an off switch

`enabled: false` is a *persistent* statement ("this deployment does not do background
enrichment"). Pausing is the different, temporary thing an admin wants when another tenant needs
the GPU **right now**: stop the background work, but don't reconfigure the install.

`ProcessingSettings.paused` (+ the `paused` member of `ProcessingPhase`) is that lever, and it is
deliberately weaker than `enabled` in three ways:

- **It never hides a download.** Landing is instant and independent of the scheduler, so pausing
  skips background enrichment and nothing else — new music is visible while paused, just not yet
  analysed.
- **`runNow()` overrides it.** The admin override reads no pause flag, so "Run now" still drains.
  Pause throttles the *automatic* loop, not the human pressing the button.
- **`enabled: false` wins the label.** When both are set the phase reports `disabled`, because the
  persistent statement is the more informative one.

Persisted settings written before this field existed have no `paused` key;
`getProcessingSettings` merges over `DEFAULT_PROCESSING_SETTINGS` so they read `false` rather than
`undefined`. `PUT /api/admin/processing` rejects a non-boolean with a `400`, and the Admin panel
exposes it as `data-testid="processing-paused"`.


## A tag write must land on an already-tagged file (issue #760)

`writeAudioTags` silently no-op'd on `.opus` and `.ogg` whenever the file **already carried the tag
being replaced** — which is every retag, by definition.

In an Ogg container the Vorbis comments *are* stream metadata, while ffmpeg's `-metadata` writes
*global*. The muxer merges global into the comment header only where the stream has no value for
that key, and `-c copy` brings the old comment along — so the old value wins. `.flac` and `.m4a`
read global metadata and were not affected *by this defect* (album artist was, for a different
reason — see below).

The blast radius was the whole tag-writing surface — ~19 call sites including BPM, key, energy and
genre analysis, lyrics, the organizer's ingest tagging, identify-apply and MCP `fix_song_metadata` —
on a library that transcodes lossless to Opus by default. The fix writes every `-metadata` at
`-metadata:s:a:0` as well; both scopes are set rather than branching per container, since neither
family is harmed by carrying the same value twice.

**Why it survived a round-trip test.** `audio-tags.test.ts` already asserted an Opus round-trip and
passed — because it generates its fixture with *no* metadata, the one input shape where the bug
cannot appear. The test was true and irrelevant: a fixture that excludes the defect is the
"denominator" failure in test clothing. The regression tests now start from an already-tagged file
across all four containers, and one reproduces prod's actual file (`CD A 2000.opus`, whose scrambled
title matched its filename — so when the write vanished, the scanner's filename fallback refilled
the same wrong value and the revert read as a scanner bug).

## A tag key ffmpeg does not recognise lands *beside* the old value (issue #914)

#760 fixed the metadata **scope**; #914 is the one key whose **name** ffmpeg rewrites. Every key
`writeFfmpegTags` emits equals ffmpeg's own generic name up to case — `ALBUM`, `ARTIST`, `TITLE`,
`TRACK`, `DATE`, `GENRE` — so `av_dict_set` replaces the value `-map_metadata 0` carried in. Album
artist is the sole exception: ffmpeg's generic name is `album_artist`, with an underscore, while the
*Vorbis* name is `ALBUMARTIST`. Writing the Vorbis spelling creates a **second** dict entry rather
than replacing the first, so the muxer emits two `ALBUMARTIST` comments and the reader takes
whichever it meets first.

It also accumulates. A write over an already-doubled file folds the pair into one
`ALBUMARTIST=NEW;OLD` comment and adds a fresh one beside it, so a third pass reads back
`"NEW;OLD"`. That concatenated name then defeats `isVariousArtists` (`VA_PATTERNS` is anchored) and
feeds `albumIdFor`, minting a split album — the bug manufactures the fragmentation class that
`applyMissplitMerge` exists to clean up, while that same tool no-ops for the same reason.

On `.m4a` the write **never** landed at all, tagged or not: the ipod muxer only knows
`album_artist`. `.mp3` is unaffected — the ID3 path writes `TPE2` through node-id3.

The fix is the generic key. On-disk output is unchanged for external tools: the muxer's own
conversion table still emits `ALBUMARTIST` on ogg/opus/flac and `aART` on m4a. Files the bug already
doubled collapse back to a single correct comment on the next write — but nothing rewrites them on
its own, so a prod row that already reads a stale or concatenated album artist needs the affected
`fix_song_metadata` / missplit-merge call re-run.

**Why it survived the #760 regression block.** That block asserted title, artist and album across
all four containers — the three keys whose name ffmpeg happens to accept — and generated its fixture
with no album artist at all. The same "the fixture excludes the defect" failure the section above
already names, one field over. The fixture now carries `album_artist=` (the generic key: the Vorbis
spelling writes nothing on `.m4a`, which would make the assertion vacuous on the one container where
the write was never landing), and each container retags twice, since a single retag reads back
correctly on Ogg while leaving the second comment on disk.

## "The write did not land" and "the rescan did not apply it" are different bugs (issue #964)

`mutateSongMetadata` writes the tag, runs an incremental rescan, then re-reads the **row** and
reports any divergence. Everything between the successful write and that row was unaudited, so a
single error — `Tag write did not persist` — was returned for two unrelated failures, and the one it
names is the rarer of the two.

The rescan is the other culprit, and it has at least three ways to leave the row stale:

- **The file was de-selected as a duplicate.** `selectAlbumTracks` keeps one file per
  `${disc}:${title}`, so retagging a title onto a title a neighbour already holds makes the pair
  collide. `reconcileAlbums` persists with `full=false` (no prune) and `pruneAlbumOrphans` only
  deletes rows whose file is **gone from disk** — the loser is still there. Its row survives frozen
  at the pre-retag value. Pinned by *a de-selected duplicate leaves its row behind* in
  `library-scanner.test.ts`.
- **The rescan threw.** `scanIncremental` catches, logs and resolves normally, so a failed reconcile
  is indistinguishable from a clean one at the call site.
- **Path inference refilled the old value.** A file whose name carries no `" - "` takes its title
  from the filename, so a tag the reader could not see is replaced by the name — the same shape that
  made #760 read as a scanner bug.

So the file is now re-read before the report is written. `readTags` is an injectable dep mirroring
`writeTags`, defaulting to `readAudioTags`:

| The file carries | Reported as | Carries |
| ---------------- | ----------- | ------- |
| the **old** value | `Tag write did not persist` (unchanged) | `requested`, `actual` |
| the **requested** value | `Tag write landed but the rescan did not apply it` | `requested`, `actual`, `onDisk` |

`onDisk` is set only when the file carries **every** diverged field at the requested value. Anything
less keeps the older, blunter error, which makes the fallback the safe one: an unreadable file
returns `{}`, which reads as "the write did not land" rather than inventing a rescan fault. Until
#1151 that fallback was also where every `disc` fix ended up, and every `year` fix on an ID3v2.4
mp3, because the reader could not see those fields at all; both are confirmable now. Both routes
(`PATCH /api/library/songs/:id/metadata` and the MCP `fix_song_metadata`) forward `onDisk` when it is
present.

The web track-info sheet shows the reason string verbatim — `tagErrorFrom` reads the response's
`error` field directly and does **not** go through `ERROR_CODE_I18N_KEYS` (the result carries no
`code`), so both strings surface in English regardless of UI language, as the old one already did.

**The report outlives the response.** A caller may be unattended — `normalize-titles.ts`, a curator
triage round — so an error that lives and dies inside one HTTP response is a silence. Either
verification failure now also files a `song` flag through `createCurationFlag`, created by
`system:tag-write`, its reason the error plus the diverged field names, so the file appears in
`list_review_flags` and the review feed. That function refreshes a target's existing open flag
instead of minting a second, so a retried write cannot pile up: two consecutive failed writes on one
song leave exactly one open flag. The three pre-write failures (unknown song, no music dir,
`writeAudioTags` returning false) file nothing — a 404 is not a lost write.

**Refreshing that flag does not spend a human's wording.** This is the first automated writer with
reach into a table curators write by hand, and the refresh-instead-of-pile rule would otherwise
replace a curator's judgement with a generated error string. So `createCurationFlag` keeps the
existing reason when an actor named `system:*` meets an open flag a non-`system:` actor wrote —
`isAutomatedActor`. The row still refreshes in every other direction: a `system:` actor overwrites
its own earlier reason, and a human overwrites a machine's.

A file the tracklist de-selects is still unfixable through this path; the honest error tells the
curator that, instead of sending them to look for a tag-writing bug that is not there.

**An alias rewrite is not a divergence (issue #1071).** The scanner stores `artist` and
`album_artist` through the artist alias map (`aliasFix`: the `library_artist_aliases` row keyed by
`normalizeArtistForGrouping(name)`, else the name). So a request of `Maria Becerra` lands as
`María Becerra`, and a byte-for-byte check reported that correct write as
`Tag write landed but the rescan did not apply it`. The verifier now compares both artist fields
against `canonicalArtist(db, requested)`, the same one-row lookup, and a success reports the
canonical spelling in `applied`. This is strict, not a fold: a case or accent variant with no alias
row still reports a divergence, because the scanner would not have produced it.

## An mp3 whose in-place tag write does not stick rewrites the container (issue #964)

The writer for this already existed; mp3 just could not reach it. `writeAudioTags` routed `ID3_EXTS`
to `writeId3Tags` (node-id3's `id3.update` — an in-place merge) and everything else to
`writeFfmpegTags`, which remuxes with `-map_metadata 0 ... -c copy` into a `.nicotind.tmp` and
renames. That is exactly the repair #964 asked for, unreachable for `.mp3` only because
`FFMPEG_MUXERS` had no entry for it. It has one now, and the ID3 branch falls through to it.

**The fallback is keyed on the read-back, never on the boolean.** `writeId3Tags` RETURNED TRUE for
the reported file — a `false` exits earlier with `Failed to write tags` — so a fallback gated on
`false` could never fire on this class. An mp3 write is therefore believed only where the file reads
it back: the requested fields in `ID3_VERIFIABLE_FIELDS` are compared against a fresh
`readAudioTags`, and one that still differs triggers a single ffmpeg rewrite. That set is
deliberately narrower than `AudioTags`: the perceptual features go through `toFixed`, so a faithful
write reads back rounded, and comparing them would remux every analysis write forever.

`compilation` is excluded too, but for the opposite reason to the one #917 gave. It *does* write on
mp3 now (#1256) — node-id3 passes an unrecognised four-character frame id through, so `TCMP` lands —
and the rewrite this list triggers would **destroy** it, because ffmpeg's mp3 muxer will not emit
`TCMP` from `-metadata`. Listing it would turn a landed write into a lost one on every repair. The
rewrite path therefore restores `TCMP` (and `USLT`) through node-id3 afterwards, reading both off
the file first so a rewrite triggered by some *other* field cannot strip them.

`bpm`/`discNumber` became readable in #1151 and do round-trip exactly, so they *could* join the set.
They deliberately do not: this list decides whether to rewrite the container, neither is a field a
curator corrects, and widening the rewrite trigger is a cost paid on every write for a divergence
nothing reads.

Two things the container rewrite must not break, both pinned by tests that fail without them:

- **The TXXX feature frames.** `-map_metadata 0` carries `ENERGY`/`LOUDNESS_LUFS`/`MOOD` and the
  Picard TXXX ids across the remux, which is what the analysis writers depend on.
- **The year.** ffmpeg defaults the mp3 muxer to ID3v2.4, which stores a year as `TDRC` rather than
  v2.3's `TYER`. `FFMPEG_MUXER_ARGS` pins `-id3v2_version 3`: what node-id3 writes, and the one
  version both readers agree on. `readAudioTags` also reads `TDRC` since #1151, so a foreign v2.4
  file is no longer yearless — but the pin still matters, because node-id3's `update` downgrades the
  header to v2.3 and writes `TYER` while **leaving any existing `TDRC` in place**. A file that has
  been through both carries two year frames with different values, and only `TYER` is the fresh one.

ffmpeg also re-emits an inherited `USLT` as a TXXX frame no reader here maps back to `lyrics`, so the
rewrite is followed by a node-id3 merge that puts the lyrics frame back.

`WriteAudioTagsDeps.readTags` is the injectable seam for that read-back, mirroring the `readTags`
dep on `mutateSongMetadata`; it exists so the failure class is testable, since node-id3's update
could not be made to lose a write on any real mp3 shape tried here.

## The two mp3 readers agree (issue #1151)

`readAudioTags` parses an mp3 with **node-id3**; the scanner parses the same file with
**music-metadata** (`parseTrack`). Every post-write audit above compares one against the other —
`readOnDiskConfirmation` reads the file with node-id3 and disagrees with a row music-metadata
filled — so a library-level disagreement produces the divergence of the section above with no fault
anywhere in the write path. That is a fourth candidate cause for #964, and the only one measurable
with no prod access.

`audio-tags.readers.test.ts` is the measurement: same file, both readers, field by field, over every
mp3 shape NicotinD produces. It found three fields that `writeId3Tags` emitted and no read branch
mapped — `bpm` (TBPM), `discNumber` (TPOS), and a `year` on an ID3v2.4 file (TDRC) — and pinned them
as today's truth so that closing #1151 would fail the test rather than make it a quiet lie. #1151
closed by **inverting** those assertions, which is what they were for.

The ID3 branch now maps `bpm` from `d.bpm`, `discNumber` from `d.partOfSet`, and `year` from
`d.year ?? d.recordingTime`. Every one of them arrives from node-id3 as a *string*, and TRCK/TPOS
carry a `position/total` pair as often as a bare number, so all three go through the shared
`parseLeadingNumber`. The Vorbis/m4a branch had the same write-only gap — `writeFfmpegTags` emits
`DISC` and `BPM` — and now maps `c.disk?.no` and `c.bpm` beside them.

Two things this bought:

- **`bpm = tags.bpm ?? null`** — the preference for a file's own BPM over a DSP run, in both the BPM
  route and `analyze-bpm.ts` — could never fire on an mp3, so every mp3 was re-analysed even when it
  already carried a BPM we wrote. It fires now.
- A `disc` fix, and a `year` fix on a v2.4 mp3, can be confirmed by `readOnDiskConfirmation` instead
  of reading as non-persistence on a write that landed perfectly (#964, #1013).

The order in `d.year ?? d.recordingTime` is load-bearing and has its own test. See the year bullet
above: a retagged file carries both frames, and `TDRC` is the stale one.

## One-time prod backfill

For an existing library, run the manual scripts inside the container once to fill
the backlog quickly (the processor then keeps up with new downloads):

```bash
docker exec <container> bun run packages/api/src/scripts/backfill-genre.ts --apply       # fast, needs Lidarr
docker exec -d <container> bun run packages/api/src/scripts/analyze-bpm.ts --apply --concurrency 4   # slow, offline
docker exec -d <container> bun run packages/api/src/scripts/analyze-key.ts --apply --concurrency 4   # slow, offline
docker exec -d <container> bun run packages/api/src/scripts/analyze-energy.ts --apply --concurrency 4  # slow, offline
docker exec -d <container> bun run packages/api/src/scripts/analyze-audio-features.ts --apply          # needs the analysis sidecar up
```

All are dry-run without `--apply` and resume on re-run. **Run them sequentially**, not
concurrently — multiple writer processes plus the app fight over the SQLite write
lock. Prefer the in-process processor (or admin **Run now**) over scripts:
it shares the app's connection (no lock contention) and completes tag+DB per song so
nothing reverts on the next full scan.

### The curator picks the metrical level (`candidates`)

`--recheck` repairs the *machine's* octave errors in bulk. It cannot repair the
ones that are not errors at all. RhythmExtractor2013 locked 152 onto Bad Bunny's
"Un coco" with high confidence; the track is felt at ~76. Both readings describe
the same beat grid at different metrical levels, and which one is "the tempo" is
a perceptual judgement, not a measurement. No confidence threshold separates them
because the detector is not unsure — it is sure about a level the listener does
not use.

Two consequences shaped the design (issue #876):

1. **Re-running detection cannot help.** RhythmExtractor2013 is deterministic, so
   the drawer's "Re-analyze" button returning a different number is impossible by
   construction. (It was worse than useless before: the route short-circuited on
   the stored value, so the button was a no-op and a wrong BPM was permanently
   stuck. `{ force: true }` on `POST /songs/:id/analyze` is the fix.)
2. **The alternatives already existed and were discarded.** The extractor returns
   a per-window `estimates` list alongside the winner; `rhythm.py` unpacked it
   into `_estimates` and dropped it.

So `POST /rhythm` now also returns `candidates` — `rank_bpm_candidates(primary,
estimates)`, ordered: the detected value, then half and double, then genuinely
distinct estimates. The octave pair leads because it is the failure the list
exists to fix; the estimates trail because they cluster around the winner and
mostly dedupe away. Dedupe tolerance, the plausible-tempo window and the list cap
are the three dials, named as constants at the top of `rhythm.py`.

The drawer renders the candidates as chips beside the BPM (curator-only, and
never the value already showing). Tapping one calls the curator-gated
`PUT /songs/:id/bpm`, which writes the DB *and* the file tag, so the human's
choice survives a rescan exactly the way an analyzed value does. Its bounds
(`MIN_APPLIABLE_BPM`/`MAX_APPLIABLE_BPM` in `routes/library.ts`) are deliberately
wider than the candidate window: that one filters machine guesses, this one only
has to reject nonsense.

### BPM octave-error repair (`--recheck`)

The pre-sidecar library was BPM'd by music-tempo, which wrote octave errors
(half/double tempo) into **both** the DB and the file tags. `--recheck`
re-detects *every* song via the sidecar (required: `NICOTIND_ANALYSIS_URL`),
deliberately ignoring the poisoned tags, and overwrites only when the new
detection is confident and disagrees — policy is the unit-tested
`shouldUpdateBpm` in `track-backfill.ts` (fill any NULL; overwrite an existing
value only when Essentia confidence ≥ `--min-conf`, default 1.5 on its 0–5.32
scale, and the difference exceeds ±2 BPM). ~1.3 s/track sidecar analysis, so a
10k-song library is a few hours:

```bash
NICOTIND_ANALYSIS_URL=http://<analysis-host>:8000 \
  bun run packages/api/src/scripts/analyze-bpm.ts --recheck            # dry run, prints planned changes
NICOTIND_ANALYSIS_URL=http://<analysis-host>:8000 \
  bun run packages/api/src/scripts/analyze-bpm.ts --recheck --apply    # write DB + tags (log: analyze-bpm-recheck.log)
```
