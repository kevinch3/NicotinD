# Remote Playback

NicotinD lets any logged-in browser tab or mobile device become a playback target. One device browses and controls; another plays the audio.

## User guide

Only one of your devices makes sound at a time. Whichever device you press play on becomes the
**output**; every other device you are logged in on shows an accent-coloured **"Playing on
<device>"** strip above its player and drives that output: play/pause, seek and skip in its bar,
and any song, album or radio you pick, all happen on the output. Tapping the strip opens the
device picker.

### Moving the audio

1. Click the **speaker icon** in the bottom-right corner of the player bar (or in the Now Playing
   header). The popover lists your connected devices.
2. Pick the one you want audio on. The current track and position move there.
3. Pick **your own device** (marked "this device") to bring the audio back.

The picker is the only thing that moves audio. Pressing play on another device never steals it;
it controls the output instead.

### The queue while casting (#895)

A session has **one queue**, and it is the one you built. When you pick another device, your
"Next up" list goes with the track and replaces whatever that device had queued. From then on the
list in your Now Playing sheet *is* what plays there: jump to a row, remove, reorder, clear, "Play
next" or "Add to queue" on your phone and the output plays the edited list; when a track ends the
output moves on along the same list and your sheet follows. Every device in the session shows that
list, with a **"Shared queue · playing on <device>"** line above it.

If you close the app on the phone, the output keeps playing the queue it has; open it again and the
sheet catches up.

### The toggle

**Settings → Remote Playback → "Let my other devices play music on this device"** is **on by
default** on every platform. Turn it off on a device you never want driven from elsewhere (a
kiosk, a shared TV): it disappears from the other devices' pickers and ignores their commands.
It still shows the strip, and if you press play on it, it still becomes the output; your other
devices then see "This device isn't accepting remote control. Play here instead" and a play there
brings the audio back to them.

You can also rename the device here (e.g. "Living Room TV") so it is easy to spot in the picker.

### The picker hides when there is nothing to pick (#1263)

The cast button used to render unconditionally, on every device including the
only one you own. That put a permanent dead control immediately beside Next — a
near-miss for the thumb aiming at it — whose entire reward was a panel saying
"no other devices". `canPickOutput` in `DeviceSwitcherComponent` gates it on
`otherDevices().length > 0`, so on a single-device setup the transport row ends
at Next.

"Other device" means any row in the roster that is not this one, including a
listed-but-unavailable one: that is still a device worth telling the listener
about, and the panel already labels it per row.

Two states keep the button up with an empty roster. **The audio is already
elsewhere** — hiding it there would strand the listener with no way to pull
playback back, so `isRemoteActive()` overrides the gate. **The panel is open** —
`PlayingElsewhereComponent` and the TV player both open the picker without this
button, and a trigger that vanished out from under an open popover would leave
it anchored to nothing.

Only the *trigger* is gated. `<app-device-switcher>` stays mounted and the
panel's own `@if (switcherOpen())` is untouched, which is what keeps those two
surfaces working.

### The first tap

A browser will not play sound in a tab that has never been touched. A freshly opened tab is
therefore listed but not offered as an output until you interact with it once, anywhere; after
that it accepts a cast. Each browser **tab** is a device: the `<audio>` element that produces
sound lives in the tab, so the tab is the output. Reopening the same browser reconnects under the
same name.

### When a session ends

The output's session ends when its tab closes, when it opts out of remote control, or when it has
sat paused for ten minutes. After that, the next device to press play becomes the output. A short
connection blip (under 15 s) does not end anything by itself, but while the output is unreachable
a play on another device moves the audio there instead of waiting.

