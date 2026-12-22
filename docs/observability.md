# Observability (Sentry)

Error tracking + performance/session-replay via Sentry, **opt-in on both
surfaces** and inert when unconfigured.

## Web (Angular)

- **The SDK is loaded lazily (issue #285).** Sentry is ~272 kB — 42 % of the initial
  chunk, Session Replay alone 124 kB — so `loadSentry(environment, release, nativeShell?, capacitor?, page?)`
  (`app/observability/sentry.ts`) reaches the SDK only via a dynamic
  `import('@sentry/angular')`, which esbuild splits into a lazy chunk off the first-paint
  path. `main.ts` calls it in the post-bootstrap `.then()` (and on the `.catch()` for a
  bootstrap failure). It **no-ops when `sentryDsn` is empty**, so dev (`environment.ts`,
  empty DSN) sends nothing; prod (`environment.prod.ts`) is on.
- **A prod bundle that is not serving a real user sends nothing either.** `isNonUserSession`
  skips the SDK when `navigator.webdriver` is set (Playwright, WebDriver — the e2e suite and
  the TV emulator lane) or the web build is served from a loopback host (`localhost`,
  `127.x`, `[::1]`, `*.localhost`). e2e serves the *prod* bundle, DSN and all, so before this
  every one of ~400 tests per run was a Sentry session — 10 % recorded, 100 % on any error —
  and the replay quota drained in days. Electron is exempt from the host check: its normal
  origin is `http://127.0.0.1:<port>`.
- **Startup-error capture is preserved by a buffer, not by eager init.**
  `error-buffer.ts` records errors synchronously; `main.ts` installs
  `installStartupErrorCapture()` (global `error`/`unhandledrejection` listeners) *before*
  bootstrap, and the Angular `ErrorHandler` is `BufferingErrorHandler` (a Sentry-free class
  replacing `Sentry.createErrorHandler()`). Anything captured before the SDK resolves is
  replayed the moment `loadSentry` calls `connectErrorSink` — the property the old eager
  init existed for, now without the 272 kB on first paint. The pre-bootstrap listeners are
  removed once bootstrap succeeds (Angular's `provideBrowserGlobalErrorListeners` owns
  runtime errors, so we don't double-report). `Sentry.TraceService` was dropped with the
  eager import; only Angular-router navigation spans are lost (browser-side tracing still
  runs once the SDK loads). The whole property is regression-tested — `sentry.spec.ts`
  "replays an error buffered before the SDK loaded".
- A Sentry DSN is a **public ingest key** by design — the prod DSN is committed in
  `environment.prod.ts`; it is not a secret and does not belong in a runtime channel.
- Prod config (web/browser): `tracesSampleRate: 0.1`, session replay `0.1` / on-error
  `1.0`, `dataCollection: SENTRY_DATA_COLLECTION`, and every issue tagged with `release`
  (app version) + `environment`.
- **Data collection is pinned to the SDK v10 default on both sides.** SDK v11 removed
  `sendDefaultPii` and, left unset, its replacement `dataCollection` collects user info
  (IP), cookies, all request/response bodies — a login body carries the password — and
  database/queue payloads. Web and API each export `SENTRY_DATA_COLLECTION`, the
  migration guide's "keep the v10 default" baseline (no user info, no cookies, no bodies,
  headers and query params minus the `forwarded`/`-ip`/`remote-`/`via`/`-user` keys), and
  each `sentry` test asserts it is passed to `init`.
- **A new Sentry data category fails the build.** `dataCollection` collects by default, including
  categories a later minor adds. Both constants are checked with `satisfies ExhaustiveDataCollection`
  (SDK 11.26), so an unlisted key is a type error. Turning it on found three keys left to their
  defaults: `mcp`, `stackFrameVariables` and `frameContextLines`. Nothing had leaked: local variables
  also need `includeLocalVariables`, which is not set (a probe event on 11.23 and 11.28 carried none),
  and `mcp` falls back to `genAI`. Source context lines stay at the default 5; the code is public.
- **The Capacitor apps (Android, TV, iOS) load no Sentry at all (#1502).** `main.ts` passes
  `isNativePlatform()` as `capacitor`, and `loadSentry` returns before the dynamic import. Passing
  `integrations: []` was not enough: Sentry 11 *merges* a user array with its defaults, and those
  include `browserSessionIntegration`, so every launch sent a session to sentry.io — F-Droid's
  Tracking anti-feature, found while preparing the F-Droid submission. The SDK stays in the shared
  web bundle as a lazy chunk that never loads there.
- **Electron drops Session Replay + browser tracing**
  (`nativeShell=true`, passed via `isNativeShell()` from `main.ts`; this once covered Capacitor
  too): both instrument the
  WebView main thread heavily (rrweb DOM recording, wrapping every fetch/XHR) — the prime
  suspect for the Android **release** ANR on an offline launch, where they churned on the
  failing offline requests. Error reporting is kept; only replay/tracing (and their sample
  rates → 0) are removed. (Since #285 the SDK loads lazily on every surface, which also
  keeps it off the pre-bootstrap path everywhere — but the native trimming stays, because
  the instrumentation is still WebView-heavy once loaded.) See
  [docs/mobile-app.md](mobile-app.md) §Network / offline detection.

## API (Bun/Hono)

- `initServerSentry()` (`packages/api/src/observability/sentry.ts`) is invoked at
  **process load** from `src/instrument.ts`, which `src/main.ts` imports on its first
  line — before the `createApp` import pulls in Hono/http. This ordering lets
  `@sentry/bun`'s auto-instrumentation patch those modules for HTTP tracing. The
  isolated `@nicotind/api/instrument` export subpath keeps the API barrel out of the
  preload. It reads `NICOTIND_SENTRY_DSN` (**empty = disabled**, default off,
  matching the plugin/acquisition opt-in ethos) and
  `NICOTIND_SENTRY_TRACES_SAMPLE_RATE` (default `0.1`). `@sentry/bun` auto-captures
  `uncaughtException` / `unhandledRejection` once initialized.
- The Hono `errorHandler` reports **only the unknown 500-class branch**. It
  deliberately skips `NicotinDError` (expected 4xx) and the connectivity 502/503
  branches, so routine "bad request" / "slskd offline" outcomes never become Sentry
  noise.
- `captureProcessingFailure(report)` is a second, non-HTTP capture path used by the
  library processor (`library-processing.service.ts`) to report enrichment
  failures (ffmpeg decode / analysis-sidecar errors) as **one aggregated event per
  failing task per run**. It tags `scope: 'library-processing'` + `processing_task`,
  and sets a `['library-processing', task, sample]` fingerprint so a broken decoder
  collapses into a single grouped issue instead of one event per file. No-op when
  Sentry is unconfigured. → [library-processing.md](library-processing.md).

## Acquisition pipeline timings

Structured `log.info` receipts that make the acquisition→landing pipeline's wall-clock
readable from prod, so a throughput decision rests on measurement instead of on reading
the call graph. Measurement only — nothing branches on these numbers.

| Line | Emitted by | Fields |
| --- | --- | --- |
| `addon job ingest complete` | `AddonJobPoller.pumpIngest`, once per ingested job | `addonId`, `coreJobId`, `files`, `queueWaitMs`, `queueDepth`, `fetchSumMs`, `fetchMaxMs`, `fetchBytes`, `organizeMs`, `scanMs`, `totalMs` |
| `organize batch complete` | `LibraryOrganizer.organizeBatch` | `files`, `ms`, `transcoded`, `transcodeSumMs`, `transcodeWallMs`, `tagWrites`, plus the `OrganizeResult` counters |
| `Curator reclassified library` | `LibraryCurator.reclassify` | the existing classification counters, plus `reason`, `scope` (`all` or the id count), `updated` (rows actually written), `albumsScanned`, `songsScanned`, `durationMs` |
| `addon poll returned` | `AddonJobPoller.pollAddon` | `addonId`, `cursor`, `returned` |

Three things worth knowing before reading the numbers:

- **`queueWaitMs` is the one that decides whether the ingest pump needs splitting.** The
  pump is serial across every addon, so this is how long a job sat behind another job's
  organize and scan. `queueDepth` is the queue length when it was enqueued.
- **`fetchSumMs` measures a LAN fetch, not a peer download.** The poller only fetches items
  that are already `fileReady`, which the
  [addon protocol](acquisition-addon-protocol.md) defines as the bytes being on the addon's
  disk. Peer slowness is absorbed addon-side and never appears here. `transcodeSumMs` is
  usually the large number.
- **`transcodeSumMs` is a CPU bill, `transcodeWallMs` is the wait.** The encodes run pooled
  across a batch, so the sum of their durations exceeds the elapsed time whenever more
  than one is in flight. Compare `transcodeWallMs` against `ms` to see what share of a
  batch the encode really cost.
- **`addon poll returned` is silent on empty polls.** A conforming addon honours `?since=`,
  so the steady state returns nothing and logs nothing; a line on an otherwise idle system
  means the addon is ignoring the cursor.

The numbers these lines have produced so far, and the throughput decisions they settled, are recorded
in [measurements/acquisition-pipeline-2026-09.md](measurements/acquisition-pipeline-2026-09.md).
- **`reason`** separates a boot sweep (`full-sync`) from the per-batch calls
  (`scan-incremental`, `enrich-singles`) that run at the download seam.

`AddonJobPollerDeps.onIngestReceipt` receives the same receipt object just before it is
logged. It exists so the numbers can be asserted directly (`job-poller.test.ts`
"ingest measurement") rather than parsed out of log text, and is a ready sink if these ever
need to go somewhere other than the log.

## Metadata-provider health (Lidarr + MusicBrainz)

Sentry sees only unknown 500s, so a metadata-provider outage was invisible to every
operator surface: both client seams log the failure exactly once and ~20 downstream
call sites then degrade it to `[]`/`null` (issue #670). `packages/core/src/provider-health.ts`
counts what those seams see.

- `recordProviderCall(provider, outcome)` is called from the two — and only two — places
  every outbound call passes through: `LidarrClient.request()`
  (`packages/api/src/lidarr/client.ts`, 13 methods behind it) and
  `MusicBrainzClient.fetch()` (`packages/api/src/services/musicbrainz-client.ts`, whose
  `FetchOutcome` already discriminated transient-vs-confirmed for the cache). The counters
  are **module-level, not per-instance**: `MusicBrainzClient` is constructed in eight
  places while the runtime Lidarr is a single instance, so per-instance counters would
  report whichever one the route happened to hold.
- **A MusicBrainz 404 counts as `ok`.** It is MusicBrainz answering authoritatively that
  the MBID does not exist — the provider working. Counting it as a failure would make the
  success rate track library *coverage* instead of provider health.
- Storage is a fixed ring of one-minute buckets over `PROVIDER_HEALTH_WINDOW_MS` (15 min),
  never an event list, so a provider failing thousands of times an hour costs the same
  memory as an idle one. `providerHealthSnapshot()` sums the buckets inside the window into
  `{ok, failed, timedOut, successRate, lastFailureAt, lastFailureKind, lastFailureStatus,
  windowMs}` per provider.
- `lastFailure*` is deliberately **not** windowed: "when did it last break" is a different
  question from the rate, and outlives it.
- `successRate` reads 1 for a window with no calls, which is why the Admin chip checks
  `ok + failed` first and shows a grey "Idle" rather than a reassuring 100 %. Nothing is
  polled or probed — the numbers are a by-product of calls the app was already making, so
  an idle window means "no data", not "healthy".
- Surfaced as the `providers` slice of `GET /api/admin/review`, rendered by
  `system-health-panel` as one row per provider (`data-testid="provider-health"`). The
  web mirror of the field is optional, because the native shells point at a
  user-configured server that can be older than the app.

## Config

| Var | Default | Effect |
| --- | --- | --- |
| `NICOTIND_SENTRY_DSN` | (empty) | Server DSN; empty disables server Sentry |
| `NICOTIND_SENTRY_TRACES_SAMPLE_RATE` | `0.1` | Server performance trace sampling |

Web DSN is build-time (`environment.prod.ts`); there is no runtime web-DSN channel
(YAGNI for the operator's own deploys).

## Tests

- API: `packages/api/src/observability/sentry.test.ts` (init on/off +
  `captureProcessingFailure` grouping/extra) +
  `packages/api/src/middleware/error-handler.test.ts` (captures 500s, skips 4xx/503;
  every 503, connectivity or `ServiceUnavailableError`, is logged as a `http-errors`
  warn with method, path and reason and carries `Retry-After: 5`, #1726).
- Web: `app/observability/sentry.spec.ts` (init on/off + prod config).
- Provider health: `packages/core/src/provider-health.test.ts` (window rollup, rate
  arithmetic, last-failure fields, boundedness), the "provider-health counters" blocks in
  `packages/api/src/lidarr/client.test.ts` and
  `packages/api/src/services/musicbrainz-client.test.ts` (per-class recording, and the 404
  that must not count as an outage), and "metadata-provider health (#670)" in
  `packages/api/src/routes/review.test.ts` (own field + degraded path).
- CI: API via `ci.yml:52`, web via `ci.yml:58`.
