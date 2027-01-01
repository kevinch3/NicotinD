/**
 * Remote playback — the client's protocol decisions as pure functions.
 *
 * `RemotePlaybackService` (web) feeds every server frame through
 * `reduceServerMessage` and applies the returned effects to the player; the
 * api-side multi-device simulation drives the very same functions against the
 * real server handlers. Keeping the decisions here is what makes that
 * simulation faithful rather than a hand-written model that drifts (#877).
 *
 * The rules, in one place:
 * - A session exists whenever something plays. A device with no controllable
 *   session that starts playing *claims* the output (`CLAIM_OUTPUT`); the
 *   server applies it compare-and-set and the broadcast commits it, so a claim
 *   is never committed optimistically here.
 * - Only the picker moves audio. While a session names another device, picks
 *   and transport drive that device; `castTo` is the one way to bring it here.
 * - Commands drive execution, STATE_SYNC drives UI. Only a snapshot reply (a
 *   STATE_SYNC carrying `devices`, sent on REGISTER) may load a track on the
 *   output device — that is the reconnect-while-active path.
 * - Exactly one device is the audio output. A device that stops being it
 *   yields (pauses its player), and a session ending (`activeDeviceId` → null)
 *   resumes nothing: the former controller stays paused rather than waking its
 *   speaker because a link dropped.
 * - `null` is "no session", not "me": a stale server track is never loaded
 *   into a device that merely connected.
 * - Mirroring is unconditional, execution is gated: a device that opted out of
 *   being driven (`remoteEnabled: false`) still shows what plays elsewhere, but
 *   never executes a command. A session whose output is not available (opted
 *   out, no user gesture yet, or gone into its reconnect grace) is not
 *   *controllable*: a play or pick on a controller claims locally instead of
 *   driving nothing.
 * - The session has ONE queue (#895). The device that casts sends its queue
 *   along and owns it from then on: its edits become `SET_QUEUE` commands the
 *   output executes, the output's advance consumes it and reports the rest,
 *   and every other device mirrors it. A queue on the wire is song ids; each
 *   device resolves them to tracks it can play and drops the ones it cannot.
 */

export interface RemoteTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  albumId?: string;
  coverArt?: string;
  /** The album's cover rev (#1666); a device's `Track` carries it onto the wire. */
  coverRev?: number;
  duration?: number;
}

export interface RemoteDevice {
  id: string;
  name: string;
  type: string;
  lastSeen: number;
  /** Can be driven: opted in and has had a user gesture. Absent = true. */
  available?: boolean;
  /** Its socket is gone and the release grace is running. Absent = false. */
  pending?: boolean;
}

/** The server's shared state as it appears on the wire (all fields optional
 *  so a partial or older server still parses). */
export interface RemotePlaybackSnapshot {
  activeDeviceId?: string | null;
  isPlaying?: boolean;
  track?: RemoteTrack | null;
  position?: number;
  duration?: number;
  /** 0 to 1; only a cast renderer acts on it. */
  volume?: number;
  /** The cast speaker `volume` was read from; null until it has said. */
  volumeDeviceId?: string | null;
  /** The session's upcoming queue as song ids, next first (#895). */
  queue?: string[];
}

export type ServerMessage =
  | { type: 'STATE_SYNC'; payload: { state: RemotePlaybackSnapshot; devices?: RemoteDevice[] } }
  | { type: 'DEVICES_SYNC'; payload: { devices: RemoteDevice[] } }
  | {
      type: 'COMMAND';
      payload: { action: string; track?: RemoteTrack; position?: number; queue?: string[] };
    }
  | { type: 'HEARTBEAT_ACK'; payload: Record<string, never> }
  /** The output's periodic position, relayed to the user's *other* sockets
   *  only — and only to those that registered with `compactProgress: true`;
   *  an older client gets the full STATE_SYNC it always did (#1308). Implies
   *  the output is playing: the server accepts progress only from it. */
  | { type: 'PROGRESS'; payload: RemoteProgress };

