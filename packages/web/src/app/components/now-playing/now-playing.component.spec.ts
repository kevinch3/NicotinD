import { TestBed } from '@angular/core/testing';
import { Component, NO_ERRORS_SCHEMA, input, signal, type Provider } from '@angular/core';
import { vi } from 'vitest';
import { of, throwError, Subject } from 'rxjs';
import type { Observable } from 'rxjs';
import type { LyricsDto, WaveformData } from '@nicotind/core';
import { provideRouter, Router } from '@angular/router';
import { NowPlayingComponent } from './now-playing.component';
import { haptic } from '../../lib/haptics';

vi.mock('../../lib/haptics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/haptics')>()),
  haptic: vi.fn(),
}));
import { PlayerService } from '../../services/player.service';
import { AuthService } from '../../services/auth.service';
import { CoverRevisionsService } from '../../services/cover-revisions.service';
import { LibraryApiService } from '../../services/api/library-api.service';
import { RemotePlaybackService } from '../../services/remote-playback.service';
import { PlaybackWsService } from '../../services/playback-ws.service';
import { BackButtonService } from '../../services/native/back-button.service';
import { DEFAULT_PLAYER_PANEL_TABS, PLAYER_PANEL_TABS } from './player-panel-tabs';

/** A third tab, registered only here: its body knows nothing of gestures. */
@Component({
  selector: 'app-fake-notes-tab',
  template: `<div data-testid="fake-notes-body" class="overflow-y-auto overflow-x-hidden">
    notes at {{ snap() }}
  </div>`,
})
class FakeNotesTabComponent {
  readonly snap = input<'rest' | 'full'>('rest');
}
const NOTES_TAB = {
  id: 'notes',
  icon: 'list',
  labelKey: 'nowPlaying.lyrics',
  testid: 'now-playing-tab-notes',
  body: FakeNotesTabComponent,
  full: { chrome: 'own', atLg: false },
} as const;

function makePlayerStub() {
  const stub = {
    currentTrack: signal<{
      id: string;
      title: string;
      artist: string;
      artistId?: string;
      coverArt?: string;
      coverRev?: number;
      albumId?: string;
    } | null>(null),
    nowPlayingOpen: signal(true),
    nowPlayingPanelRequest: signal<'queue' | 'lyrics' | null>(null),
    nowPlayingLiftPx: signal(0),
    isPlaying: signal(false),
    shuffle: signal(false),
    repeat: signal('off'),
    radio: signal(false),
    radioFilter: signal(null),
    radioAnchor: signal(null),
    toggleRadio: () => {},
    queue: signal<
      { id: string; title: string; artist: string; coverArt?: string | null; album?: string }[]
    >([]),
    history: signal([]),
    context: signal(null),
    currentTime: signal(0),
    duration: signal(0),
    buffering: signal(false),
    bufferingVisible: signal(false),
    bufferedRanges: signal([]),
    setNowPlayingOpen: () => {},
    seek: vi.fn(),
    vocalsMuted: () => false,
  };
  return {
    ...stub,
    nextNeighbour: () => stub.queue()[0] ?? null,
    prevNeighbour: () => stub.history().at(-1) ?? null,
  };
}

function makeRemoteStub() {
  return {
    isActiveDevice: signal(true),
    playingElsewhere: signal(false),
    sessionControllable: signal(true),
    activeDevice: signal(null),
    remoteIsPlaying: signal(false),
    remoteDuration: signal(0),
    remotePosition: signal(0),
    remotePositionTs: signal(Date.now()),
    remoteClock: signal(0),
    devices: signal([]),
    activeDeviceId: signal(null),
    sharedQueue: signal(false),
    switcherOpen: signal(false),
    setSwitcherOpen: () => {},
    switchToDevice: () => {},
    setRemoteProgress: () => {},
  };
}

function makeLibraryStub() {
  return {
    // Typed to the real return so a test can mockReturnValue a populated DTO;
    // a bare `of(null)` infers Observable<null> and rejects every other shape.
    getLyrics: vi.fn<(id: string) => Observable<LyricsDto | null>>(() => of(null)),
    fetchLyrics: vi.fn<(id: string, force?: boolean) => Observable<LyricsDto | null>>(() =>
      of(null),
    ),
    setLyricsOffset: vi.fn<(id: string, offsetMs: number) => Observable<LyricsDto>>(() =>
      throwError(() => ({ status: 400 })),
    ),
    // 404 by default: "no waveform" is the common state and must leave the
    // sheet rendering exactly as before (#643).
    getPeaks: vi.fn<(id: string) => Observable<WaveformData>>(() =>
      throwError(() => ({ status: 404 })),
    ),
  };
}

function setup(extraProviders: Provider[] = []) {
  const playerStub = makePlayerStub();
  const remoteStub = makeRemoteStub();
  const libraryStub = makeLibraryStub();

  TestBed.configureTestingModule({
    imports: [NowPlayingComponent],
    providers: [
      provideRouter([]),
      { provide: PlayerService, useValue: playerStub },
      {
        provide: AuthService,
        useValue: {
          token: signal('tok'),
          mediaToken: signal('tok'),
          canCurate: () => true,
          canAcquire: () => true,
        },
      },
      { provide: LibraryApiService, useValue: libraryStub },
      { provide: RemotePlaybackService, useValue: remoteStub },
      {
        provide: PlaybackWsService,
        useValue: {
          getDeviceId: () => 'dev-1',
          getDeviceName: () => 'Test',
          sendCommand: () => {},
        },
      },
      ...extraProviders,
    ],
    schemas: [NO_ERRORS_SCHEMA],
  });

  const fixture = TestBed.createComponent(NowPlayingComponent);
  fixture.detectChanges();
  return { fixture, playerStub, remoteStub, libraryStub };
}

