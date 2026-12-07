# Discover (#2117)

Get → **Discover** answers "what should I get next?". It shows artists the library does not have,
chosen from one person's own taste. Each artist appears as its most-listened release, with the same
Get button as the Add tab. Nothing is searched or downloaded until the person presses Get. Per-user
preferences in **Settings → Discover** steer it. The tab and the settings page are offered only to
someone who can acquire (`auth.canAcquire()`), and only while acquisition is enabled.

"Discover" is this feature. "Discovery" already names the mosaic home's random cells
([web-ui.md](web-ui.md)).

## What the person sees

- **Across your taste**: the artists that two or more of the person's artists lead to, ordered by
  `combineVotes`. Up to `ACROSS_TILES` (10) tiles.
- **Because you play / like / have {artist}**: up to `MAX_SEED_ROWS` (8) rows, one per seed artist,
  heaviest seed first. Each row has up to `SEED_TILES` (6) tiles and is ordered by that seed's own
  relation score. The title names the source the taste came from.
- A candidate appears once on the page. A row with fewer than `MIN_ROW` (3) tiles, counting tiles
  still being looked up, is dropped and its candidates go back to later rows.
- **A tile** is the Add tab's `GetAlbumCardComponent` (hunt status, progress, cancel and "open in
  library" come with it) inside `DiscoverTileComponent`. Its footer has **More** and **Not
  interested**.
- **More** opens under the row. It shows why the artist is suggested (up to `MAX_BECAUSE` library
  artists), the artist's tags, up to three more releases with Get, and **Find on Add**.
- **Not interested** hides the artist for this person until it is restored in Settings, after which
  the tab shows it again without a reload. It is hidden
  at once; a read that started before the dismissal, or before the tab was closed and reopened,
  never brings it back, and a dismissal the
  server refuses puts back only that artist.
- While lookups run, the pane shows "Looking up…", polls every `DISCOVER_POLL_MS` (3 s), and rows
  fill in. A failed read mid-run is retried; after `DISCOVER_POLL_FAILURES` (3) in a row the tab
  stops waiting and says the source is unavailable. Waiting tiles show only while a run is in flight: a run that ended on its budget or on
  failures leaves the rows as they are, and the next visit resumes the lookups. With nothing to learn from (no seed artist has a MusicBrainz id), it explains why and
  links to the preferences. After repeated lookup failures it says the source is unavailable.

### Why rows, not one ranked list

Measured on ten real seeds (weights 1.0 → 0.15): 503 candidates, 151 of them backed by two or more
seeds. Ranked by the **sum** of votes, the top 15 was the rock canon (Radiohead, The Beatles,
Nirvana…), 13 of them led by one seed, and the heaviest seed (Fito Páez) contributed nothing. Only
per-seed ranking kept that seed's scene (Soda Stereo, Calamaro, Cerati, Charly García). So each seed
ranks on its own scale, and agreement between seeds gets one row of its own.

