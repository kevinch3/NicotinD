# Audio-ML metadata enrichment (Essentia → tagging models)

Design + implementation record for the model-dependent metadata wishlist — valence,
danceability, acousticness, mood/vibe, instrumentation/vocal-presence — that the
light deterministic enrichment (key/bpm/genre, see
[library-processing.md](library-processing.md)) can't produce. Status: **built**
(2026-07, minus section markers and the LLM layer — see below). The sidecar lives
in `packages/analysis/`; the bun side is the `audio-features` + `energy`
enrichment tasks.

The shipped pipeline:

1. **Essentia** extracts an embedding per track (EffNet-Discogs 1280-d, plus a
   MusiCNN 200-d for the valence head).
2. **Tagging/classification heads** run on the embedding and produce the labels
   (mood, danceability, valence, voice/instrumental, acousticness, genre).
3. ~~The labels + embedding feed an **LLM** for narrative descriptions~~ —
   **dropped scope**: the user chose pure audio analysis; no LLM anywhere in the
   pipeline. The catalogue + deterministic recipes (playlist-generation.md §2)
   consume the labels directly. §3.4/§5.5 below are therefore not pursued.

> **Runtime unification was investigated and declined.** The sidecar's pinned TensorFlow 2.5 sits
> beside PyTorch if ML vocal isolation is ever added, which raised the question of consolidating
> both onto ONNX Runtime. Measured on the prod P4000 and answered **no-go** —
> [docs/onnx-runtime-spike.md](onnx-runtime-spike.md) records why (Demucs cannot export to ONNX:
> its STFT front-end uses complex tensors ONNX can't represent). Read it before re-opening the
> question.

## Implementation decisions (as built)

- **D1 — energy/loudness are bun-side, not sidecar**: `loudness-analysis.ts`
  spawns ffmpeg `ebur128` and derives a 0..1 energy from integrated LUFS +
  loudness range. They work with no sidecar (the degradation requirement) and
  have exactly one writer per column. Two tasks: `energy` (ffmpeg-gated) and
  `audio-features` (sidecar-health-gated).
- **D2 — tag keys**: `ENERGY`, `LOUDNESS_LUFS`, `VALENCE`, `DANCEABILITY`,
  `ACOUSTICNESS`, `INSTRUMENTALNESS` (0..1 / LUFS numerics) and `MOOD`
  (happy|sad|aggressive|relaxed|party) — written as Vorbis comments and ID3 TXXX
  by `audio-tags.ts`, read back by the scanner (`featureTagsFromNative`) so
  tagged files are dense from the first scan on any install.
- **D3 — valence normalization in the sidecar**: the emomusic head emits 1..9;
  the HTTP contract is uniformly 0..1. Mood = argmax over the five mood heads
  (per-head class order is inconsistent — encoded in `app/features.py`).
- **D4 — CPU by default, GPU as a build ARG (with inherent CPU fallback)**: the
  `essentia-tensorflow` wheel bundles CPU libtensorflow 2.5.0. `--build-arg
  GPU=1` (Dockerfile) swaps the vendored lib for **Google's official GPU build
  of the exact same version** (sha256-pinned) and pip-installs the CUDA-11
  runtime wheels (`[gpu]` extra in pyproject). Mechanics: the essentia
  extension links the vendored file by its auditwheel-mangled name via
  `$ORIGIN` RPATH, so the GPU `.so` is dropped in **under that exact name**;
  its `libtensorflow_framework.so.2` dependency lands alongside (resolved via
  the extension's inherited DT_RPATH). **Fallback is TF's own behavior, not
  ours**: CUDA libs are `dlopen`'d, so a GPU image started without a GPU (or
  on a driverless host) silently runs on CPU — one image works everywhere.
  `runtime_device()` (`app/models.py`) mirrors that rule for `/health`:
  "gpu" only when `ANALYSIS_GPU_BUILD=1` (baked by the ARG) *and* a probe of
  `libcuda.so.1` reports a device. `TF_FORCE_GPU_ALLOW_GROWTH=true` is set so
  TF doesn't grab all GPU memory (the card may be shared, e.g. with a game
  streamer). Enable per-host via the opt-in `docker-compose.gpu.yml` overlay
  (build arg + nvidia device reservation — `-f docker-compose.gpu.yml` or
  `COMPOSE_FILE`; see docs/deployment.md "GPU passthrough").
- **D5 — `library_embeddings` keyed `(song_id, model)`** so a second embedding
  model can coexist; the vec is a packed Float32 blob, reused later for
  similarity (playlist-generation.md §2b).
- **Sidecar contract**: `POST /analyze {relPath}` resolved against the sidecar's
  own `MUSIC_DIR` (no shared absolute paths); `GET /health` reports
  `modelVersions` (the drift anchor) plus `rhythm` (tempo availability) and
  `descriptors` (the model-free `POST /descriptors` — timbre/groove/band
  descriptors over a 44.1 kHz window, issue #641; see
  [audio-descriptors.md](audio-descriptors.md)). Models pinned by URL + sha256
  in the Dockerfile (~27 MB total).
