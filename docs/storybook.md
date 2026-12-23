# Storybook component catalog

A browsable, documented reference for the shared UI components in `@nicotind/web`, so a
contributor can pick the right component without reading its source and can see it in
every theme the app ships.

It is deliberately **not** a visual-regression system and **not** a developer-only
workbench. Both were considered; the catalog framing is what drives every decision below.
Visual regression is deferred to an issue and is cheap to add now that stories exist.

## Running it

```bash
bun run --filter @nicotind/web storybook       # dev server on :6006
bun run build:storybook                        # static build → packages/web/storybook-static
bun run smoke:storybook                        # render every story, fail on any that throws
bun run gates:storybook                        # render smoke + axe in one pass (what CI runs)
```

All of it runs in the CI **`storybook`** job and in `bun run verify`. It used to live in
the `ci` job; that job had become the workflow's entire critical path, and these gates
were the slowest half of it — see [deployment.md](deployment.md) "CI coverage".

## What is in it

48 components, split by how much of the app they need in order to render:

- **Presentational (21)** — zero injected services: `album-tile`, `artist-links`,
  `changelog-modal`, `confirm-dialog`, `desktop-window-controls`, `disk-pill`,
  `download-item`, `genre-radar`, `icon`,
  `import-drop-card`, `import-entry`, `library-filter-panel`, `metric-pill`,
  `password-field`, `seek-bar`, `selection-bar`, `settings-group`,
  `settings-group-header`, `skeleton`, `source-chip`, `track-stats-bars`.
- **Light-DI (18)** — one to three injected services, rendered against fixtures:
  `add-to-playlist`, `artist-genre-modal`, `artist-identity-modal`, `artist-info`,
  `confirm-host`, `cover-art`, `desktop-title-bar-overlay`, `device-switcher`,
  `menu-panel`, `pipeline-stage-badge`, `playing-elsewhere`, `recently-played`,
  `song-picker`, `toast-outlet`, `track-row`, `tv-shell`, `update-banner`,
  `welcome-banner`.
- **Compositions (8)** — four to fourteen injected services: `album-hunt-modal`,
  `artist-image-menu`, `bottom-nav`, `folder-browser`, `layout`, `now-playing`,
  `player`, `track-info-sheet`. App surfaces rather than shared primitives. The
  app-shell trio at the end of that list is what the two element-level transports
  below exist for.

