# API routes

A quick orientation map of the HTTP surface (moved here from the README). The
machine-readable source of truth is the running server itself: `/openapi.json`
and the interactive `/doc` explorer.

Public routes (no JWT): `/api/setup/*` (locked after first user), `/api/auth/*`,
`/api/health`, `/api/ws/playback` (token in query), `/share/:token` (link
preview), `/api/radio-polls/public/*` (the poll token is the credential — see
[radio-eval-polls.md](radio-eval-polls.md)), `/openapi.json`, `/doc`. `/rest/*` (OpenSubsonic)
sits outside `/api` and authenticates every call with its own API key — see
[opensubsonic.md](opensubsonic.md).

All other `/api/*` routes require a `Bearer` JWT (30-day sliding session, silent
refresh on boot) or a read-only share token. The `check:route-auth` CI gate
fails when an `/api` route group is mounted with no auth decision — see
[roles.md](roles.md) for the role ladder each guard enforces.

### Why that gate parses instead of greps

The first version matched `app.route('(/api/...)'` with a regex, which requires
the path literal on the **same line** as the call. Prettier wraps long calls, so
**11 of 35 mounts were invisible** — `/api/auth`, `/api/setup`, `/api/admin`,
`/api/mcp`, `/api/library`, `/api/system`, `/api/devices`,
`/api/admin/review`, `/api/discography` and the bare `/api` — and the gate
printed `Route auth: 24 /api groups` and exited 0. Whether a route was audited
depended on how long its arguments happened to be. The routes were in fact
protected, so nothing broke; the next wrapped mount would simply have gone
unchecked, silently.

That is the same failure shape as #457 (a `skipped` job read as tolerable),
#606 (a hardcoded image list) and #273/#376 (a CI-only typecheck surface): a
check that measures a convenient proxy instead of the invariant, and therefore
**fails green**. So the script now uses the TypeScript compiler's own parser
(`ts.createSourceFile` + `ts.forEachChild` over `CallExpression` nodes) and,
more importantly, **asserts its own denominator**. It fails — rather than
skipping — when:

- the `app.route(...)` calls it attributed do not add up to the `.route(`
  occurrences in the file (something is going unaudited);
- `.route()` is called on a receiver other than `app` (mounts on another router
  are invisible to the audit);
- a mount's path is not a plain string literal (a computed path cannot be
  checked against the auth list).

The rule generalises to every `check:*` script: **a gate must report how much it
examined, and that number must be independently derived.** A gate that can
quietly inspect a subset and still print a confident summary is worse than no
gate, because it is believed.

A mount **outside `/api`** is the same blind spot from the other side: the
denominator counted it, yet nothing audited it, because the JWT middleware is
an `/api` affair. `/rest` (OpenSubsonic, [opensubsonic.md](opensubsonic.md)) was
the first. Every such mount must now be named in `NON_API_MOUNTS` with how it
authenticates, or the gate fails.

Four groups the regex had never seen carry `PUBLIC_ROUTES` entries as a result.
Each was checked against its route file rather than assumed safe: `/api/auth`
(pre-session), `/api/setup` (self-guards on `COUNT(*) FROM users > 0`),
`/api/devices` (applies `auth` per-route; the pairing endpoints are token-
authenticated by design) and the bare `/api` mount for `streamingRoutes`, whose
`/stream/*`, `/cover/*` and `/peaks/*` paths are each covered by their own `app.use`.
**That last entry carries residual risk** and says so: a route added at the
mount root would land on `/api/<name>` and be public. Narrowing the mount is
follow-up work, not part of the gate fix.