describe('NowPlayingComponent', () => {
  // The component restores per-device UI state (active panel, queue height)
  // from localStorage at construction, and several tests here persist it —
  // entering karaoke fullscreen now records the panel choice (issue #446).
  // Without a reset, that leaks into every later test's fresh component.
  beforeEach(() => localStorage.clear());
  // jsdom's own matchMedia reports a 1024px window, which is the `lg` side-panel layout.
  beforeEach(() => {
    (window as { matchMedia?: unknown }).matchMedia = () => ({ matches: false });
  });

  describe('device switcher', () => {
    it('renders app-device-switcher whenever a track is loaded (no opt-in gate)', () => {
      const { fixture, playerStub } = setup();

      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('app-device-switcher')).not.toBeNull();
    });

    it('does not render app-device-switcher when no track is loaded', () => {
      const { fixture } = setup();
      // currentTrack is null by default

      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('app-device-switcher')).toBeNull();
    });
  });

  describe('lyrics manual fetch (empty state)', () => {
    it('force-fetches and populates lyrics on success', () => {
      const { fixture, playerStub, libraryStub } = setup();
      const component = fixture.componentInstance;
      playerStub.currentTrack.set({ id: 's1', title: 'Song', artist: 'Artist' });
      libraryStub.fetchLyrics.mockReturnValue(
        of({
          plain: 'la la',
          synced: null,
          source: 'lrclib',
          customized: false,
          updatedAt: 0,
          offsetMs: 0,
        }),
      );

      component.fetchLyricsManually();

      expect(libraryStub.fetchLyrics).toHaveBeenCalledWith('s1', true);
      expect(component.lyrics()?.plain).toBe('la la');
      expect(component.fetchingLyrics()).toBe(false);
      expect(component.lyricsError()).toBe(false);
    });

    it('flags an error (for a retry) when the source fails', () => {
      const { fixture, playerStub, libraryStub } = setup();
      const component = fixture.componentInstance;
      playerStub.currentTrack.set({ id: 's1', title: 'Song', artist: 'Artist' });
      libraryStub.fetchLyrics.mockReturnValue(throwError(() => new Error('502')));

      component.fetchLyricsManually();

      expect(component.lyricsError()).toBe(true);
      expect(component.fetchingLyrics()).toBe(false);
      expect(component.lyrics()).toBeNull();
    });

    it('ignores a second click while a fetch is in flight', () => {
      const { fixture, playerStub, libraryStub } = setup();
      const component = fixture.componentInstance;
      playerStub.currentTrack.set({ id: 's1', title: 'Song', artist: 'Artist' });
      // A never-completing observable keeps fetchingLyrics true.
      libraryStub.fetchLyrics.mockReturnValue(new Subject());

      component.fetchLyricsManually();
      component.fetchLyricsManually();

      expect(libraryStub.fetchLyrics).toHaveBeenCalledTimes(1);
      expect(component.fetchingLyrics()).toBe(true);
    });
  });

  describe('waveform fetch waits for the audio (#1328)', () => {
    it('does not request peaks while the track is still buffering', () => {
      const { fixture, playerStub, libraryStub } = setup();
      playerStub.buffering.set(true);
      playerStub.currentTrack.set({ id: 'w1', title: 'Song', artist: 'Artist' });
      fixture.detectChanges();
      expect(libraryStub.getPeaks).not.toHaveBeenCalled();

      playerStub.buffering.set(false);
      fixture.detectChanges();
      expect(libraryStub.getPeaks.mock.calls).toEqual([['w1']]);
    });

    it('fetches only the track a skip burst lands on', () => {
      const { fixture, playerStub, libraryStub } = setup();
      playerStub.buffering.set(true);
      for (const id of ['b1', 'b2', 'b3']) {
        playerStub.currentTrack.set({ id, title: id, artist: 'Artist' });
        fixture.detectChanges();
      }
      playerStub.buffering.set(false);
      fixture.detectChanges();
      expect(libraryStub.getPeaks.mock.calls).toEqual([['b3']]);
    });
  });

  describe('hasLyrics (tab-switcher dot)', () => {
    it('does not show a stale positive after switching tracks with lyrics loaded for the previous one', () => {
      const { fixture, playerStub, libraryStub } = setup();
      const component = fixture.componentInstance;

      // Load lyrics for track A (simulates having visited the Lyrics tab).
      playerStub.currentTrack.set({ id: 'a', title: 'Song A', artist: 'Artist' });
      libraryStub.fetchLyrics.mockReturnValue(
        of({
          plain: 'la la',
          synced: null,
          source: 'lrclib',
          customized: false,
          updatedAt: 0,
          offsetMs: 0,
        }),
      );
      component.fetchLyricsManually();
      expect(component.hasLyrics()).toBe(true);

      // Switch to track B without reopening the lyrics panel — `lyrics()`
      // still holds track A's data (nothing clears it on track change).
      playerStub.currentTrack.set({ id: 'b', title: 'Song B', artist: 'Artist' });

      expect(component.hasLyrics()).toBe(false);
    });

    it('is false with no current track', () => {
      const { fixture } = setup();
      expect(fixture.componentInstance.hasLyrics()).toBe(false);
    });
  });

  describe('karaoke fullscreen 2-line mode', () => {
    function withSyncedLyrics(playerStub: ReturnType<typeof makePlayerStub>) {
      playerStub.currentTrack.set({ id: 's1', title: 'Song', artist: 'Artist' });
    }

    it('starts in auto-follow mode (not browsing) when fullscreen opens', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;

      component.toggleKaraokeFullscreen();

      expect(component.karaokeBrowsing()).toBe(false);
    });

    it('currentLineText/nextLineText read from lyricLines at activeLine', () => {
      const { fixture, playerStub, libraryStub } = setup();
      const component = fixture.componentInstance;
      withSyncedLyrics(playerStub);
      libraryStub.getLyrics.mockReturnValue(
        of({
          plain: null,
          synced: '[00:00.00]first line\n[00:10.00]second line\n[00:20.00]third line',
          source: 'lrclib',
          customized: false,
          updatedAt: 0,
          offsetMs: 0,
        }),
      );
      component.setActivePanel('lyrics');
      fixture.detectChanges();
      playerStub.currentTime.set(10); // activeLine -> index 1 ("second line")

      expect(component.currentLineText()).toBe('second line');
      expect(component.nextLineText()).toBe('third line');
    });

    it('nextLineText is null on the last line', () => {
      const { fixture, playerStub, libraryStub } = setup();
      const component = fixture.componentInstance;
      withSyncedLyrics(playerStub);
      libraryStub.getLyrics.mockReturnValue(
        of({
          plain: null,
          synced: '[00:00.00]only line',
          source: 'lrclib',
          customized: false,
          updatedAt: 0,
          offsetMs: 0,
        }),
      );
      component.setActivePanel('lyrics');
      fixture.detectChanges();
      playerStub.currentTime.set(0);

      expect(component.currentLineText()).toBe('only line');
      expect(component.nextLineText()).toBeNull();
    });

    it('onKaraokeInteraction enters browsing mode', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      component.toggleKaraokeFullscreen();

      component.onKaraokeInteraction();

      expect(component.karaokeBrowsing()).toBe(true);
    });

    it('onKaraokeInteraction auto-returns to auto-follow after the idle timeout', () => {
      vi.useFakeTimers();
      try {
        const { fixture } = setup();
        const component = fixture.componentInstance;
        component.toggleKaraokeFullscreen();

        component.onKaraokeInteraction();
        expect(component.karaokeBrowsing()).toBe(true);

        vi.advanceTimersByTime(4000);
        expect(component.karaokeBrowsing()).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });

    it('seekToLine seeks to the line timestamp and exits browsing mode', () => {
      const { fixture, playerStub, libraryStub } = setup();
      const component = fixture.componentInstance;
      withSyncedLyrics(playerStub);
      libraryStub.getLyrics.mockReturnValue(
        of({
          plain: null,
          synced: '[00:00.00]first line\n[00:12.50]second line',
          source: 'lrclib',
          customized: false,
          updatedAt: 0,
          offsetMs: 0,
        }),
      );
      component.setActivePanel('lyrics');
      fixture.detectChanges();
      component.toggleKaraokeFullscreen();
      component.onKaraokeInteraction();
      expect(component.karaokeBrowsing()).toBe(true);

      component.seekToLine(1);

      expect(playerStub.seek).toHaveBeenCalledWith(12.5);
      expect(component.karaokeBrowsing()).toBe(false);
    });

    it('seekToLine does nothing for an out-of-range index', () => {
      const { fixture, playerStub } = setup();
      const component = fixture.componentInstance;
      withSyncedLyrics(playerStub);

      component.seekToLine(99);

      expect(playerStub.seek).not.toHaveBeenCalled();
    });

    it('exiting fullscreen resets browsing back to auto-follow', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      component.toggleKaraokeFullscreen();
      component.onKaraokeInteraction();
      expect(component.karaokeBrowsing()).toBe(true);

      component.toggleKaraokeFullscreen(); // exits fullscreen

      expect(component.karaokeBrowsing()).toBe(false);
    });

    // "renders only current+next lines in auto-follow mode" and "shows the
    // full list in browse mode and seeks on line click" moved to
    // now-playing-karaoke-fullscreen.component.spec.ts as of the Task 10
    // shell decomposition: the JIT vitest harness doesn't propagate a
    // template `[input]="…"` binding across a *nested* component boundary
    // (see src/testing/signal-input.ts's documented limitation — the same
    // gap extends to a nested child's rendered content, not just its signal
    // value), so once the karaoke overlay became a child component instead
    // of inline shell markup, its *content* can only be asserted from its
    // own spec (driven directly with `setInputValue`), not through the shell.
    // The shell-level "tabbed queue/lyrics panel wiring" describe below
    // still asserts the shell's own responsibility: that the right child
    // *component* is present/absent.

    // The auto-scroll effect's container *selection* (in-place lyrics panel
    // vs. karaoke-fullscreen browse list) is a pure `resolveLyricsScrollContainer`
    // (lib/lyrics-scroll-container.ts, unit-tested standalone) so the branching
    // logic is covered without going through Angular `viewChild()` at all —
    // this JIT vitest harness doesn't resolve *any* `viewChild()` query
    // (confirmed with a minimal inline-template repro unrelated to now-playing:
    // a bare `<div #ref>` component's own `viewChild<ElementRef>('ref')` stays
    // `undefined` after `detectChanges()`), so a test exercising the real refs
    // end-to-end through this shell can only ever pass in a real browser/e2e.

    it('alternates the line animation class each time activeLine changes', () => {
      const { fixture, playerStub, libraryStub } = setup();
      const component = fixture.componentInstance;
      withSyncedLyrics(playerStub);
      libraryStub.getLyrics.mockReturnValue(
        of({
          plain: null,
          synced: '[00:00.00]a\n[00:05.00]b\n[00:10.00]c',
          source: 'lrclib',
          customized: false,
          updatedAt: 0,
          offsetMs: 0,
        }),
      );
      component.setActivePanel('lyrics');
      fixture.detectChanges();

      const first = component.karaokeLineAnimClass();
      playerStub.currentTime.set(5); // activeLine index 0 -> 1
      fixture.detectChanges();
      const second = component.karaokeLineAnimClass();
      playerStub.currentTime.set(10); // activeLine index 1 -> 2
      fixture.detectChanges();
      const third = component.karaokeLineAnimClass();

      expect(second).not.toBe(first);
      expect(third).not.toBe(second);
    });

    it('toggleKaraokeBrowsing enters browsing mode from auto-follow', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      component.toggleKaraokeFullscreen();
      expect(component.karaokeBrowsing()).toBe(false);

      component.toggleKaraokeBrowsing();

      expect(component.karaokeBrowsing()).toBe(true);
    });

    it('toggleKaraokeBrowsing exits browsing mode back to auto-follow', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      component.toggleKaraokeFullscreen();
      component.onKaraokeInteraction();
      expect(component.karaokeBrowsing()).toBe(true);

      component.toggleKaraokeBrowsing();

      expect(component.karaokeBrowsing()).toBe(false);
    });

    it('renders a visible browse-toggle button in the fullscreen header', () => {
      const { fixture, playerStub } = setup();
      const component = fixture.componentInstance;
      playerStub.currentTrack.set({ id: 's1', title: 'Song', artist: 'Artist' });
      component.toggleKaraokeFullscreen();
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const btn = el.querySelector('[data-testid="karaoke-browse-toggle"]');
      expect(btn).not.toBeNull();
    });

    // "ArrowDown/ArrowUp on the overlay enters browsing mode" moved to
    // now-playing-karaoke-fullscreen.component.spec.ts for the same reason
    // as above — the keydown listener now lives on the extracted child's own
    // template, and its `(interaction)` output crossing back to this shell
    // can't be exercised via a real DOM event dispatch in this harness
    // (confirmed by a minimal repro: an `output()`-based child event bound
    // in a *parent* template via `(event)="…"` never reaches the parent
    // handler here, while `componentInstance.someOutput.subscribe(...)`
    // does — the same class of gap `setInputValue` works around for inputs).
    // `onKaraokeInteraction enters browsing mode` above still covers the
    // shell's own reaction to that call directly.
  });

  describe('active panel (queue vs lyrics)', () => {
    beforeEach(() => localStorage.clear());

    it('persists the active panel choice across construction', () => {
      localStorage.setItem('nicotind:np-active-panel', 'lyrics');
      const fixture = TestBed.createComponent(NowPlayingComponent);
      expect(fixture.componentInstance.activePanel()).toBe('lyrics');
    });

    it('seeds lyricsOpen from a restored lyrics activePanel (issue: lyrics tab restored with lyricsOpen still false)', () => {
      localStorage.setItem('nicotind:np-active-panel', 'lyrics');
      const fixture = TestBed.createComponent(NowPlayingComponent);
      expect(fixture.componentInstance.activePanel()).toBe('lyrics');
      expect(fixture.componentInstance.lyricsOpen()).toBe(true);
    });

    it('leaves lyricsOpen false when the restored activePanel is queue', () => {
      const fixture = TestBed.createComponent(NowPlayingComponent);
      expect(fixture.componentInstance.activePanel()).toBe('queue');
      expect(fixture.componentInstance.lyricsOpen()).toBe(false);
    });

    it('lyricsOpen is derived, so it cannot disagree with the persisted panel', () => {
      // Two independently-writable booleans for one panel is what drifted:
      // entering karaoke fullscreen used to open lyrics by writing lyricsOpen
      // directly, leaving activePanel (the value that gets persisted and
      // restored) saying 'queue' while lyrics were on screen.
      const fixture = TestBed.createComponent(NowPlayingComponent);
      const c = fixture.componentInstance;

      c.toggleKaraokeFullscreen();

      expect(c.lyricsOpen()).toBe(true);
      expect(c.activePanel()).toBe('lyrics');
      expect(JSON.parse(localStorage.getItem('nicotind:np-panel')!).tab).toBe('lyrics');
    });

    it('leaving the lyrics panel exits karaoke fullscreen', () => {
      const fixture = TestBed.createComponent(NowPlayingComponent);
      const c = fixture.componentInstance;

      c.setActivePanel('lyrics');
      c.toggleKaraokeFullscreen();
      expect(c.karaokeFullscreen()).toBe(true);

      // Otherwise the overlay outlives the panel behind it.
      c.setActivePanel('queue');
      expect(c.karaokeFullscreen()).toBe(false);
      expect(c.lyricsOpen()).toBe(false);
    });

    it('setActivePanel updates the signal and persists it', () => {
      const fixture = TestBed.createComponent(NowPlayingComponent);
      fixture.componentInstance.setActivePanel('lyrics');
      expect(fixture.componentInstance.activePanel()).toBe('lyrics');
      expect(JSON.parse(localStorage.getItem('nicotind:np-panel')!)).toEqual({
        v: 1,
        tab: 'lyrics',
        snap: 'rest',
      });
    });

    it('applies and clears a panel request from the Q / Y shortcuts (#1296)', () => {
      const { fixture, playerStub } = setup();
      playerStub.nowPlayingPanelRequest.set('lyrics');
      fixture.detectChanges();
      expect(fixture.componentInstance.activePanel()).toBe('lyrics');
      expect(playerStub.nowPlayingPanelRequest()).toBeNull();
      playerStub.nowPlayingPanelRequest.set('queue');
      fixture.detectChanges();
      expect(fixture.componentInstance.activePanel()).toBe('queue');
    });
  });

  describe('panel snaps (#1679)', () => {
    const pointer = (type: string, clientY: number, t = 0) => {
      const e = new MouseEvent(type, { clientY, button: 0 }) as unknown as PointerEvent;
      Object.defineProperty(e, 'timeStamp', { value: t });
      return e;
    };
    /** jsdom has no layout: stand in for a 400px rise from rest to the top. */
    const geometry = (c: NowPlayingComponent, fullLiftPx = 400) =>
      vi.spyOn(c, 'measurePanelGeometry').mockReturnValue({ fullLiftPx, coverMaxPx: 0 });

    beforeEach(() => localStorage.clear());

    it('rests by default, with the frame where the flow put it', () => {
      const c = setup().fixture.componentInstance;
      expect(c.panelSnap()).toBe('rest');
      expect(c.panelTopPx()).toBe(0);
      expect(c.stageInert()).toBe(false);
    });

    it('a pull up follows the finger, then reaches `full` past the commit distance', () => {
      const c = setup().fixture.componentInstance;
      geometry(c);
      c.onBodyPointerDown(pointer('pointerdown', 500));
      document.dispatchEvent(pointer('pointermove', 400, 500)); // up 100
      expect(c.panelTopPx()).toBe(-100);
      expect(c.stageInert()).toBe(false); // not while the finger is down
      document.dispatchEvent(pointer('pointerup', 400, 1000));
      expect(c.panelSnap()).toBe('full');
      expect(c.panelTopPx()).toBe(-400);
      expect(c.stageInert()).toBe(true);
      expect(JSON.parse(localStorage.getItem('nicotind:np-panel')!).snap).toBe('full');
    });

    it('a short slow pull up springs back to `rest`', () => {
      const c = setup().fixture.componentInstance;
      geometry(c);
      c.onBodyPointerDown(pointer('pointerdown', 500));
      document.dispatchEvent(pointer('pointermove', 450, 500)); // up 50 < 96
      document.dispatchEvent(pointer('pointerup', 450, 1000));
      expect(c.panelSnap()).toBe('rest');
      expect(c.panelTopPx()).toBe(0);
    });

    it('never rises past `full`', () => {
      const c = setup().fixture.componentInstance;
      geometry(c);
      c.onBodyPointerDown(pointer('pointerdown', 900));
      document.dispatchEvent(pointer('pointermove', 0, 500));
      expect(c.panelTopPx()).toBe(-400);
      document.dispatchEvent(pointer('pointerup', 0, 1000));
    });

    it('a pull down from `full` stops at `rest` and never closes the sheet (D2)', () => {
      const { fixture, playerStub } = setup();
      const c = fixture.componentInstance;
      geometry(c);
      c.panelState.set({ tab: 'queue', snap: 'full' });
      c.panelFullLiftPx.set(400);
      const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');
      const { row } = zoneRow();
      c.onBodyPointerDown(pointerOn('pointerdown', 100, row));
      document.dispatchEvent(pointer('pointermove', 900, 500)); // far past rest
      expect(c.dragOffsetPx()).toBe(0);
      expect(c.panelTopPx()).toBe(0);
      document.dispatchEvent(pointer('pointerup', 900, 1000));
      expect(c.panelSnap()).toBe('rest');
      expect(setOpen).not.toHaveBeenCalled();
    });

    it('a pointercancel settles by distance only, so it never flings to `full`', () => {
      const c = setup().fixture.componentInstance;
      geometry(c);
      c.onBodyPointerDown(pointer('pointerdown', 500));
      document.dispatchEvent(pointer('pointermove', 460, 10)); // 40px in 10ms: a flick
      document.dispatchEvent(pointer('pointercancel', 460, 20));
      expect(c.panelSnap()).toBe('rest');
    });

    it('restores `full` from storage, and migrates the pre-#1679 keys to `rest`', () => {
      localStorage.setItem(
        'nicotind:np-panel',
        JSON.stringify({ v: 1, tab: 'lyrics', snap: 'full' }),
      );
      expect(setup().fixture.componentInstance.panelState()).toEqual({
        tab: 'lyrics',
        snap: 'full',
      });
      TestBed.resetTestingModule();
      localStorage.clear();
      localStorage.setItem('nicotind:np-queue-extra', '320');
      expect(setup().fixture.componentInstance.panelState()).toEqual({
        tab: 'queue',
        snap: 'rest',
      });
      expect(localStorage.getItem('nicotind:np-queue-extra')).toBeNull();
    });

    describe('discrete events (D4)', () => {
      it('tapping the active tab toggles `rest` ↔ `full`; another tab switches and keeps the snap', () => {
        const c = setup().fixture.componentInstance;
        geometry(c);
        c.onTabSelected('queue');
        expect(c.panelState()).toEqual({ tab: 'queue', snap: 'full' });
        c.onTabSelected('lyrics');
        expect(c.panelState()).toEqual({ tab: 'lyrics', snap: 'full' });
        c.onTabSelected('lyrics');
        expect(c.panelState()).toEqual({ tab: 'lyrics', snap: 'rest' });
      });

      it('the notch toggles, but not with the click a drag leaves behind', () => {
        const c = setup().fixture.componentInstance;
        geometry(c);
        c.onNotchClick();
        expect(c.panelSnap()).toBe('full');
        const { row } = zoneRow();
        c.onBodyPointerDown(pointerOn('pointerdown', 100, row));
        document.dispatchEvent(pointer('pointermove', 300, 500));
        document.dispatchEvent(pointer('pointerup', 300, 1000)); // back to rest
        expect(c.panelSnap()).toBe('rest');
        c.onNotchClick(); // the trailing click of that drag
        expect(c.panelSnap()).toBe('rest');
      });

      it.each([
        ['Enter', 'rest', 'full'],
        [' ', 'full', 'rest'],
        ['ArrowUp', 'rest', 'full'],
        ['ArrowDown', 'full', 'rest'],
        ['ArrowDown', 'rest', 'rest'],
      ] as const)('notch key %j from %s lands on %s', (key, from, to) => {
        const c = setup().fixture.componentInstance;
        geometry(c);
        c.panelState.set({ tab: 'queue', snap: from });
        const e = new KeyboardEvent('keydown', { key, cancelable: true });
        c.onNotchKeydown(e);
        expect(c.panelSnap()).toBe(to);
        expect(e.defaultPrevented).toBe(true);
      });

      it('Back brings a `full` panel to `rest` before it closes the sheet', () => {
        const { fixture, playerStub } = setup();
        const c = fixture.componentInstance;
        playerStub.nowPlayingOpen.set(true);
        c.panelState.set({ tab: 'queue', snap: 'full' });
        const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');
        const back = TestBed.inject(BackButtonService);
        expect(back.stack.handleBack()).toBe(true);
        expect(c.panelSnap()).toBe('rest');
        expect(setOpen).not.toHaveBeenCalled();
        expect(back.stack.handleBack()).toBe(true);
        expect(setOpen).toHaveBeenCalledWith(false);
      });

      it('karaoke is Lyrics at full: in by the tab or the notch, out by Back (#1680)', () => {
        const { fixture, playerStub } = setup();
        const c = fixture.componentInstance;
        geometry(c);
        playerStub.nowPlayingOpen.set(true);
        c.onTabSelected('lyrics'); // switch, at rest
        expect(c.karaokeFullscreen()).toBe(false);
        c.onTabSelected('lyrics'); // the active tab: full
        expect(c.karaokeFullscreen()).toBe(true);
        c.onNotchClick(); // back to rest
        expect(c.karaokeFullscreen()).toBe(false);
        c.toggleKaraokeFullscreen(); // the lyrics panel's expand button
        expect(c.panelState()).toEqual({ tab: 'lyrics', snap: 'full' });
        const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');
        const back = TestBed.inject(BackButtonService);
        expect(back.stack.handleBack()).toBe(true);
        expect(c.karaokeFullscreen()).toBe(false);
        expect(setOpen).not.toHaveBeenCalled();
      });

      it('the Queue tab from karaoke shows the queue at full, not karaoke', () => {
        const c = setup().fixture.componentInstance;
        geometry(c);
        c.panelState.set({ tab: 'lyrics', snap: 'full' });
        c.onTabSelected('queue');
        expect(c.panelState()).toEqual({ tab: 'queue', snap: 'full' });
        expect(c.karaokeFullscreen()).toBe(false);
      });

      it('restores karaoke from storage, so the next open lands in it', () => {
        localStorage.setItem(
          'nicotind:np-panel',
          JSON.stringify({ v: 1, tab: 'lyrics', snap: 'full' }),
        );
        expect(setup().fixture.componentInstance.karaokeFullscreen()).toBe(true);
      });

      it('at lg Lyrics still reaches karaoke, which covers the sheet at every width', () => {
        (window as { matchMedia?: unknown }).matchMedia = (q: string) => ({
          matches: q.includes('1024px'),
        });
        try {
          const c = setup().fixture.componentInstance;
          c.onTabSelected('lyrics');
          c.onTabSelected('lyrics');
          expect(c.karaokeFullscreen()).toBe(true);
        } finally {
          delete (window as { matchMedia?: unknown }).matchMedia;
        }
      });

      it('at lg the active tab is a no-op: the side column has no `full` (§5)', () => {
        (window as { matchMedia?: unknown }).matchMedia = (q: string) => ({
          matches: q.includes('1024px'),
        });
        try {
          const c = setup().fixture.componentInstance;
          c.onTabSelected('queue');
          expect(c.panelState().snap).toBe('rest');
        } finally {
          delete (window as { matchMedia?: unknown }).matchMedia;
        }
      });
    });

    function zoneRow() {
      const zone = document.createElement('div');
      zone.setAttribute('data-np-zone', 'panel');
      const row = document.createElement('div');
      zone.appendChild(row);
      document.body.appendChild(zone);
      return { zone, row };
    }
    function pointerOn(type: string, clientY: number, target: Element) {
      const e = pointer(type, clientY);
      Object.defineProperty(e, 'target', { value: target });
      return e;
    }
    afterEach(() => document.querySelectorAll('[data-np-zone]').forEach((n) => n.remove()));
  });

  describe('a registered third tab needs no gesture code (#1681)', () => {
    const tabs = () =>
      setup([{ provide: PLAYER_PANEL_TABS, useValue: [...DEFAULT_PLAYER_PANEL_TABS, NOTES_TAB] }]);
    const pointer = (type: string, clientY: number, t = 0, target?: Element) => {
      const e = new MouseEvent(type, { clientY, button: 0 }) as unknown as PointerEvent;
      Object.defineProperty(e, 'timeStamp', { value: t });
      if (target) Object.defineProperty(e, 'target', { value: target });
      return e;
    };

    beforeEach(() => localStorage.clear());

    it('appears in the strip and renders its own body', () => {
      const { fixture, playerStub } = tabs();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      expect(fixture.componentInstance.panelTabs.map((t) => t.id)).toEqual([
        'queue',
        'lyrics',
        'notes',
      ]);
      fixture.componentInstance.onTabSelected('notes');
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="fake-notes-body"]')).not.toBeNull();
      expect(el.querySelector('app-now-playing-queue-panel')).toBeNull();
    });

    it('is driven through every snap by the shell: tab, notch, pull, Back', () => {
      const { fixture, playerStub } = tabs();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      playerStub.nowPlayingOpen.set(true);
      fixture.detectChanges();
      const c = fixture.componentInstance;
      vi.spyOn(c, 'measurePanelGeometry').mockReturnValue({ fullLiftPx: 400, coverMaxPx: 0 });

      c.onTabSelected('notes');
      c.onTabSelected('notes'); // the active tab: full
      expect(c.panelState()).toEqual({ tab: 'notes', snap: 'full' });
      expect(c.showCompactTransport()).toBe(false); // chrome: 'own'
      expect(c.karaokeFullscreen()).toBe(false);
      c.onNotchClick();
      expect(c.panelSnap()).toBe('rest');

      // A pull from inside its body: the frame owns it.
      fixture.detectChanges();
      const body = fixture.nativeElement.querySelector('[data-testid="fake-notes-body"]');
      c.onBodyPointerDown(pointer('pointerdown', 500, 0, body));
      document.dispatchEvent(pointer('pointermove', 300, 500));
      document.dispatchEvent(pointer('pointerup', 300, 1000));
      expect(c.panelSnap()).toBe('full');

      expect(TestBed.inject(BackButtonService).stack.handleBack()).toBe(true);
      expect(c.panelSnap()).toBe('rest');
      // Persisted by id, like the built-ins.
      expect(JSON.parse(localStorage.getItem('nicotind:np-panel')!).tab).toBe('notes');
    });

    it('a stored tab that is no longer registered falls back to the first one', () => {
      localStorage.setItem(
        'nicotind:np-panel',
        JSON.stringify({ v: 1, tab: 'notes', snap: 'full' }),
      );
      expect(setup().fixture.componentInstance.panelState()).toEqual({
        tab: 'queue',
        snap: 'full',
      });
    });
  });

  describe('hoisted resize handle (shell-owned)', () => {
    // The handle used to live inside the queue panel, below the Queue/Lyrics tab
    // bar — so it vanished whenever the Lyrics tab was active and read as "lost".
    // It is now owned by the shell, above the tabs, working for both panels.
    // Bubbling, like a real pointerdown: the notch is served by the sheet
    // root's gesture, not a handler of its own.
    const pointer = (type: string, clientY: number, button = 0) =>
      new MouseEvent(type, { clientY, button, bubbles: true }) as unknown as PointerEvent;

    function setupWithTrack() {
      const ctx = setup();
      ctx.playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      ctx.fixture.detectChanges();
      return ctx;
    }

    beforeEach(() => localStorage.clear());

    it('renders the handle in the shell, outside the queue panel and before the tabs', () => {
      const { fixture } = setupWithTrack();
      const el: HTMLElement = fixture.nativeElement;
      const handle = el.querySelector('[data-testid="now-playing-queue-resize"]')!;
      expect(handle).not.toBeNull();
      expect(handle.closest('app-now-playing-queue-panel')).toBeNull();
      const tabs = el.querySelector('app-now-playing-panel-tabs')!;
      expect(handle.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('stays available on the Lyrics tab', () => {
      const { fixture } = setupWithTrack();
      fixture.componentInstance.setActivePanel('lyrics');
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('[data-testid="now-playing-queue-resize"]'),
      ).not.toBeNull();
    });

    it('drives the panel pull from the template wiring', () => {
      const { fixture } = setupWithTrack();
      vi.spyOn(fixture.componentInstance, 'measurePanelGeometry').mockReturnValue({
        fullLiftPx: 400,
        coverMaxPx: 0,
      });
      const handle: HTMLElement = fixture.nativeElement.querySelector(
        '[data-testid="now-playing-queue-resize"]',
      )!;
      handle.dispatchEvent(pointer('pointerdown', 300));
      document.dispatchEvent(pointer('pointermove', 200)); // up 100px
      expect(fixture.componentInstance.panelTopPx()).toBe(-100);
      document.dispatchEvent(pointer('pointerup', 200));
    });

    it('is an accessible toggle for the panel it rides on', () => {
      const { fixture } = setupWithTrack();
      const handle: HTMLElement = fixture.nativeElement.querySelector(
        '[data-testid="now-playing-queue-resize"]',
      )!;
      expect(handle.getAttribute('role')).toBe('button');
      expect(handle.getAttribute('tabindex')).toBe('0');
      expect(handle.getAttribute('aria-controls')).toBe('np-panel-frame');
      expect(handle.getAttribute('aria-expanded')).toBe('false');
      expect(handle.closest('#np-panel-frame')).not.toBeNull();
      fixture.componentInstance.panelState.set({ tab: 'queue', snap: 'full' });
      fixture.detectChanges();
      expect(handle.getAttribute('aria-expanded')).toBe('true');
    });

    it('a full Queue keeps play/pause and next above the list, and the stage leaves the tab order', () => {
      const { fixture } = setupWithTrack();
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('[data-testid="now-playing-compact-transport"]')).toBeNull();
      fixture.componentInstance.panelState.set({ tab: 'queue', snap: 'full' });
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="now-playing-compact-transport"]')).not.toBeNull();
      expect(el.querySelector('app-now-playing-header')!.hasAttribute('inert')).toBe(true);
      expect(el.querySelector('[data-testid="now-playing-panel"]')!.hasAttribute('inert')).toBe(
        false,
      );
      fixture.componentInstance.panelState.set({ tab: 'lyrics', snap: 'full' });
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="now-playing-compact-transport"]')).toBeNull();
    });

    it('stays mounted under karaoke, which covers it (#1680)', () => {
      const { fixture } = setupWithTrack();
      fixture.componentInstance.toggleKaraokeFullscreen();
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('[data-testid="now-playing-queue-resize"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="karaoke-zone"]')!.getAttribute('data-np-zone')).toBe(
        'panel',
      );
    });
  });

  describe('notch / safe-area clearance', () => {
    // The now-playing sheet is fixed inset-0 over a viewport-fit=cover page, so
    // on notched iPhones the grab pill + close chevron sit right under the
    // hardware cutout. The header must pad its top by env(safe-area-inset-top)
    // so the dismiss affordance stays visible/tappable; otherwise the user
    // can't close the sheet (regression: iPhone 13 Pro PWA).
    it('pads the drag-handle header with env(safe-area-inset-top)', () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      fixture.detectChanges();

      // The drag-handle header is the touch-none element that pads its top
      // with env(safe-area-inset-top) to drop below the iPhone hardware notch.
      const candidate = Array.from(
        fixture.nativeElement.querySelectorAll('[class*="safe-area-inset-top"]'),
      ).find((el) => (el as HTMLElement).classList.contains('touch-none'));

      expect(candidate).toBeTruthy();
      expect((candidate as HTMLElement).className).toContain('safe-area-inset-top');
    });
  });

  describe('queue D-pad navigation', () => {
    // Each row is now its own nested `axis="horizontal"` group of
    // [jump, remove] (issue #356 — Remove is D-pad reachable via ArrowRight),
    // so `[appTvNavItem]` under the outer rows group now matches 2 elements
    // per row, not 1. `.jump`/`.remove`-style structure isn't in the DOM
    // (there's no such class); use `[data-testid="queue-remove"]` and "the
    // other button in the row" to distinguish them.
    function queueRows(fixture: { nativeElement: HTMLElement }) {
      const outerGroup = fixture.nativeElement.querySelector(
        '[data-testid="now-playing-queue"] [appTvNavGroup]',
      )!;
      const rowGroups: HTMLElement[] = Array.from(outerGroup.querySelectorAll('[appTvNavGroup]'));
      return rowGroups.map((row) => ({
        jump: row.querySelector('[appTvNavItem]:not([data-testid="queue-remove"])') as HTMLElement,
        remove: row.querySelector('[data-testid="queue-remove"]') as HTMLElement,
      }));
    }

    it('renders the queue list as a rows group of nested [jump, remove] row groups', () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: 'now', title: 'Now Playing', artist: 'A' });
      playerStub.queue.set([
        { id: 't1', title: 'One', artist: 'A' },
        { id: 't2', title: 'Two', artist: 'A' },
      ]);
      fixture.detectChanges();

      const rows = queueRows(fixture);
      expect(rows.length).toBe(2);
      expect(rows[0]!.jump).toBeTruthy();
      expect(rows[0]!.remove).toBeTruthy();
    });

    // Phase 1/2's flagship consumer, re-asserted behaviorally after items
    // moved from an @ContentChildren query to DI self-registration: this group
    // has no component boundary, so its behaviour must be unchanged. Now
    // exercises the nested two-axis model (issue #356) instead of a flat list.
    it("ArrowDown moves focus to the next row's jump button", () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: 'now', title: 'Now Playing', artist: 'A' });
      playerStub.queue.set([
        { id: 't1', title: 'One', artist: 'A' },
        { id: 't2', title: 'Two', artist: 'A' },
      ]);
      fixture.detectChanges();

      const rows = queueRows(fixture);
      // Since the sheet gained a ROOT nav group (issue #389) the single Tab
      // stop belongs to its first entry (the header close button), so every
      // queue item starts at -1; focusing a row re-syncs the whole chain.
      expect(rows[0]!.jump.getAttribute('tabindex')).toBe('-1');
      expect(rows[1]!.jump.getAttribute('tabindex')).toBe('-1');
      rows[0]!.jump.focus();
      rows[0]!.jump.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
      fixture.detectChanges();
      expect(document.activeElement).toBe(rows[1]!.jump);
      expect(rows[1]!.jump.getAttribute('tabindex')).toBe('0');
    });

    it("ArrowRight from the jump button reaches the row's Remove button (issue #356)", () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: 'now', title: 'Now Playing', artist: 'A' });
      playerStub.queue.set([{ id: 't1', title: 'One', artist: 'A' }]);
      fixture.detectChanges();

      const rows = queueRows(fixture);
      rows[0]!.jump.focus();
      rows[0]!.jump.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
      );
      fixture.detectChanges();
      expect(document.activeElement).toBe(rows[0]!.remove);
    });
  });

  describe('tabbed queue/lyrics panel wiring', () => {
    beforeEach(() => localStorage.clear());

    // The tab buttons themselves route through `app-now-playing-panel-tabs`'s
    // `(panelSelected)` output — its own spec covers that a click emits the
    // right value (`now-playing-panel-tabs.component.spec.ts`, direct
    // `.subscribe()`, since the JIT vitest harness doesn't propagate a
    // template `(event)="…"` binding across a *nested* component boundary;
    // see src/testing/signal-input.ts's documented input-side version of the
    // same gap). These shell-level tests drive `setActivePanel` directly
    // (exactly what that output binding calls) to assert the shell's own
    // responsibility: swapping which child renders.
    it('shows the queue panel by default and switches to lyrics on tab select', () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-now-playing-queue-panel')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('app-now-playing-lyrics-panel')).toBeNull();

      fixture.componentInstance.setActivePanel('lyrics');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-now-playing-lyrics-panel')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('app-now-playing-queue-panel')).toBeNull();
    });

    it('shows karaoke over the lyrics panel when Lyrics is at full (#1680)', () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      fixture.detectChanges();
      fixture.componentInstance.panelState.set({ tab: 'lyrics', snap: 'full' });
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('app-now-playing-karaoke-fullscreen'),
      ).toBeTruthy();
      // The panel stays mounted underneath, so leaving karaoke is a move, not a remount.
      expect(fixture.nativeElement.querySelector('app-now-playing-lyrics-panel')).toBeTruthy();
    });

    it('returns to the queue view when the Queue tab is selected after Lyrics', () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      fixture.detectChanges();

      fixture.componentInstance.setActivePanel('lyrics');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-now-playing-lyrics-panel')).toBeTruthy();

      fixture.componentInstance.setActivePanel('queue');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-now-playing-queue-panel')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('app-now-playing-lyrics-panel')).toBeNull();
    });
  });

  describe('sheet body gesture (mode table)', () => {
    // Stamped so the flick velocity is deterministic (jsdom stamps events at
    // creation; two in one tick would read as a flick).
    const pointer = (
      type: string,
      clientY: number,
      opts: { t?: number; target?: Element; clientX?: number; button?: number } = {},
    ) => {
      const e = new MouseEvent(type, {
        clientY,
        clientX: opts.clientX ?? 0,
        button: opts.button ?? 0,
      }) as unknown as PointerEvent;
      Object.defineProperty(e, 'timeStamp', { value: opts.t ?? 0 });
      if (opts.target) Object.defineProperty(e, 'target', { value: opts.target });
      return e;
    };
    const move = (y: number, t = 500) => document.dispatchEvent(pointer('pointermove', y, { t }));
    const up = (y: number, t = 1000) => document.dispatchEvent(pointer('pointerup', y, { t }));

    /** A panel zone with a scroller inside, as the tabs+panel wrapper renders. */
    function panelZone(scrollTop: number) {
      const zone = document.createElement('div');
      zone.setAttribute('data-np-zone', 'panel');
      const scroller = document.createElement('div');
      scroller.style.overflowY = 'auto';
      Object.defineProperty(scroller, 'scrollTop', { value: scrollTop, configurable: true });
      const row = document.createElement('div');
      zone.appendChild(scroller);
      scroller.appendChild(row);
      document.body.appendChild(zone);
      return { zone, row };
    }

    afterEach(() => {
      document.querySelectorAll('[data-np-zone]').forEach((n) => n.remove());
      delete (window as { matchMedia?: unknown }).matchMedia;
    });

    it('stage + down: follows the finger and closes past the threshold', () => {
      const { fixture, playerStub } = setup();
      const component = fixture.componentInstance;
      const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');

      component.onBodyPointerDown(pointer('pointerdown', 100));
      expect(component.dragging()).toBe(true);
      move(280); // delta 180 > 120 threshold
      expect(component.dragOffsetPx()).toBe(180);
      expect(component.resizingQueue()).toBe(false);

      up(280);
      expect(setOpen).toHaveBeenCalledWith(false);
      expect(component.dragOffsetPx()).toBe(0);
      expect(component.dragging()).toBe(false);
    });

    it('snaps back without closing for a short, slow drag', () => {
      const { fixture, playerStub } = setup();
      const component = fixture.componentInstance;
      const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');

      component.onBodyPointerDown(pointer('pointerdown', 100));
      move(150);
      up(150);

      expect(setOpen).not.toHaveBeenCalled();
      expect(component.dragOffsetPx()).toBe(0);
    });

    it('a dismiss commit ticks `commit` once; a snap-back is silent (#1659)', () => {
      vi.mocked(haptic).mockClear();
      const { fixture } = setup();
      const component = fixture.componentInstance;
      component.onBodyPointerDown(pointer('pointerdown', 100));
      move(150);
      up(150);
      expect(haptic).not.toHaveBeenCalled();
      component.onBodyPointerDown(pointer('pointerdown', 100));
      move(280);
      up(280);
      expect(haptic).toHaveBeenCalledExactlyOnceWith('commit');
    });

    it('a short but fast flick down closes', () => {
      const { fixture, playerStub } = setup();
      const component = fixture.componentInstance;
      const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');

      component.onBodyPointerDown(pointer('pointerdown', 100));
      move(140, 20); // 40px in 20ms = 2 px/ms
      up(140, 20);

      expect(setOpen).toHaveBeenCalledWith(false);
    });

    it('closes on pointercancel past the threshold (touch may never deliver pointerup)', () => {
      const { fixture, playerStub } = setup();
      const component = fixture.componentInstance;
      const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');

      component.onBodyPointerDown(pointer('pointerdown', 100));
      move(280);
      document.dispatchEvent(pointer('pointercancel', 280, { t: 1000 }));

      expect(setOpen).toHaveBeenCalledWith(false);
      expect(component.dragOffsetPx()).toBe(0);
    });

    /** jsdom has no layout: a 400px rise from rest to the top. */
    const geometry = (c: NowPlayingComponent) =>
      vi.spyOn(c, 'measurePanelGeometry').mockReturnValue({ fullLiftPx: 400, coverMaxPx: 0 });

    it('stage + up: pulls the panel from anywhere, not just the notch', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      geometry(component);

      component.onBodyPointerDown(pointer('pointerdown', 400));
      move(300); // up 100
      expect(component.panelTopPx()).toBe(-100);
      expect(component.resizingQueue()).toBe(true);
      expect(component.dragOffsetPx()).toBe(0);
      up(300);
      expect(component.panelSnap()).toBe('full');
      expect(component.resizingQueue()).toBe(false);
    });

    it('panel + down with the list scrolled: released to native scrolling', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      geometry(component);
      const { row } = panelZone(40);

      component.onBodyPointerDown(pointer('pointerdown', 100, { target: row }));
      move(200);
      expect(component.dragging()).toBe(false);
      expect(component.dragOffsetPx()).toBe(0);
      expect(component.panelTopPx()).toBe(0);
    });

    it('panel + down at the top from `rest`: one pull continues into the dismiss (D2)', () => {
      const { fixture, playerStub } = setup();
      const component = fixture.componentInstance;
      geometry(component);
      const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');
      const { row } = panelZone(0);

      component.onBodyPointerDown(pointer('pointerdown', 100, { target: row }));
      move(150);
      expect(component.dragOffsetPx()).toBe(50);
      expect(component.resizingQueue()).toBe(true);
      up(150); // 50 < 120, slow: springs back to rest
      expect(setOpen).not.toHaveBeenCalled();
      expect(component.dragOffsetPx()).toBe(0);
      expect(component.panelSnap()).toBe('rest');

      component.onBodyPointerDown(pointer('pointerdown', 100, { target: row }));
      move(300);
      up(300); // 200 past rest: closes
      expect(setOpen).toHaveBeenCalledWith(false);
    });

    it('panel + up at `rest`: pulls the panel even from inside the scroller', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      geometry(component);
      const { row } = panelZone(40);

      component.onBodyPointerDown(pointer('pointerdown', 300, { target: row }));
      move(250);
      expect(component.panelTopPx()).toBe(-50);
      up(250);
    });

    it('panel + up at `full`: released so the list scrolls', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      geometry(component);
      component.panelState.set({ tab: 'queue', snap: 'full' });
      const { row } = panelZone(0);

      component.onBodyPointerDown(pointer('pointerdown', 300, { target: row }));
      move(250);
      expect(component.dragging()).toBe(false);
      expect(component.panelSnap()).toBe('full');
    });

    it('at lg (side-panel layout) an up-swipe is released and a down-swipe dismisses', () => {
      (window as { matchMedia?: unknown }).matchMedia = (q: string) => ({
        matches: q.includes('1024px'),
      });
      const { fixture } = setup();
      const component = fixture.componentInstance;

      component.onBodyPointerDown(pointer('pointerdown', 300));
      move(200);
      expect(component.dragging()).toBe(false);
      expect(component.panelTopPx()).toBe(0);

      component.onBodyPointerDown(pointer('pointerdown', 100));
      move(200);
      expect(component.dragOffsetPx()).toBe(100);
      up(200);
    });

    it.each([
      ['a button', () => document.createElement('button')],
      ['a link', () => document.createElement('a')],
      [
        'the seek bar',
        () => {
          const el = document.createElement('div');
          el.setAttribute('data-seek', '');
          return el;
        },
      ],
      [
        'a menu panel',
        () => {
          const menu = document.createElement('app-menu-panel');
          const inner = document.createElement('div');
          menu.appendChild(inner);
          return inner;
        },
      ],
      [
        'a draggable queue row',
        () => {
          const row = document.createElement('li');
          row.setAttribute('draggable', 'true');
          const inner = document.createElement('span');
          row.appendChild(inner);
          return inner;
        },
      ],
      [
        'a queue row, which owns its own swipe and long-press gestures',
        () => {
          const row = document.createElement('div');
          row.setAttribute('data-np-no-swipe', '');
          const inner = document.createElement('span');
          row.appendChild(inner);
          return inner;
        },
      ],
    ])('never starts from %s', (_label, make) => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      component.onBodyPointerDown(pointer('pointerdown', 100, { target: make() }));
      expect(component.dragging()).toBe(false);
    });

    it('in karaoke, a pull down on its zone brings Lyrics back to rest (#1680)', () => {
      const { fixture, playerStub } = setup();
      const component = fixture.componentInstance;
      geometry(component);
      component.panelState.set({ tab: 'lyrics', snap: 'full' });
      component.panelFullLiftPx.set(400);
      const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');
      const { row } = panelZone(0); // the karaoke wrapper is a panel zone

      component.onBodyPointerDown(pointer('pointerdown', 100, { target: row }));
      move(250);
      expect(component.karaokeOffsetPx()).toBe(150); // it rides the finger
      expect(component.karaokeBrowsing()).toBe(false); // an owned pull is not a browse
      up(250);
      expect(component.karaokeFullscreen()).toBe(false);
      expect(component.panelState()).toEqual({ tab: 'lyrics', snap: 'rest' });
      expect(setOpen).not.toHaveBeenCalled();
    });

    it('in karaoke, a swipe the panel does not own browses the lyrics', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      geometry(component);
      component.panelState.set({ tab: 'lyrics', snap: 'full' });
      const { row } = panelZone(0);
      component.onBodyPointerDown(pointer('pointerdown', 300, { target: row }));
      move(200); // up at full: released to native scroll
      expect(component.dragging()).toBe(false);
      expect(component.karaokeBrowsing()).toBe(true);
    });

    it('beside the side column, karaoke keeps no pull: ✕ and Back close it', () => {
      (window as { matchMedia?: unknown }).matchMedia = (q: string) => ({
        matches: q.includes('1024px'),
      });
      const { fixture } = setup();
      const component = fixture.componentInstance;
      component.panelState.set({ tab: 'lyrics', snap: 'full' });
      expect(component.karaokeFullscreen()).toBe(true);
      component.onBodyPointerDown(pointer('pointerdown', 100));
      expect(component.dragging()).toBe(false);
    });

    it('ignores non-primary buttons', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      component.onBodyPointerDown(pointer('pointerdown', 100, { button: 2 }));
      expect(component.dragging()).toBe(false);
    });

    it('the resize notch routes into the same gesture', () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      fixture.detectChanges();
      const spy = vi.spyOn(fixture.componentInstance, 'onBodyPointerDown');
      const el: HTMLElement = fixture.nativeElement;
      el.querySelector('[data-testid="now-playing-queue-resize"]')!.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true }),
      );
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  describe('swipe the sheet to skip (#1297)', () => {
    const pointer = (type: string, clientX: number, clientY: number, t = 0, target?: Element) => {
      const e = new MouseEvent(type, { clientX, clientY, button: 0 }) as unknown as PointerEvent;
      Object.defineProperty(e, 'timeStamp', { value: t });
      if (target) Object.defineProperty(e, 'target', { value: target });
      return e;
    };
    function cover(): Element {
      const box = document.createElement('div');
      box.setAttribute('data-np-cover', '');
      const img = document.createElement('img');
      box.appendChild(img);
      return img;
    }
    function skipSetup() {
      const ctx = setup();
      const playNext = vi.fn();
      const playPrev = vi.fn();
      Object.assign(ctx.playerStub, { playNext, playPrev });
      return { ...ctx, playNext, playPrev, component: ctx.fixture.componentInstance };
    }
    const drag = (x0: number, x1: number, y = 100, target = cover()) => {
      const { component } = current!;
      component.onBodyPointerDown(pointer('pointerdown', x0, y, 0, target));
      document.dispatchEvent(pointer('pointermove', x1, y + 2, 500));
      document.dispatchEvent(pointer('pointerup', x1, y + 2, 1000));
    };
    let current: ReturnType<typeof skipSetup> | null = null;

    it('a leftward swipe past the threshold plays the next track', () => {
      current = skipSetup();
      drag(300, 150);
      expect(current.playNext).toHaveBeenCalledTimes(1);
      expect(current.playPrev).not.toHaveBeenCalled();
      expect(current.component.coverSwipeOffsetPx()).toBe(0);
    });

    it('a rightward swipe plays the previous track', () => {
      current = skipSetup();
      drag(100, 250);
      expect(current.playPrev).toHaveBeenCalledTimes(1);
      expect(current.playNext).not.toHaveBeenCalled();
    });

    it('a short slow swipe springs back without skipping', () => {
      current = skipSetup();
      drag(300, 260);
      expect(current.playNext).not.toHaveBeenCalled();
      expect(current.playPrev).not.toHaveBeenCalled();
    });

    it('a committed skip ticks `commit` once — not also the button `tap` (#1659)', () => {
      vi.mocked(haptic).mockClear();
      current = skipSetup();
      drag(300, 260);
      expect(haptic).not.toHaveBeenCalled();
      drag(300, 150);
      expect(current.playNext).toHaveBeenCalledTimes(1);
      expect(haptic).toHaveBeenCalledExactlyOnceWith('commit');
    });

    it('drives a remote device exactly like the ⏭ button', () => {
      current = skipSetup();
      const send = vi.spyOn(TestBed.inject(PlaybackWsService), 'sendCommand');
      current.remoteStub.isActiveDevice.set(false);
      drag(300, 150);
      expect(send).toHaveBeenCalledWith('NEXT');
      expect(current.playNext).not.toHaveBeenCalled();
    });

    describe('neighbour slivers (#1652)', () => {
      function sliverSetup() {
        current = skipSetup();
        const { playerStub, fixture } = current;
        playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
        playerStub.queue.set([{ id: '2', title: 'Next', artist: 'B' }]);
        (playerStub.history as ReturnType<typeof signal<unknown[]>>).set([
          { id: '0', title: 'Prev', artist: 'C' },
        ]);
        fixture.detectChanges();
        const el: HTMLElement = fixture.nativeElement;
        const q = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
        // The nested output does not land under the JIT harness (docs/web-ui.md),
        // so the sheet's binding is driven directly; the click itself is e2e
        // (mobile-ux.spec.ts "neighbour carousel").
        const art = fixture.debugElement.query((d) => d.name === 'app-now-playing-cover-art');
        const tap = (direction: 'next' | 'prev') =>
          art.triggerEventHandler('skipRequested', direction);
        return { ...current, q, tap };
      }

      it('a tap skips that way, through the same path as ⏭/⏮', () => {
        const { q, tap, component, playNext, playPrev } = sliverSetup();
        const next = q('now-playing-cover-next')!;
        component.onBodyPointerDown(pointer('pointerdown', 300, 100, 0, next));
        document.dispatchEvent(pointer('pointerup', 300, 100, 50));
        tap('next');
        expect(playNext).toHaveBeenCalledTimes(1);
        component.onBodyPointerDown(
          pointer('pointerdown', 10, 100, 2000, q('now-playing-cover-prev')!),
        );
        document.dispatchEvent(pointer('pointerup', 10, 100, 2050));
        tap('prev');
        expect(playPrev).toHaveBeenCalledTimes(1);
      });

      it('a sideways drag that starts on a sliver skips, and its trailing click does not skip again', () => {
        const { q, tap, component, playNext, playPrev } = sliverSetup();
        const next = q('now-playing-cover-next')!;
        component.onBodyPointerDown(pointer('pointerdown', 300, 100, 0, next));
        document.dispatchEvent(pointer('pointermove', 240, 102, 500));
        expect(component.coverSwipeOffsetPx()).toBe(-60);
        document.dispatchEvent(pointer('pointermove', 150, 102, 600));
        document.dispatchEvent(pointer('pointerup', 150, 102, 1000));
        expect(playNext).toHaveBeenCalledTimes(1);
        tap('next');
        expect(playNext).toHaveBeenCalledTimes(1);
        expect(playPrev).not.toHaveBeenCalled();
      });

      it('a downward drag that starts on a sliver moves the sheet and dismisses it, never skipping', () => {
        const { q, tap, component, playerStub, playNext } = sliverSetup();
        const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');
        component.onBodyPointerDown(
          pointer('pointerdown', 300, 100, 0, q('now-playing-cover-next')!),
        );
        document.dispatchEvent(pointer('pointermove', 302, 160, 500));
        expect(component.dragOffsetPx()).toBeGreaterThan(0);
        document.dispatchEvent(pointer('pointermove', 302, 300, 600));
        document.dispatchEvent(pointer('pointerup', 302, 300, 1000));
        expect(setOpen).toHaveBeenCalledWith(false);
        tap('next');
        expect(playNext).not.toHaveBeenCalled();
      });

      it('while controlling another device, the slivers are switched off (the output is not mirrored)', () => {
        const { remoteStub, fixture, component } = sliverSetup();
        const art = fixture.debugElement.query((d) => d.name === 'app-now-playing-cover-art');
        // The nested input does not land under the JIT harness (see above), so
        // this pins the value the sheet binds; the child spec pins what an off
        // input renders (none).
        expect(art.properties['showNeighbours']).toBe(true);
        remoteStub.sessionControllable.set(true);
        remoteStub.isActiveDevice.set(false);
        fixture.detectChanges();
        expect(component.drivesLocalPlayer()).toBe(false);
        expect(art.properties['showNeighbours']).toBe(false);
        // A playing-alone device (no controllable session) still shows them.
        remoteStub.sessionControllable.set(false);
        fixture.detectChanges();
        expect(art.properties['showNeighbours']).toBe(true);
      });
    });

    it('the cover offset follows the finger and resets on release', () => {
      current = skipSetup();
      current.component.onBodyPointerDown(pointer('pointerdown', 300, 100, 0, cover()));
      document.dispatchEvent(pointer('pointermove', 240, 100, 500));
      expect(current.component.coverSwipeOffsetPx()).toBe(-60);
      expect(current.component.coverSwiping()).toBe(true);
      document.dispatchEvent(pointer('pointerup', 240, 100, 1000));
      expect(current.component.coverSwipeOffsetPx()).toBe(0);
    });

    it('a sideways drag beside the cover, on the sheet background, skips too', () => {
      current = skipSetup();
      drag(300, 100, 100, document.createElement('div'));
      expect(current.playNext).toHaveBeenCalledTimes(1);
    });

    it('a sideways drag inside the scrolling panel skips nothing', () => {
      current = skipSetup();
      const zone = document.createElement('div');
      zone.setAttribute('data-np-zone', 'panel');
      const row = document.createElement('span');
      zone.appendChild(row);
      drag(300, 100, 100, row);
      expect(current.playNext).not.toHaveBeenCalled();
    });

    it('marks the sheet touch-pan-y so the browser never claims a sideways pan', () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      fixture.detectChanges();
      const root = (fixture.nativeElement as HTMLElement).querySelector('.fixed.inset-0')!;
      expect(root.classList.contains('touch-pan-y')).toBe(true);
    });

    it('a vertical drag on the cover still dismisses and never skips', () => {
      current = skipSetup();
      const setOpen = vi.spyOn(current.playerStub, 'setNowPlayingOpen');
      current.component.onBodyPointerDown(pointer('pointerdown', 200, 100, 0, cover()));
      document.dispatchEvent(pointer('pointermove', 190, 280, 500));
      expect(current.component.coverSwipeOffsetPx()).toBe(0);
      document.dispatchEvent(pointer('pointerup', 190, 280, 1000));
      expect(setOpen).toHaveBeenCalledWith(false);
      expect(current.playNext).not.toHaveBeenCalled();
      expect(current.playPrev).not.toHaveBeenCalled();
    });

    it('a sideways swipe on the cover does not also move the sheet', () => {
      current = skipSetup();
      const setOpen = vi.spyOn(current.playerStub, 'setNowPlayingOpen');
      current.component.onBodyPointerDown(pointer('pointerdown', 300, 100, 0, cover()));
      document.dispatchEvent(pointer('pointermove', 150, 130, 500));
      expect(current.component.dragOffsetPx()).toBe(0);
      document.dispatchEvent(pointer('pointerup', 150, 130, 1000));
      expect(setOpen).not.toHaveBeenCalled();
      expect(current.playNext).toHaveBeenCalledTimes(1);
    });

    it('never starts from a control inside the cover area', () => {
      current = skipSetup();
      const box = document.createElement('div');
      box.setAttribute('data-np-cover', '');
      const button = document.createElement('button');
      box.appendChild(button);
      drag(300, 100, 100, button);
      expect(current.playNext).not.toHaveBeenCalled();
    });
  });

  describe('closed-sheet lift (live-follow open from the mini bar)', () => {
    function root(fixture: { nativeElement: HTMLElement }) {
      return fixture.nativeElement.querySelector<HTMLElement>('.fixed.inset-0')!;
    }

    it('rides PlayerService.nowPlayingLiftPx while closed, with transitions off', () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      playerStub.nowPlayingOpen.set(false);
      playerStub.nowPlayingLiftPx.set(80);
      fixture.detectChanges();

      const el = root(fixture);
      expect(el.style.transform).toBe('translateY(calc(100% - 80px))');
      expect(el.classList.contains('transition-none')).toBe(true);
    });

    it('parks the sheet normally once the lift drops to zero', () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      playerStub.nowPlayingOpen.set(false);
      playerStub.nowPlayingLiftPx.set(0);
      fixture.detectChanges();

      const el = root(fixture);
      expect(el.style.transform).toBe('');
      expect(el.classList.contains('translate-y-full')).toBe(true);
      expect(el.classList.contains('transition-none')).toBe(false);
    });
  });

  describe('desktop side-panel splitter', () => {
    const pointer = (type: string, clientX: number, button = 0) =>
      new MouseEvent(type, { clientX, button }) as unknown as PointerEvent;
    const key = (k: string) => new KeyboardEvent('keydown', { key: k, cancelable: true });

    beforeEach(() => {
      localStorage.clear();
      Object.defineProperty(window, 'innerWidth', { value: 1600, configurable: true });
    });

    it('defaults to 380px and grows when the border is dragged left', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      expect(component.sidePanelWidthPx()).toBe(380);

      component.onSideResizeStart(pointer('pointerdown', 1000));
      document.dispatchEvent(pointer('pointermove', 900));
      expect(component.sidePanelWidthPx()).toBe(480);
      document.dispatchEvent(pointer('pointerup', 900));
      expect(localStorage.getItem('nicotind:np-side-width')).toBe('480');
    });

    it('clamps to [300, 640]', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;

      component.onSideResizeStart(pointer('pointerdown', 1000));
      document.dispatchEvent(pointer('pointermove', 1200));
      expect(component.sidePanelWidthPx()).toBe(300);
      document.dispatchEvent(pointer('pointermove', 0));
      expect(component.sidePanelWidthPx()).toBe(640);
      document.dispatchEvent(pointer('pointerup', 0));
    });

    it('never takes more than half the viewport', () => {
      Object.defineProperty(window, 'innerWidth', { value: 1100, configurable: true });
      const { fixture } = setup();
      const component = fixture.componentInstance;

      component.onSideResizeStart(pointer('pointerdown', 1000));
      document.dispatchEvent(pointer('pointermove', 0));
      expect(component.sidePanelWidthPx()).toBe(550);
      document.dispatchEvent(pointer('pointerup', 0));
    });

    it('restores the persisted width on a fresh mount', () => {
      localStorage.setItem('nicotind:np-side-width', '450');
      const { fixture } = setup();
      expect(fixture.componentInstance.sidePanelWidthPx()).toBe(450);
    });

    it('steps with the keyboard: arrows ±16, Home/End to the bounds', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;

      component.onSideResizeKeydown(key('ArrowLeft'));
      expect(component.sidePanelWidthPx()).toBe(396);
      component.onSideResizeKeydown(key('ArrowRight'));
      expect(component.sidePanelWidthPx()).toBe(380);
      component.onSideResizeKeydown(key('End'));
      expect(component.sidePanelWidthPx()).toBe(640);
      component.onSideResizeKeydown(key('Home'));
      expect(component.sidePanelWidthPx()).toBe(300);
      expect(localStorage.getItem('nicotind:np-side-width')).toBe('300');
    });

    it('resets to the default', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;
      component.sidePanelWidthPx.set(500);
      component.resetSidePanelWidth();
      expect(component.sidePanelWidthPx()).toBe(380);
      expect(localStorage.getItem('nicotind:np-side-width')).toBe('380');
    });

    it('renders an accessible separator and feeds the width to the side column as a CSS var', () => {
      const { fixture, playerStub } = setup();
      playerStub.currentTrack.set({ id: '1', title: 'Song', artist: 'Artist' });
      fixture.componentInstance.sidePanelWidthPx.set(420);
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const sep = el.querySelector<HTMLElement>('[data-testid="now-playing-side-resize"]')!;
      expect(sep).not.toBeNull();
      expect(sep.getAttribute('role')).toBe('separator');
      expect(sep.getAttribute('aria-orientation')).toBe('vertical');
      expect(sep.getAttribute('aria-valuenow')).toBe('420');
      expect(sep.getAttribute('tabindex')).toBe('0');
      const side = sep.nextElementSibling as HTMLElement;
      expect(side.style.getPropertyValue('--np-side-w')).toBe('420px');
    });
  });
});

