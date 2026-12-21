# Build, CI, deploy & ops

One section of [the index](../index.md). Entry shape and caps are unchanged and
`bun run check:claude-md` still enforces them here.

- **Low-memory gates**: `verify` fits a 3 GB cgroup: backend tests in round-robin process shards
  (`TEST_SHARDS`, `filesRan`), vitest workers capped by free memory (`VITEST_MAX_WORKERS`), Storybook built
  by Vite at 2.7 GB (`stylesheetApplied` guards its styles). → [quality-gates.md](../quality-gates.md)
- **Product tour video**: a Playwright spec drives the real app over the generated demo catalog and
  writes its own cut list; `cut-tour.ts` assembles the MP4 + GIF. Stand-ins: `startDemoLidarr`,
  `startDemoAddon`; catalog `DEMO_ALBUMS`, `renderTone`, `coverSvg`. → [product-tour.md](../product-tour.md)
- **Static demo**: the real SPA on GitHub Pages over a recorded API snapshot and CC music; no
  server. `DemoServer`, `demoInterceptor`, `demoMediaPath`, `ccCatalog`. → [demo-mode.md](../demo-mode.md)
- **Cache directives for the static build**: `cacheControlForStatic` splits content-hashed output
  (`immutable`) from everything whose name outlives its bytes (`no-cache`), because Hono's
  `serveStatic` sends no freshness at all and a heuristically-cached `index.html`/`ngsw.json` strands
  an installed PWA on an old build. → [web-ui.md](../web-ui.md)
- **Quality gates assert their own denominator**: a gate that computes a smaller candidate set than it
  should still exits 0 truthfully. Gates derive their denominator independently, print what they
  examined, fail on what they cannot classify, and check allowlists both ways.
  → [quality-gates.md](../quality-gates.md)
- **`check:route-auth`**: fails when an `/api` group is mounted without `auth` or a reasoned
  `PUBLIC_ROUTES` entry; AST-parsed, not grepped, and it fails when its own count disagrees with the
  file's. → [api-routes.md](../api-routes.md)
- **`check:addon-sdk-sync`**: `hunt-queries.ts` and `title-match.ts` must match the slskd addon's
  `main`; blocks only a branch that changed them first, else warns (`syncVerdict`).
  → [quality-gates.md](../quality-gates.md)
- **One APK per form factor, F-Droid included**: no build flavour — the single build is
  policy-clean and hides its self-updater at runtime via `getInstallerPackage` +
  `isSideloadInstaller`; `androidAppId` gives TV its own id. → [fdroid.md](../fdroid.md)
- **Own signed F-Droid repository**: `build-fdroid-repo.ts` + `FDROID_APPS` assemble and sign it
  from the release's APKs; `pages.yml` publishes it per release and opens an issue on failure.
  → [fdroid.md](../fdroid.md)
- **Reproducible Android build**: F-Droid rebuilds the APK and compares byte-for-byte;
  `pinManifestTimestamp` (web `postbuild`) fixes the one nondeterministic input, `dependenciesInfo`
  is off, and `apk-diff.ts` names a differing entry. → [fdroid.md](../fdroid.md)
- **fdroiddata build recipe, kept in-repo**: `packages/mobile/fdroiddata/*.yml` is what a
  `fdroiddata` MR carries; `check:fdroid` pins its bun version to `BUN_VERSION` and its
  `cap sync` step. `nicotindVersion` in `build.gradle` versions a bare checkout.
  → [fdroid.md](../fdroid.md)