**Not in it (12):** `artist-origin`, `entity-link`, `keep-vibe`, `metadata-fix-modal`,
`report-track-dialog`, `report-track-host`, `resource-picker`, `taste-breakers`,
`tastemakers`, `track-info-host`, `tv-device-picker`, `vibe-tile`.
`metadata-fix-modal` did have stories; they were deleted with the review hold
([#981](https://github.com/kevinch3/NicotinD/issues/981)), which is why it is still
named in the interaction and a11y notes below.

## Adding a component

1. Put the story beside the component: `src/app/components/<name>/<name>.stories.ts`.
   Implementation, spec and story share one folder.
2. Set `tags: ['autodocs']`.
3. If the component injects services, add
   `decorators: [applicationConfig({ providers: storyProviders() })]`.
4. Give every state its own named story. A single `Default` documents nothing about the
   states a reviewer actually needs to see.

## Where the prose lives

**Per-component documentation is not written in MDX.** Compodoc extracts each
component's own class JSDoc into its autodocs page, so the description you read in
Storybook is the comment above the class — one source of truth that cannot drift. If a
component has no class JSDoc, add the description to its story meta:

```ts
parameters: { docs: { description: { component: '…' } } },
```

MDX is reserved for what has no component to attach to:

- `src/stories/foundations/` — Introduction, Theme, Icons, Layout.
- `src/stories/patterns/` — Song listing, Bounded modal.

## The support kit (`src/stories/support/`)

- `fixtures.ts` — one coherent fake library (one artist, one album, seven tracks) reused
  everywhere, so the catalog reads as a product rather than 36 unrelated placeholder
  strings. Everything satisfies the real interface; never `as any`.
- `http-fixtures.ts` — an `HttpInterceptorFn` answering `/api` from the fixtures.
  Unmatched routes return 404 rather than passing through, so a story can never reach a
  real network.
- `story-audio.ts` — the two `<audio>` resources, for the one transport an interceptor
  cannot see (below).
- `story-providers.ts` — `storyProviders(state?)`.

**There are no fake service classes, deliberately.** Every service the light-DI
components inject turned out to be a plain signal holder whose only outside dependency is
`HttpClient`. So stories run the *real* services and fake only the transport plus the
starting signal state. A fake class is a second implementation to keep in sync, and it
can stay green while the real service is broken — which would make the catalog fiction.

### The transports `HttpClient` does not carry

The app shell has two, and neither goes through an interceptor. `storyProviders` covers
both with a subclass that overrides exactly **one method** — every other line of both
services is the real one, so the rule above holds:

- **The `<audio>` element's own resource.** `ServerConfigService.streamUrl()` is read by
  the element, not by `HttpClient`, so without an override the player fetches
  `/api/stream/:id` from the Storybook server. Measured with the override removed: the
  element lands on `MEDIA_ERR_SRC_NOT_SUPPORTED`, the dead-stream recovery reloads it
  three times and the bar ends up **paused at 0:00** — a "playing" story documenting a
  failure. The replacement is real, decodable bytes: 8-bit 8 kHz mono PCM silence as a
  blob URL, built once (~1.7 MB). Two details are load-bearing. The sample rate: 8 kHz is
  the floor Chromium's WAV decoder accepts, and 1 kHz is rejected outright. And the
  length: it must match the fixture track's API-known duration, because the player
  refuses a browser duration far from it (`browserDurationIsAcceptable`) and treats an
  early `ended` as a truncated stream (`isFalseEnded`) — a one-second stub puts every
  playing story into false-ended recovery a second after it mounts.
- **The `EventSource`.** `LibraryEventsService.start()` opens `/api/library/events` from
  `LayoutComponent.ngOnInit`, so a layout story would send one request to the Storybook
  server. `StoryState.liveEvents` (default off) makes `start()` a no-op. Measured, not
  assumed: a 404 is *fatal* to an `EventSource` — a non-2xx response fails the connection
  for good — so the cost of leaving it on is one request and one console error, not the
  retry loop it looks like it should be.

**A buffering story needs a stalled transport, not a seeded flag.** `audioTransport:
'stalled'` hands the element a `MediaSource` with nothing appended: it attaches, fires
`waiting`, and sits at `HAVE_NOTHING` with no `error` and no `canplay`. Seeding
`buffering` alone cannot hold the state — the component clears it the moment the element
says it can play. Measured on the same story: with the stalled transport, one spinner and
`readyState 0`; without it, **zero spinners** and playback at 1.8 s, i.e. a second copy of
the Playing story. Left open for 20 s it reproduces the real `STREAM_STALL_TIMEOUT_MS`
recovery, which is the honest end of a dead stream.

Neither is a fake of the player: the component runs its own load effects, media events,
duration gate and recovery against these, and only the bytes are ours.

`storyProviders` also supplies two things every story needs:

- `provideRouter([], withDisabledInitialNavigation())`. The story URL is `/iframe.html`,
  which matches no route; with an empty route table every `RouterLink`-bearing component
  threw `NG04002` on mount.
- `provideServiceWorker(..., { enabled: false })` and `APP_VERSION`, which `UpdateService`
  injects.

## Toolbar globals

| Global | What it does | Why it matters |
| --- | --- | --- |
| Theme | writes `data-theme` on `<html>`, all seven presets | The presets had no surface where they could be compared |
| TV build | toggles `html.tv-build` | Overscan insets and D-pad focus rings were only observable on an Android TV emulator |
| Viewport | mobile / tablet / desktop | `menu-panel` flip, `selection-bar` and `settings-group` are responsive |
| Language | `en` / `es`, applied to `TranslateService` | Spanish runs 20-30% longer than English, so a translation that overflows its container was invisible until it shipped |

**A story picks its frame with `globals: { viewport: { value: 'mobile' } }`.** The older
`parameters.viewport.defaultViewport` is ignored without a warning: five settings asked for a
phone or desktop frame that way and got the full 1600px canvas. It only shows in the Storybook UI,
because the gates open `iframe.html` directly and set their own size.

**`.storybook/storybook.lock` is committed.** Storybook 11 writes it on the first run and leaves it
alone after that. Never edit it by hand.

**How the Language global reaches the render.** The decorator can't set the language
directly: `TranslateService` is `providedIn: 'root'`, so every story gets its own instance
inside its own Angular application and a decorator has no handle on it. So `withLang`
records the choice in `story-lang.ts` and `storyProviders()`'s app initializer applies it —
the same shape as `withTvBuild`, which also reaches the render through shared state. The
initializer **returns** the load promise, so Angular waits for it; otherwise the first
paint renders raw keys.

The catalogs are the **real** `public/i18n/*.json`, already served through `staticDirs` —
not a stub with invented strings, which would leave the story testing copy that doesn't
ship.

**Verified, not assumed.** The `t` pipe is `pure: false`; a pure pipe memoizes on its
arguments, so it would never re-run on a language change and the panel would silently keep
showing English. Confirmed by rendering `iframe.html?globals=lang:en` vs `lang:es` and
diffing the text — they differ, and the Spanish side is real copy rather than raw keys.
`Foundations/Internationalization` is the story that shows it: the eight highest-growth
strings (measured against the shipped bundles, not picked by eye) in a 320px column, the
narrowest real container in the app. Note that only one *component* story currently uses
the `t` pipe (`recently-played`) — most translated copy lives in the app-shell components
that are deliberately out of catalog scope, so this Foundations page is where the global
is actually exercised.

## Seeding download state (`StoryState`)

`storyProviders({ downloadingTransfers, activeAcquireJobs, pendingReviews })` seeds the
sources behind the download badge: `TransferService`'s two feeds, network jobs and URL
acquisitions. They are set as the **upstream** signals, not the derived count:
`TransferService.unfinishedCount` (read through `ActivityCountService`, #1938) is a
`computed()`, so writing it is impossible, and faking it would bypass the merge and stage
filter the badge depends on, which is the thing worth testing.

Neither service polls until `startPolling()` is called, so a story that injects them stays
inert: no timer to stop, no request to intercept.

**A seed only survives a component that does not re-fetch it.** `LayoutComponent.ngOnInit`
starts the transfer poll, which overwrites both job signals with the fixture's (empty)
feeds within a tick — so the badge has no `layout` story, and the axis stays on
`bottom-nav`, which polls nothing. Check what a component hydrates before seeding state
for it.

The app-shell trio adds four more seeds: `restoredTime` (parks playback through the
player's own session-restore field, so the seek bar and elapsed time are not both zero),
`nowPlayingOpen` (the sheet is never unmounted, only translated below the viewport, so a
story that leaves it closed renders off-canvas and still passes the render gate), `offline`
(writes `NetworkStatusService.online`, which is what `SetupService.isOffline()` folds in —
no failed request needed to raise the shell's banner), and `audioTransport` (above).

`artistImageSources` seeds `ArtistImageSourcesService.sources`, which gates "Fetch
automatically" (issue #422): `null` is the pre-load optimistic state and `[]` means no
provider can resolve a portrait, so the control is disabled rather than offered and failing.

(A `feedbackSheet` seed used to live on `StoryState` for the generation-feedback detail
sheet. Both are gone with that feature. The lesson it recorded is worth keeping: a
globally-hosted overlay renders **nothing** until its payload is set, so a story without
the seed is a blank canvas that still passes the render smoke — verify such stories by
reading their rendered text, not by the gate alone.)

The fixtures are **fully typed** (`downloadingJob`, `runningAcquireJob`) rather than a
`Partial<...> as X` cast. That is not ceremony — the first draft used a cast and the type
checker immediately caught a missing required field (`sources`) once the cast was removed.
A cast compiles today and silently stops matching the real shape the moment a field is
added, which is the same drift the "no fake service classes" rule at the top of
`story-providers.ts` exists to avoid.

## Storying a directive

Storybook renders a *component*, so a directive needs a host component written for the
story. The wrapper lives beside the story in `src/stories/foundations/Directives.stories.ts`,
is never exported to the app, and stays as thin as it can **while still reproducing the
real usage** — a wrapper that invents simpler markup documents the wrapper rather than the
directive.

That last clause is not theoretical. The first version of the grid story dropped the
`role="row"` (`display: contents`) wrapper that every real grid in
`library.component.html` has. A grid-axis group makes each item a `gridcell`, and ARIA
requires gridcells inside a row — so the story was both inaccurate and inaccessible, and
`a11y:storybook:strict` failed it. The gate caught a wrapper drifting from the thing it
was supposed to document.

**Storying a component can surface real a11y defects in it.** `metadata-fix-modal`'s cover
picker repeated the option label in both the button's `title` and the `<img alt>`, so a
screen reader announced it twice — axe's `image-redundant-alt`, 6 nodes, caught the moment
the component first had stories. The image is decorative (the button carries the name, and
the current option adds a visible caption), so the fix was `alt=""` plus a real
`aria-label` on the button. Expect this: the catalog's first a11y pass found 241 contrast
nodes for the same reason, and the right response is to fix the component rather than
narrow the gate.

**No time-stepping fixture was needed after all.** #471 lists one as a prerequisite, but
the components turned out to expose their result as settable state: `folder-browser`'s
`dirs` is a public signal and `loadBrowse()` early-returns when it is already set, so
seeding is idempotent and the component never refetches over it. Going through the real
fetch would have parked every story on the poll's 2500ms first-attempt delay. A genuinely
*animated* story — one that shows a job moving between stages — would still need the
stepping fixture; none of the stories written so far do.

The same wrapper pattern covers **component-internal state**: `metadata-fix-modal`'s
`identifyFailures` is populated by the identify call's response, not by a service, so its
stories reach the component through a `viewChild` and set it directly — showing the
*result* without performing the call. `now-playing` is the second case: its queue/lyrics
`activePanel` is restored from per-device storage rather than an input, so the probe
writes the **signal** and not `setActivePanel()`, which persists — one story's tab would
otherwise be the restored default for every story after it, for the life of the browser
profile. That probe also mounts `<app-player />`, because the sheet renders position,
length and the spinner out of `PlayerService` and the `<audio>` engine that writes them
lives in the player, exactly as the shell mounts the two together.

Covered: `TvNavGroupDirective`/`TvNavItemDirective` (grid + vertical axes) and
`BottomChromeSafeDirective`. The `t` pipe is storied on the Internationalization page,
where the catalogs it reads already live.

**The bottom-chrome story renders its own `data-bottom-chrome` bar.** Storybook has no
mini-player, and `measureBottomChromeInset()` measures whatever carries that attribute —
with nothing to measure the inset is 0 and the with/without panels would look identical,
documenting nothing. With the simulated bar the guarded panel reserves 72px.

**TV caveat.** Desktop Chromium has **no spatial navigation**. These stories document the
focus *wiring* — that the roving tabindex moves and that exactly one item is tabbable —
not real D-pad behaviour. That gap is exactly what hid issue #436; the only place the real
behaviour is exercised is `bun run e2e:tv` against the emulator.

The TV global also does not reach every fork. It stamps `html.tv-build`, which is what
`isTvUi()` reads — so it really does switch `now-playing` to the 10-foot sheet, but it
cannot collapse the **player**, whose fork is `isTvBuild()`, a build-time flag (the
distinction that bit `app.routes.ts`, see [tv-ux.md](tv-ux.md)). The player bar is
therefore always the phone/desktop chrome in Storybook; the headless-on-TV case, where
only its `<audio>` engine survives, has no catalog surface.

## Interaction tests (play functions)

Three components have behaviour a static story cannot show, because the interesting part
only happens on interaction. Those stories carry a `play` function using `storybook/test`.

**They gate CI already, with no new machinery.** That was the open question in
[#475](https://github.com/kevinch3/NicotinD/issues/475), and it was settled by measuring
rather than reasoning: a story with a deliberately failing `play` was built and run
through `smoke:storybook`, which failed with the assertion text. So a play failure is a
console error, the smoke gate already treats console errors as failures, and the existing
`storybook` job covers them. No `@storybook/test-runner`, no extra CI step, and no new
dependency — `storybook/test` is a subpath export of the `storybook` package already
installed.

**The gate waits for `play` to finish** (`playSettled` in `storybook-gates.mjs`). Rendering
is not the end of a story that has a play function: `play` runs after render and is async,
so an assertion that throws lands on the page *after* the runner has moved on, and the
console listener attributes it to whichever story is being visited then. Observed for
real while writing these: a menu-panel geometry failure was reported against
`components-metricpill--gpu-busy`. Detection worked; the id sent you to the wrong
component. The wait polls Storybook's `StoryRender.phase` for a terminal value and is a
no-op for the ~150 stories with no play function.

**Measure that phase, don't assume it.** The first version of `playSettled` guessed
`played`/`completed`; the real settled phase in Storybook 10.5.7 is **`finished`**. A wrong
phase list does not fail loudly — it simply never matches, so every story burns the full
`RENDER_TIMEOUT_MS` before the swallowed timeout lets it through. The gate still behaved
correctly (15s is longer than any play function) while costing **~10 minutes a run**: right
answer, wrong reason. Measured after fixing: smoke **16s**, a11y **31s**. If a Storybook
upgrade renames the phase, re-measure with
`window.__STORYBOOK_PREVIEW__.storyRenders.map((r) => r.phase)`.

**What is covered, and why those assertions:**

- **`menu-panel` / `NearViewportBottom`** — asserts **geometry**, not a CSS class: the
  panel's bottom edge is at or above the trigger's top, and the panel is fully inside the
  viewport. A class-based assertion would keep passing while the panel rendered off-screen,
  which is the only failure that matters.
- **`seek-bar` / `ScrubEmitsPreviewThenOneSeek`** — `preview` fires per drag tick, `seek`
  exactly once on commit. Driven through the native `input`/`change` events the component
  binds, so it tests the wiring rather than the class's methods (the component spec already
  covers those directly). Outputs are observed through a small host wrapper that records
  them into the DOM, rather than a spy passed via args, so the test does not depend on how
  the Angular renderer binds outputs.

Both are **mutation-verified**: disabling the flip in `computeMenuPosition` fails the first
with `expected 712 to be less than or equal to 589`, and emitting `seek` on every drag tick
fails the second with `expected 3 to be +0`.

**`selection-bar` was deliberately not given one.** #475 asks for a shift-click range
assertion via `selectedChange`, but that component has no such output and no shift-click
logic — it is presentational (count/total plus action buttons). The range behaviour lives
in `createSelection()` (`lib/selection.ts`), which already has five dedicated unit tests
covering both click directions, deselecting a range, and anchor advance. A browser-level
test there would duplicate solid coverage at a much higher cost.

## Integration constraints

Storybook is built by **Vite**, through `@storybook/angular-vite` (#478). It was webpack, through
`@storybook/angular`, until 2026-11-16; the Vite framework is a separate package, not a mode of the
old one, so stories import their types from `@storybook/angular-vite`.

| | webpack (before) | Vite (now) |
| --- | --- | --- |
| `build:storybook` wall time | minutes | 11 s |
| Peak memory | 3.5 GB, or 1.9 GB without minify | 2.7 GB |
| Under a hard 3 GB limit | only without minify | completes |

Measured with `scripts/measure-memory.sh` on the dev machine. The peak is the Angular compile, not
the bundler: turning minification off changes nothing, so the old low-memory switch that skipped minification
was removed. 2.7 GB is higher than the old no-minify build and leaves about 300 MB
under the 3 GB scope, for 11 seconds rather than minutes.

Three things that are different from the app's own build, and that cost a build cycle each:

1. **`styles` is set on the Storybook targets themselves.** `angular.json` carries
   `"styles": ["src/styles.css"]` on both `storybook` and `build-storybook`. The Vite framework
   does not read it from the `browserTarget`. Without it the catalog ships with **no stylesheet at
   all**.

2. **Tailwind's PostCSS plugin is wired in `main.ts` (`viteFinal`).** The app's builder reads
   `postcss.config.json`; Vite does not look for that file name. Without the plugin the stylesheet
   arrives with theme tokens and **no utilities**: `hidden` hides nothing.

   Both failures are silent. All 274 stories still mounted, and axe complained about two rules.
   `storybook-gates.mjs` now checks, on the first story, that a theme token is defined and that
   `.hidden` computes to `display: none` (`stylesheetApplied`), and reports an unstyled catalog as
   a smoke failure.

3. **`@angular/animations` is a devDependency**, on the same version as the rest of Angular
   ([dependency-management.md](dependency-management.md#angular-moves-in-lockstep)). The
   framework imports `@angular/platform-browser/animations`, whose optional peer it is; without it
   the build fails on missing exports.

Smaller ones:

- `.storybook/tsconfig.json` still exists: `tsconfig.app.json` reaches neither `.storybook/*.ts`
  nor the story files.
- `@nicotind/core`'s ESM-style `./origin.js` imports resolve natively under Vite, so the old
  `webpackFinal` alias is gone.
- `@angular-devkit/build-angular` was removed on 2026-11-30: no builder in `angular.json` named it
  since the Vite move. It took webpack and its loaders with it, 472 of `bun.lock`'s 2,331
  entries.
- There is no root `ajv` devDependency any more (#2090). It existed only because `ajv-keywords@5`
  peers `ajv@^8` and bun resolved that peer to the hoisted root `ajv`, eslint's v6. That
  `ajv-keywords` left `bun.lock` with webpack. Every package that needs `ajv@8` declares it and gets
  its own copy, and eslint still resolves v6.
- Compodoc must be the `@compodoc/compodoc` package. `bunx compodoc` resolves an unrelated
  stale package whose CLI rejects the `-e` flag Storybook passes.

## Why there is a separate render gate

`build:storybook` compiles stories; it does not run them. The first green build of this
catalog shipped **67 of 139 stories that threw on mount** — the router and `SwUpdate`
problems above. Neither a type check nor a bundler can see that class of failure. A catalog
that compiles but does not render is worse than no catalog, because it looks maintained.
`bun run smoke:storybook` renders every story and fails on any error.

## Visual regression (#473)

Every story has a screenshot baseline, and `bun run visual:storybook` fails when a story no longer
matches its own. It runs in `verify` and in the CI `storybook` job, after the render and axe gates.

**Decision: in-repo Playwright baselines, not a hosted service.** No third party sees the renders,
no account or CI token is needed, and it reuses what the e2e screenshots already depend on (Linux
renderings with pinned fonts, `tests/helpers/pinned-fonts.ts`). The cost is that a visual change
means committing new PNGs.

| | |
| --- | --- |
| Project | `packages/e2e/playwright.storybook.config.ts`, spec `storybook/stories.visual.spec.ts` |
| Baselines | `packages/e2e/storybook/baselines/<story-id>.png`, 274 files, 5.6 MB |
| Frame | 800 x 600, device scale 1, animations disabled, fonts pinned |
| Theme | Midnight only (the default). E-Ink and the others are not snapshotted: each would add another 274 files |
| Run time | about one minute |

**The tolerance is 100 differing pixels, and that number was measured.** With the e2e baselines'
settings (3 % of pixels, colour threshold 0.3) a story passed against a *different story's*
baseline: on a dark theme a surface differs from the page by less than the colour threshold, so
only text counts, and text is under 3 % of the frame. At 0.5 % a story still passed against a
sibling that differed by two captions (1,707 pixels). At 100 pixels both fail and the unchanged
catalog passes run after run. The phone and TV baselines in the e2e suite still use the loose
settings; that is worth its own look.

**After a visual change:**

```bash
bun run build:storybook
bun run visual:storybook:update   # rewrites the baselines that changed
git add packages/e2e/storybook/baselines
```

Look at the changed PNGs in the diff before committing: they are now the definition of correct.
When CI fails here, the `storybook-visual-report` artifact holds the expected, actual and diff
image for each story, so the log does not need reading.

A new story fails until its baseline is committed; the list of stories comes from the built
catalog's own index. A story whose picture is not a function of its inputs goes in `UNSTABLE` in
the spec with its reason. The list is empty.

## Accessibility audit

`@storybook/addon-a11y` runs axe per story in the Storybook UI — the right surface while
fixing one component. The whole-catalog view is a script:

```bash
bun run a11y:storybook              # report, always exits 0
bun run a11y:storybook -- --strict  # exit 1 on any violation
```

`a11y:storybook:strict` **is a CI gate**, in the `storybook` job and in `bun run verify`.
It shipped as a report first and was promoted only once it reached zero violations: a gate
that starts red gets disabled rather than fixed.

## One traversal, not two (`storybook-gates.mjs`)

Smoke and axe were two scripts, and about half of each was byte-identical — the same
static server, the same `index.json` enumeration, the same `iframe.html` URL. The cost was
not the duplication but the **second full traversal**: two browsers, 138 navigations each,
114s + 159s of CI to ask two questions about the same page.

They are now one script over one traversal, with the shared plumbing in
`packages/e2e/scripts/lib/storybook-runner.mjs` (registered in `nicotind/shared-helpers`, so
a third copy fails the build). Flags select the checks — `--smoke`, `--a11y`, `--strict` —
and the exit contributions stay independent: smoke always gates, axe only under
`--strict`. Running both no longer lets a smoke failure hide the axe report, which the old
`smoke && a11y` shell chain did.

Two things make it fast, both measured against the old scripts on the same build:

- **A pool of contexts.** `visitStories` drives `min(4, availableParallelism())` context+
  page pairs over a shared work queue. `STORYBOOK_GATE_CONCURRENCY=1` restores serial
  order when debugging. Completion order is no longer stable, so every report collection
  is sorted before printing.
- **Waiting on first render, not `networkidle`.** The old `waitUntil: 'networkidle'` cost a
  hard ~500ms quiet window per story, twice. It is now `waitUntil: 'load'` (still enough
  for stylesheets, which axe's contrast rules need) plus a wait for `#storybook-root` to
  have content — the exact condition the smoke check asserts on — or for Storybook's error
  box to become visible, so a broken story reports immediately instead of timing out.

**Measured: 273s → 61s, with identical output.** Verified both directions on the same
build: clean catalog reports 138 stories / 0 failing / 0 axe rules under old and new
alike; and with a deliberately broken component plus a deliberate contrast regression,
both report the **same 7 story ids and the same 16 nodes across the same 2 components**.
Detection is not weaker for being faster.

### The one thing the faster wait broke, and why it is handled here

`@storybook/addon-a11y` is configured in `.storybook/main.ts`, so a story iframe runs axe
**by itself** on mount. `networkidle` hid that by accident — its quiet window outlasted the
addon's scan. Reaching the page sooner means `AxeBuilder` can start while the addon still
holds the page's single axe instance, and axe throws "Axe is already running"; nine stories
hit it on the first merged run. `analyzeWithRetry` retries that specific error and nothing
else. Do not "fix" it by going back to `networkidle` — that only makes the race rarer.

### A host network change is retried, and reported (#2084, #2094)

Chromium fails a request with `net::ERR_NETWORK_CHANGED` when **any** host network interface
changes, loopback requests included. On a machine running Docker, a container or network starting
or stopping is enough. A story whose dynamic `import()` of its own chunk dies that way never
renders. The smoke gate reports "Failed to fetch dynamically imported module", and the visual gate
times out waiting for `#storybook-root`. Both failure modes were one cause, and it was measured
rather than assumed: creating and removing one Docker bridge every 2 s during a run failed 11 of
286 stories in `smoke:storybook` and 12 in `visual:storybook`.

So both gates watch `requestfailed` through `watchNetworkChanged`
(`packages/e2e/scripts/lib/network-changed.mjs`). A story that fails **and** saw that error during
the same visit, with no other error (`onlyNetworkErrors`), is loaded again, up to
`NETWORK_CHANGED_RETRIES` (2) times. A play assertion recorded in that visit is reported, not
retried away. One retry was not
enough: under the same churn a second load was hit again, once in 286. Any other failure fails on
the first visit. Retries are never silent. The smoke summary lists every re-visited story, and the
visual spec annotates the test and logs it. A visual failure says whether `ERR_NETWORK_CHANGED`
was seen, so a timeout with some other cause is not mistaken for this one. Under the same churn
with two retries, smoke reported 0 failing (14 re-visited) and visual passed 286/286 (17 reloads).
An unchurned control run passed with no reloads.

The visual spec now bounds each render wait to 8 s, where it used to use the whole 30 s test
timeout. Each retry extends the test timeout by that budget, and `page.goto` sits inside the retry,
so a page load that dies with that same error is retried too. A page load that fails any other
way is terminal. A story normally renders in well under a second.

### What the audit found, and what it changed

The first run reported three rules over 139 stories. All three are now clean, so
`a11y:storybook:strict` is a **CI gate** — it was promoted only after reaching zero,
because a gate that starts red gets disabled rather than fixed.

| Rule | Impact | Outcome |
| --- | --- | --- |
| `button-name` | critical | Fixed — nine icon-only buttons had no accessible name |
| `color-contrast` | serious | Fixed — 241 nodes → 0 ([#481](https://github.com/kevinch3/NicotinD/issues/481)) |
| `link-in-text-block` | serious | Fixed — changelog commit links now underlined ([#482](https://github.com/kevinch3/NicotinD/issues/482)) |

### What the app-shell trio added, and what it changed

Storying `layout` / `player` / `now-playing` (#470) took the gate from 0 to **13 nodes on
its first run**, both of them app defects rather than story artifacts — the same pattern
`metadata-fix-modal` set, and the reason the response is to fix the component:

| Rule | Impact | Nodes | Outcome |
| --- | --- | --- | --- |
| `button-name` | critical | 9 | Fixed — the Now Playing **repeat** control had `aria-pressed` and no label, so it announced nothing at all. Its shuffle neighbour and the mini-player's own repeat button both had one; this is the button the earlier pass missed. Now an i18n label that follows the mode, with a unit test on both the presence and the mode it names |
| `color-contrast` | serious | 4 | Fixed — the header's version button was `text-theme-muted/50`, and halving the opacity of a token that was raised to *just* pass puts it back under. Dropped the `/50` |

Neither is reachable from a primitive's story: the repeat button only renders inside the
Now Playing transport, and the version button only inside the shell header. That is the
argument for storying compositions at all — 46 stories of primitives had been over these
two for months.

### Keeping it at zero: the skeleton's contract

`SkeletonComponent` was the first component added after the gate went green, and it
is the shape most likely to break it — a decorative `aria-hidden` subtree that also
has to announce when it *is* the page's loading state. It holds at zero because the
subtree is **textless**: the accessible name comes from `aria-label` on the host, not
an `.sr-only` string, since a clipped text node is exactly what axe reports as a
`color-contrast` *incomplete*. `role="status"` and `aria-hidden` are mutually
exclusive by construction (`skeletonAria`), and no variant renders anything focusable,
so `aria-hidden-focus` cannot fire. Both branches have their own story
(`LabelledAndDecorative`) so the gate exercises each. Full rationale in
[web-ui.md](web-ui.md) "List loading skeletons".

**`button-name` was a real app defect**, not a story artifact: the transport controls in
`player-transport-mini`, `now-playing-transport` and the karaoke overlay, plus Now Playing
close, album-hunt close and the settings-group toggle, announced nothing to a screen
reader. Counting them needs care — `title` also supplies an accessible name, in any
binding form, so a pass looking only for `aria-label` over-reports by roughly 2×.

### The contrast work, in the order the measurements forced

Going from 241 failing nodes to 0 took four distinct fixes, and the first one was a bug in
this catalog rather than in the app:

1. **The story canvas was unthemed** (~70 nodes). Storybook's canvas is white and the
   app's background lives on the layout shell (`bg-theme-base`), which no story renders —
   so dark-theme text sat on white. `withThemedCanvas` in `preview.ts` paints the canvas
   from `--theme-bg`. Without this fix the remaining measurements would have been taken
   against a background the app never shows.
2. **`--theme-text-muted` was the single biggest cause** (185 nodes), failing at
   3.08–4.11 across surfaces. Raised per theme against each theme's *lightest* surface,
   preserving hue and staying visibly dimmer than `--theme-text-secondary`. `eink` already
   passed at 9.57.
3. **Accent needed splitting into two tokens.** Accent-as-text and white-on-accent-fill
   pull the requirement in opposite directions — one value cannot satisfy both (accent
   text measured 2.37:1 on warm-paper's surface-2, while white on that same accent needs
   the fill to stay dark). `--theme-accent-text` is now the text one, registered as
   `text-theme-accent-text`; `--theme-accent` stays the fill. `WelcomeBanner` also
   hardcoded `color: #fff` instead of `--theme-on-accent`, which was simply wrong on
   warm-paper, where on-accent is a dark brown.
4. **Disabled rows are exempt, not broken.** WCAG 1.4.3 exempts text in an inactive
   component, but axe applies that only to native `:disabled` controls — a disabled
   `TrackRow` is a `<div>` with `opacity-40 pointer-events-none`, so its dimmed text read
   as five failures. Lightening it would defeat the disabled affordance. The row now
   carries `aria-disabled` (which it should have had regardless — a screen reader could
   not tell it was unavailable) and the audit excludes `[aria-disabled="true"]`.

Per-theme failing nodes before the fixes, which is what showed contrast to be a
theme-token problem rather than a component one:

| Theme | Before | After |
| --- | --- | --- |
| `midnight` (default) | 98 | 0 |
| `oled` | 95 | 0 |
| `daylight` | 6 | 0 |
| `eink` | 0 | 0 |

## Publishing

**Not published** since 2026-11-11. The catalog was served from GitHub Pages at `/storybook/`,
rebuilt on every master push that touched `packages/web/**` or `packages/core/**`. Nothing in the
repo linked to it, and the checks that matter (`build:storybook`, `smoke:storybook`,
`a11y:storybook:strict`) run in `verify` and CI either way. Publishing it bought no review the gates
did not already give. Because one Pages deployment replaces the whole site, it also forced every
web push to re-sign an unchanged F-Droid repository. Browse it locally with
`bun run --filter @nicotind/web storybook` (dev server on :6006).

`pages.yml` now publishes only the F-Droid repository, after each release.
→ [fdroid.md](fdroid.md#our-own-f-droid-repository)

## Deferred work

Tracked under the `storybook` label.

| Issue | Work |
| --- | --- |
| ~~[#470](https://github.com/kevinch3/NicotinD/issues/470)~~ | ✅ The player / now-playing / layout shell trio storied. Its listed blockers were mostly not: `PlaybackWsService` opens nothing until an explicit `initialize()`, and the session state was already seedable. The two real ones were the non-`HttpClient` transports — see above |
| ~~[#471](https://github.com/kevinch3/NicotinD/issues/471)~~ | ✅ Acquisition modals storied. Its time-stepping-fixture prerequisite proved unnecessary — see above |
| ~~[#472](https://github.com/kevinch3/NicotinD/issues/472)~~ | ✅ Review surfaces storied (the inbox itself was later removed with instant landing). Its identify-failure criterion was misattributed — those chips live in `metadata-fix-modal` (#471), not `review-inbox` |
| [#473](https://github.com/kevinch3/NicotinD/issues/473) | Visual regression on top of the stories |
| ~~[#474](https://github.com/kevinch3/NicotinD/issues/474)~~ | ✅ `@storybook/addon-a11y` plus triage — findings became [#481](https://github.com/kevinch3/NicotinD/issues/481) / [#482](https://github.com/kevinch3/NicotinD/issues/482) |
| ~~[#475](https://github.com/kevinch3/NicotinD/issues/475)~~ | ✅ Interaction tests for `menu-panel` + `seek-bar` (`selection-bar` deliberately excluded — see above) |
| ~~[#476](https://github.com/kevinch3/NicotinD/issues/476)~~ | ✅ i18n toolbar global (en/es) driving `TranslateService` |
| ~~[#477](https://github.com/kevinch3/NicotinD/issues/477)~~ | ✅ Catalog the shared directives and pipes |
| [#478](https://github.com/kevinch3/NicotinD/issues/478) | Migrate to a Vite builder when `@storybook/angular` ships one |

## Label in Name: an `aria-label` contains the visible text

axe 4.14 runs `label-content-name-mismatch` (WCAG 2.5.3), and the weekly lock-file PR went red on 16
nodes until it was fixed. A control that shows text and also carries an `aria-label` must have that
text inside the name, because a voice-control user says what they see. The fixes followed three rules:

- **Context goes after the visible text**: `Get, Meddle` and not `Get Meddle` built from a separate
  string. `get-album-card` and `get-track-row` compose the name from the same key the button shows.
- **A longer explanation becomes the description**: `[attr.title]`, as on `install-promo-dismiss`,
  `playing-elsewhere` and `stats-play-song`. A title on a control that already has a name is read as
  its description.
- **State is not part of the name**: the settings-group toggle dropped `Expand …`/`Collapse …`,
  because `aria-expanded` already says it.

axe counts `aria-hidden` text as visible: the cover-art initial inside `stats-play-song` still
mismatched an `aria-label` after it was hidden, so that button has no `aria-label` at all.

## The accessibility gate scans two presets (#1686)

`storybook-gates.mjs --a11y` runs axe on every story under **Midnight and Daylight**
(`A11Y_THEMES`). A story loads in Midnight; Daylight is switched on the loaded page by setting
`data-theme`, which is how the app changes preset. That is the "stories per theme" the visual
refresh asked for: the theme is a Storybook global, so there are no per-theme story files, and
before this the gate judged contrast on the dark preset only.

- **Transitions are frozen for the scan.** A colour caught mid-transition after the switch is
  neither preset's colour: one button read 1.03:1 with its text and fill both halfway across.
  With transitions frozen, two consecutive runs reported the same ten elements.
- **What the first Daylight scan found** (all fixed): `text-red-400` error text at 2.88:1 on a
  white card (the album hunt modal, and 22 uses in 15 themed templates, now `text-status-error`),
  and the Spotify source chip's label at 4.34:1 (`.chip-tone-spotify` now mixes 45% hue, not 60%).
  `theme-holdouts.spec.ts` keeps hardcoded red text out of themed templates.
- Violations are reported per rule **and preset** (`color-contrast (daylight)`), because a miss on
  one preset is a different defect from one on the other.
- `--verbose` prints every failing element with its story and the colours axe measured.
- The other five presets are not scanned. Their tokens are held to the same targets by the
  contrast table in `theme.spec.ts`; what a story scan adds is hardcoded colour, and a hardcoded
  colour that fails does so on the light or the dark side.