/** The compact progress frame: two numbers instead of the whole state. */
export interface RemoteProgress {
  position: number;
  duration: number;
}

export type ClientMessage =
  /** `queue` rides along on a hand-off so the output starts with the caster's
   *  queue in the same frame that makes it the output (#895). */
  | { type: 'SET_ACTIVE_DEVICE'; payload: { id: string; queue?: string[] } }
  | {
      type: 'CLAIM_OUTPUT';
      payload: {
        track: RemoteTrack;
        trackId: string;
        position: number;
        isPlaying: boolean;
        queue: string[];
      };
    }
  | { type: 'RELEASE_OUTPUT'; payload: Record<string, never> }
  | { type: 'COMMAND'; payload: { action: 'SET_TRACK'; track: RemoteTrack } }
  | { type: 'COMMAND'; payload: { action: 'SET_QUEUE'; queue: string[] } }
  | {
      type: 'STATE_UPDATE';
      payload: {
        state:
          | { track: RemoteTrack; trackId: string; isPlaying: boolean; position: number }
          | { isPlaying: boolean; position: number }
          | { queue: string[] };
      };
    };

/** What the client knows about the session — mirrored 1:1 by the service's signals. */
export interface RemoteClientState {
  activeDeviceId: string | null;
  devices: RemoteDevice[];
  remoteIsPlaying: boolean;
  remotePosition: number;
  /** Wall-clock ms when `remotePosition` was received — for interpolation. */
  remotePositionTs: number;
  remoteDuration: number;
  /** The track last applied from the server; the echo guard for SET_TRACK. */
  lastRemoteTrackId: string | null;
  /** The session's queue as last heard from (or sent to) the server; the echo
   *  guard for queue edits. `null` until the server has said anything. */
  sessionQueue: string[] | null;
}

/** Local facts the decisions need; owned by the player and the settings. */
export interface RemoteClientContext {
  myId: string;
  remoteEnabled: boolean;
  localTrackId: string | null;
  /** The local player's upcoming queue as song ids, next first. */
  localQueue: string[];
  now: number;
}

export type PlayerEffect =
  | { kind: 'play'; track: RemoteTrack }
  | { kind: 'resume' }
  | { kind: 'pause' }
  | { kind: 'seek'; position: number }
  | { kind: 'next' }
  | { kind: 'prev' }
  /** Mirror metadata on a controller — no audio is loaded. */
  | { kind: 'show-track'; track: RemoteTrack }
  /** This device stopped being the output: pause the local player. */
  | { kind: 'yield' }
  /** This device took the session back: continue locally from here. */
  | { kind: 'resume-local'; position: number; playing: boolean }
  /** Replace the local upcoming queue with the session's. The adapter
   *  resolves the ids to tracks and drops any it cannot resolve. */
  | { kind: 'set-queue'; ids: string[] };

export interface Reduction {
  state: RemoteClientState;
  effects: PlayerEffect[];
}

export function initialRemoteClientState(): RemoteClientState {
  return {
    activeDeviceId: null,
    devices: [],
    remoteIsPlaying: false,
    remotePosition: 0,
    remotePositionTs: 0,
    remoteDuration: 0,
    lastRemoteTrackId: null,
    sessionQueue: null,
  };
}

/** Two queues hold the same ids in the same order. */
export function sameQueue(a: readonly string[] | null, b: readonly string[] | null): boolean {
  if (a === b) return true;
  if (a === null || b === null || a.length !== b.length) return false;
  return a.every((id, i) => id === b[i]);
}

/** Whether this device plays audio: no session, or a session naming it. */
export function isAudioOutput(activeDeviceId: string | null, myId: string): boolean {
  return activeDeviceId === null || activeDeviceId === myId;
}

/** A session exists and its output can actually be driven right now: listed,
 *  available and reachable. A device in its reconnect grace is not — a
 *  crashed tab (no `pagehide`) would otherwise swallow every play for 15 s.
 *  The session itself survives a blip nobody acts on; only a play or pick
 *  elsewhere moves it. */
