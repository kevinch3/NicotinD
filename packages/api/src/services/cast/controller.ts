/**
 * UPnP casting as part of remote playback: every renderer is listed in each
 * user's `PlaybackStateManager` as a device, and while it is the output this
 * controller does what a receiving browser tab would do (execute commands,
 * report progress, advance the session queue). → docs/upnp-casting.md
 */
import type { Database } from 'bun:sqlite';
import { createLogger } from '@nicotind/core';
import type { PlaybackState, PlaybackStateManager } from '../playback-state.js';
import { buildCastMedia, loadCastTrack } from './media.js';
import type { Renderer } from './renderer.js';

const log = createLogger('cast');

/** A stop this close to the end is the track finishing, not someone stopping it. */
const END_TOLERANCE_S = 6;
/** Unanswered polls in a row before the session is given up. */
const MAX_MISSED_POLLS = 5;
/** Shorter hand-off positions start from the beginning. */
const MIN_RESUME_S = 3;
const MAX_HISTORY = 100;
/** The speaker's own buttons change the volume too, but rarely. */
const VOLUME_EVERY_POLLS = 5;
/** `stopped` answers after which a very short, never seen playing track is over. */
const UNSTARTED_POLLS = 3;

export interface CastControllerOptions {
  db: Database;
  secret: string;
  baseUrl: (rendererHost: string) => string;
}

interface Session {
  userId: string;
  manager: PlaybackStateManager;
  renderer: Renderer;
  /** The track the renderer holds; null when it has to be loaded again. */
  loaded: string | null;
  /** Where the previous output was, applied if the same track is cast. */
  handoff: { trackId: string; position: number } | null;
  sawPlaying: boolean;
  position: number;
  duration: number;
  history: string[];
  missed: number;
  polls: number;
  ended: boolean;
  /** Counts transport commands, so a poll answered after one is discarded. */
  revision: number;
  volumeRevision: number;
  /** `stopped` answers since the load without the track ever seen playing. */
  unstarted: number;
  /** A poll is queued or running; another one would only delay the commands behind it. */
  polling: boolean;
  /** Commands and polls run one at a time, so a poll never reads mid-command. */
  chain: Promise<void>;
}

export class CastController {
  private renderers = new Map<string, Renderer>();
  private users = new Map<string, PlaybackStateManager>();
  private sessions = new Map<string, Session>();
  /** Per renderer, the ended session's Stop: the next one must not overtake it. */
  private teardowns = new Map<string, Promise<void>>();

  constructor(private readonly options: CastControllerOptions) {}

  attach(userId: string, manager: PlaybackStateManager) {
    if (this.users.has(userId)) return;
    this.users.set(userId, manager);
    manager.on('state_update', (state: PlaybackState) => this.onState(userId, manager, state));
    manager.on('command', (command: Record<string, unknown>) => this.onCommand(userId, command));
    this.listDevices(manager);
  }

  setRenderers(renderers: Renderer[]) {
    const next = new Map(renderers.map((r) => [r.id, r]));
    const gone = [...this.renderers.keys()].filter((id) => !next.has(id));
    this.renderers = next;
    // Found again at another address: a running session follows.
    for (const session of this.sessions.values()) {
      session.renderer = next.get(session.renderer.id) ?? session.renderer;
    }
    for (const manager of this.users.values()) {
      for (const id of gone) manager.unregisterDevice(id);
      this.listDevices(manager);
    }
  }

  /** Keep the renderers listed and follow what the active ones are doing. */
  async tick() {
    for (const manager of this.users.values()) this.listDevices(manager);
    await Promise.all([...this.sessions.values()].map((session) => this.queuePoll(session)));
  }

  private queuePoll(session: Session): Promise<void> {
    if (session.polling) return session.chain;
    session.polling = true;
    // Taken now: a command queued from here on makes this poll's answer stale.
    const { revision } = session;
    return this.run(session, () => this.poll(session, revision)).finally(() => {
      session.polling = false;
    });
  }