`combineVotes` (owner's default) takes the strongest vote, then adds each further vote at half the
weight of the previous one. Agreement lifts a candidate, but the result stays under twice its best
vote, so a hub every seed mentions faintly does not beat a strong single match.

## Where the taste comes from: seeds

`discoverSeeds` picks up to `SEED_LIMIT` (20) library artists **that have a MusicBrainz id**, each
weighted 0–1:

| Source | Seeds |
| --- | --- |
| `history` | The person's own counted plays over `HISTORY_WINDOW_MS` (a year), else all time |
| `liked` | Liked Songs and starred artists |
| `library` | The shared library, by size |
| `auto` (default) | The first of `history`, `liked`, `library` that yields `AUTO_MIN_SEEDS` (5); when none does, whichever yields the most |

With history collection off (`historyCollectionState`, [privacy.md](privacy.md)), `history` gives
no seeds.

## Where the suggestions come from

All of these are anonymous and carry artist and release ids only, never a user.

| Need | Source |
| --- | --- |
| Who listeners of a seed also play | ListenBrainz labs `similar-artists`, stored in `library_artist_relations` ([artist-relations.md](artist-relations.md)) |
| A suggested artist's releases | MusicBrainz release-group **search**, one studio type per call, every page of 100 (`MB_SEARCH_PAGE`) read before anything is stored: `arid:<mbid> AND primarytype:<type> AND status:official`, excluding every secondary type |
| Which release is the tile | ListenBrainz `POST /1/popularity/release-group`, batched listen counts |
| The cover | Cover Art Archive `front-250`, through `proxiedCoverUrl` |

Rejected after measuring (2026-12-07): MusicBrainz **browse** (The Rolling Stones have 1,922
release groups; the first 100 held 28 studio albums, unordered) and ListenBrainz
`top-release-groups-for-artist` (401 for three of four artists tried; undocumented).

A search (all its pages) and its listen counts are **one lookup**. `storeArtistReleases` writes the
`discover_artist_fetches` ledger row for an (artist, type) only when both succeeded, and an empty
answer is stored as an answer. Answers are kept `DISCOVER_TTL_MS` (90 days, the same window as
relations).

## The server

`services/discover/`, mounted at `/api/discover` (`discoverRoutes`, [api-routes.md](api-routes.md)):
`auth`, `requireAcquisitionEnabled`, and `requireAcquirer` on every route. Every route is scoped to
the caller; no user id appears in a path. A share link's token is refused outright (403): it carries
its creator's id and reads as a user, and it exists to play what was shared, not to read the
creator's taste.

- **`planRows`** (pure) turns seeds, stored relations, owned and dismissed artists, stored releases
  and preferences into `{ rows, wanted }`. `wanted` lists the lookups still missing, in display
  order: the first selected release type for every wanted tile first, then the remaining types.
  "Owned" means the MBID is in the library, or a library artist has the same normalized name.
- **`loadDiscoverPlan`** reads the tables and calls `planRows`. **`discoverPlanner`** is the one
  planner both the routes and the lookup worker use. **`buildSuggestions`** shapes the payload:
  releases as the catalog search's album shape, so the existing Get takes them unchanged.
  `GET /suggestions` is a pure read and never reaches the network.
- **`DiscoverLookupService`** is one worker for the whole server and runs one person at a time.
  `POST /refresh` (202) queues a run for the caller. A run looks up unasked seeds, re-plans, looks
  up `wanted`, and re-plans again, until nothing is wanted or `LOOKUP_BUDGET` (150) requests are
  spent. A lookup's next request is sent only while there is room for it and the listen counts, so a
  run never goes over the budget, and a lookup it cannot finish stores nothing and is asked again
  whole on the next visit. A failed lookup stores nothing and is retried once later in the run
  (`LOOKUP_ATTEMPTS`). After `LOOKUP_MAX_FAILURES` (5) failures in a row, counted across runs so
  short runs during an outage still add up, the run ends and lookups pause for `LOOKUP_PAUSE_MS`
  (15 minutes). The clients return `null` for every failure, so a
  refusal is not told apart from an outage. The next visit resumes where the last run stopped.
- The payload carries `capabilities: { catalog, source }`: whether Lidarr is configured and whether
  any acquisition source is enabled.

### Clients

The worker owns two `ListenBrainzClient`s (labs host, API host) and shares the server's
`MusicBrainzClient`. All three go through their clients' one-request-per-second limiters, and only
from the one serial worker. `searchArtistReleaseGroups` returns `null` for a failed request, which
the older `getArtistReleaseGroups` cannot tell from an empty answer.
`getReleaseGroupListenCounts` treats an id missing from the answer as failed and `null` as "no
data".

## Preferences

`DiscoverPreferences` (`packages/core/src/types/discover.ts`) is stored as JSON in
`user_settings.discover_prefs`. It is read with `parseDiscoverPreferences`, which falls back key by
key, and written with a strict zod schema (`DiscoverPreferencesSchema`).

These are **not** keys on `UserPreferences`. `parseUserPreferences` rejects the whole object when it
sees an unknown key, so every installed app older than this change would stop following theme and
language once the server sent new keys. Also, only the server reads these values.

| Setting | Effect |
| --- | --- |
| What it learns from | The seed source above |
| Favour | A candidate with a matching tag is multiplied by `FAVOURED_BOOST` (1.5) inside its row |
| Avoid | A candidate with a matching tag is removed. **Best-effort**: an artist with no tags is never removed, and the page says so |
| Releases | Studio album, EP and single. EP and single are looked up only for people who turn them on. Default: albums |
| Era | From–to year. With an era set, an undated release is left out |

A genre matches a tag when **every word of the genre appears in the tag** (`tagMatchesGenre`):
`rock` matches `pop rock`, but `punk rock` does not match `rock`. The match is directional on
purpose. Radio's `genreCloseness` is symmetric, so avoiding Punk Rock with it would remove
everything tagged `rock`. An artist's genres are its releases' tag counts added up
(`artistGenres`).

The settings page (`DiscoverSettingsComponent`, behind `acquireGuard`) saves each control on change.
Every save sends the whole object, so the controls stay disabled until the stored preferences have
loaded; saving defaults over them would wipe them, and a failed read offers a retry. Saves go out one
at a time, and only the newest edit made meanwhile is sent next, so an older answer can never land
after a newer edit; a queued edit is dropped if the session ended meanwhile (`AuthService.session`, bumped by a sign-in,
a sign-out or a server or profile switch, never by a token renewal).
A failed save says so and re-reads the stored copy, with the controls disabled until it lands, so
the read cannot undo an edit made during it. An era that ends before it
starts is shown as invalid and not saved. The
genre picker (`GenreChipPickerComponent`) offers the library's genres and also takes a typed genre
the library lacks. A genre already in the other list cannot be added.

## Get

`CatalogGetService` is the guided Get, shared with the Add tab: resolve in Lidarr (adding the
artist when needed), then hunt, then Activity. Lidarr adds one artist at a time, so Discover opts
in to `queueWhenBusy`: on a 409 `PROVISIONING_BUSY` it waits its turn and sends the request again.
The service is root-scoped so the wait survives a tab switch. A queued Get waits through up to
`BUSY_RETRIES` busy answers, so several Gets tapped together each get their turn. A sign-out or
server switch (`CatalogGetService.reset`) drops every wait with `CatalogGetCancelled`: a waiting Get
never sends again, to the next person or the next server, and an answer that lands after it, even
the resent one, is dropped. Leaving the Discover tab does not cancel its Get (it passes no
`alive`, so the wait survives a tab switch); the Add tab passes one, and its Get is cancelled when
that page closes mid-wait. A
sign-in over another account (`AuthService.login`) resets Discover and the Get too.

- No Lidarr (`capabilities.catalog` false): Get opens Add with "artist album" searched.
- Lidarr cannot take the release (an EP or single outside its profile, or a compilation): a toast
  offers **Find on Add**, which does the same. A tile whose last Get failed opens the same search
  from its copies button and cover.
- `GetHandoffService.openAdd` is the one hand-over to the Add tab. The artist page, the song menu
  and Library Find use it too.

## Side effects to know

1. **Radio and Related artists change for a person's top artists.** Seed lookups write the same
   `library_artist_relations` rows the admin task would. Radio's cultural axis and Related artists
   switch on for an artist once it has been asked about ([artist-relations.md](artist-relations.md)).
   Opening Discover does that for up to 20 of a person's artists, even while Admin → Artist
   relations is off.
2. **A Get adds the artist to Lidarr as monitored**, as the Add tab's Get already does. With
   auto-acquire on, that artist's other albums become auto-acquire candidates.
3. **Lookups reach ListenBrainz and MusicBrainz** at one request per second each, starting when the
   tab is opened.

## Privacy

`discover_dismissals` is in `USER_TABLES`, and `discover_prefs` is exported with the person's
`user_settings` row. Both are preferences, not a log. What Discover stores about artists is shared,
keyed by MusicBrainz id, never by a person. See [privacy.md](privacy.md).

## Testing seam

`NICOTIND_LISTENBRAINZ_URL`, `NICOTIND_LISTENBRAINZ_LABS_URL` and `NICOTIND_MUSICBRAINZ_URL`
([configuration.md](configuration.md)) point the clients elsewhere. The e2e suite points all three
at one fixture server, and `discover.spec.ts` runs seed → tiles → Get → Activity, Not interested →
restore, and an avoided genre ([e2e.md](e2e.md)).

## Not built

- **Near-duplicate seed rows.** Two seeds from one scene can produce two similar rows. Suppressing
  the second needs a similarity threshold measured on real data, which has not been done.
- **Missing albums of owned artists and new releases.** These are the next slices.
- **TV.** Discover is not on the TV build.
- **Live albums and compilations** are not offered as release types.