export function hasControllableSession(state: RemoteClientState): boolean {
  if (state.activeDeviceId === null) return false;
  const d = state.devices.find((x) => x.id === state.activeDeviceId);
  return d !== undefined && d.available !== false && d.pending !== true;
}

function targetIsCastable(state: RemoteClientState, id: string): boolean {
  const d = state.devices.find((x) => x.id === id);
  return d === undefined || (d.available !== false && d.pending !== true);
}

/** This device wants to be the output. Nothing is committed locally: the
 *  server applies the claim compare-and-set and its broadcast commits it. */
export function claimOutput(
  _state: RemoteClientState,
  ctx: RemoteClientContext,
  track: RemoteTrack,
  position: number,
): { messages: ClientMessage[] } {
  return {
    messages: [
      {
        type: 'CLAIM_OUTPUT',
        payload: { track, trackId: track.id, position, isPlaying: true, queue: ctx.localQueue },
      },
    ],
  };
}

/** The local player started or stopped playing. The output reports it so a
 *  controller's button stays truthful; a device with no controllable session
 *  claims the output when it starts; a controller says nothing (its transport
 *  already drove the output). */
export function onLocalPlayingChanged(
  state: RemoteClientState,
  ctx: RemoteClientContext,
  playing: boolean,
  track: RemoteTrack | null,
  position: number,
): { messages: ClientMessage[] } {
  if (state.activeDeviceId === ctx.myId) {
    return {
      messages: [{ type: 'STATE_UPDATE', payload: { state: { isPlaying: playing, position } } }],
    };
  }
  if (playing && track && !hasControllableSession(state)) {
    return claimOutput(state, ctx, track, position);
  }
  return { messages: [] };
}

export function reduceServerMessage(
  state: RemoteClientState,
  ctx: RemoteClientContext,
  msg: ServerMessage,
): Reduction {
  switch (msg.type) {
    case 'STATE_SYNC':
      return reduceStateSync(state, ctx, msg.payload.state, msg.payload.devices);
    case 'DEVICES_SYNC':
      return { state: { ...state, devices: msg.payload.devices }, effects: [] };
    case 'COMMAND':
      return reduceCommand(state, ctx, msg.payload);
    case 'PROGRESS':
      return {
        state: {
          ...state,
          remoteIsPlaying: true,
          remotePosition: msg.payload.position,
          remotePositionTs: ctx.now,
          remoteDuration: msg.payload.duration || state.remoteDuration,
        },
        effects: [],
      };
    default:
      return { state, effects: [] };
  }
}