  private listDevices(manager: PlaybackStateManager) {
    for (const { id, name } of this.renderers.values()) {
      if (!manager.heartbeat(id)) manager.registerDevice({ id, name, type: 'dlna' });
    }
  }

  private sessionOf(userId: string): Session | undefined {
    return [...this.sessions.values()].find((s) => s.userId === userId);
  }

  private onState(userId: string, manager: PlaybackStateManager, state: PlaybackState) {
    const current = this.sessionOf(userId);
    const renderer = state.activeDeviceId ? this.renderers.get(state.activeDeviceId) : undefined;
    if (current && current.renderer.id === state.activeDeviceId) return;
    if (current) this.end(current);
    if (!renderer) return;

    // A renderer is one speaker: whoever picks it last has it.
    const owner = this.sessions.get(renderer.id);
    if (owner) {
      this.end(owner);
      owner.manager.releaseOutput(renderer.id);
    }
    const session: Session = {
      userId,
      manager,
      renderer,
      loaded: null,
      handoff: state.trackId ? { trackId: state.trackId, position: state.position } : null,
      sawPlaying: false,
      position: 0,
      duration: 0,
      history: [],
      missed: 0,
      polls: 0,
      ended: false,
      revision: 0,
      volumeRevision: 0,
      unstarted: 0,
      polling: false,
      chain: this.teardowns.get(renderer.id) ?? Promise.resolve(),
    };
    this.sessions.set(renderer.id, session);
    // Before anything plays, so the slider starts where the speaker is.
    void this.run(session, () => {
      if (manager.getState().volumeDeviceId) manager.updateState({ volumeDeviceId: null });
      return this.readVolume(session);
    });
  }

  private async readVolume(session: Session) {
    const { volumeRevision } = session;
    const percent = await session.renderer.volume();
    if (percent === null || session.ended || volumeRevision !== session.volumeRevision) return;
    const volume = percent / 100;
    const volumeDeviceId = session.renderer.id;
    const state = session.manager.getState();
    if (state.volume === volume && state.volumeDeviceId === volumeDeviceId) return;
    session.manager.updateState({ volume, volumeDeviceId });
  }

  private end(session: Session) {
    session.ended = true;
    this.sessions.delete(session.renderer.id);
    const stopped = session.chain
      .then(async () => void (await session.renderer.stop()))
      .catch((err) => log.warn({ err, renderer: session.renderer.name }, 'cast stop failed'));
    this.teardowns.set(session.renderer.id, stopped);
  }

  private run(session: Session, task: () => Promise<void>): Promise<void> {
    session.chain = session.chain
      .then(() => (session.ended ? undefined : task()))
      .catch((err) => log.warn({ err, renderer: session.renderer.name }, 'cast command failed'));
    return session.chain;
  }

  private onCommand(userId: string, command: Record<string, unknown>) {
    const session = this.sessionOf(userId);
    if (!session) return;
    const { manager } = session;
    if (command['action'] === 'VOLUME') session.volumeRevision++;
    else session.revision++;
    switch (command['action']) {
      case 'SET_TRACK': {
        const id = (command['track'] as { id?: unknown } | undefined)?.id;
        if (typeof id !== 'string') return;
        const { handoff } = session;
        session.handoff = null;
        void this.run(session, () =>
          this.load(session, id, handoff?.trackId === id ? handoff.position : 0),
        );
        return;
      }
      case 'PLAY':
        void this.run(session, async () => {
          const { trackId, position } = manager.getState();
          if (session.loaded) await session.renderer.resume();
          else if (trackId) await this.load(session, trackId, position);
        });
        return;
      case 'PAUSE':
        void this.run(session, async () => void (await session.renderer.pause()));
        return;
      case 'SEEK': {
        const position = command['position'];
        if (typeof position !== 'number') return;
        void this.run(session, async () => {
          session.position = position;
          await session.renderer.seek(position);
        });
        return;
      }
      case 'VOLUME': {
        const volume = command['volume'];
        if (typeof volume !== 'number') return;
        void this.run(session, async () => void (await session.renderer.setVolume(volume * 100)));
        return;
      }
      case 'NEXT':
        void this.run(session, () => this.next(session));
        return;
      case 'PREV':
        void this.run(session, () => this.previous(session));
        return;
    }
  }