- **`check:audit` — gated on what *ships***: filters advisories by the production closure (walking
  `bun.lock` from every workspace's `dependencies`) *and* the resolved version, reports the dependency
  path, fails on an unresolvable version, and warns-and-passes on an unreachable registry.
  → [quality-gates.md](../quality-gates.md)
- **`check:install-scripts`**: no dependency runs an unreviewed install hook, keyed on its command
  text and walked from the workspace roots. `scan`, `unreviewed`, `staleEntries`.
  → [quality-gates.md](../quality-gates.md)
- **`check:lockfile-platforms`**: every optional dependency a `bun.lock` entry lists resolves to a lock
  entry that satisfies its range, so a dropped platform binary fails here rather than on macOS or
  arm64. `checkOptionalDeps`. → [dependency-management.md](../dependency-management.md#bumping-one-dependency-safely)
- **`check:pr-title`**: a squash merge writes the PR title as master's subject, and the release guard
  reads subjects — so an untyped title freezes releases with every check green. The `pr-title` job
  fails that, and a title that does not bump while its commits do. `checkPrTitle`,
  `parseConventionalSubject`, `lostBumpsIn`. → [releasing.md](../releasing.md)
- **`check:library-queries`**: plans every library list route through the real filter builders across
  every filter dimension and fails a `library_songs` scan that is not evaluated once; routes and
  dimensions are both discovered, so an unmodeled one fails. `judgeSongScans`,
  `discoverListRoutes`. → [library-filters.md](../library-filters.md)
- **`check:fetch-timeouts`**: every outbound call is bounded. The gate walks the AST and matches any
  callee that *tokenises* to fetch, catching injected clients a `\bfetch\b` regex misses; signals go
  inline, after any throttle, since a timeout starts counting when constructed.
  → [quality-gates.md](../quality-gates.md)
- **External reachability probe**: `kpc-probe.sh` runs on the edge droplet, not the host — a host
  that is up and unreachable reports perfect health from inside. Its `decide` state machine debounces,
  de-storms and checks a control host before blaming the target. Swap and memory alarms are measured
  useless here; load discriminates. → [host-monitoring.md](../host-monitoring.md)
- **Precursor alerts**: the same probe reads `/api/health/signals` (`recentLoopBlockDurations`)
  and pages on a load spike (`load_breach`), severe event-loop blocks (`blocks_breach`) and a
  nearly full disk (`disk_breach`) through the one `run_check`. → [host-monitoring.md](../host-monitoring.md)
- **Loop-block history**: `startLoopBlockRecorder` persists every event-loop block to
  `loop_blocks` (90 days / 10k rows) so a re-measure outlives a redeploy; read it with
  `prod-probe.ts --loop-blocks`. → [host-monitoring.md](../host-monitoring.md)
- **Container memory limits**: every compose service declares `mem_limit` and `memswap_limit`, set
  equal so no container may swap, enforced by `compose-memory-limits.test.ts` against a whole-stack
  budget. → [deployment.md](../deployment.md)
- **Secret + image scanning**: gitleaks runs over every commit as a pinned binary, needing
  `fetch-depth: 0`; Trivy scans the exact `vX.Y.Z` image, scoped to OS vulns and unfixed-ignored,
  before `promote` moves `release`, and each `:edge` image before its tag moves.
  → [quality-gates.md](../quality-gates.md)
- **CI boots the shipped artifact**: the docker build is unconditional and loaded, then a smoke step
  waits on the image's own healthcheck and asserts `/api/health` reports the expected version,
  matrixed over both published arches on native runners, never QEMU; the release re-runs the same
  `smoke-image.sh` on the pushed digest. The deploy then polls the host for that version or commit. → [quality-gates.md](../quality-gates.md)
- **Published Docker image**: multi-arch GHCR image published per release tag via native-runner digest
  builds, one manifest merge, and a `promote` job that moves `release` last. The deploy *derives* which images to pull from the resolved compose
  config rather than a hardcoded list. Release tagging is orphan-tag-proof.
  → [deployment.md](../deployment.md)
- **GHCR retention**: `ghcr-retention.yml` prunes untagged versions no tag's manifest list reaches
  (`selectDeletable`), past an age floor; a dry run unless told to delete.
  → [releasing.md](../releasing.md#ghcr-retention)
- **Unattended CI recovery**: `ci-auto-rerun.yml` re-runs a failed release or master run (`decide`,
  `MAX_ATTEMPTS`) and then opens an issue; installs retry via the `bun-install` action.
  → [releasing.md](../releasing.md#unattended-recovery)
- **The runtime image ships only what it runs**: the production stage installs with `--production`
  from the isolated store, `.dockerignore` excludes tests, and `USER bun` needs `/data` chowned.
  → [deployment.md](../deployment.md)
- **Unsafe shipped defaults, warned at boot**: `findInsecureDefaults`
  (`services/insecure-defaults.ts`) warns at boot, after the ready handshake, never fatally — it checks
  registered addon tokens, not env vars. → [deployment.md](../deployment.md)
- **Bounded outbound clients**: `LidarrClient` timeouts come in three tiers (local, lookup,
  provision); a timeout is re-thrown as "timed out". MusicBrainz uses a discriminated `FetchOutcome`
  so an outage is never cached as a confirmed absence. → [design-patterns.md](../design-patterns.md)
- **Lidarr back-pressure**: `LidarrCircuit` opens on repeated failures; the `background()` view
  fails fast with `LidarrUnavailableError`, Lidarr-backed tasks sit out, and the processing service
  sends the probe. → [design-patterns.md](../design-patterns.md)
- **YouTube PO-token provider image**: `ghcr.io/kevinch3/nicotind-pot-provider:release`, built and
  published by the ytdlp addon repo, not core's release; compose only references it.
  → [deployment.md](../deployment.md)
- **Service modes**: `embedded` (best-effort manage Lidarr) or `external`; the library and streaming
  stack is always in-process. → [design-patterns.md](../design-patterns.md)
- **Observability (Sentry, opt-in)**: empty DSN = off; the web SDK loads lazily behind a synchronous
  `error-buffer.ts` + `BufferingErrorHandler` that replays startup errors on connect; the API reports
  only unknown 500s plus aggregated `captureProcessingFailure` events.
  → [observability.md](../observability.md)
- **Metadata-provider health**: `recordProviderCall` at the two client seams feeds a bounded
  15-minute ring (`providerHealthSnapshot`, `PROVIDER_HEALTH_WINDOW_MS`) surfaced as ServiceReview's
  `providers` slice; a MusicBrainz 404 counts as ok, because it is the provider answering.
  → [observability.md](../observability.md)
- **Server update check + version history**: daily cached GitHub-releases poll, marker-guarded and
  scheduled from `main.ts` (never the processor tick, so unit tests cannot hit the network);
  `version_history` records every version booted. → [deployment.md](../deployment.md)
- **Dependency management**: `bun outdated --filter '*'` drives manual bumps and CI is the gate; two
  majors are deliberately held by peer constraints. Renovate is configured with majors isolated,
  automerge off, and an unscheduled `vulnerabilityAlerts` block.
  → [dependency-management.md](../dependency-management.md)
- **OSS best-practices roadmap**: prioritized adoption plan of Immich/Home-Assistant practices.
  → [oss-best-practices.md](../oss-best-practices.md)
- **iOS Simulator lane**: a manual macOS workflow that builds a Debug Simulator app and drives its
  WKWebView over Appium, through a plain-`fetch` W3C client. Page → screen mapping from one tap
  (`viewportOffset`); haptics checked at the Capacitor bridge (`hapticCalls`); Simulator picked by runtime
  (`pickSimulator`). → [e2e-ios-simulator.md](../e2e-ios-simulator.md)
- **macOS dmg signature check**: ad-hoc signing must be asked for (`identity: '-'`); a PR workflow and the
  release job mount the dmg and check it. `signatureProblems`, `auditMacSignature`.
  → [desktop-app.md](../desktop-app.md)
- **Deployment pipeline, as built**: one map of every workflow, gate, secret, version reader and
  update path, with run timings, findings and a beta-channel proposal that is not built.
  → [deployment-pipeline.md](../deployment-pipeline.md)
- **Storybook visual regression**: one screenshot per story against a committed baseline, 100
  differing pixels allowed, in `verify` and the CI `storybook` job; `visual:storybook:update`
  rewrites them. `UNSTABLE`, `pinFonts`. → [storybook.md](../storybook.md)
