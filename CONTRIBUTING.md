# Contributing to NicotinD

Thanks for your interest in improving NicotinD! This guide covers the local
development setup, the project's quality gates, and the conventions every
change must follow. The full development knowledge base lives in
[`docs/`](docs/) — start with the index in the [README](README.md#-documentation)
and [CLAUDE.md](CLAUDE.md) (the always-loaded index of design patterns).

## Reporting bugs and asking questions

[Open an issue](https://github.com/kevinch3/NicotinD/issues/new/choose) for a bug
or a feature request; the form asks for what is needed to act on it. Questions
and setup help go to
[Discussions](https://github.com/kevinch3/NicotinD/discussions/categories/q-a).
For a security problem, follow [SECURITY.md](SECURITY.md) instead.

The forms live in `.github/ISSUE_TEMPLATE/` and are checked by
`scripts/issue-forms.test.ts`, because GitHub hides an invalid form without
reporting an error.

## Local development (without Docker)

### Requirements

- [Bun](https://bun.sh/) >= 1.1
- Node >= 24.19.0 (for `ng build`)

### Setup

```bash
bun install

# Build the web UI (packages/web/dist). Without it the API runs but every page
# answers "web UI not built".
bun run build

# Optional: copy and edit config (nothing Soulseek-related is read from it;
# Soulseek is an opt-in addon registered under Extensions)
cp .env.example .env

# Run. Embedded mode (the default) downloads Lidarr (~100 MB) into
# ~/.nicotind/bin on first run and starts it on 127.0.0.1:8686. Set
# NICOTIND_MODE=external to skip it, and NICOTIND_LIDARR_URL if you run your own.
bun run src/main.ts
```

### Commands

```bash
bun run verify           # EVERY gate the CI `ci` job runs, in one command — run before pushing
bun run typecheck        # TypeScript (tsc --build + Angular templates + e2e + web specs)
bun run lint             # ESLint across all packages
bun run format           # Prettier — safe to run repo-wide
bun run test             # Vitest across packages/ + src/
bun run test:web         # Angular component tests
bun run e2e              # Playwright e2e suite — run before declaring a feature done
bun run dev              # Dev mode (concurrent services)
```

## Quality gates

Every change must satisfy three gates before it's considered done:

1. **Every change is tested.** New features get new tests, bug fixes get
   regression tests, refactors must not reduce coverage. If a change can't
   reasonably be unit-tested, add an integration or e2e test.
2. **Every test runs in CI.** `bun run verify` runs every gate the CI `ci` job
   runs — use it before pushing. `bun run e2e` is its own CI job; run it before
   declaring a feature done.
3. **Documentation is updated in the same change as the code.** Detail goes in
   the relevant `docs/<feature>.md` (or `docs/design-patterns.md`), plus a
   one-line index entry in `CLAUDE.md` pointing at it. Stale docs are treated
   as a bug — CI enforces this partially via `bun run check:claude-md`.

## TDD workflow

1. Write a failing test close to the behavior (`*.test.ts` for
   API/core/packages, `*.spec.ts` for web).
2. Run `bun run test:tdd` and keep the scope focused (`bun run test:api` or
   `bun run test:web` when useful).
3. Implement the smallest change to make the test pass.
4. Refactor with tests still green.
5. Before pushing, run `bun run verify` (and `bun run e2e` for feature work).

Conventions: keep unit tests deterministic (in-memory fakes for
network/process-heavy deps), add a regression test before fixing any reported
bug, and avoid testing build output.

## Commit conventions

This repo uses [Conventional Commits](https://www.conventionalcommits.org/),
enforced by a commitlint `commit-msg` hook:

```
<type>(<optional scope>): <description>
```

While the version is `0.x`, `feat`/`fix`/`perf` bump the patch and `!` or
`BREAKING CHANGE:` bumps the minor (from 1.0: `feat` → minor, `fix`/`perf` →
patch, breaking → major); `chore`/`refactor`/`docs`/`test`/`ci`/`style`/`build` don't bump and stay out
of the changelog. The full table is in
[CLAUDE.md](CLAUDE.md#commit-conventions). Releases cut themselves from the
commit history — see [docs/releasing.md](docs/releasing.md); never hand-edit
`CHANGELOG.md` or the `package.json` version.

## Pull requests

- Branch from `master`; CI (`ci.yml`) must be green to merge.
- Use **`Closes #N` in the PR body** to close issues on merge — `(#N)` in a
  commit subject only links, it never closes. For partial work use `Refs #N`.
- Fill in the sections of `.github/PULL_REQUEST_TEMPLATE.md`.
- UI changes: check the e2e suite (`data-testid` selectors are the standard),
  and refresh the README screenshots when a change touches the
  Library/album/Now-Playing screens
  (`bun run --filter @nicotind/e2e screens:readme`).

## Code of conduct

By participating you agree to the
[Code of Conduct](CODE_OF_CONDUCT.md).

## License

NicotinD is licensed under [AGPL-3.0-only](LICENSE). By contributing, you
agree that your contributions are licensed under the same terms.