describe('NowPlayingComponent — TV backdrop bleed (issue #439)', () => {
  /**
   * The sheet is never unmounted, only translated below the viewport. Its
   * blurred-cover `::before` uses `inset: -6%`, which on a 540px TV viewport
   * reaches 32px back inside the screen; `blur(56px)` then smeared the cover's
   * colours ~90px up, so every route had a wash behind the mini-player.
   *
   * `isTv` is read once at construction from the root class, so the class must
   * be stamped before `setup()` creates the component.
   */
  beforeEach(() => {
    TestBed.resetTestingModule();
    document.documentElement.classList.add('tv-build');
  });
  afterEach(() => document.documentElement.classList.remove('tv-build'));

  const TRACK = { id: '1', title: 'Song', artist: 'Artist', coverArt: 'cov-1' };

  it('withholds the backdrop while the sheet is closed', () => {
    const { fixture, playerStub } = setup();
    playerStub.currentTrack.set(TRACK);
    playerStub.nowPlayingOpen.set(false);
    fixture.detectChanges();

    expect(fixture.componentInstance.tvBackdropUrl()).toBeNull();
  });

  it('paints the backdrop once the sheet is open', () => {
    const { fixture, playerStub } = setup();
    playerStub.currentTrack.set(TRACK);
    playerStub.nowPlayingOpen.set(true);
    fixture.detectChanges();

    expect(fixture.componentInstance.tvBackdropUrl()).toContain('/api/cover/cov-1');
  });

  // #1666: the backdrop and the palette follow the album's cover rev, so a cover
  // replaced while the track plays is repainted rather than kept from cache.
  it("carries the album's live cover rev on the backdrop", () => {
    const { fixture, playerStub } = setup();
    playerStub.currentTrack.set({ ...TRACK, coverRev: 3, albumId: 'al-1' });
    playerStub.nowPlayingOpen.set(true);
    fixture.detectChanges();
    expect(fixture.componentInstance.tvBackdropUrl()).toContain('&v=3&');
    TestBed.inject(CoverRevisionsService).raise([{ kind: 'album', id: 'al-1', rev: 4 }]);
    expect(fixture.componentInstance.tvBackdropUrl()).toContain('&v=4&');
  });

  it('extracts the palette once per track and cover rev', () => {
    const { fixture } = setup();
    const c = fixture.componentInstance as unknown as {
      extractColorsOnce(t: typeof TRACK & { albumId: string }): void;
      extractColorsFromImage(src: string): void;
    };
    const extract = vi.spyOn(c, 'extractColorsFromImage').mockImplementation(() => undefined);
    const t = { ...TRACK, albumId: 'al-2' };
    c.extractColorsOnce(t);
    c.extractColorsOnce(t);
    expect(extract).toHaveBeenCalledTimes(1);
    TestBed.inject(CoverRevisionsService).raise([{ kind: 'album', id: 'al-2', rev: 1 }]);
    c.extractColorsOnce(t);
    expect(extract).toHaveBeenCalledTimes(2);
    expect(extract.mock.calls[1]![0]).toContain('&v=1&');
  });

  it('reacts to the sheet closing, not just its initial state', () => {
    const { fixture, playerStub } = setup();
    playerStub.currentTrack.set(TRACK);
    playerStub.nowPlayingOpen.set(true);
    fixture.detectChanges();
    expect(fixture.componentInstance.tvBackdropUrl()).not.toBeNull();

    playerStub.nowPlayingOpen.set(false);
    fixture.detectChanges();
    expect(fixture.componentInstance.tvBackdropUrl()).toBeNull();
  });

  describe('entity links inside the sheet', () => {
    it('closeForNavigation collapses the sheet and leaves routing to the link itself', () => {
      const { fixture, playerStub } = setup();
      const setOpen = vi.spyOn(playerStub, 'setNowPlayingOpen');
      fixture.componentInstance.closeForNavigation();
      expect(setOpen).toHaveBeenCalledWith(false);
    });
  });
});