- **D6 — `genre_discogs400` head (issue #187 task A2, an audio-inferred genre
  fallback)**: the classifier head this section's own "recommended stack"
  table always listed but that was never wired up, closing the gap. It's a
  400-way **multi-label sigmoid** (`op: Sigmoid`, per the model's published
  schema) over the *same* EffNet-Discogs frames `audio-features` already
  computes — no second embedding pass. `app/genre_labels.py` bundles the 400
  Discogs `"Genre---Style"` class labels (e.g. `"Rock---Alternative Rock"`)
  as a committed JSON data file (`app/data/genre_discogs400_labels.json`),
  fetched from the model's own published metadata rather than
  hand-transcribed. `app/features.py`'s pure `derive_genre()` takes the
  top-1 label, splits genre from style, and reports the sigmoid probability
  as `confidence`. **`genre` is a sibling field on `/analyze`'s response, not
  folded into `features`** — a genre-parsing bug must never null out real
  perceptual-feature data (`AnalysisResult.genre` defaults to `None` so
  older callers/tests are unaffected). The bun-side `genre-audio` fallback
  task that consumes this (confidence-gated via `NICOTIND_GENRE_AUDIO_CONFIDENCE`,
  default 0.5; provenance-tagged via `library_genre_overrides.source =
  'essentia'`) shipped in a follow-up PR — see
  [library-processing.md](library-processing.md) ("genre-audio") and
  [library-scanner.md](library-scanner.md) "Audio-inferred genre fallback
  (Essentia)" for the task predicate, ledger behavior, and the race-with-
  `genreTask` fix (the fallback only fires once `genre` has already ledgered
  the song as unresolved — a last resort strictly *below* MusicBrainz/Lidarr,
  deliberately weak on regional genres like Chamamé/Argentine folclore).
  `AudioFeaturesClient`'s `genre` field parses independently of `features` in
  bun too, for the same reason: an older deployed sidecar predating this head
  must degrade to `genre: null`, not fail the whole `/analyze` payload.
- **`POST /rhythm {relPath}` → `{bpm, confidence, method}`** (`app/rhythm.py`,
  Essentia RhythmExtractor2013 *multifeature* over an ffmpeg-decoded 90 s
  44.1 kHz slice, ~1.3 s/track). Added because the bun-side detector
  (music-tempo) makes frequent octave errors — half *and* double tempo, ~50%
  of a prod sample — while RhythmExtractor2013 matched known tempos on every
  confident spot-check. Deliberately independent of the TF model registry
  (tempo needs no models, so /rhythm keeps working when model files are
  absent; injectable `RhythmAnalyzer` protocol mirrors `ModelRegistry` for
  contract tests). Consumed by `AudioFeaturesClient.rhythm()`: the bpm
  enrichment task, the on-demand analyze route, and
  `scripts/analyze-bpm.ts --recheck` (octave-error repair — see
  library-processing.md) all prefer it over music-tempo. `confidence` is
  Essentia's 0–5.32 scale (in practice <1.5 = poor lock).
  **Time signature was evaluated and rejected**: Essentia's `Meter`
  (BeatsLoudness → Beatogram chain) returned 2.0 for 4/4 AC/DC and 12.0 for
  6/8 Metallica — too unreliable to store; proper meter needs downbeat
  tracking (madmom-class dependency), deferred.
- **Decoding is ffmpeg, not Essentia's loader** (found in live verification):
  the essentia pip wheel's bundled AudioLoader can't decode Opus — the
  library's standard codec — so `app/models.py load_audio` decodes any codec
  to 16 kHz mono f32 via the ffmpeg CLI (installed in the image) and feeds the
  raw PCM to the TF predictors. Golden test `test_opus_decodes` guards this.
- **Vorbis tag writes were silently broken app-wide** (also found in live
  verification): `writeFfmpegTags`' tmp output ends in `.nicotind.tmp`, so
  ffmpeg could not infer a muxer and every Opus/FLAC/ogg/m4a tag write failed
  (bpm/key/genre/lyrics included) — masked by the COALESCE durability
  contract. Fixed with an explicit `-f <muxer>` per extension; an ffmpeg-gated
  Opus round-trip test in `audio-tags.test.ts` guards it.

## 0. Recommended model stack (the answer)

**Use Essentia-TensorFlow as the core of steps 1+2** — it already bundles both the
embeddings *and* a full suite of MTG-Jamendo classifier heads, so one library covers
feature extraction and tagging. Concretely:

| Role | Choice | Why |
| --- | --- | --- |
| Low-level features + framework | **Essentia (essentia-tensorflow)** | C++/Python, music-tuned, ships pretrained models + extractors; the de-facto choice |
| Primary embedding | **EffNet-Discogs** (`discogs-effnet-bs64`, 1280-d) | modern, music-specific (Discogs), best tagging accuracy; one embedding feeds every head |
| Secondary embedding (similarity / portability) | **MusiCNN-MSD** (200-d) | tiny, fast, good for the "more like this" vector in playlist-generation.md §2b |
| Classifier heads (on the embedding) | Essentia MTG models: `danceability`, `mood_{happy,sad,aggressive,relaxed,party,electronic,acoustic}`, `voice_instrumental`, `genre_discogs400`, valence/arousal (`deam`/`emomusic`) | covers the whole wishlist; each head is a tiny MLP on the cached embedding |
| Narrative / concepts / naming | **Claude (latest model)** via the existing plugin/LLM path | structured outputs only (filters, labels, prose), weekly + cached |

VGGish/OpenL3 are viable embeddings but EffNet-Discogs + MusiCNN are
better-matched to music tagging and lighter; OpenL3 is notably slower on CPU. We can
add OpenL3 later if a downstream task needs its embedding space.

> **Acousticness** = the `mood_acoustic` head; **instrumentation/vocals** =
> `voice_instrumental`; **valence** = `deam`/`emomusic` valence; **danceability** =
> the `danceability` head; **mood** = the `mood_*` ensemble. **Section markers** are
> *not* an Essentia classifier — they need structural segmentation (e.g.
> `msaf`/`all-in-one`); treat as a separate, later, heavier task.

## 1. Architecture — a GPU Python sidecar

Essentia/TensorFlow is a Python/C++ stack; NicotinD is Bun/TypeScript. So the models
live in a **separate `analysis` service** in the compose stack, not in the API
container:

```
@nicotind/api (bun)                          analysis sidecar (python, GPU)
  EnrichmentTask "audio-features" ──HTTP──▶  POST /analyze {path}
    (windowed processor)          ◀──JSON──   { embedding:[…], tags:{danceability,
                                                 valence, mood, instrumental, …},
                                                 model_versions:{…} }
```

- **Sidecar** (`packages/analysis/` or a `Dockerfile.analysis`): FastAPI + Essentia-
  TensorFlow, models **loaded once at startup and kept warm**, GPU-enabled
  (`runtime: nvidia` / device reservation — the host has a Quadro P4000). Reads the
  shared `/data/music` volume (same mount the API uses), returns embedding + labels.
  Stateless; the bun side owns the DB.
  **Deployment pitfall**: the sidecar resolves `relPath` against *its own* mount, so
  every music-volume override (e.g. the host bind in `docker-compose.override.yml`)
  must be applied to the `analysis` service too. If it isn't, the API decodes files
  fine while the sidecar 404s every `/analyze` call, and the whole audio-features
  backlog silently stays pending (this happened in prod: the override rebound
  `/data/music` for nicotind/slskd/lidarr but left `analysis` on the empty named
  volume).
- **Bun side**: a new `audio-features` `EnrichmentTask` (same registry/window/resume
  pattern as key/bpm/genre) calls the sidecar, **caches the embedding** in a
  `library_embeddings` side-table (keyed on `songId`; reusable for *every* head + the
  similarity engine in playlist-generation.md §2b) and writes the derived labels to
  new `library_songs` columns (`danceability REAL`, `valence REAL`, `acousticness
  REAL`, `instrumental REAL`, `mood TEXT`) — additive, COALESCE-preserved on rescan
  like bpm/key. Gate the task on sidecar reachability (degrade gracefully when it's
  down, exactly like the Lidarr/ffmpeg gates).
- **LLM step**: a separate weekly job (not per-track in the hot path) that reads the
  cached labels + library aggregates and produces playlist concepts/names/blurbs via
  the existing plugin LLM path. Pure prompt-build + structured-parse; schema-validate
  every LLM-proposed filter before use.

Why a warm sidecar and not a per-track CLI: TF model load is multi-second; a
per-track `spawn` would pay it 7043×. A warm service amortizes it to ~zero.

## 2. Data model

- `library_embeddings(song_id PK, model TEXT, dim INT, vec BLOB, updated_at)` — the
  EffNet/MusiCNN vector (Float32 packed). The expensive artifact; compute **once**,
  reuse for all heads + similarity. Survives rescans (keyed on path-derived songId).
- `library_songs` additive columns: `danceability`, `valence`, `acousticness`,
  `instrumental` (0..1 reals), `mood` (text label). COALESCE-preserved (see the
  durability contract in library-processing.md).
- `ProcessingTaskId` gains `'audio-features'` (+ web shim + Settings checkbox).

