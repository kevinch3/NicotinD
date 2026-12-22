# Dependency management

How dependencies are kept current in this Bun workspace monorepo, which major jumps are
**deliberately held** (and why), and the feasibility of automating updates going forward.

Updates are driven by editing the semver ranges in each package's `package.json` and
re-resolving `bun.lock` (`bun install`). The safety net is CI: `typecheck`, `lint`, the
Bun unit suites, the web `vitest` suite + `ng build`, `e2e`, `docker`, and the
best-effort `desktop-smoke` job. A dependency change is "done" only when CI is green.

## Checking what's behind

```bash
bun outdated --filter '*'   # every workspace, not just the root
```

The `Update` column = latest **within** the current range (safe patch/minor). `Latest` =
absolute latest; when `Latest > Update` it's a major/out-of-range jump that needs review.

## Workflow installs are frozen

Every `bun install` in `.github/workflows/` passes `--frozen-lockfile`, so CI and the signing
jobs build exactly the versions `bun.lock` records. Dependencies use `^` ranges; an unfrozen
install re-resolves any range that drifted from the lockfile, which would let a freshly
published (or hijacked) release reach a build nobody reviewed.
`scripts/workflow-frozen-installs.test.ts` fails on any workflow install without the flag.

## Bumping one dependency safely

`bun add` has rewritten `bun.lock` with every non-linux-x64 `@rollup/rollup-*` binary gone (#1533, a
212-line diff for a one-package bump). Linux x64 CI stays green on such a file, because the binary it
needs is still there; macOS, the arm64 image and desktop packaging break after the merge. It did not
reproduce on bun 1.3.11 with `bun add hono@latest` in this repo, so treat it as intermittent rather
than fixed.

**`check:lockfile-platforms`** is the guard. Every `optionalDependencies` name in a lock entry must
resolve, nearest entry first as bun resolves it, to an entry satisfying its range. The parent keeps
listing its binaries after they are dropped, so no previous lockfile is needed to compare against.

If it fires, restore `bun.lock` and edit the bump by hand: change the version in the `package.json`
and in the package's two `bun.lock` lines, take the integrity hash from
`npm view <pkg>@<version> dist.integrity`, then confirm with `bun install --frozen-lockfile`.

## Worktrees install their own node_modules

