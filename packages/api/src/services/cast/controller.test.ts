/** The controller against the real playback manager and hub; only the speaker is fake. */
import { beforeEach, describe, expect, it } from 'bun:test';
import { Database } from 'bun:sqlite';
import { applySchema } from '../../db.js';
import { PlaybackStateManager } from '../playback-state.js';
import { createPlaybackHub } from '../websocket.js';
import { CastController } from './controller.js';
import type { Renderer, RendererStatus } from './renderer.js';

class FakeRenderer implements Renderer {
  readonly id = 'upnp-fake';
  readonly name = 'Fake';
  readonly host = '192.0.2.50';
  calls: string[] = [];
  next: RendererStatus | null = { state: 'playing', position: 1, duration: 100 };

  private async record(call: string) {
    this.calls.push(call);
    return true;
  }

  play(url: string) {
    return this.record(`play ${new URL(url).pathname}`);
  }
  resume() {
    return this.record('resume');
  }
  pause() {
    return this.record('pause');
  }
  stop() {
    return this.record('stop');
  }
  seek(seconds: number) {
    return this.record(`seek ${seconds}`);
  }
  setVolume(percent: number) {
    return this.record(`volume ${percent}`);
  }
  async volume() {
    return 20;
  }
  async status() {
    return this.next;
  }
  async sinkTypes() {
    return null;
  }
  dispose() {}
}

let db: Database;
let manager: PlaybackStateManager;
let speaker: FakeRenderer;
let controller: CastController;
let frames: { type: string; payload: Record<string, unknown> }[];
let send: (type: string, payload: unknown) => void;

beforeEach(() => {
  db = new Database(':memory:');
  applySchema(db);
  db.run("INSERT INTO users (id, username, password_hash, role) VALUES ('u1', 'a', 'h', 'user')");
  for (const id of ['s1', 's2']) {
    db.run(
      `INSERT INTO library_songs (id, album_id, title, artist, artist_id, duration, path, suffix, synced_at)
       VALUES (?, 'al', ?, 'Artist', 'ar', 100, ?, 'mp3', 0)`,
      [id, id, `${id}.mp3`],
    );
  }
  manager = new PlaybackStateManager();
  speaker = new FakeRenderer();
  controller = new CastController({ db, secret: 'x', baseUrl: () => 'http://nas:8484' });

  const hub = createPlaybackHub({ getOrCreate: () => manager });
  const handlers = hub.handlersFor('u1');
  frames = [];
  const ws = { raw: {}, send: (text: string) => frames.push(JSON.parse(text)) };
  send = (type, payload) =>
    handlers.onMessage({ data: JSON.stringify({ type, payload }) } as never, ws as never);

  controller.attach('u1', manager);
  controller.setRenderers([speaker]);
  send('REGISTER', { id: 'phone', name: 'Phone', remoteEnabled: true, compactProgress: true });
});

/** Commands run on the session's chain; a tick drains it. */
const settle = () => controller.tick();

function cast(queue: string[] = []) {
  send('SET_ACTIVE_DEVICE', { id: speaker.id, queue });
  send('COMMAND', { action: 'SET_TRACK', track: { id: 's1', title: 's1', artist: 'Artist' } });
}

describe('CastController', () => {
  it('lists the renderer as a device', () => {
    expect(manager.getDevices()).toContainEqual(
      expect.objectContaining({ id: speaker.id, type: 'dlna', available: true }),
    );
  });

  it('plays the cast track and reports progress to the other devices', async () => {
    cast();
    await settle();
    expect(speaker.calls).toEqual(['play /api/stream/s1']);
    expect(frames).toContainEqual({ type: 'PROGRESS', payload: { position: 1, duration: 100 } });
  });

  it('takes the volume from the speaker, not from the session default', async () => {
    cast();
    await settle();
    expect(manager.getState().volume).toBe(0.2);
  });

  it('continues where the previous output was', async () => {
    send('CLAIM_OUTPUT', { track: { id: 's1' }, position: 0, isPlaying: true });
    send('PROGRESS_REPORT', { position: 42, duration: 100 });
    cast();
    await settle();
    expect(speaker.calls).toEqual(['play /api/stream/s1', 'seek 42']);
  });

  it('forwards transport commands', async () => {
    cast();
    send('COMMAND', { action: 'PAUSE' });
    send('COMMAND', { action: 'SEEK', position: 30 });
    send('COMMAND', { action: 'VOLUME', volume: 0.5 });
    speaker.next = { state: 'paused', position: 30, duration: 100 };
    await settle();
    expect(speaker.calls.slice(1)).toEqual(['pause', 'seek 30', 'volume 50']);
    expect(manager.getState().isPlaying).toBe(false);
  });

  it('advances the session queue when a track ends', async () => {
    cast(['s2']);
    speaker.next = { state: 'playing', position: 98, duration: 100 };
    await settle();
    speaker.next = { state: 'stopped', position: 0, duration: 0 };
    await settle();
    expect(speaker.calls.at(-1)).toBe('play /api/stream/s2');
    expect(manager.getState()).toMatchObject({ trackId: 's2', queue: [] });
  });

  it('does not advance when stopped on the speaker itself', async () => {
    cast(['s2']);
    await settle();
    speaker.next = { state: 'stopped', position: 0, duration: 0 };
    await settle();
    expect(manager.getState()).toMatchObject({ trackId: 's1', isPlaying: false, queue: ['s2'] });
  });

  it('skips forward and back', async () => {
    cast(['s2']);
    send('COMMAND', { action: 'NEXT' });
    send('COMMAND', { action: 'PREV' });
    await settle();
    expect(speaker.calls).toEqual([
      'play /api/stream/s1',
      'play /api/stream/s2',
      'play /api/stream/s1',
    ]);
    expect(manager.getState().queue).toEqual(['s2']);
  });

  it('stops the speaker when the audio moves away', async () => {
    cast();
    await settle();
    send('SET_ACTIVE_DEVICE', { id: 'phone' });
    await Bun.sleep(0);
    expect(speaker.calls.at(-1)).toBe('stop');
  });

  it('does not pile up polls behind a slow speaker', async () => {
    cast();
    await settle();
    let polls = 0;
    let answer = () => {};
    speaker.status = () => {
      polls++;
      return new Promise((resolve) => (answer = () => resolve(null)));
    };
    const ticks = [settle(), settle(), settle()];
    await Bun.sleep(0);
    answer();
    await Bun.sleep(0);
    send('COMMAND', { action: 'PAUSE' });
    await Bun.sleep(0);
    expect(polls).toBe(1);
    expect(speaker.calls.at(-1)).toBe('pause');
    await Promise.all(ticks);
  });

  it('releases the session when the speaker stops answering', async () => {
    cast();
    speaker.next = null;
    for (let i = 0; i < 5; i++) await settle();
    expect(manager.getState().activeDeviceId).toBeNull();
  });
});