| Method   | Path                                     | Description                                                 |
| -------- | ---------------------------------------- | ----------------------------------------------------------- |
| `GET`    | `/api/setup/status`                      | Check if initial setup is needed                            |
| `POST`   | `/api/setup/complete`                    | Complete initial setup (create admin, configure services)   |
| `POST`   | `/api/auth/register`                     | Register a new user                                         |
| `POST`   | `/api/auth/login`                        | Login, returns JWT                                          |
| `POST`   | `/api/auth/refresh`                      | Sliding-window refresh                                      |
| `POST`   | `/api/invites/inspect`                   | Public: an invite token's state (body `{ token }`)          |
| `POST`   | `/api/invites/accept`                    | Public: create an account from an invite, returns JWT       |
| `GET`    | `/api/admin/invites`                     | Admin: list invites (pending first, finished for 7 days)    |
| `POST`   | `/api/admin/invites`                     | Admin: mint an invite link (role, expiry, uses, note, optional `email` → mailed, single-use, `mail` result; 409 `EMAIL_TAKEN`) |
| `POST`   | `/api/admin/invites/:id/link`            | Admin: new link for a pending invite (old one dies); an emailed invite is re-sent |
| `DELETE` | `/api/admin/invites/:id`                 | Admin: revoke an invite                                     |
| `PUT`    | `/api/admin/user-emails/:userId`         | Admin: assign an address (`{ email }` → confirmation link, pending until opened; `''` removes) |
| `PUT`    | `/api/me/account/password`               | Change own password; ends other sessions, returns new JWT   |
| `GET`    | `/api/me/account`                        | Own `{ email, emailVerified, pendingEmail, mailEnabled }`   |
| `PUT`    | `/api/me/account/email`                  | `{ email, currentPassword }`: mail a verification link (`''` clears); 403 wrong password, 409 `EMAIL_TAKEN` / `MAIL_NOT_CONFIGURED` |
| `POST`   | `/api/auth/verify-email`                 | Public: open a verification link `{ token }`; 404/410, 409 `EMAIL_TAKEN` |
| `GET`    | `/api/auth/recovery-status`              | Public: `{ enabled }` — recovery switched on **and** mail on |
| `POST`   | `/api/auth/forgot`                       | Public: `{ identifier }` (username or email); always `200 { ok: true }`, mails a 30 min link to a verified address only |
| `POST`   | `/api/admin/password-resets`             | Admin: a 24 h single-use reset link for `{ userId }`; with `send: true` it is mailed and the response is `{ mail, expiresAt }` |
| `POST`   | `/api/password-reset/inspect`            | Public: a reset token's state and account name              |
| `POST`   | `/api/password-reset/complete`           | Public: set the password from a reset link, returns JWT     |
| `GET`    | `/api/admin/mail`                        | Admin: mail settings (no password, `passwordSet`), presets, usage, link base |
| `PUT`    | `/api/admin/mail`                        | Admin: save mail settings; password omitted keeps it, `''` clears it; 409 `MAIL_ENV_LOCKED` when env-pinned |
| `POST`   | `/api/admin/mail/test`                   | Admin: send the test email to `{ to }`; returns the `MailResult` + usage |
| `PUT`    | `/api/admin/mail/recovery`               | Admin: the "Forgot password?" switch `{ enabled }`; 409 `MAIL_NOT_CONFIGURED` while mail is off |
| `GET`    | `/api/admin/mail/outbox?to=`             | Admin, **outbox transport only** (404 otherwise): messages the test outbox holds |
| `GET`    | `/api/search?q=`                         | Unified search (local library + parallel network sources)   |
| `GET`    | `/api/search/:id/network`                | Poll for Soulseek results                                   |
| `POST`   | `/api/acquire`                           | Acquire from a URL (YouTube/Spotify/archive.org) via plugins |
| `GET`    | `/api/catalog/search`                    | Lidarr/MusicBrainz catalog search                           |
| `GET`    | `/api/album-hunt/:id`                    | Score + candidates for a catalog album                      |
| `POST`   | `/api/album-hunt/:id/hunt`               | Two-phase hunt (base + skew queries)                        |
| `POST`   | `/api/downloads`                         | Enqueue a download from Soulseek                            |
| `GET`    | `/api/downloads`                         | Active downloads feed (slskd groups + URL jobs, normalized) |
| `GET`    | `/api/acquire/jobs`                      | URL acquire jobs                                            |
| `GET`    | `/api/library/artists`                   | Browse artists                                              |
| `GET`    | `/api/library/albums`                    | Browse albums (excludes in-flight downloads)                |
| `GET`    | `/api/library/singles`                   | Browse singles & EPs                                        |
| `GET`    | `/api/library/songs`                     | Whole-library flat song listing (Library "Songs" tab)       |
| `POST`   | `/api/library/songs/resolve`             | Song ids → songs in order (remote-playback session queue)   |
| `GET`    | `/api/library/genres`                    | Browse by genre                                             |
| `GET`    | `/api/library/songs/:id/similar`         | Similar songs (BPM/key/genre scoring)                       |
| `GET`    | `/api/library/songs/:id/acquisition`     | Acquisition provenance (how/where/when)                     |
| `GET`    | `/api/library/identify/available`        | Whether an identify (AcoustID) source is configured         |
| `POST`   | `/api/library/songs/:id/identify`        | Fingerprint-identify a song via AcoustID (curator)          |
| `POST`   | `/api/library/songs/:id/identify/apply`  | Write the approved identify tags + rescan (curator)         |
| `POST`   | `/api/library/songs/:id/improve`         | Get a better copy: a track Get named after the song's `<Artist>/<Album>` folder (curator; 202 `started`, 200 `in-flight`, 422 for a loose single) |
| `GET`    | `/api/library/songs/:id/lyrics`          | Plain + synced lyrics                                       |
| `GET`    | `/api/library/events`                    | Server-sent library events (landed/deleted/changed/artwork/job), `Last-Event-ID` replay |
| `POST`   | `/api/library/songs/:id/lyrics/fetch`    | Fetch lyrics from enabled plugins                           |
| `PUT`    | `/api/library/songs/:id/lyrics`          | Save custom lyrics (admin)                                  |
| `GET`    | `/api/library/songs/:id/lyrics/export`   | Lyrics + provenance, stored offset baked into the LRC (curator) |
| `DELETE` | `/api/library/albums/:id`                | Delete album (folder-first)                                 |
| `GET`    | `/api/library/untracked`                 | Downloads with `relative_path IS NULL` (admin)              |
| `GET`    | `/api/stream/:id`                        | Stream audio (Range/206 + seekable transcode cache)         |
| `GET`    | `/api/cover/:id`                         | Album/artist cover art (override → canonical → folder → embedded) |
| `GET`    | `/api/peaks/:id`                         | Waveform artifact (peaks + band timeline) for Now Playing, on-demand + cached (#643) |
| `GET`    | `/api/radio/next`                        | Smart radio — next track by metadata similarity (`?strategy=similar\|balanced\|different`) |
| `GET`    | `/api/history/stats`                     | Listening stats (top songs/artists/albums/genres)           |
| `POST`   | `/api/history/plays`                     | Idempotent batch play-event ingest                          |
| `POST`   | `/api/recommendations/feedback`          | One vote: exclude / restore / variety (caller-scoped)       |
| `GET`    | `/api/recommendations/excluded`          | Songs the feeds hold out for the caller, with reason        |
| `DELETE` | `/api/recommendations/excluded/:songId`  | Recommend again (writes a restore)                          |
| `PUT`    | `/api/recommendations/preferences`       | Remember the variety position (`radioStrategy`)             |
| `GET`    | `/api/discover/suggestions`       | Discover rows from what is stored, never the network; acquirers, caller-scoped ([discover.md](discover.md)) |
| `POST`   | `/api/discover/refresh`           | Queue background lookups for the caller (202, `outcome`)      |
| `GET`    | `/api/discover/preferences`       | The caller's Discover preferences                             |
| `PUT`    | `/api/discover/preferences`       | Replace them (whole object; an unknown key is rejected)       |
| `GET`    | `/api/discover/dismissals`        | Artists the caller marked Not interested                      |
| `POST`   | `/api/discover/dismissals`        | Mark one (`{ mbid, name }`)                                   |
| `DELETE` | `/api/discover/dismissals/:mbid`  | Suggest it again                                              |
| `GET`    | `/api/playlists`                         | List user's playlists (+ curated for all users)             |
| `POST`   | `/api/playlists`                         | Create playlist                                             |
| `GET`    | `/api/playlists/:id`                     | Get playlist (songs)                                        |
| `POST`   | `/api/playlists/:id/songs`               | Add songs (idempotent)                                      |
| `DELETE` | `/api/playlists/:id/songs/:songId`       | Remove a song                                               |
| `GET`    | `/api/share/:token`                      | Read-only share view (album/playlist/artist/song)           |
| `POST`   | `/api/share`                             | Mint a share token; `resourceType` is one of `SHARE_RESOURCE_TYPES` |
| `GET`    | `/api/radio-polls/public/:token`         | Public radio-eval poll view (+ short-lived media JWT)       |
| `POST`   | `/api/radio-polls/public/:token/votes`   | Anonymous poll votes (upsert per rater/candidate)           |
| `POST`   | `/api/admin/radio-polls`                 | Create a poll — freezes scenarios (admin)                   |
| `GET`    | `/api/subsonic-keys`                     | The caller's OpenSubsonic API keys (never the secret)       |
| `POST`   | `/api/subsonic-keys`                     | Mint a key — the raw secret is returned once                |
| `DELETE` | `/api/subsonic-keys/:id`                 | Revoke one of the caller's keys                             |
| `GET`    | `/rest/<method>`                         | OpenSubsonic API (API-key auth) — [opensubsonic.md](opensubsonic.md) |
| `GET`    | `/api/watchlist`                         | Watchlist entries                                           |
| `POST`   | `/api/watchlist`                         | Toggle watch on a catalog album                             |
| `GET`    | `/api/plugins`                           | List plugins + capability status                            |
| `POST`   | `/api/plugins/:id/enable`                | Enable a plugin (admin)                                     |
| `POST`   | `/api/plugins/:id/disable`               | Disable a plugin (admin)                                    |
| `GET`    | `/api/system/status`                     | Service health status                                       |
| `POST`   | `/api/system/scan`                       | Trigger library rescan                                      |
| `GET`    | `/api/system/logs/stream`                | SSE stream of Docker logs (admin)                           |
| `GET`    | `/api/admin/review`                      | One-shot admin review snapshot (health, metrics, queues)    |
| `GET`    | `/api/admin/transcode-library`           | Lossless → Opus library migration (admin)                   |
| `GET`    | `/api/mcp`                               | MCP endpoint for external agents (agent-token auth)         |
| `GET`    | `/api/ws/playback`                       | Remote-playback WebSocket                                   |

This table is an orientation aid, not an exhaustive contract — new routes land
in `/openapi.json` automatically, and per-feature docs describe their routes in
context (e.g. [radio.md](radio.md), [mcp-agent.md](mcp-agent.md),
[device-pairing.md](device-pairing.md)).

### Query integers are clamped by one helper, never by hand (issue #945)

`Math.min(Number(c.req.query('size') ?? 60), 200)` was the idiom at **12 sites**, and it has two
failure modes that both reach SQLite as a bound parameter:

- **Non-numeric.** `Number('abc')` is `NaN`, `Math.min(NaN, 200)` is `NaN`, and `bun:sqlite` rejects
  it with `datatype mismatch`. No handler catches it, so `?size=abc` is an unhandled **500** — which
  also reaches Sentry as an unknown 500, turning a malformed query string into operator noise.
- **Negative.** Passed straight through to `LIMIT`, which SQLite reads as *no limit*. `?count=-1` on
  the cap-10000 endpoint was an **unbounded scan**, which is the more interesting half of the bug.

Exactly one of the twelve already had the intended shape (`|| 200` after the `Number`), so this was
drift from a local convention rather than a missing one — and `nicotind/shared-helpers` exists to stop
eleven more copies of it. `clampQueryInt(c, name, { fallback, max })` (`routes/query-params.ts`)
returns the fallback for anything that is not a finite integer >= 1 and always clamps to `max`.

Its test asserts the issue's original empirical repro against a real `bun:sqlite` database rather
than reasoning about it, since that is what proved the bug in the first place.