function reduceStateSync(
  prev: RemoteClientState,
  ctx: RemoteClientContext,
  snap: RemotePlaybackSnapshot,
  devices: RemoteDevice[] | undefined,
): Reduction {
  const effects: PlayerEffect[] = [];
  const next: RemoteClientState = { ...prev };

  if (snap.activeDeviceId !== undefined) next.activeDeviceId = snap.activeDeviceId ?? null;
  if (devices) next.devices = devices;
  if (snap.isPlaying !== undefined) next.remoteIsPlaying = snap.isPlaying;
  if (snap.position !== undefined) {
    next.remotePosition = snap.position;
    next.remotePositionTs = ctx.now;
    next.remoteDuration = snap.duration ?? snap.track?.duration ?? 0;
  }
  const snapQueue = Array.isArray(snap.queue) ? snap.queue : null;
  if (snapQueue) next.sessionQueue = snapQueue;

  const wasOutput = isAudioOutput(prev.activeDeviceId, ctx.myId);
  const isOutput = isAudioOutput(next.activeDeviceId, ctx.myId);
  if (wasOutput && !isOutput) effects.push({ kind: 'yield' });
  // The session this device was controlling ended (the receiver dropped or
  // opted out). The controller's player is logically playing again as soon as
  // the user picked a track while remote, so pause explicitly: a speaker never
  // starts on its own because a link went away. The former output device and
  // bystanders are left alone.
  if (!wasOutput && next.activeDeviceId === null) effects.push({ kind: 'pause' });

  const amActive = next.activeDeviceId === ctx.myId;
  const snapshotReply = devices !== undefined;

  // Reconnect while active: the session may have moved on while this socket
  // was down (a SET_TRACK broadcast reaches nobody who is offline).
  if (snapshotReply && amActive && ctx.remoteEnabled && snap.track) {
    if (snap.track.id !== ctx.localTrackId) {
      next.lastRemoteTrackId = snap.track.id;
      effects.push({ kind: 'play', track: snap.track });
      if (snap.isPlaying === false) effects.push({ kind: 'pause' });
      if (snap.position) effects.push({ kind: 'seek', position: snap.position });
    }
  }
  // The output takes the session's queue when it becomes the output (a cast
  // carries the caster's queue in that very frame) and when it reconnects
  // (edits made while its socket was down reached nobody). After that only
  // `SET_QUEUE` moves it: a plain broadcast can trail the output's own advance.
  const becameOutput = amActive && prev.activeDeviceId !== ctx.myId;
  if (
    amActive &&
    (snapshotReply || becameOutput) &&
    snapQueue &&
    !sameQueue(snapQueue, ctx.localQueue)
  ) {
    effects.push({ kind: 'set-queue', ids: snapQueue });
  }

  // Controller: mirror the remote track so the player bar shows it — even on
  // a device that opted out of being driven; its chrome still names the track.
  const hasSession = typeof next.activeDeviceId === 'string';
  if (!amActive && hasSession && snap.track) {
    if (snap.track.id !== ctx.localTrackId) {
      next.lastRemoteTrackId = snap.track.id;
      effects.push({ kind: 'show-track', track: snap.track });
    }
  }
  // …and its queue: both sides render the session's one list (#895).
  if (!amActive && hasSession && snapQueue && !sameQueue(snapQueue, ctx.localQueue)) {
    effects.push({ kind: 'set-queue', ids: snapQueue });
  }

  return { state: next, effects };
}

function reduceCommand(
  state: RemoteClientState,
  ctx: RemoteClientContext,
  payload: { action: string; track?: RemoteTrack; position?: number; queue?: string[] },
): Reduction {
  // Only the active, opted-in device executes. `null` is not "me": with no
  // session a stray command must not start audio on every connected device.
  if (state.activeDeviceId !== ctx.myId || !ctx.remoteEnabled) return { state, effects: [] };

  switch (payload.action) {
    case 'PLAY':
      return { state, effects: [{ kind: 'resume' }] };
    case 'PAUSE':
      return { state, effects: [{ kind: 'pause' }] };
    case 'SEEK':
      return payload.position === undefined
        ? { state, effects: [] }
        : { state, effects: [{ kind: 'seek', position: payload.position }] };
    case 'SET_TRACK':
      return payload.track
        ? {
            state: { ...state, lastRemoteTrackId: payload.track.id },
            effects: [{ kind: 'play', track: payload.track }],
          }
        : { state, effects: [] };
    case 'NEXT':
      return { state, effects: [{ kind: 'next' }] };
    case 'PREV':
      return { state, effects: [{ kind: 'prev' }] };
    case 'SET_QUEUE':
      return Array.isArray(payload.queue)
        ? {
            state: { ...state, sessionQueue: payload.queue },
            effects: [{ kind: 'set-queue', ids: payload.queue }],
          }
        : { state, effects: [] };
    default:
      return { state, effects: [] };
  }
}

/** The local player moved to a new track. A controller forwards it to the
 *  session (unless the server just told it about that very track) — or claims
 *  the output when the session's device cannot be driven; the output device —
 *  or a device with no session — reports it as state so a controller can
 *  mirror it. */