  private async load(session: Session, trackId: string, position: number) {
    const { db, secret } = this.options;
    const { manager, renderer, userId } = session;
    const track = loadCastTrack(db, trackId);
    const sinks = track ? await renderer.sinkTypes() : null;
    // Every await is a chance for the output to have moved elsewhere.
    if (session.ended) return;
    const media =
      track &&
      buildCastMedia(
        { db, secret, userId, baseUrl: this.options.baseUrl(renderer.host), sinks },
        track,
      );
    session.loaded = null;
    session.sawPlaying = false;
    session.unstarted = 0;
    session.position = 0;
    session.duration = track?.duration ?? 0;
    const started = media !== null && (await renderer.play(media.url, media.didl));
    if (session.ended) return;
    if (!started) {
      log.warn({ renderer: renderer.name, trackId }, 'renderer did not start the track');
      manager.updateState({ isPlaying: false });
      return;
    }
    session.loaded = trackId;
    if (position > MIN_RESUME_S && (await renderer.seek(position))) session.position = position;
  }

  private async next(session: Session) {
    const [id, ...queue] = session.manager.getState().queue;
    if (!id) {
      session.loaded = null;
      await session.renderer.stop();
      if (session.ended) return;
      session.manager.updateState({ isPlaying: false, position: 0 });
      return;
    }
    const current = session.manager.getState().trackId;
    if (current) session.history = [...session.history, current].slice(-MAX_HISTORY);
    await this.switchTo(session, id, queue);
  }

  private async previous(session: Session) {
    const { queue, trackId } = session.manager.getState();
    const id = session.history.pop();
    if (!id) {
      if (trackId) await this.load(session, trackId, 0);
      return;
    }
    await this.switchTo(session, id, trackId ? [trackId, ...queue] : queue);
  }

  /** Move the session to `id`; controllers mirror it from the broadcast. */
  private async switchTo(session: Session, id: string, queue: string[]) {
    const track = loadCastTrack(this.options.db, id);
    session.manager.updateState({
      trackId: id,
      track,
      queue,
      position: 0,
      duration: track?.duration ?? 0,
      isPlaying: true,
    });
    await this.load(session, id, 0);
  }

  private async poll(session: Session, revision: number) {
    const { manager, renderer } = session;
    const superseded = () => session.ended || revision !== session.revision;
    const volumeDue = ++session.polls % VOLUME_EVERY_POLLS === 0;
    if (!session.loaded) {
      if (volumeDue) await this.readVolume(session);
      return;
    }
    const status = await renderer.status();
    if (superseded()) return;
    if (!status) {
      if (++session.missed >= MAX_MISSED_POLLS) manager.releaseOutput(renderer.id);
      return;
    }
    session.missed = 0;
    if (volumeDue) await this.readVolume(session);
    if (superseded()) return;
    const { isPlaying } = manager.getState();

    if (status.state === 'playing') {
      session.sawPlaying = true;
      session.position = status.position ?? session.position;
      session.duration = status.duration || session.duration;
      manager.reportProgress(session.position, session.duration);
    } else if (status.state === 'paused') {
      const position = status.position ?? session.position;
      if (isPlaying) manager.updateState({ isPlaying: false, position });
    } else if (status.state === 'stopped' && session.sawPlaying) {
      session.sawPlaying = false;
      if (session.duration > 0 && session.position >= session.duration - END_TOLERANCE_S) {
        await this.next(session);
      } else {
        session.loaded = null;
        manager.updateState({ isPlaying: false });
      }
    } else if (status.state === 'stopped' && isPlaying && this.ranBetweenPolls(session)) {
      await this.next(session);
    }
  }

  /**
   * A track of a few seconds can be over before any poll sees it playing. The
   * first stopped answers may also be the renderer still starting up.
   */
  private ranBetweenPolls(session: Session): boolean {
    if (!session.duration || session.duration > END_TOLERANCE_S) return false;
    return ++session.unstarted >= UNSTARTED_POLLS;
  }
}