// #1655: a linked artist name navigates by its own routerLink; the sheet may only
// close. Wiring the link's (linkFollowed) to navigateToArtist() made a second
// navigation to the primary artist win, so every credit after the first opened
// the first artist's page. The link side is pinned in the cover-art spec.
describe('NowPlayingComponent — artist link wiring (#1655)', () => {
  beforeEach(() => localStorage.clear());

  function setupTrack() {
    const ctx = setup();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const close = vi.spyOn(ctx.playerStub, 'setNowPlayingOpen');
    ctx.playerStub.currentTrack.set({ id: 't1', title: 'Song', artist: 'Plain', artistId: 'p1' });
    ctx.fixture.detectChanges();
    const coverArt = ctx.fixture.debugElement.query((d) => d.name === 'app-now-playing-cover-art');
    return { ...ctx, navigate, close, coverArt };
  }

  it('a followed artist link only closes the sheet — it never navigates a second time', async () => {
    const { fixture, navigate, close, coverArt } = setupTrack();
    coverArt.triggerEventHandler('artistLinkFollowed');
    await fixture.whenStable();
    expect(close).toHaveBeenCalledWith(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('the plain-text fallback (no credits) navigates to the primary artist', async () => {
    const { fixture, navigate, close, coverArt } = setupTrack();
    coverArt.triggerEventHandler('navigateToArtistClicked');
    await fixture.whenStable();
    expect(close).toHaveBeenCalledWith(false);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/library', 'artists', 'p1']);
  });
});