`scripts/link-worktree.sh` runs `bun install --frozen-lockfile` in the worktree (#1314). It
used to **symlink** the main checkout's tree instead, which made every worktree compile against
whatever the main checkout last installed: a stale version beside the locked one (#1088) or a
package `bun install` never pruned (#1266) failed typecheck wholesale in a way that looked like
the branch's fault, and needed a 233-line drift check to refuse up front. An install from the
worktree's own `bun.lock` has no second tree to drift from, so the check was deleted with it.

Measured 2026-09-23 on a fresh worktree of `437dcae9`, warm bun cache:

| | |
|---|---|
| wall time | **1.8 s** (2,960 packages) |
| new bytes | **~80 MB** — `ffmpeg-static`'s postinstall copies its binary out of its own download cache; everything else (805 MB) is hardlinked from `~/.bun/install/cache` |
| Electron / Playwright | not re-downloaded: Electron's postinstall is untrusted (no `dist/` in any tree), and Playwright browsers live in `~/.cache/ms-playwright` |

`bun run typecheck` and `bun run test` (5,721 pass) ran green on that tree with no other setup.
The script still accepts an old symlinked tree and deletes its links first, because an install
on top of them would write through into the main checkout's store.

## Cloud sessions run `.nvmrc`'s Node (#1575)

A cloud Claude Code session's container ships its own Node (v22.22.0 when this was written), below
the `.nvmrc` pin and below what the Angular CLI accepts, so `bun run verify` passed every gate up
to `bun run --filter @nicotind/web build` and died there. CI was never affected: `setup-node`
reads `.nvmrc`.

`.claude/settings.json` runs `scripts/cloud-node.sh` as a **SessionStart** hook. It does nothing
unless `CLAUDE_CODE_REMOTE=true`. When the container's `node --version` differs from `.nvmrc`, it
downloads that exact release from nodejs.org, checks it against the release's `SHASUMS256.txt`,
caches it under `~/.cache/nicotind-node/<version>`, and puts its `bin` first on `PATH` through
`CLAUDE_ENV_FILE`. It prints one line naming the Node in use, so a mismatch shows at session start
instead of at the build step. A failed download only warns; the session still starts. Tested in
`scripts/cloud-node.test.ts`. The cloud environment's setup script can do the same install outside
the repo; the hook is the version-controlled half.

A second SessionStart hook, `scripts/cloud-playwright.sh`, does the same for the browser (#1534).
The container ships a Chromium build under `PLAYWRIGHT_BROWSERS_PATH` that is older than the one the
repo's Playwright expects, so `gates:storybook` and `bun run e2e` failed at launch with
"Executable doesn't exist". The hook reads the Playwright version **`bun.lock` resolved** (not
`package.json`'s range) and runs `npx -y playwright@<version> install chromium`, which is a no-op
when that build is already present (~3 s). It needs no `bun install` first. A failure warns and
names the gates that will not launch, so a session reports them as not run rather than guessing.
Tested in `scripts/cloud-playwright.test.ts`.

## One Bun everywhere (#1409)

CI, the desktop package and the prod image run the **same** Bun: every workflow's `BUN_VERSION` must
equal the `oven/bun` version in the `Dockerfile`, enforced by
`scripts/bun-version-parity.test.ts`. The workflows had pinned **1.3.11** while the image shipped
**1.3.14**, and 1.3.11 segfaults inside its own Worker startup (`web_worker.start`). Once key/tempo
analysis spawned a worker per call (#1395), e2e shards lost their server mid-run (6 CI crashes in 3
days, one blocking a release). The desktop app ships the packaging job's own `bun`
(`prepare-resources.ts`), so its users ran 1.3.11 too. Reproduced locally with the real analysis
worker (1,500 spawn→analyse→terminate cycles, 6 concurrent): **1.3.11 crashed 3 of 6 runs, 1.3.14
0 of 12, 1.4.2 0 of 4.** Bump the image, the workflows and the F-Droid recipes' `npm -g install bun@<version>` together: the parity test and `check:fdroid` fail on any one alone.

**1.4.5 (2026-11-30).** `imbios/bun-node`, which gave the web stage Bun and Node in one image, has
published nothing since an April canary and has no 1.4 tag. The web stage is now the official
`node` image (`.nvmrc`'s version) with the `bun` binary copied from a named `oven/bun` stage, so
both stages take Bun from one `FROM`. The parity test also holds the `node:` tag equal to
`.nvmrc`, which `docs/e2e.md` claimed and nothing checked. `bun.lock` is `lockfileVersion: 3` since
the scoped `semver` override below (it was 2 from #2106), and Bun 1.3.x fails on it with
`UnknownLockfileVersion`: install with the pinned version.

## Angular moves in lockstep

Every `@angular/*` framework package peers the others at **one exact version**
(`@angular/animations@22.3.3` peers `@angular/core@22.3.3`), and `peer = false` in `bunfig.toml`
keeps bun from reporting a mismatch. `animations` used to be pinned exactly while the rest had `^`
ranges, so Renovate opened a PR for `animations` alone and left the others to monthly lockfile
maintenance. Master ran `animations` 22.3.3 on `core` 22.3.2 with every check green (2026-12-20).

All of them now share one caret range, and the `angular` group in `renovate.json` uses
`rangeStrategy: "bump"`, so an update raises the whole group. `scripts/angular-lockstep.test.ts` fails
on a split version or range. `@angular/build` and `@angular/cli` have their own patch numbers and
are not part of the comparison.

## Security floors (`overrides`)

Four entries in the root `overrides` block are **security floors**, not pins — a minimum
version required by an advisory, left as a caret so Renovate can still move them forward:

| Override | Why | Reached through |
| --- | --- | --- |
| `js-yaml` `^5` | Quadratic CPU in merge-key chains and `!!omap` resolution (2 high). Every consumer asks for `^4.1.0`, so `^5` forces them across a major: v5's `load` drops `<<` merges and YAML 1.1 tags by default and throws on empty or comment-only input. None of their real inputs use those (`latest.yml`, `app-update.yml`, `electron-builder.yml`, the bundled NSIS/snap templates parse identically), and a v4 updater reads a v5-dumped `latest.yml` unchanged. Re-check that before letting it move again. | `@nicotind/desktop > electron-updater`, `electron-builder` (`app-builder-lib`, `builder-util`, `dmg-builder`), `cosmiconfig` (commitlint, postcss-loader, Storybook) |
| `yaml` `^2.9.1` | Stack overflow on deeply nested collections. Bumping `@hono/zod-openapi` was not enough: it asks for `openapi3-ts ^4.5.0` and bun kept the hoisted `4.5.0`, whose yaml range is `^2.8.0`. | `@nicotind/api > @hono/zod-openapi > openapi3-ts` |
| `browserslist` `^4.28.7` | Unbounded memory growth and a prototype write via custom stats (2 high). Sentry v11's `@sentry/node` depends on `@sentry/bundler-plugins`, which brought `@babel/core` into the production closure, and bun reused the hoisted dev-only `4.28.1`. The override re-resolves it and its `baseline-browser-mapping` (fixed ≥ 2.11.0). | Dev tooling only since Sentry 11.16 (2026-11-30), which swapped `@babel/core` for `oxc-parser` and left the production closure: `@angular/build`. It was `@nicotind/api > @sentry/bun > @sentry/node > @sentry/bundler-plugins > @babel/core`. |
| `electron-updater` > `semver` `^7.8.6` | ReDoS in range parsing (GHSA-rfgr-cjwv-66j6, #2129). `electron-updater` 6.8.11 asks for `~7.7.3`, which excludes the fix. Scoped to that one parent, because a global entry would also force the 5.x and 6.x copies `electron-builder`'s tree needs. Drop it when `electron-updater` accepts 7.8.6. | `@nicotind/desktop > electron-updater` |

Direct dependencies take the floor in their own range instead: `@nicotind/web` declares every
`@angular/*` package at `^22.1.6` or above (GHSA-p297-fm68-3q8c needs `@angular/common` ≥ 22.1.1,
GHSA-hh8m-fm6v-7cvg needs `core`/`compiler` ≥ 22.1.0; the rest move in lockstep, since the
framework packages are released and peered as one version). `@nicotind/core`, `@nicotind/api` and
`@nicotind/addon-sdk` declare `zod` at `^4.6.6` (GHSA-mrhx-c7xc-m3w5: memory exhaustion when
validating oversized constrained collections, fixed in 4.6.6). The bump was the one hoisted lock entry
plus its sha512, so nothing else re-resolved.

The same Sentry v11 closure pulled the hoisted `brace-expansion@5.0.4` (via `glob > minimatch`)
into production; a lockfile bump to `5.0.12` fixed it with no override, because every `^5` consumer
accepts it and an override would also force the `1.x`/`2.x` copies other packages need.

(`@types/node` in the same block is an exact pin for a different reason — toolchain
consistency, not security. It tracks the `.nvmrc` Node version, so its major moves only with a
Node runtime upgrade.)

All were surfaced by `bun run check:audit`; see
[quality-gates.md](quality-gates.md) for why that gate exists rather than a plain
`bun audit`. **Do not reach for `bun update <transitive>`** to fix one of these: for a
package that is not a direct dependency it *adds* it as one. Doing that for `js-yaml` put it
in the root's **production** dependencies at `5.3.0`, which would have shipped a package
nothing imports into the runtime image.

## Deliberately held majors

These are **not** oversights — each is blocked by a hard constraint. Re-evaluate only when
the noted upstream condition changes.

| Held | Latest | Blocker | Re-check when |
| --- | --- | --- | --- |
| `typescript` 6 → 7 | 7.x | `@angular/compiler-cli` (Angular 22) peers `typescript@6.x`. TS 7 is the Go rewrite; adopting it breaks the web build. | Angular ships a release peering `typescript@>=7`. |
| AGP / Gradle 8 → 9 | 9.x | Capacitor 8 builds on AGP 8.13 / Gradle 8.14.3: its migration guide, `@capacitor/android` and every plugin's `build.gradle` pin AGP 8.13, and `capacitor-toolchain.test.ts` pins ours to the installed `@capacitor/android`. | A Capacitor major adopts AGP 9. |
| `java-jdk` 21 → 25 | 25 | fdroiddata builds every app on JDK 21, and the JDK that runs gradle decides `classes.dex`, so any other major fails F-Droid's reproducible-build check ([fdroid.md](fdroid.md)). Capacitor 8 requires 21; JDK 25 would also need Gradle ≥ 9.1. | fdroiddata's buildserver moves off 21. |
| Python 3.11 → 3.15 | 3.15 | Part of the analysis sidecar's ABI lock: `essentia-tensorflow` is floor-pinned, so pip takes the newest wheel built for the interpreter (the newest builds ship `cp314` only). A newer Python therefore resolves a newer Essentia build, whose bundled TensorFlow the GPU swap in `packages/analysis/Dockerfile` does not expect. Held in both the image and CI's `setup-python`. | The Essentia/TF upgrade below is tested. |
| `linuxserver/lidarr` 3 → "8" | — | Not a real major: the image still carries 0.8-era tags (`8.1.2135`) that sort above the current 3.x line. | Never — the hold is a versioning artefact. |

## Python sidecar (`packages/analysis/pyproject.toml`)

Runtime deps are **floor-pinned** (`fastapi>=0.110`, `uvicorn>=0.29`, dev `pytest>=8` /
`httpx>=0.27` / `ruff>=0.4`), so `pip install` already resolves the latest compatible —
there is nothing to "bump". The `essentia-tensorflow`, `numpy<2`, and `nvidia-*-cu11==`
pins are **deliberate ABI locks** (the CUDA-11 ABI TensorFlow 2.5 dlopens) — do not bump
them casually; they move only together with a tested Essentia/TF upgrade. `renovate.json` disables
them by **package name, for every manager** — Renovate reads this file with its `poetry` manager, so a
hold scoped to the pip managers never matched (it proposed `numpy<3` on its first run).

## Automating updates — configured

**Renovate is configured** in [`renovate.json`](../renovate.json) and **run** by
[`.github/workflows/renovate.yml`](../.github/workflows/renovate.yml), following the plan below.
It is at **step 3**: grouping, major-isolation, weekly PR schedule, **automerge off**. Steps 4–5
(build trust in the cadence, then enable automerge for patch/minor devDeps) are deliberate
follow-ups, not oversights.

> **The token.** The workflow reads a `RENOVATE_TOKEN` repository secret — a fine-grained PAT scoped
> to this repo with **Contents**, **Pull requests**, **Issues** (the Dependency Dashboard is an
> issue) and **Workflows** (it bumps `.github/workflows/*`) read & write, plus **Dependabot alerts**
> read. Without it the workflow *skips* with an explanatory job summary rather than failing. Added
> 2026-09-27; the first real run opened the Dependency Dashboard (#1419).

### What "configured but not running" cost (#848)

Step 3 sat undone long enough to matter, and the gap was invisible because the config *looked*
complete. `github-actions` is one of the managers `config:recommended` enables, so nothing was
bumping GitHub Actions at all: **14 of 17** pinned actions had drifted onto the retired Node 20
runtime across **67 call sites**, some four majors behind.

It surfaced as a deprecation warning in a deploy log — not as a failure. The lesson is in
[quality-gates.md](quality-gates.md): the fix was both *enabling* Renovate and adding
`check:action-runtimes`, because enabling an updater fixes drift while only a gate makes drift
**fail**. Config that nothing enforces is how this sat inert in the first place.

The evidence that it was inert, rather than merely quiet: zero Renovate PRs had ever been opened on
the repo, and no Dependency Dashboard issue existed — `:dependencyDashboard` creates one on the very
first run.

### Why Renovate over Dependabot
- First-class **Bun lockfile** support (Dependabot's Bun support lags).
- Monorepo-aware **grouping** across the `packages/*` workspaces.
- `customManagers` (regex) can also cover the non-npm version pins this repo carries that
  Dependabot can't reach: the **actionlint** binary version in `.github/workflows/ci.yml`
  (`version=1.7.12`), the Python `pyproject.toml` floors, and Dockerfile base images.

Dependabot remains the zero-infra fallback (native to GitHub) if third-party app access is
undesirable, at the cost of weaker grouping/auto-merge and no reach into the custom pins.

### Proposed `renovate.json` shape (to add when enabling)
- `extends: ["config:recommended", ":dependencyDashboard"]`
- **Grouped** PRs: all `@angular/*` together, all `@capacitor/*` together (plus `@capgo/capacitor-media-session`), `@sentry/*`,
  `@typescript-eslint/*`, `tailwindcss` + `@tailwindcss/postcss` — one PR each.
- `separateMajorMinor: true`; **major** updates land as their own non-automerge PR, so a
  repeat of the TS7 / Capacitor8 / Electron situations is always a reviewable PR.
- **Auto-merge patch + minor devDeps** after the required CI checks pass (the repo already
  runs typecheck/lint/test/e2e/web-build as required checks — a green PR is trustworthy).
- `schedule`: weekly (`"on monday"`) to batch noise.
- `customManagers` for the actionlint pin and `pyproject.toml` floors.

### Release-loop interaction (important)
Releases are cut by `release.yml` (daily, or by hand) from master's tip. Renovate commits are `chore(deps): …`;
under Conventional Commits / `commit-and-tag-version`, `chore` does **not** bump the
version — so auto-merged dependency PRs won't spuriously cut a release (the job runs,
finds no version-bumping commit, no-ops).

### Enablement options
1. Install the **Renovate GitHub App** on `kevinch3/NicotinD` (least infra), or
2. **Self-host** via a scheduled `renovate.yml` GitHub Actions workflow using a PAT
   (mirrors the existing `RELEASE_TOKEN` secret pattern).

### Steps forward (ordered)
1. ~~Land a green manual baseline (this sweep).~~ Done.
2. ~~Add `renovate.json` (grouping + major-isolation + weekly schedule, **automerge off**).~~
   Done — plus `customManagers` for the three non-npm pins, and a `vulnerabilityAlerts` block
   that is deliberately **unscheduled**: an advisory against something that ships now fails
   `bun run check:audit`, so waiting for Monday would block `verify` in the meantime.
3. ~~Install the Renovate GitHub App (or a self-hosted workflow) — the config does nothing
   until something runs it.~~ Done — self-hosted via `.github/workflows/renovate.yml` (#848),
   chosen over the App so the schedule lives in the repo and no third-party app access is needed.
   Running since the `RENOVATE_TOKEN` secret was added on 2026-09-27.
4. Let it run 1–2 weeks to build trust in the PR cadence.
5. Enable automerge for patch/minor devDeps once the cadence looks safe.
6. Revisit the held majors when their upstream blockers clear (table above).

### Why the workflow runs daily when the PRs are weekly

`renovate.json`'s own `schedule` (`on monday`) is what batches routine PR noise; the cron
only decides how often Renovate gets to *look*. Weekly on both would mean one missed run costs a
week, and it would defeat the deliberately unscheduled `vulnerabilityAlerts` block
(`"schedule": ["at any time"]`, `"prCreation": "immediate"`) — an advisory against something that
ships now fails `bun run check:audit`, so waiting for Monday would block `verify` in the meantime.

### Schedules are whole days (2026-11-30)

The window used to be `before 6am on monday` against a `0 5 * * *` UTC cron, 02:00 local. GitHub
starts a scheduled run when it can, not at the cron time: every Monday run from 09-28 to 11-23
started between **07:28 and 12:38** Buenos Aires time, after the window had closed. Renovate looked
every day and opened nothing. Its only PR since enabling was the unscheduled security one (#1535),
and 23 updates sat under "Awaiting Schedule" on the dashboard. Lock-file maintenance had the same
window, so in-range bumps never landed either (Sentry fell 16 minors behind). Windows are now
`on monday` and `on the first day of the month`, and `scripts/renovate-holds.test.ts` fails a
schedule that bounds the hour.

### Holds that cannot match

Renovate evaluates `allowedVersions` with the dependency's own versioning, and `setup-java` versions
use `semver-partial`, whose range matching inverts on full JDK versions: `22.0.2` satisfies `<22`
and `21.0.5` does not (checked against Renovate 44.264). The `<22` hold therefore proposed JDK 22.
A regex is tried before any versioning scheme, so the JDK and Python holds are regexes. Verify a new
hold with a local dry run, which needs Node ≥ 24 for Renovate 44:

```bash
npm i --prefix "$SCRATCH" renovate@44
RENOVATE_GITHUB_COM_TOKEN=$(gh auth token) LOG_LEVEL=debug LOG_FORMAT=json \
  node "$SCRATCH/node_modules/renovate/dist/renovate.js" --platform=local --dry-run=lookup
```

### GitHub Actions are pinned by commit SHA

Every action **not published by GitHub itself** (`docker/*`, `softprops/action-gh-release`,
`tailscale/github-action`, `aquasecurity/trivy-action`, `android-actions/setup-android`,
`oven-sh/setup-bun`, `renovatebot/github-action`) is pinned as `owner/action@<40-hex sha> # vX`.
A tag is mutable: whoever controls the action's repository can move `v4` to any commit, and the
next run executes it with this repo's token and, in `deploy.yml`, the deploy host's Tailscale and
SSH access. That is how `tj-actions/changed-files` was used against thousands of repositories.
A SHA cannot be moved.

The first pins were checked before they were written: each SHA is the commit its tag resolved to
**and** an ancestor of the action's own default branch — a hijacked tag points at a commit outside
it, and pinning that would freeze the compromise in place.

Renovate keeps them current: `helpers:pinGitHubActionDigests` (in `renovate.json`) proposes digest
bumps with the `# vX` comment updated alongside, and will also propose pinning the `actions/*` ones.
`check:action-runtimes` reads the comment to classify a SHA pin, and `check:fdroid` reads the JDK
through one (`scripts/fdroid-jdk.ts`), so either PR stays green.

### Secrets live in environments

A **repository** secret is handed to any workflow on any branch: a branch that adds a
`push`-triggered workflow can print it, and this repo has hundreds of branches, many pushed by
automated sessions. An **environment** secret is only handed to a job that names the environment,
and only on the refs that environment's deployment rule allows.

| Environment | Secrets | Deployable from | Job |
| --- | --- | --- | --- |
| `production` | `DEPLOY_HOST`, `DEPLOY_USER`, `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET` | tags `v*`, branch `master` | `deploy.yml` › `deploy` |
| `release-signing` | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | tags `v*` | `deploy.yml` › `android` |
| `release` | `RELEASE_TOKEN` | branch `master` | `release.yml` › `release` |
| `github-pages` | `FDROID_REPO_KEYSTORE_BASE64`, `FDROID_REPO_KEYSTORE_PASSWORD`, `FDROID_REPO_KEY_ALIAS` | branch `master` | `pages.yml` › `publish` |
| `renovate` | `RENOVATE_TOKEN` | branch `master` | `renovate.yml` › `renovate` |

The workflows bind each job to its environment, and
`scripts/workflow-secret-environments.test.ts` fails a job that reads one of these secrets without
it. The **rules and the secrets themselves live in repository settings**, which no test can read, so
this is the checklist (Settings → Environments):

1. Open each environment (GitHub created them on first use) and set *Deployment branches and tags*
   to *Selected* with the refs in the table.
2. Add each secret to its environment, run one release to confirm it deploys, then **delete the
   repository-level copy** — until then the old copy is still readable from any branch.
3. No required reviewers: this is a single-maintainer repo and the gate is the ref rule, not a
   person.

Replacing the `RELEASE_TOKEN` personal access token with a GitHub App installation token (scoped to
`contents: write` on this repository, and added as the `Protect master` ruleset's bypass actor) is
the remaining step: a PAT carries its owner's access to every repository they can push to.

### What the custom managers cover

Two version pins live outside any package manifest, so nothing else would ever bump them.
Each is annotated with a `# renovate:` comment next to the pin:

| Pin | File | Why it matters |
| --- | --- | --- |
| `actionlint` | `.github/workflows/ci.yml` | A stale workflow linter is a gate quietly running an old ruleset |
| `gitleaks` | `.github/workflows/ci.yml` | Same, for the secret scanner — an old ruleset misses newer credential formats |

The Docker base images (`oven/bun`, `node`, `python:3.11-slim`)
are covered by Renovate's native `dockerfile` manager, no annotation needed. They are pinned by
digest too (see "Image digests").