export function onLocalTrackChanged(
  state: RemoteClientState,
  ctx: RemoteClientContext,
  track: RemoteTrack,
): { messages: ClientMessage[] } {
  if (!isAudioOutput(state.activeDeviceId, ctx.myId)) {
    if (track.id === state.lastRemoteTrackId) return { messages: [] };
    if (!hasControllableSession(state)) return claimOutput(state, ctx, track, 0);
    return { messages: [{ type: 'COMMAND', payload: { action: 'SET_TRACK', track } }] };
  }
  return {
    messages: [
      {
        type: 'STATE_UPDATE',
        payload: { state: { track, trackId: track.id, isPlaying: true, position: 0 } },
      },
    ],
  };
}

/** The local upcoming queue changed. On the output it is the session's queue
 *  consuming or being edited, so it reports it; on a controller it is an edit,
 *  sent as `SET_QUEUE` for the output to play — also while the output is in
 *  its reconnect grace, since the server keeps it and the output's snapshot
 *  reply delivers it. Not to an output that opted out: it executes nothing, so
 *  the edit would describe a queue nobody plays. Anything the server already
 *  holds (a mirror just applied, the echo of a send) says nothing. With no
 *  session there is nothing to tell: a claim carries the queue when this
 *  device starts playing. */
export function onLocalQueueChanged(
  state: RemoteClientState,
  ctx: RemoteClientContext,
  queue: string[],
): { state: RemoteClientState; messages: ClientMessage[] } {
  if (state.activeDeviceId === null || sameQueue(queue, state.sessionQueue)) {
    return { state, messages: [] };
  }
  const next = { ...state, sessionQueue: queue };
  if (state.activeDeviceId === ctx.myId) {
    return { state: next, messages: [{ type: 'STATE_UPDATE', payload: { state: { queue } } }] };
  }
  const output = state.devices.find((d) => d.id === state.activeDeviceId);
  if (output?.available === false) return { state, messages: [] };
  return {
    state: next,
    messages: [{ type: 'COMMAND', payload: { action: 'SET_QUEUE', queue } }],
  };
}

/** The user picked an output device in the switcher. */
export function castTo(
  state: RemoteClientState,
  ctx: RemoteClientContext,
  targetId: string,
  currentTrack: RemoteTrack | null,
): Reduction & { messages: ClientMessage[] } {
  // A device that cannot be driven is not a target; the picker never offers
  // it, and a stale click must not point the session at it.
  if (!targetIsCastable(state, targetId)) return { state, effects: [], messages: [] };
  const next = { ...state, activeDeviceId: targetId };

  if (targetId === ctx.myId) {
    // The session's queue is already mirrored here; the server's copy is the
    // truth and comes back with the broadcast.
    const messages: ClientMessage[] = [{ type: 'SET_ACTIVE_DEVICE', payload: { id: targetId } }];
    // Taking the session back: continue where the remote device was. Its last
    // reported position ages by wall-clock while it plays.
    const elapsed = state.remoteIsPlaying ? (ctx.now - state.remotePositionTs) / 1000 : 0;
    const position = Math.max(0, state.remotePosition + elapsed);
    return {
      state: next,
      effects: [{ kind: 'resume-local', position, playing: state.remoteIsPlaying }],
      messages,
    };
  }

  // The caster's queue becomes the session's: the output replaces its own
  // (not restored when the session ends) and advances along this one (#895).
  const messages: ClientMessage[] = [
    { type: 'SET_ACTIVE_DEVICE', payload: { id: targetId, queue: ctx.localQueue } },
  ];
  next.sessionQueue = ctx.localQueue;
  if (currentTrack) {
    messages.push({ type: 'COMMAND', payload: { action: 'SET_TRACK', track: currentTrack } });
  }
  // Handing off pauses the local player *logically*, not just the element: a
  // later `activeDeviceId → null` must not wake this speaker (#877).
  return { state: next, effects: [{ kind: 'yield' }], messages };
}