**Embedding freshness (#1485).** `library_embeddings.file_size` is the #258 content check, and every
enrichment tag write moves the file. `rebaseAnalysisFileSize` re-anchors the embedding and descriptor
stamps together with `library_songs.size` (only rows that matched the pre-write size, so a real
replacement stays a miss). The separate `embeddings` task re-embeds the rest — see
[library-processing.md](library-processing.md).

## 3. Deterministic test strategy

Model inference is float-valued, so we **don't** assert exact numbers in CI. Three
deterministic layers:

1. **Plumbing / contract tests (bun, in CI)** — the `audio-features` task + sidecar
   client tested against a **mocked sidecar** returning fixed JSON (the established
   injected-fake pattern from `enrichment/tasks.test.ts`): assert DB + embedding-table
   writes, label ranges, COALESCE durability, resume (`… IS NULL` reselect), and
   graceful 503 when the sidecar is unreachable. Fast, hermetic, no model.
2. **Invariant / range tests (python sidecar, own job)** — for any input: every score
   ∈ [0,1]; `mood` ∈ the known vocab; embedding length == declared `dim`; identical
   input → identical output (determinism); `model_versions` present. These hold
   regardless of the audio.
3. **Golden-fixture + discriminative tests (python, gated)** — commit a few tiny
   fixtures (synthetic + short CC clips): (a) **snapshot** each model's output and
   assert future runs match within an epsilon → catches model/version drift; (b)
   **discriminative sanity**: white-noise vs. a pure tone → `instrumental` separates;
   a 4-on-the-floor 128-BPM synthetic → `danceability` high; a solo-voice clip →
   `voice_instrumental` leans voice. Loose thresholds, deterministic direction.
4. **LLM step (bun, in CI)** — the prompt-builder and structured-output parser are
   pure functions tested with fixed fixtures; assert every LLM-proposed filter
   validates against the recipe schema (reject hallucinated columns). No live LLM.

These give a green CI signal without a model present, plus a model-present job that
guards accuracy drift — mirroring how the rest of the codebase tests fuzzy subsystems
(pure logic in CI, integration gated).

## 4. Compute budget — this server (i7-6700K, 31 GiB, Quadro P4000)

Library: **7043 tracks, ~4 min avg**. The **P4000 (8 GB, ~5.3 TFLOPS FP32)** is the
decisive factor — it's shared with the wolf/game-streaming containers but idle most
of the time.

| Path | Per track (decode + embed + heads) | Full library (7043) | Notes |
| --- | --- | --- | --- |
| **GPU (P4000), warm sidecar** | ~1–2 s | **~2–4 h** single-stream; **<1 h** if batched | embedding once; heads ~free; ffmpeg decode dominates |
| CPU-only (8 threads), warm | ~8–15 s | ~16–30 h single; **~4–6 h** at 4–6 workers | TF on AVX2; fine as a fallback |
| Section markers (later) | ~10–30 s (GPU) | several h | structural model, separate pass |
| LLM (weekly, concepts/blurbs) | n/a | minutes + cents | aggregate prompts, cached; not per-track |

Recommendation: **GPU sidecar, batched, embeddings cached.** First full pass ~2–4 h
on the P4000 (run it in the existing maintenance window); thereafter only new
downloads are processed (seconds each). Re-running heads after a model update is
~free because embeddings are cached. RAM is a non-issue (21 GiB free; each model set
~1–2 GiB). **Caveat:** the P4000 is shared with wolf — schedule the bulk pass when
game streaming is idle, and the windowed processor already confines heavy work to the
configured hours.

**Measured (2026-07-08, P4000, GPU=1 image, same track, warm models):** CPU 21.4 s →
GPU 5.4 s per track (~4×; the residual is the CPU-side ffmpeg decode, which now
dominates). First GPU inference adds ~4 s of one-time cuDNN autotune. TF holds
~4.3 GB VRAM with `TF_FORCE_GPU_ALLOW_GROWTH=true` (coexists with other GPU tenants
on the 8 GB card — keep an eye on it if another large model is resident). CPU/GPU
outputs are numerically identical (embedding max |Δ| ≈ 2e-7, features equal).

> Contrast: the current pure-JS `key` analysis is CPU-bound at ~3–4 s/track (~7 h)
> precisely because it can't use the GPU. Moving heavy DSP/inference to the GPU
> sidecar is the structural fix — and a candidate to *also* offload key/bpm later.

## 4a. Measured GPU behaviour on prod (issue #224)

Issue #224 asks to *reduce* GPU usage, and proposed concurrency caps as the lever. Measured on the
reference host `kpc` (Quadro P4000, 8 GiB, shared with Immich ML + Ollama) against the live sidecar,
**the concurrency lever does nothing on either axis** — the pressure is somewhere else entirely.

### Method

`POST /analyze` is idempotent and writes nothing, so it can be driven directly as a pure compute
probe with no DB mutation. A **fixed** set of 12 landed songs (150–300 s duration, `ORDER BY id` so
every run analyses the same audio), one warm-up pass to exclude model load, then two timed passes per
concurrency. The probe runs as a Bun script *inside* the API container to avoid shell escaping.

Two earlier harnesses produced garbage and are worth recording so nobody repeats them:

1. **Randomising the file set per run** made runs incomparable — track duration dominates cost, so
   concurrency 1 measured 11 s in one run and 38 s in another.
2. **Shell/`xargs` escaping mangled the paths** into fast 404s, which read as "all concurrencies are
   equally fast (~4 s)". Verifying HTTP status (`200`, ~27 KB, `embedding.dim === 1280`) is what
   caught it — always assert the probe *succeeded* before timing it.

### Result: throughput is flat

| concurrency | run 1 | run 2 | succeeded |
| ----------: | ----: | ----: | --------: |
|           1 | 26.4 s | 26.4 s | 12/12 |
|           2 | 26.3 s | 26.3 s | 12/12 |
|           4 | 26.2 s | 26.2 s | 12/12 |
|           8 | 26.3 s | 26.1 s | 12/12 |

Under 1 % spread. ~2.2 s per track either way. The sidecar serialises inference regardless of how
many requests arrive concurrently — `/analyze` is a sync `def` handler and Essentia/TF inference does
not overlap — so **raising `concurrency` buys nothing, and lowering it to 1 costs nothing.**

### Result: memory is flat too — and that's the actual problem

Peak GPU memory during the runs was **7,631 MiB at concurrency 1 and 7,631 MiB at concurrency 8** —
identical, because it is not a function of *concurrency*. A freshly recreated container reports
**~85 MiB**; after the first inference the sidecar ratchets to 7,631 MiB of the 8,192 MiB card and
**holds it while idle**, until restarted.

`TF_FORCE_GPU_ALLOW_GROWTH=true` is already set (Dockerfile) and is working as documented — it stops
TF grabbing everything *up front*. It does not make TF ever **release** grown memory, which is the
behaviour that matters on a shared card.

So NicotinD occupied **93 % of the shared GPU permanently after one analysis**, whether or not a
processing window was running. That was the GPU-citizenship problem — not concurrency.

### Root cause: one model's batch size (issue #605)

The 7.6 GB was long assumed to be irreducible TF allocator behaviour. It was not — it was **one
predictor**, found by measuring VRAM after each individual inference call on a 323 s track:

| stage | VRAM |
| --- | ---: |
| container idle, models built (construction is lazy) | 165 MiB |
| after the EffNet call | 2,233 MiB |
| after all 8 EffNet heads | 2,233 MiB |
| **after the MusiCNN call** | **7,631 MiB** |
| after emomusic + genre heads | 7,631 MiB |

`TensorflowPredictMusiCNN` allocated **~5.4 GB** to produce a 216×200 array feeding exactly one
feature (valence). Essentia's predictors do take a `batchSize` (its docs: `-1`/`0` means "accumulate
all patches and run a single session") — the knob is one layer above the `ConfigProto` surface
Essentia doesn't expose. Sweeping it on the same track:

| `batchSize` | VRAM | wall |
| ---: | ---: | ---: |
| default (= 64) | 7,629 MiB | 2.7 s |
| 16 | 3,265 MiB | 2.1 s |
| **4** | **977 MiB** | **1.5 s** |
| 2 | 713 MiB | 1.5 s |
| 1 | 457 MiB | 3.0 s |

4 is both the memory sweet spot and the **fastest** setting — the large default was not buying
throughput, it was losing it. With `batchSize=4` the full pipeline peaks at **2,235 MiB instead of
7,631 MiB**, freeing **5.4 GB**, with **bit-identical** feature output (embedding head and every
derived feature match exactly, so no library re-analysis is needed). Shipped as
`musicnn_batch_size()` / `ANALYSIS_MUSICNN_BATCH_SIZE`.

Two things did *not* help, recorded so nobody retries them:

- **EffNet cannot be bounded.** Its published graph is the *bs64* variant with 64 baked into a
  `Reshape`; any other `batchSize` fails with `Input to reshape is a tensor with 10240 values, but
  the requested shape has 81920`. Its 2,233 MiB is a hard floor. (A `bsdynamic` variant exists
  upstream — Essentia publishes one for the ONNX build — if pushing below 2 GB ever matters.)
- **`TF_GPU_ALLOCATOR=cuda_malloc_async` crashes this build** — see below.

At 2.2 GB the sidecar leaves ~6 GB free. That headroom was what made the ~3.0 GB BS-RoFormer
vocal separator co-hostable at all (measured together on kpc at ~5.2 GB during a separation);
that sidecar was removed in #1024, so the headroom is now spare —
see [docs/vocal-isolation-spike.md](vocal-isolation-spike.md).

### Consequences for the existing controls

- The `concurrency` value (#224's shipped half) is a **CPU/queueing** control, not a GPU one. It was
  removed because it was presented as a GPU regulator; the Admin `parallelJobs` setting is a CPU
  control only ([library-processing.md](library-processing.md)).
- `gpuBusyPercent` gated a pass on *utilisation*, so it protected other tenants from our compute —
  but not from our **allocation**, which is what would make an Immich ML or Ollama model load fail.
  A co-tenant can be starved while `nvidia-smi` reports 0 % utilisation. That yield has since been
  removed for exactly this reason; `paused` is the manual stand-down.

### Making the allocation visible (shipped)

Because the pressure is allocation, not utilisation, the Admin GPU pill now renders **VRAM
used/total** alongside the utilisation % (`MetricPillComponent.gpuMemoryLabel`, fed by the
`memoryUsedBytes`/`memoryTotalBytes` that `system-metrics.ts` already parses from
`nvidia-smi --query-gpu=…,memory.used,memory.total`). So an operator sees `GPU 3% · P4000 · 7.5 GB /
8.0 GB VRAM` and can tell the card is 93 %-held even while utilisation reads near-zero. When a vendor
reports VRAM but no utilisation, the pill's fill bar falls back to the memory ratio rather than going
neutral-grey. This is the one part of the reduction goal that is a pure code change; it makes the
problem legible but does not itself cap the allocation.

### The reduction, shipped: idle-release (not the `memory_limit` the issue assumed)

The issue's stated fix — a hard `memory_limit` logical-device cap — turned out to have **no
reachable surface**: Essentia constructs `TensorflowPredictEffnetDiscogs`/`TensorflowPredict2D`
directly (`app/models.py`), never exposing a `ConfigProto`/`tf.config` the way plain
`tensorflow.keras` code would. Patching Essentia's C++ to add one was out of scope for this pass.

What *is* reachable, and ships here: **`app/idle_release.py`**'s `RegistryHolder` +
`IdleReleaseGuard` drop the warm-loaded `ModelRegistry` after `ANALYSIS_IDLE_RELEASE_SEC` (default
900s / 15min, `<= 0` disables) of no `/analyze` calls — a background asyncio task in `main.py`'s
`lifespan` checks every 30s and calls `release_if_idle()`; `/health`'s new `loaded` field reports
the current state. This is exactly "restarting the sidecar releases the memory" (the pragmatic
interim this doc used to end on), automated and self-healing: the *next* `/analyze` call reloads
the registry lazily (rather than 503ing), at the cost of the multi-second warm-load — acceptable
per the flat-throughput measurement above (concurrency 1→8 makes no difference, so an occasional
reload is cheap the same way). Both objects are decoupled from FastAPI/asyncio and take an
injectable clock, mirroring `cuda_device_count`'s injectable-loader style, so
`tests/test_idle_release.py` drives the idle→drop→reload cycle without real sleeps.

**Verified on `kpc` (prod), and it exposed a real bug**: the first deployment (`docker inspect`)
showed `/health`'s Docker healthcheck polling every 30s, and after the container had been idle for
well over `ANALYSIS_IDLE_RELEASE_SEC` (900s default) with zero `/analyze` calls, `nvidia-smi` showed
GPU memory still low but `/health` kept reporting `loaded: true` with **no** "registry idle-released"
log line ever appearing. Root cause: `/health` read the registry via `holder.get()`, and `get()`
touches the idle guard on every call — so the healthcheck itself, at 30s intervals, kept resetting
the idle timer forever, silently defeating the entire mechanism in exactly the deployment it was
built for. Fixed by adding `RegistryHolder.peek()` — reads the current value without touching the
guard or reloading a dropped one — and switching `/health` to it; `get()` (which legitimately should
count as activity) stays reserved for `/analyze`. `test_frequent_healthchecks_do_not_prevent_idle_release`
(`test_api.py`) pins this down: polling `/health` every 3s across a 10s idle window must still let
`release_if_idle()` fire.

**The peek() fix then exposed the mirror bug (issue #539, found on `kpc` the day after v0.3.17
deployed)**: once the release finally *did* fire, `/health` reported the idle-dropped state as
`status: "unavailable"` — the same status as a boot-time model-load failure — because it only
exposed `holder.is_loaded()`. Every consumer read that as an outage: the Dockerfile `HEALTHCHECK`
(greps the body for `ok`) flagged the container `unhealthy`, `AudioFeaturesClient.probeHealth`
(`body.status === 'ok'`) turned the Admin row into "configured but unreachable", and the
`audioFeaturesAvailable()` gate made every sidecar enrichment task skip. That last consumer closes
a **livelock**: the only call that reloads the registry is `/analyze` (via `holder.get()`), and the
gate now guaranteed it never came — so 15 idle minutes after the last analysis the sidecar reported
unreachable forever, one HTTP request away from working. Fixed sidecar-side (deliberately no
protocol/consumer change, so an older core polling a newer sidecar can't regress):
`RegistryHolder.can_serve()` (`loaded ∨ idle-dropped`) is the health-probe truth, and `/health` now
reports `status: "ok", loaded: false` for the cold-but-reloadable state — `"unavailable"` stays
reserved for the never-loaded-at-boot case, which genuinely never recovers.
`test_health_stays_ok_after_idle_release` (`test_api.py`) and
`test_holder_can_serve_distinguishes_idle_drop_from_boot_failure` (`test_idle_release.py`) pin it.

`TF_GPU_ALLOCATOR=cuda_malloc_async` — TF's stream-ordered allocator, which unlike the default BFC
allocator *can* return pages to the driver — shipped as a commented-out override in
`docker-compose.gpu.yml` pending a hardware measurement. **That measurement has now been made, and it
does not work: the sidecar segfaults at boot** (exit 139) on this TF 2.5 / CUDA 11 / Pascal
combination:

```
I gpu_process_state.cc:210] Using CUDA malloc Async allocator for GPU.
E session.cc:91] Failed to create session: Internal: No allocator statistics
```

The symbol is present in the bundled `libtensorflow` (so the flag is *recognised*), it simply cannot
create a session. The override must stay commented out — uncommenting it takes the sidecar down
rather than shrinking anything. The batch-size bound above is the fix that actually works.

Cross-tenant awareness (gating a window kick on Immich/Ollama's own GPU usage) remains unbuilt —
self-throttling via idle-release was judged sufficient for now; revisit if the `kpc` measurement
shows otherwise.

### The other memory axis: HOST RAM scaling with track length (issue #1048)

Everything above is GPU memory. A second, independent bound was missing entirely: `/analyze`
was the only endpoint that decoded a **whole file**. `load_audio` runs ffmpeg under
`subprocess.run(capture_output=True)`, which buffers the entire decoded stream in memory, so
peak host RSS was a function of track *length* rather than a constant.

```
30,915.56 s x 16,000 Hz x 4 B  =  ~1.98 GB of float32 PCM, before one inference runs
```

That is a real file in the library — an 8 h 35 m live set, 416 MB, 129x the ~4-minute average
this whole compute budget was sized against. `rhythm.py` (90 s) and `descriptors.py`
(`ANALYSIS_DESCRIPTOR_SECONDS`, 180 s) both already windowed their decode; this one path did
not, so the pathological case had no ceiling.

`ANALYSIS_ANALYZE_SECONDS` (default 900 s) now windows it with ffmpeg `-t`, placed **before**
`-i` so it is an input option and ffmpeg stops reading rather than decoding and discarding the
tail. 15 minutes clears any ordinary track while capping the buffer near 57 MB. A non-positive
value falls back to the default rather than disabling the window — `-t 0` would decode nothing
and 422 the entire library.

**Why it stayed broken for days rather than failing once.** Three defects composed, and only
together do they explain a 3h42m host outage:

1. **Unbounded decode** — the ~1.98 GB above, on a container that had no memory limit.
2. **An abort the server never hears.** The API client gives up at `ANALYZE_TIMEOUT_MS`
   (120 s), but `/analyze` is a synchronous handler holding a lock: it runs the full ~4-minute
   analysis to completion regardless. Measured on prod: **11,868 TensorFlow GPU sessions in
   ~65 h** (12 per analyze ⇒ ~989 completed analyses) against **2** successful `POST /analyze`
   responses. Essentially all of that compute was discarded before it finished.
3. **A timeout that stamps nothing**, so the same file returned to the head of every window —
   see "An un-ledgered failure must still stamp an attempt" in
   [library-processing.md](library-processing.md).

Bounding the decode fixes (1). Stamping the attempt fixes (3).

### (2) is bounded, not cancelled (issue #1139)

**Re-measured on `kpc` 2026-09-15, read-only, 12 h after the windowed image deployed:**
`danceability IS NULL` = **0 of 21,537** songs (so `audioFeaturesTask.countPending` is 0 and the
task issues no work), **2** `POST /analyze` in 12 h, **both 200**, zero 4xx/5xx, zero `analysis
failed` lines, container `Up 12 hours (healthy)`. The 989:2 ratio above was a property of the
unbounded decode *composed with* the NULLS-FIRST refill loop; with both fixed there is no waste
left to reclaim.

With the window in place, one `/analyze` costs `min(duration, 900) s` of audio at the measured
~0.12x CPU real-time (21.4 s for a ~180 s track, §4) — ~86 s worst case, inside the budget. So a
`duration > N ⇒ 422` would reject 59 perfectly analyzable prod tracks for no benefit, and is not
what ships.

What *was* still structurally reachable is **queue time, not analysis time**:
`AbortSignal.timeout` measures wall clock, and the `audio-features` task ran two workers against a
sidecar that serializes `/analyze` on one registry lock, so two queued long tracks were ~86 s +
~86 s against a 120 s budget. Two changes close that:

- **One worker.** The task now runs a single worker regardless of `ctx.concurrency`. Free by §4a's
  own measurement: 1/2/4/8 came in at 26.4/26.3/26.2/26.3 s, under 1 % spread, so lowering it to 1
  costs nothing and removes the queue entirely.
- **The two budgets now agree.** `/health` publishes `analyzeWindowSeconds`, and
  `AudioFeaturesClient.analyzeTimeoutMs()` derives the abort from it (`window x 0.12` plus a 30 s
  margin for the idle-release reload) instead of a flat constant that could silently drift from
  the sidecar's window. The old 120 s is kept as **both the floor and the fallback**, so a client
  that has not probed yet, or an older sidecar image that omits the field, keeps exactly the
  previous budget rather than collapsing to a 0 ms abort. At the shipped 900 s window the budget
  is 138 s.

Do **not** lower `ANALYZE_WINDOW_SECONDS_DEFAULT` as a cheaper way to make the budgets agree:
`library_embeddings` is keyed `(song_id, model)` with `file_size` as the content stamp and does
not include the window, so a change silently mixes vectors computed over different windows into
one similarity space — the un-versioned-recipe trap. If the window ever changes, it has to enter
that key.

**Re-measured 2026-09-28, #1139 closed: no waste left.** Over ~8.7 days of real backfill on kpc
the sidecar created 7,504 TF sessions = 10 model loads (~70 each) + **568 analyses**, against **568
`POST /analyze` 200s and no non-200**. uvicorn skips the access-log line when the client has
already gone, so abandoned work would show as surplus sessions, and there were none. The failure
ledger had no audio-features timeout stamps, and 0 of 21,769 songs were left without features.
Measured on the GPU, wall time ≈ 1.8 s + 0.014 s per decoded audio-second, so the full 900 s window
takes 9–12.6 s against the 138 s budget. A duration cutoff would therefore only have rejected
tracks that finish fine. Real cancellation stays unbuilt. Reopen #1139 if, during a backfill, any
`/analyze` is non-200 or an audio-features timeout stamp appears. The shape then is
`descriptors.py`'s `ProcessRunner` (a killable worker process), not a cancellation token, because
an abandoned Python thread keeps `models.py`'s registry lock and the next request queues behind
work you claimed to cancel.

Two inherited claims are wrong and should not be re-derived. There is **no healthcheck in the
compose `analysis` block**: it lives at `packages/analysis/Dockerfile` and already carries
`--start-period=120s` (with `--interval=30s --timeout=5s`). And a long inference does **not** make
the container report unhealthy — `descriptors.py` records the opposite as measured fact
(TensorFlow releases the GIL, which is why `/analyze` never showed the stall `/descriptors` did).

## 5. Rollout phases

1. **Sidecar skeleton** — ✅ built (`packages/analysis/`): FastAPI + Essentia-TF,
   `GET /health`, `POST /analyze` with embedding + all heads; compose service
   (CPU default, `--build-arg GPU=1` variant with inherent CPU fallback — D4);
   warm load at startup.
2. **bun `audio-features` task** — ✅ built: `audio-features-client.ts`,
   `library_embeddings` + label columns, registry entry, Settings checkbox,
   mocked-sidecar plumbing tests. Gated on live sidecar health. Bulk script:
   `scripts/analyze-audio-features.ts` (tag-first, resumable). The bun-side
   `energy` task + `scripts/analyze-energy.ts` cover energy/loudness (D1).
3. **First windowed backfill** — pending on prod (enable both tasks, or run the
   scripts; ~4–6 h CPU); verify durability + resume after.
4. **Similarity** — future: nearest-neighbour over cached embeddings
   (playlist-generation.md §2b) → "more like this" + clustering.
5. **LLM concept/naming pass** — **not pursued** (dropped scope — no LLM).
6. **Section markers** — future, separate heavier task.

## 6. Risks / open decisions

- **GPU sharing** with wolf — confine to the maintenance window; consider an MPS/time
  guard. CPU fallback documented if the GPU is unavailable.
- **Model licensing/size** — Essentia MTG models are CC; bake them into the sidecar
  image (pinned versions in `model_versions` for the drift test).
- **Python in a Bun monorepo** — isolated to `packages/analysis/`; built as its own
  image in CI, deployed as a compose service. No bun dependency on Python.
- **Accuracy expectations** — these are *estimates* (valence/mood especially); surface
  them as soft signals for playlisting, not ground truth, and keep them user-overridable
  like the metadata-fix flow.

→ Feeds [playlist-generation.md](playlist-generation.md) §3–4; extends the task
pattern in [library-processing.md](library-processing.md).