A session can also be ended on demand: `POST /api/playback/session/reset` ends the caller's session
outright and forgets every device whose socket is already gone, while devices that are still
connected stay registered and learn the empty state through their socket. It is the one session
operation that must work *without* a healthy socket — an output that is stuck or gone — and it is
what the e2e suite runs before every spec (docs/e2e.md "A context torn down by Playwright fires no
`pagehide`"). `GET /api/playback/session` reads the same state the socket would sync to a fresh tab.

---

## Architecture

### Transport

All real-time communication uses a single persistent **WebSocket** at `GET /api/ws/playback`. The server is Bun's native WebSocket via `upgradeWebSocket` from `@hono/bun`. The client reconnects automatically with exponential backoff (1 s → 2 s → 4 s … 30 s cap).

> **Reverse proxy note:** If the app is served through Cloudflare, **Network → WebSockets must be enabled** in the Cloudflare dashboard. Without it, Cloudflare drops the HTTP `101 Switching Protocols` response when bridging HTTP/2 to the origin.

### Device lifecycle

```
Client connects (whenever a token exists — the toggle does not gate the socket)
  → sends REGISTER { id, name, deviceType, remoteEnabled, activated, compactProgress }
  → server adds device to in-memory Map, broadcasts DEVICES_SYNC to all
  → server replies with STATE_SYNC (current state + full device list)

Client's first user gesture
  → sends UPDATE_DEVICE { activated: true } — it may now play on command

Client tab closes
  → sends RELEASE_OUTPUT on `pagehide` if it is the output (session ends at once)
  → socket closes; server removes device, broadcasts DEVICES_SYNC
  → if it was the active device and did not release, the grace below runs
```

The device list sent to clients is **every connected device**, each with `available` (opted in
**and** activated — can be picked and will execute commands) and `pending` (its socket is gone and
the release grace is running). Pickers offer only available devices; the chrome may name any.

A device id is `<profileId>:<tabId>` (`resolveDeviceId`, `packages/web/src/app/lib/device-id.ts`). The profile half is minted once per browser via `crypto.randomUUID()` and persisted in `localStorage` — it survives logout and seeds the display name. The tab half lives in `sessionStorage`, so it survives a reload and an active cast is not dropped when the receiving tab refreshes, but a second tab gets its own id and is separately castable (issue #882). `profileIdOf` recovers the browser half, which is how the switcher marks a sibling tab rather than listing an anonymous twin, and how an id minted before #882 still resolves. The device name is auto-detected from the User-Agent (`"Chrome on Windows"`, `"Safari on iPhone"`, …) — except on a TV UI, where the UA reads "Chrome on Android" and says nothing a cast selector needs, so the default is `"NicotinD TV"` (issue #393) — and can be overridden by the user. The socket also follows the signed-in **person and server**: a different username, or the same username on a different server, closes it and opens a new one, because a TV profile switch (#1406) and a native server switch (#1414) both replace the session in a single tick and `connect()` no-ops on an open socket — the device had stayed registered as the previous person, or on the previous server's socket. A token refresh for the same person on the same server reconnects nothing. `syncedAs` names the person the server has acknowledged the device under (its registration reply arrived).

#### One device, several people (TV profiles, #1406)

A TV that remembers several people (`TvProfileService`) opens one idle `ProfileCastListener`
socket per stored person who is **not** the active one, each registering the TV's *own* device id
under that person's own token. That is safe only because both the device registry and the
close-time eviction below are per user: the same id appearing under several tokens is several
independent registrations, not a collision, so a cast from any of those people's phones targets
this TV in their own picker without touching anyone else's session.

The hand-over order matters as much as the registration: `TvProfileListenerService` closes a
listener only once the main socket's `syncedAs` names that same person — never at the moment a
switch merely *starts* — so B's listener, the one that received the cast, stays registered until
the main socket has re-registered as B. A **new** listener (including one for the outgoing person
A) opens only once `syncedAs` names the new active person.

The ordering alone does **not** end A's session when the TV was A's output. A's main socket closing
only starts the 15 s reconnect grace, and A's listener registering the same device id a second
later cancels it (`registerDevice` → `cancelPendingRelease`): A's session would name the TV,
playing, forever — A's phone shows "playing on TV", cannot cast back (no transition), and its local
play's claim is refused because the TV is still targetable. Two releases end it:

- **`resetSession` releases this device's output.** `RemotePlaybackService.reset()` — run by every
  `AuthService.resetSession()`: a TV profile switch, a logout, a native server switch — sends
  `RELEASE_OUTPUT` when the session names this device, while the socket is still open and before it
  clears any state. The server ends the session at once (`releaseOutput`, no grace). It has to live
  in `reset()`: that is what clears `activeDeviceId`, so the presence effect that later closes the
  socket can no longer see that this device was the output.
- **A listener releases a stale echo.** A `ProfileCastListener` whose registration echo still names
  this device sends `RELEASE_OUTPUT` — it owns no audio, so that session is stale. This is the belt
  for a session the reset could not reach (a reboot, a crash, a release lost on the wire). The
  listener for the person being switched *to* skips it (`releaseStaleOutput`), since its echo may be
  describing their fresh cast.

`remote-playback.profile-cast.test.ts` drives the real hub through all three shapes, including the
unfixed one that stays on the TV.

A listener that fails five opens in a row does not assume a dead token: the service asks
`/api/auth/me` with that token over a raw `fetch` (never `HttpClient`, whose interceptor would sign
out the *active* person on the 401, #1410). 401/403 marks the person stale; anything else retries
with a fresh listener after 30 s. Listeners are keyed by server, person and token, and each one
closes a socket whose previous heartbeat went unanswered, like the main socket does.

A 30-second heartbeat keeps the connection alive through idle proxies. **Any frame from a
registered connection is a liveness beat** (progress reports included), and a device that stopped
answering for `STALE_TIMEOUT` (90 s, swept every 30 s) is pruned. The server answers every
`HEARTBEAT` with `HEARTBEAT_ACK`.

#### Connection identity — one raw socket, many `WSContext`s (issue #877)

Hono's Bun adapter constructs a **new `WSContext` object for every event** (`open`, each
`message`, `close`) around the same raw Bun socket. `websocket.ts` used to key its connection table
by `WSContext`, so the key stored at `REGISTER` never matched a later event: `HEARTBEAT` never
refreshed liveness (every device was pruned 90–120 s after registering — the "unlinks after 1–2
minutes" report), `PROGRESS_REPORT` was dropped (the controller's seek bar and lyrics only ever
interpolated from the cast moment, hence the drift), `UPDATE_DEVICE` was dropped (opting out never
reached the server), and `onClose` never unregistered anything. The unit tests passed because they
reused one mock object across calls; the #433 fixes below sat behind the same lookup and never ran
in production.

The table is now keyed by the **raw socket** (`ws.raw`), and the hub keeps the REGISTER-time
context alongside, since its `send` closes over that raw socket for the socket's whole life.
`remote-playback.multi-device.test.ts` drives the real handlers with a fresh context per event, the
way the adapter does — that is the test that would have caught this.

#### Losing the active device: grace, not an instant release

When the active device's socket closes or it is pruned, the session is **not** released at once.
The device stays listed and active for `activeGraceMs` (`PlaybackStateManager`, 15 s by default);
a re-`REGISTER` within it keeps the cast and the snapshot reply re-syncs the receiver. Only if it
stays gone is `activeDeviceId` cleared. A 1-second reconnect blip is therefore invisible to the
controller instead of collapsing the session. A device that **opts out** while active
(`UPDATE_DEVICE { remoteEnabled: false }`, or re-registering as not remote-enabled) is released
immediately — a controller must never point at a device the list no longer has.

#### Session lifetime

A session (`activeDeviceId !== null`) ends in exactly four ways:

1. The output's socket stays gone past `activeGraceMs` (above).
2. The output sends `RELEASE_OUTPUT` (its `pagehide`), so a closed laptop frees the phone at
   once instead of after the grace. The grace remains for real blips, where nothing was sent —
   and while it runs the output is `pending`: not a cast target, and a play elsewhere claims over
   it (`canTarget` excludes it), because a controller cannot tell a 1 s blip from a crashed tab
   and a play that does nothing for 15 s is the worse outcome. `NICOTIND_PLAYBACK_GRACE_MS`
   overrides the 15 s; the e2e server runs at 2 s because a Playwright context teardown fires no
   `pagehide`.
3. The output opts out (`UPDATE_DEVICE { remoteEnabled: false }` or re-registering so).
4. Nothing has said the output is playing for `idleReleaseMs` (10 min): `lastPlayingAt` is
   bumped by every `PROGRESS_REPORT`, `PLAY`/`SET_TRACK`, a claim and a `STATE_UPDATE
   { isPlaying: true }`, and the 30 s sweep releases a session past it. Without this, a tab left
   paused at home would capture every pick made on the phone forever.

#### Surviving a prune and a stale close (issue #433)

Two defects made "the TV disappeared from the device list" **permanent** rather than transient:

- **A pruned device could never re-register.** The client only sends `REGISTER` from `ws.onopen`,
  which never fires again while the socket stays `OPEN`. Any later frame from a connection whose
  device the sweeper pruned now rebuilds it from the registration kept alongside the connection.
- **Two tabs of one browser were one device.** The id was minted per *profile*, so both tabs
  registered it and both executed every `COMMAND` — a cast to "Chrome on Linux" made sound twice.
  The id is per tab now (issue #882). "Duplicate tab" copies `sessionStorage`, so the copy would
  boot holding its original's tab id; `guardTabId` (`lib/tab-id-guard.ts`) announces the id over a
  `BroadcastChannel`, which never echoes to its sender — hearing a claim for the id you hold means
  a twin exists, and the tab that hears "taken" is the newcomer, so the original keeps its id and
  any cast pointed at it. `PlaybackWsService` closes the channel when its injector is destroyed:
  in the vitest `threads` pool Node's `BroadcastChannel` spans every worker, so one left open
  after its spec file answered another file's claim inside a torn-down jsdom
  (`sessionStorage is not defined`, 8 unhandled errors that fail the run).
- **A stale close evicted a live device.** The client reuses **one stable device id across
  reconnects**; after a Wi-Fi blip the dead socket's close can land *after* the fresh socket
  re-registered. `onClose` drops the device only if no other connection for that user still holds
  the id.

#### The client side of liveness (issue #877)

`PlaybackWsService` binds every handler to *its* socket and ignores events from a socket that is no
longer the live one, so `disconnect()` neither schedules a reconnect nor counts as a failure, and
`connect()` while a socket is still `CONNECTING` (the boot-time token refresh re-runs the connect
effect within milliseconds) opens no second socket. A heartbeat still unanswered when the next one
is due means the socket is half-open — a proxy or Wi-Fi dropped the TCP path silently — and the
client closes it so the normal reconnect takes over, rather than reporting into the void until TCP
gives up minutes later. The ack also keeps a *paused* receiver's socket from being silent
upstream→client, which nginx's default 60 s `proxy_read_timeout` would otherwise close.

### State model

The server (`PlaybackStateManager`) holds a single shared state object:

```ts
{
  activeDeviceId: string | null   // which device plays audio
  isPlaying:      boolean
  volume:         number          // 0–1
  position:       number          // seconds
  timestamp:      number          // wall-clock ms, used to estimate drift
  trackId:        string | null
  track:          Track | null    // full metadata, synced to late-joining receivers
  queue:          string[]        // the session's upcoming queue as song ids, next first (#895)
}
```

Alongside it the manager keeps `lastPlayingAt` (the idle-release clock) and, per device,
`remoteEnabled` + `activated`, from which the advertised `available` flag is derived.

State is **in-memory only** — it resets on server restart.

### Message protocol

All frames are JSON: `{ type: string, payload: object }`.

#### Client → Server

| Type | Payload | Purpose |
|------|---------|---------|
| `REGISTER` | `{ id, name, deviceType, remoteEnabled, activated, compactProgress? }` | Announce this device on connect. `compactProgress: true` opts in to `PROGRESS` frames (absent = an older client, which gets a `STATE_SYNC` per report) |
| `HEARTBEAT` | `{}` | Keep-alive every 30 s |
| `COMMAND` | `{ action, ...args }` | Send a playback command (see actions below) |
| `SET_ACTIVE_DEVICE` | `{ id, queue? }` | Nominate a device as the audio output. Ignored unless the target is listed and available. A hand-off carries the caster's `queue`, stored in the same update |
| `CLAIM_OUTPUT` | `{ track, trackId, position, isPlaying, queue? }` | This device started playing and wants to be the output. Compare-and-set: applied when there is no session, the claimant holds it, or the current output is not available. A refused claim is answered with a private `STATE_SYNC` |
| `RELEASE_OUTPUT` | `{}` | The output is leaving (`pagehide`): end the session now |
| `PROGRESS_REPORT` | `{ position, duration }` | The output's position, every 2 s while playing. Accepted only from the output; stored, and relayed to the user's *other* sockets (see *Progress is relayed, not rebroadcast*) |
| `STATE_UPDATE` | `{ state }` | The output reports its state — including `{ queue }` when it consumed or edited the session queue. Accepted only from the output (or with no session); broadcast when the track, `isPlaying` or the queue changed, quiet otherwise |
| `UPDATE_DEVICE` | `{ remoteEnabled?, activated?, name? }` | Preference, first gesture, rename |

#### Server → All clients

| Type | Payload | Purpose |
|------|---------|---------|
| `STATE_SYNC` | `{ state, devices? }` | Full state snapshot; sent on REGISTER (and privately to a refused claimant) and after any state change |
| `DEVICES_SYNC` | `{ devices }` | Device list after a connect/disconnect/preference change; every device, with `available` and `pending` |
| `COMMAND` | `{ action, ...args }` | Relay of a command to all clients |
| `HEARTBEAT_ACK` | `{}` | Reply to every `HEARTBEAT` (sent to that client only) |
| `PROGRESS` | `{ position, duration }` | Relay of a `PROGRESS_REPORT` to every socket of the user **except the reporter**, and only to those that registered `compactProgress`. Implies `isPlaying: true` |

#### COMMAND actions

| Action | Args | Effect |
|--------|------|--------|
| `PLAY` | — | Resume playback |
| `PAUSE` | — | Pause playback |
| `SEEK` | `position: number` | Jump to position in seconds |
| `VOLUME` | `volume: number` | Set volume 0–1 |
| `SET_TRACK` | `track: Track` | Load and queue a new track |
| `NEXT` | — | Skip to next track (along the session queue) |
| `PREV` | — | Skip to previous track |
| `SET_QUEUE` | `queue: string[]` | A controller edited the session queue. The server stores it (every controller mirrors it) and relays it; the output replaces its queue. Not a list of ids → dropped |

### Command flow (controller → receiver)

```
Controller (Device A)           Server                  Receiver (Device B)
─────────────────────           ──────                  ───────────────────
switchToDevice(B)
  SET_ACTIVE_DEVICE ──────────► updateState(activeDeviceId=B)
                                STATE_SYNC ────────────► setActiveDeviceId(B)  [all devices]
  COMMAND SET_TRACK ──────────► updateState(track=T)
                                COMMAND SET_TRACK ──────► playerPlay(T)  [Device B only, guarded by isActiveDevice && remoteEnabled]

press ▶
  COMMAND PLAY ───────────────► updateState(isPlaying=true)
                                STATE_SYNC ────────────► setRemoteIsPlaying(true)  [controller UI update]
                                COMMAND PLAY ───────────► playerResume()  [Device B only]
```

**Key design decisions:**

- **A session exists whenever something plays.** A device with no controllable session that
  starts playing claims the output (`onLocalPlayingChanged` → `CLAIM_OUTPUT`). The server applies
  the claim compare-and-set and the client commits nothing until the broadcast comes back, which
  carries the new output *and* its track in one frame — so bystanders yield and mirror at once, and
  two devices pressing play together cannot both believe they won. That is what makes "only one
  device is ever audible" true without a picker.
- **Only the picker moves audio.** While a session names another device, this device's transport
  and its picks drive that device. The exception is an output that is not *controllable* right
  now — opted out, no gesture yet, or in its reconnect grace — where a play or pick claims locally.
- **Mirroring is unconditional, execution is gated.** A device that opted out of being driven still
  mirrors the session (so its strip can name the track) but never executes a `COMMAND`. A session
  whose output is not available is not *controllable* (`hasControllableSession`): the transport on
  a controller then acts locally, which is a claim, and the strip says so.
- **The output reports its own play/pause.** Every local `isPlaying` transition on the output goes
  up as `STATE_UPDATE { isPlaying }` and the server broadcasts the change; a controller's button
  therefore says PLAY after the output paused itself instead of sending a second PAUSE. Echo-safe
  because broadcast `STATE_SYNC`s never execute — only snapshot replies do.
- **Commands drive execution, STATE_SYNC drives UI.** Device B executes `PLAY`/`PAUSE`/`SEEK`/`SET_TRACK` only when it receives a `COMMAND` message — not from STATE_SYNC. This avoids the echo loop that occurred when STATE_SYNC triggered a STATE_UPDATE reply that re-triggered another STATE_SYNC.
- **STATE_UPDATE is quiet.** When a device sends `STATE_UPDATE`, the server stores it but does not re-broadcast (`updateStateQuiet`). This prevents Device B from echoing back state it received from the server.
- **Progress is relayed, not rebroadcast (#1308).** A `PROGRESS_REPORT` used to run
  `updateState` and broadcast a full `STATE_SYNC` — the whole `track` object plus the queue — to
  every socket of the user *including the reporter*, every 2 s, even with one device connected.
  Now a steady report is stored with `updateStateQuiet` (so a device connecting later still gets
  the position in its `REGISTER` snapshot, and the idle-release clock still ticks) and relayed as a
  two-number `PROGRESS { position, duration }` to the user's other sockets only; alone, nothing is
  sent. A report that flips the session from paused to playing is a transition every socket must
  hear, so it still goes out as a full `STATE_SYNC`. The client reduces `PROGRESS` into
  `remotePosition` / `remoteDuration` / `remotePositionTs` (receipt time, as for `STATE_SYNC`) and
  `remoteIsPlaying: true`. **Compatibility:** a client opts in with `REGISTER { compactProgress:
  true }`; a socket that did not (an older web build, an older app) is sent the legacy
  `STATE_SYNC` per report, so a mixed household keeps working. A new client against an older
  server simply keeps receiving `STATE_SYNC`, which it always handled.
- **One remote clock, at the local player's cadence.** Between reports a controller extrapolates
  the output's playhead on the wall clock: `RemotePlaybackService.remoteClock`, written by one
  `setInterval` at `REMOTE_CLOCK_TICK_MS` (250 ms — what a local `timeupdate` gives the bar anyway)
  through the pure `remoteClockAt` (`lib/remote-clock.ts`), clamped to the duration and stopped
  there. It ticks only while another device plays **and** `ws.synced()`: a dropped socket (offline,
  server gone) leaves `remoteIsPlaying` true with no report ever coming, so the clock freezes at
  its last estimate instead of guessing forever. It replaced a `requestAnimationFrame` loop that
  ran in the mini-player and the Now Playing sheet at once — 60–120 signal writes a second each,
  past the end of the track, and on through a dead socket — a cost iOS users felt as heat.
- **remoteIsPlaying tracks the server's believed state.** The controller reads `remoteIsPlaying` (updated from every STATE_SYNC) to decide whether pressing the button should send `PLAY` or `PAUSE`. Without this, the controller's stale local `isPlaying` caused it to always send the wrong command.
- **Exactly one output, and a link dropping never wakes a speaker.** `castTo` *yields* the
  controller's player (pauses it logically, not just the `<audio>` element), a device that stops
  being the output yields the same way, and a session ending (`activeDeviceId → null`) pauses the
  former controller explicitly — picking a track while remote re-arms `isPlaying`, so the yield at
  cast time alone was not enough. `null` is "no session", never "me": a stale server track is not
  loaded into a device that merely connected, and a `COMMAND` is ignored without a session.
- **A snapshot reply reconciles the output device.** The `STATE_SYNC` sent in reply to `REGISTER`
  (the one carrying `devices`) is the only `STATE_SYNC` that may load a track on the active device:
  a receiver that reconnects while still active adopts the server's track and position, since a
  `SET_TRACK` broadcast while it was offline reached nobody. Plain broadcasts still never execute.
- **The decisions are pure and shared.** Everything above lives in `@nicotind/core`
  `remote-playback.ts` (`reduceServerMessage`, `castTo`, `onLocalTrackChanged`, `isAudioOutput`);
  `RemotePlaybackService` feeds it signals and applies its `PlayerEffect`s to `PlayerService`. The
  api-side `remote-playback.simulation.test.ts` runs the same functions for N virtual devices
  against the real server hub, checking two invariants: at most one device is audible and it is the
  one the server calls active — also for scenarios where no picker was ever opened — and, since
  #895, the session has one queue: every online device holds the queue the server holds. Its
  virtual devices carry a queue and history, advance on track end and resolve ids against a shared
  library, with per-device unresolvable ids.
- **A restored track is not a change.** `RemotePlaybackService` forwards a track change only when
  the player is playing (a pick), so a tab that reloads with a restored, paused track never sends
  `SET_TRACK` at the output (the #882 duplicated-tab hazard).
- **One queue per session, owned by the controller (#895).** Before this the protocol had no
  queue: a cast sent one track, and both ends kept a private queue the other could not see — the
  output advanced along *its own* list while the controller's "Next up", the one the user built,
  governed nothing. Now:
  - *Wire.* A queue entry is a **song id**; `PlaybackState.queue` is the session's upcoming list.
    Each device turns ids into tracks with what it already holds (queue, history, now playing) and
    one `POST /api/library/songs/resolve` for the rest (`adoptQueue`).
  - *Cast.* `castTo` sends `SET_ACTIVE_DEVICE { id, queue }`, so the output learns its queue in the
    very frame that makes it the output (`set-queue` on becoming active). Sending it as a later
    `SET_QUEUE` instead would let the hand-off's own broadcast carry the server's *stale* queue back
    to the controller first and overwrite the list being cast. A claim carries the claimant's queue
    the same way.
  - *The output's prior local queue is replaced for the session and not restored* when the session
    ends. Restoring it would make the queue a device plays depend on how it came to stop being the
    output, and the ruling is that the caster's list is the one that counts.
  - *Advance.* The output's `playNext` consumes its local queue, which *is* the session's; the
    queue effect reports the rest (`onLocalQueueChanged` → `STATE_UPDATE { queue }`) and every
    controller mirrors it (`set-queue`). A broadcast never moves the output's queue (it can trail
    the output's own advance) — only a hand-off, a snapshot reply after a reconnect, or `SET_QUEUE`.
  - *Edits.* `PlayerService` stays the one place the queue is mutated — the #1295 gestures, jump,
    clear, "Play next", "Add to queue", shuffle — and `RemotePlaybackService`'s queue effect turns a
    controller's change into `SET_QUEUE`. That effect is registered **before** the track effect, so
    a jump (queue and track change together) sends the queue first. Echoes are suppressed by
    comparing with `sessionQueue`, the last queue heard from or sent to the server. An edit while
    the output is in its reconnect grace is still sent: the server keeps it and the output's
    snapshot reply delivers it. An edit against an output that opted out is not.
  - *Unresolvable ids.* An id the output cannot resolve is dropped from its queue; the queue effect
    then reports the shorter list, so the controller sees that row disappear rather than a list
    that promises a track that will never play. A failed resolve applies nothing.
  - *Controller gone.* The output holds the resolved tracks locally, so it keeps playing the session
    queue with no controller at all; a controller that reconnects mirrors the server's queue from
    its snapshot.
  - *Radio.* Every device in a session holds the same list, and each topping it up would multiply
    the top-up, so only the output does (`PlayerService.radioTopUpHere`, kept equal to
    `isActiveDevice`). A controller's own radio setting therefore does not travel with a cast.
  - *History stays per device*: `PREV` walks the output's own history, which includes what it
    played before the cast.
- **The presence channel retries on return, not forever.** Five failed opens stop the timer-driven
  reconnects (a proxy that drops WebSockets would otherwise be hammered), the failure shows in
  Settings, and the next `online`, `focus` or visible-tab event tries again. The old client turned
  the *preference* off on failure, which silently kept those users out of remote playback for good.

### Client-side code map

| File | Role |
|------|------|
| `packages/core/src/remote-playback.ts` | The client's protocol decisions, pure: `reduceServerMessage`, `castTo`, `claimOutput`, `onLocalPlayingChanged`, `onLocalTrackChanged`, `onLocalQueueChanged`, `sameQueue`, `isAudioOutput`, `hasControllableSession` |
| `packages/web/src/app/services/playback-ws.service.ts` | Singleton WS service — connect/reconnect + retry-on-return, per-socket handlers, heartbeat + ack watchdog, device ID/name, activation, `sendCommand`, `sendClaim`, `sendRelease` |
| `packages/web/src/app/services/remote-playback.service.ts` | Angular adapter with signals — feeds the reducer, applies `PlayerEffect`s to `PlayerService` (`adoptQueue` resolves a `set-queue`), the `outputAvailable` preference, `playingElsewhere` / `sessionControllable` / `sharedQueue` for the chrome |
| `packages/web/src/app/components/now-playing/now-playing-queue-panel/` | The queue panel; its "Shared queue · playing on …" line (`queue-session-label`) while a session has another device in it |
| `packages/web/src/app/components/playing-elsewhere/` | The "Playing on <device>" strip; opens the switcher |
| `packages/web/src/app/components/device-switcher/device-switcher.component.ts` | Popover UI for selecting the output; lists every device, offers the available ones |
| `packages/web/src/app/pages/settings/settings.component.ts` | Remote Playback section — the availability toggle and device rename |
| `packages/web/src/app/components/player/player.component.ts` | Drives local audio or sends remote commands (`drivesLocalPlayer`) |

### Server-side code map

| File | Role |
|------|------|
| `packages/api/src/services/playback-state.ts` | In-memory state + device registry; `claimOutput` (compare-and-set), `canTarget`, `releaseOutput`, `reset` (end the session, drop devices in their grace, keep live ones); `updateState` (broadcasts) vs `updateStateQuiet` (silent); `activeGraceMs`, `idleReleaseMs` |
| `packages/api/src/routes/playback.ts` | `GET /api/playback/session` (the state a fresh tab would sync) and `POST /api/playback/session/reset`, both scoped to the caller |
| `packages/api/src/services/websocket.ts` | `createPlaybackHub` — connection table keyed by raw socket, message handlers, broadcast listeners; `readQueue` validates a wire queue (`MAX_SESSION_QUEUE`) |
| `packages/api/src/routes/library.ts` | `POST /api/library/songs/resolve` — song ids → songs in order, unknown ids dropped |
| `packages/api/src/services/remote-playback.multi-device.test.ts` | Server-side virtual devices: real hub + manager, a fresh `WSContext` per event |
| `packages/api/src/services/remote-playback.simulation.test.ts` | Full simulation: N virtual devices running the core reducer against the real hub |
| `packages/e2e/tests/remote-playback.spec.ts` | Two real browser contexts through the real adapter: claim-on-play, pick-goes-to-output, closed-tab release, cast + progress + self-pause, opt-out |
| `packages/api/src/index.ts` | `GET /api/ws/playback` route registration |

---

## The TV surface (issue #1128)

The phone's two surfaces are a bar (`app-playing-elsewhere`) and a popover
(`app-device-switcher`), both mounted by the Now Playing sheet and by `player.component.html` —
whose chrome is behind `@if (!isTv)`. So on a TV build neither was ever instantiated, and the TV
participated fully in the protocol while saying nothing about it: a cast landed with no change on
screen, audio moved to a phone left the transport inert with no explanation, and there was no way
back without picking up the phone.

The TV forks the **presentation** only:

| | Phone / desktop | TV |
|---|---|---|
| "audio is elsewhere" | `PlayingElsewhereComponent` strip | a focusable row on `/player`, accent-coloured, OK brings the audio back |
| pick an output | `DeviceSwitcherComponent` popover | `TvDevicePickerComponent`, a full-screen list of buttons |
| a cast arriving | nothing (the sheet is already there) | `TvShellComponent` routes to `/player` |
| this device's name | Settings → Remote playback (editable) | Settings → Remote control (read-only) |

Both pickers open on the same `switcherOpen` signal, so any existing caller gets the right shape for
its surface, and both build their list with the shared `otherDevicesFor` (`lib/device-list.ts`) —
two pickers disagreeing about which devices are offerable is a bug nobody would see until they were
holding both devices. A popover is the wrong shape on TV for a concrete reason, not a stylistic one:
it closes on an outside `mousedown`, which a D-pad cannot perform.

The TV routes on `isActiveDevice() && isPlaying()`, not `currentTrack()`: `restoreState()` re-loads
the last track paused on every boot, so a cold start would otherwise jump to the player for a track
nobody asked for. See [tv-ux.md](tv-ux.md).

---

## Known limitations

- **State is ephemeral.** Server restart clears the active device and playback state. All devices reconnect automatically but no track is restored.
- **Shared library only.** Remote playback works because all devices stream from the same NicotinD instance using their own JWT tokens. External users on different NicotinD instances cannot be targeted.
- **Every other connected tab hears the output's progress.** The presence socket is always up, so the 2 s `PROGRESS` relay reaches every other logged-in tab — two numbers per frame since #1308, and nothing at all with one device. Fine at household scale; a per-tab subscription would be the fix if it ever is not.
- **Concurrent queue edits: last write wins.** A controller edit and the output's advance that cross
  on the wire are applied in server order; the controller can briefly see the other list before
  its own edit's echo arrives, and an edit made against a list the output already advanced past
  can put the playing track back in the queue.
- **Older clients.** A client from before #895 sends no queue and ignores `SET_QUEUE`: with one as
  the output, the controller's list is stored but not played, as before.
