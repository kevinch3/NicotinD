# The one Bun both stages run (scripts/bun-version-parity.test.ts).
FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18 AS bun

# Stage 1: Build web UI. `ng build` needs Node (.nvmrc's, held equal by the same
# test), so this is the official Node image with Bun copied in. It was
# imbios/bun-node, which stopped publishing in 2026-04 and has no 1.4 tag.
FROM node:24.19.0-bookworm-slim@sha256:a9f5f7c91a432850b2a8a7797adf5eadb6c733ceed61167806cee7ea7fbc29df AS web-builder
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

COPY package.json bun.lock bunfig.toml ./
COPY packages/api/package.json packages/api/
COPY packages/core/package.json packages/core/
COPY packages/addon-sdk/package.json packages/addon-sdk/
COPY packages/web/package.json packages/web/
COPY packages/e2e/package.json packages/e2e/
# Workspace members: only their package.json is needed for the lockfile to
# resolve (the native android/ios shells are never built in the image, but
# mobile depends on capacitor-now-playing so its manifest must be present).
COPY packages/mobile/package.json packages/mobile/
COPY packages/capacitor-now-playing/package.json packages/capacitor-now-playing/
COPY packages/capacitor-apk-update/package.json packages/capacitor-apk-update/
COPY packages/capacitor-tv-channels/package.json packages/capacitor-tv-channels/
# desktop (Electron) is never built in the image, but it's a workspace member,
# so its manifest must be present for the frozen lockfile to resolve.
COPY packages/desktop/package.json packages/desktop/
COPY packages/curator-runner/package.json packages/curator-runner/
# Skip postinstall scripts — sharp's binary download fails in this stage and
# generate-icons is never run in Docker (outputs are committed).
RUN bun install --frozen-lockfile --ignore-scripts

COPY packages/core/ packages/core/
COPY packages/addon-sdk/ packages/addon-sdk/
COPY packages/web/ packages/web/
COPY tsconfig.json ./
# build-changelog.ts reads repo-root CHANGELOG.md → static JSON for the changelog
# modal; without it the web build silently emits an empty changelog.
COPY CHANGELOG.md ./
# The commit the About page's AGPL §13 source offer points at. It is substituted
# into the bundle rather than read from a tracked file, because a value derived
# from HEAD is stale the moment it is committed. `.git` is not in this stage, so
# the workflow passes the sha as a build arg; an unpassed one degrades to
# "unstamped" and the offer falls back to the repository root.
# printf supplies the JSON quotes esbuild's --define requires, without needing
# backslashes the Dockerfile parser would also claim. → docs/licensing.md
ARG NICOTIND_BUILD_COMMIT=""
RUN cd packages/web && bun run build \
  --define "NICOTIND_BUILD_COMMIT=$(printf '"%s"' "$NICOTIND_BUILD_COMMIT")"

# Stage 2: Production server
FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18 AS production
WORKDIR /app

# OCI labels: `source` links the GHCR package to this repo (auto-connects the
# package page + inherits repo visibility/README on ghcr.io).
LABEL org.opencontainers.image.source="https://github.com/kevinch3/NicotinD" \
      org.opencontainers.image.description="NicotinD — self-hosted music acquisition + streaming server" \
      org.opencontainers.image.licenses="AGPL-3.0-only"

# Install curl (healthchecks), ffmpeg (transcode + enrichment), opus-tools
# (opusenc is the only writer that produces a readable Opus METADATA_BLOCK_PICTURE
# -- ffmpeg's ogg muxer cannot attach a picture at all, see #1226), docker CLI (log
# streaming via mounted socket), and libchromaprint-tools, which provides the
# `fpcalc` binary AcoustID identify spawns (issue #548 — without it every
# identify returns `fpcalc-missing`, whose "install libchromaprint-tools"
# remediation a container operator cannot act on).
#
# No python3/pip, no Deno, no yt-dlp/spotdl (issue #550): phase 4 moved every
# downloader into its own addon image, each of which brings that stack itself.
# Core spawns none of them — `dockerfile-runtime-binaries.test.ts` re-derives
# that premise, so restoring an in-process downloader fails there and says so.
#
# `apt-get upgrade` picks up Debian security updates published since the base
# image was built. Without it the image ships whatever its oven/bun base froze:
# measured 2026-08-22, that was 37 HIGH findings — 5 distinct CVEs (4 in
# util-linux, 1 in libcap2) counted once per affected binary package, all with
# fixes already in the archive. The Trivy step in deploy.yml is what caught it,
# and would block the release without this line.
#
# The cost is that the layer is not byte-reproducible across rebuilds. It never
# was — none of the packages below are version-pinned — and shipping known-fixed
# CVEs to self-hosters is the worse of the two.
#
# `APT_REFRESH` exists solely to make that upgrade actually run (issue #730).
# The RUN string is otherwise constant, so buildx served this layer from the
# `type=gha` cache on every release — v0.5.13 and v0.5.14 both shipped an apt
# layer whose blobs dated to July, and Trivy blocked both deploys on a CVE whose
# fix had been in the archive for days. The layer that exists to fetch security
# updates structurally never re-executed: the same defect class as a gate that
# asserts a denominator it computed itself.
#
# The workflow passes the run id, so the value differs per build and the layer
# cannot be reused. A date stamp would be cheaper but leaves a window where
# Trivy scans an archive state newer than the image's — and Trivy is what blocks
# the deploy, so the two must see the same apt state.
# `dockerfile-apt-refresh.test.ts` asserts this arg stays wired to both ends.
ARG APT_REFRESH=unset
RUN echo "apt refresh: ${APT_REFRESH}" && \
    apt-get update && \
    apt-get upgrade -y && \
    apt-get install -y --no-install-recommends curl ca-certificates ffmpeg libchromaprint-tools opus-tools && \
    rm -rf /var/lib/apt/lists/*
COPY --from=docker:cli@sha256:4e60c31615e83523afbb59773b25d055c0da9edcd5f80a4c6a6eebad49de1a25 /usr/local/bin/docker /usr/local/bin/docker

# Copy all packages (web needs package.json for workspace resolution)
COPY package.json bun.lock bunfig.toml tsconfig.json ./
COPY packages/core/ packages/core/
COPY packages/addon-sdk/ packages/addon-sdk/
COPY packages/api/ packages/api/
COPY packages/web/package.json packages/web/
COPY packages/e2e/package.json packages/e2e/
COPY packages/mobile/package.json packages/mobile/
COPY packages/capacitor-now-playing/package.json packages/capacitor-now-playing/
COPY packages/capacitor-apk-update/package.json packages/capacitor-apk-update/
COPY packages/capacitor-tv-channels/package.json packages/capacitor-tv-channels/
COPY packages/desktop/package.json packages/desktop/
# The unattended curation runner (#1516) rides this image rather than a second
# one: the compose `curator` profile starts it with its own entrypoint. It has
# no dependencies, so it adds only its source.
COPY packages/curator-runner/ packages/curator-runner/
COPY src/ src/

# --production: do NOT install devDependencies.
#
# Every workspace's package.json is copied above so the lockfile can resolve the
# workspace graph — and without this flag the install pulled in every one of
# their devDependencies too. @angular/cli, Storybook and Compodoc (web),
# electron-builder (desktop), @capacitor/cli (mobile), Playwright (e2e): none of
# it is reachable from `bun run src/main.ts`, and all of it shipped.
#
# `bun audit` scored the resulting image at 95 vulnerabilities (1 critical, 46
# high) — the node-tar decompression DoS, and five tar hardlink/symlink
# path-traversal advisories, in a service that extracts user-supplied zip
# archives. Nearly all of it arrived through build tooling that the runtime never
# calls. Bun transpiles TypeScript natively, so even `typescript` is not needed
# here.
#
# --ignore-scripts (matching the web-builder stage): lifecycle scripts have no
# place in a runtime image — the root `prepare: husky` hook least of all. The
# runtime's image work uses sharp, whose native binary ships as
# `@img/sharp-linux-*` packages resolved from the lockfile, with no postinstall.
RUN bun install --frozen-lockfile --ignore-scripts --production

# Sentry's build-time CLI (FSL-1.1, not open source) rides in through
# @sentry/node's bundler plugins, which nothing at runtime imports (#1810).
# The import check fails the build if a Sentry upgrade starts needing them.
COPY scripts/prune-build-tooling.ts scripts/
RUN bun scripts/prune-build-tooling.ts /app \
  && cd packages/api && bun -e "await import('@sentry/bun')"

# Copy pre-built web UI
COPY --from=web-builder /app/packages/web/dist packages/web/dist

# The data root must exist and be writable by the runtime user BEFORE dropping
# root. Under compose these two paths are volume mounts that Docker pre-creates,
# so the app never has to — but with no volume mounted (a bare `docker run`, and
# the CI smoke test) it calls `mkdir /data` at startup, and `/` is root-owned.
# Creating them here owned by `bun` makes the image runnable standalone, and a
# fresh named volume inherits this ownership when Docker initialises it.
RUN mkdir -p /data/nicotind /data/music /data/curator && chown -R bun:bun /data

# Drop root. `docker-compose.yml` already runs this service as `1000:1000`, and
# the base image's `bun` user is exactly uid=1000 gid=1000 — so for the
# documented deployment path this changes nothing, it just stops the image
# DEFAULTING to root for anyone running it directly.
#
# Everything above runs as root on purpose: apt-get, and `bun install` writing
# node_modules. Only the runtime drops.
USER bun

EXPOSE 8484

# One JSON object per log line, so `docker logs | jq` works; a local run stays
# pretty (#1626). → docs/configuration.md
ENV LOG_FORMAT=json

# /api/health is the real unauthenticated liveness probe (same target the
# compose healthcheck uses); /api/auth/login was a stale pre-health-route probe.
HEALTHCHECK --interval=10s --timeout=5s --retries=5 \
  CMD curl -f http://localhost:8484/api/health || exit 1

# The git sha this image was built from, reported by /api/health so a deploy can
# verify the exact build it rolled out, not just the release version. Last, so
# a per-commit value invalidates no layer above it. → docs/deployment.md
ARG NICOTIND_BUILD_COMMIT=""
ENV NICOTIND_BUILD_COMMIT=${NICOTIND_BUILD_COMMIT}

CMD ["bun", "run", "src/main.ts"]
