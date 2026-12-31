import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { DEFAULT_MOSAIC_KINDS, type MosaicKind } from '@nicotind/core';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { Subject, of, throwError } from 'rxjs';
import { MosaicHomeComponent, TILE_INSET } from './mosaic-home.component';
import { PlayerService } from '../../services/player.service';
import { AuthService } from '../../services/auth.service';
import { SystemApiService } from '../../services/api/system-api.service';
import { LibraryApiService } from '../../services/api/library-api.service';
import { HistoryApiService } from '../../services/api/history-api.service';
import { ActivatedRoute, Router } from '@angular/router';
import { PlaylistsApiService } from '../../services/api/playlists-api.service';
import { ToastService } from '../../services/toast.service';
import { TrackInfoService } from '../../services/track-info.service';
import { EntityMenuService } from '../../services/entity-menu.service';
import { SongMenuService } from '../../services/song-menu.service';
import { SetupService } from '../../services/setup.service';
import { NetworkStatusService } from '../../services/network-status.service';
import { PreserveService } from '../../services/preserve.service';
import type { PreservedTrackMeta } from '../../lib/preserve-store';
import type {
  ListeningStats,
  PlaylistSummary,
  RecentPlay,
  Song,
} from '../../services/api/api-types';
import type { Track } from '../../services/player.service';
import { LANE_MIX, type MosaicTile } from '../../lib/mosaic-tiles';
import type { PackedTile, Packing } from '../../lib/mosaic-packing';
import { haptic } from '../../lib/haptics';
import { FOCUS_LIFT, NO_PREVIEW } from '../../lib/mosaic-focus';
import { CENTER_SCALE } from '../../lib/mosaic-lens';
import { nearestSpot, spotKey } from '../../lib/mosaic-follow';
import { OverflowReveal } from '../../lib/overflow-reveal';

vi.mock('../../lib/haptics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/haptics')>()),
  haptic: vi.fn(),
}));

const song = (over: Partial<Song> = {}): Song => ({
  id: 's1',
  title: 'Track',
  artist: 'Artist',
  album: 'Album',
  albumId: 'al1',
  path: '/a.flac',
  bitRate: 320,
  size: 1,
  created: '2026-01-01',
  ...over,
});

const playlist = (over: Partial<PlaylistSummary> = {}): PlaylistSummary => ({
  id: 'p1',
  name: 'Curated Mix',
  description: null,
  songCount: 5,
  coverArt: null,
  kind: 'curated',
  createdAt: 0,
  modifiedAt: 0,
  ...over,
});

const recent = (over: Partial<RecentPlay> = {}): RecentPlay => ({
  songId: 'r1',
  title: 'Recent',
  artist: 'Artist',
  artistId: null,
  album: null,
  albumId: null,
  duration: null,
  coverArt: null,
  playedAt: 1,
  ...over,
});

const EMPTY_STATS: ListeningStats = {
  period: 'all',
  from: 0,
  to: 1,
  totals: { plays: 0, distinctSongs: 0, distinctArtists: 0, msPlayed: 0 },
  topSongs: [],
  topArtists: [],
  topAlbums: [],
  topGenres: [],
  genreShare: {
    totalPlays: 0,
    slices: [],
    other: { plays: 0, share: 0, genreCount: 0 },
    untagged: { plays: 0, share: 0 },
  },
  clock: new Array(24).fill(0),
};

interface SetupOptions {
  offline?: boolean;
  preserved?: PreservedTrackMeta[];
  recentPlays?: RecentPlay[];
  tasteBreakers?: Song[];
  keepVibe?: Song[];
  playlists?: PlaylistSummary[];
  genres?: Array<{ value: string; songCount: number; albumCount: number }>;
  filterRadio?: Song[];
  playlistSongs?: Song[];
  filterRadioFails?: boolean;
  /** false: no song matches any vibe filter (no analysis data). */
  vibeMatches?: boolean;
  /** The library holds no songs at all. */
  emptyLibrary?: boolean;
  kinds?: MosaicKind[];
}

function setup(opts: SetupOptions = {}) {
  const player = {
    currentTrack: signal<Track | null>(null),
    isPlaying: signal(false),
    nowPlayingOpen: signal(false),
    nowPlayingLiftPx: signal(0),
    startRadio: vi.fn(),
    startRadioWithFilter: vi.fn(),
    startRadioWithTracks: vi.fn(),
    playWithContext: vi.fn(),
    playSingle: vi.fn(),
  };
  const toast = { show: vi.fn() };
  const prefs = {
    mosaicKinds: signal<readonly MosaicKind[]>(opts.kinds ?? DEFAULT_MOSAIC_KINDS),
  };
  const libraryApi = {
    getAlbums: vi.fn(() => of([{ id: 'al9', name: 'Ninth', artist: 'Artist', coverArt: 'al9' }])),
    getAlbum: vi.fn(() => of({ song: [song({ id: 'as1' }), song({ id: 'as2' })] })),
    getArtists: vi.fn(() => of([{ id: 'ar9', name: 'Nina', albumCount: 2 }])),
    getArtistSongs: vi.fn(() => of([song({ id: 'ns1' })])),
    getRandomSongs: vi.fn(() => of(opts.tasteBreakers ?? [])),
    getListRadio: vi.fn(() => of(opts.keepVibe ?? [])),
    getGenres: vi.fn(() => of(opts.genres ?? [])),
    // The empty-library check and the per-vibe probe (#1739). By default the
    // library holds songs and every vibe has a match.
    getAllSongs: vi.fn((_size: number, _offset?: number, o?: { filter?: unknown }) => {
      if (opts.emptyLibrary) return of([]);
      if (o?.filter && opts.vibeMatches === false) return of([]);
      return of([song({ id: 'probe' })]);
    }),
    getFilterRadio: vi.fn(() =>
      opts.filterRadioFails
        ? throwError(() => new Error('boom'))
        : of(opts.filterRadio ?? [song({ id: 'f1' })]),
    ),
  };
  const historyApi = {
    getRecentPlays: vi.fn(() => of(opts.recentPlays ?? [])),
    getStats: vi.fn(() => of(EMPTY_STATS)),
  };
  const playlistsApi = {
    getPlaylists: vi.fn(() => of({ playlists: opts.playlists ?? [] })),
    getPlaylist: vi.fn(() =>
      of({ ...playlist(), songs: opts.playlistSongs ?? [song({ id: 'ps1' })] }),
    ),
  };
  const trackInfo = { open: vi.fn(), close: vi.fn() };
  const menuState = signal<unknown>(null);
  const entityMenu = {
    state: menuState.asReadonly(),
    open: vi.fn((s: unknown) => menuState.set(s)),
    close: vi.fn(() => menuState.set(null)),
    build: vi.fn((ref: { kind: string }) => [
      { label: `Start radio ${ref.kind}`, action: () => {} },
    ]),
  };
  const songMenu = {
    build: vi.fn(() => [
      { label: 'Start radio', action: () => {} },
      { label: 'Song info', action: () => {} },
    ]),
  };
  const isOffline = signal(opts.offline ?? false);
  const reconnects = signal(0);
  const preserve = {
    preservedTracks: signal(opts.preserved ?? []),
    refreshList: vi.fn(() => Promise.resolve()),
  };
  const router = { navigateByUrl: vi.fn() };

  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [MosaicHomeComponent],
    providers: [
      { provide: PlayerService, useValue: player },
      { provide: UserPreferencesService, useValue: prefs },
      { provide: ToastService, useValue: toast },
      { provide: LibraryApiService, useValue: libraryApi },
      { provide: HistoryApiService, useValue: historyApi },
      { provide: PlaylistsApiService, useValue: playlistsApi },
      {
        provide: AuthService,
        useValue: {
          token: () => 'tok',
          mediaToken: () => 'tok',
          isAdmin: signal(false),
          canImport: signal(true),
        },
      },
      {
        provide: SystemApiService,
        useValue: { triggerScan: vi.fn(() => of({ ok: true })), getLibraryLocation: vi.fn() },
      },
      { provide: TrackInfoService, useValue: trackInfo },
      { provide: EntityMenuService, useValue: entityMenu },
      { provide: SongMenuService, useValue: songMenu },
      { provide: SetupService, useValue: { isOffline } },
      { provide: NetworkStatusService, useValue: { reconnects } },
      { provide: PreserveService, useValue: preserve },
      { provide: Router, useValue: router },
      // The empty state's Add link is a RouterLink (#1739).
      { provide: ActivatedRoute, useValue: {} },
    ],
  });
  const fixture = TestBed.createComponent(MosaicHomeComponent);
  fixture.detectChanges();
  return {
    fixture,
    component: fixture.componentInstance,
    player,
    prefs,
    toast,
    libraryApi,
    playlistsApi,
    historyApi,
    trackInfo,
    entityMenu,
    songMenu,
    preserve,
    router,
    isOffline,
    reconnects,
  };
}

/**
 * Let the parallel source loads, the dependent keep-the-vibe fetch and the vibe
 * probes (#1739) settle. Microtask ticks, not a timer, because several tests
 * run under fake timers; the count only has to cover the load's await depth.
 */
const settle = async (fixture: { detectChanges: () => void }): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
  fixture.detectChanges();
};

describe('MosaicHomeComponent', () => {
  it('renders a tile per source, deduped', async () => {
    const { component, fixture } = setup({
      tasteBreakers: [song({ id: 'a' }), song({ id: 'b' })],
      genres: [{ value: 'rock', songCount: 10, albumCount: 2 }],
      playlists: [playlist()],
    });
    await settle(fixture);
    const kinds = component.tiles().map((t) => t.kind);
    expect(kinds.filter((k) => k === 'song')).toHaveLength(2);
    expect(kinds.filter((k) => k === 'genre')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'playlist')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'vibe')).toHaveLength(8);
  });

  describe('chosen tile kinds', () => {
    it('asks only for what was chosen', async () => {
      const { component, fixture, libraryApi, historyApi } = setup({ kinds: ['album'] });
      await settle(fixture);
      expect(component.tiles().map((t) => t.key)).toEqual(['album:al9']);
      expect(libraryApi.getRandomSongs).not.toHaveBeenCalled();
      expect(libraryApi.getGenres).not.toHaveBeenCalled();
      expect(historyApi.getRecentPlays).not.toHaveBeenCalled();
    });

    it('starts an album radio on its own songs and offers the album menu', async () => {
      const { component, fixture, player, entityMenu } = setup({ kinds: ['album'] });
      await settle(fixture);
      const [tile] = component.tiles();
      await component.start(tile);
      expect(player.startRadioWithTracks).toHaveBeenCalledWith(
        [expect.objectContaining({ id: 'as1' }), expect.objectContaining({ id: 'as2' })],
        { seedIds: ['as1', 'as2'], name: 'Ninth' },
      );
      component.tileActions(tile);
      expect(entityMenu.build).toHaveBeenCalledWith({ kind: 'album', id: 'al9', name: 'Ninth' });
    });

    it('starts an artist radio and offers the artist menu', async () => {
      const { component, fixture, player, entityMenu } = setup({ kinds: ['artist'] });
      await settle(fixture);
      const [tile] = component.tiles();
      await component.start(tile);
      expect(player.startRadioWithTracks).toHaveBeenCalledWith(
        [expect.objectContaining({ id: 'ns1' })],
        { seedIds: ['ns1'], name: 'Nina' },
      );
      component.tileActions(tile);
      expect(entityMenu.build).toHaveBeenCalledWith({ kind: 'artist', id: 'ar9', name: 'Nina' });
    });

    it('reloads when the choice changes', async () => {
      const { component, fixture, prefs } = setup({ kinds: ['album'] });
      await settle(fixture);
      prefs.mosaicKinds.set(['artist']);
      fixture.detectChanges();
      await settle(fixture);
      expect(component.tiles().map((t) => t.key)).toEqual(['artist:ar9']);
    });

    it('says so, not "empty library", when the chosen kinds have nothing', async () => {
      const { component, fixture } = setup({ kinds: ['playlist'] });
      await settle(fixture);
      expect(component.nothingChosen()).toBe(true);
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelector('[data-testid="mosaic-nothing-chosen"]')).not.toBeNull();
    });
  });

  describe('the rim blur stands down under Now Playing (#1649)', () => {
    const covered = (fixture: { nativeElement: HTMLElement }): boolean =>
      fixture.nativeElement
        .querySelector('[data-testid="mosaic-home"]')!
        .classList.contains('mosaic-covered');

    it('covers the field at once while the sheet is open, and uncovers it only after the slide', async () => {
      vi.useFakeTimers();
      try {
        const { fixture, player } = setup({ tasteBreakers: [song({ id: 'a' })] });
        await settle(fixture);
        expect(covered(fixture)).toBe(false);
        player.nowPlayingOpen.set(true);
        fixture.detectChanges();
        expect(covered(fixture)).toBe(true);
        player.nowPlayingOpen.set(false);
        fixture.detectChanges();
        // The sheet is still sliding down over the field.
        vi.advanceTimersByTime(MosaicHomeComponent.SHEET_SLIDE_MS - 1);
        fixture.detectChanges();
        expect(covered(fixture)).toBe(true);
        vi.advanceTimersByTime(1);
        fixture.detectChanges();
        expect(covered(fixture)).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });

    it('covers the field while the mini bar lifts the closed sheet, and through its spring-back', async () => {
      vi.useFakeTimers();
      try {
        const { fixture, player } = setup({ tasteBreakers: [song({ id: 'a' })] });
        await settle(fixture);
        player.nowPlayingLiftPx.set(120);
        fixture.detectChanges();
        expect(player.nowPlayingOpen()).toBe(false);
        expect(covered(fixture)).toBe(true);
        player.nowPlayingLiftPx.set(0);
        fixture.detectChanges();
        vi.advanceTimersByTime(MosaicHomeComponent.SHEET_SLIDE_MS - 1);
        fixture.detectChanges();
        expect(covered(fixture)).toBe(true);
        vi.advanceTimersByTime(1);
        fixture.detectChanges();
        expect(covered(fixture)).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });

    it('a drag that commits open never uncovers the field in between', async () => {
      vi.useFakeTimers();
      try {
        const { fixture, player } = setup({ tasteBreakers: [song({ id: 'a' })] });
        await settle(fixture);
        player.nowPlayingLiftPx.set(200);
        fixture.detectChanges();
        // The bar's onEnd: the lift drops to 0 and the sheet opens in one tick.
        player.nowPlayingLiftPx.set(0);
        player.nowPlayingOpen.set(true);
        fixture.detectChanges();
        vi.advanceTimersByTime(MosaicHomeComponent.SHEET_SLIDE_MS * 2);
        fixture.detectChanges();
        expect(covered(fixture)).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it('only shows curated playlists — a user playlist is not a tastemaker', async () => {
    const { component, fixture } = setup({
      playlists: [playlist({ id: 'c', kind: 'curated' }), playlist({ id: 'u', kind: 'user' })],
    });
    await settle(fixture);
    expect(
      component
        .tiles()
        .filter((t) => t.kind === 'playlist')
        .map((t) => t.key),
    ).toEqual(['playlist:c']);
  });

  // The whole point of the surface: one verb. Each branch of `start` must reach
  // a radio-start method, never plain playback.
  describe('every tile kind starts a radio', () => {
    it('song tiles use startRadio', async () => {
      const { component, player, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
      await settle(fixture);
      const tile = component.tiles().find((t) => t.kind === 'song')!;
      await component.start(tile);
      expect(player.startRadio).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
      // The mosaic centres the tile instead of raising the sheet over it (#1638).
      expect(player.nowPlayingOpen()).toBe(false);
    });

    it('a recently-played tile also starts a radio, not queued playback', async () => {
      // This is the one source that changed verb: the classic landing used
      // playWithContext, which kept the shelf as a queue.
      const { component, player, fixture } = setup({ recentPlays: [recent({ songId: 'r9' })] });
      await settle(fixture);
      const tile = component.tiles().find((t) => t.key === 'song:r9')!;
      await component.start(tile);
      expect(player.startRadio).toHaveBeenCalledWith(expect.objectContaining({ id: 'r9' }));
    });

    it('vibe tiles use startRadioWithFilter with the preset filter', async () => {
      const { component, player, fixture } = setup();
      await settle(fixture);
      const happy = component.tiles().find((t) => t.key === 'vibe:happy')!;
      await component.start(happy);
      expect(player.startRadioWithFilter).toHaveBeenCalledWith(expect.any(Array), {
        moods: ['happy'],
      });
    });

    it('genre tiles use startRadioWithFilter scoped to that genre', async () => {
      const { component, player, fixture } = setup({
        genres: [{ value: 'jazz', songCount: 4, albumCount: 1 }],
      });
      await settle(fixture);
      await component.start(component.tiles().find((t) => t.key === 'genre:jazz')!);
      expect(player.startRadioWithFilter).toHaveBeenCalledWith(expect.any(Array), {
        genres: ['jazz'],
      });
    });

    it('playlist tiles fetch the detail then use startRadioWithTracks', async () => {
      const { component, player, playlistsApi, fixture } = setup({
        playlists: [playlist({ id: 'p7' })],
      });
      await settle(fixture);
      await component.start(component.tiles().find((t) => t.kind === 'playlist')!);
      expect(playlistsApi.getPlaylist).toHaveBeenCalledWith('p7');
      // Anchored on the playlist (#1277), so the top-up and heading stay on it.
      expect(player.startRadioWithTracks).toHaveBeenCalledWith(
        expect.any(Array),
        expect.objectContaining({ seedIds: ['ps1'] }),
      );
    });
  });

  it('surfaces an empty vibe as a notice, not an error', async () => {
    const { component, toast, player, fixture } = setup({ filterRadio: [] });
    await settle(fixture);
    await component.start(component.tiles().find((t) => t.kind === 'vibe')!);
    expect(toast.show).toHaveBeenCalledWith({
      message: 'No tracks match that vibe yet',
      kind: 'info',
    });
    expect(player.startRadioWithFilter).not.toHaveBeenCalled();
  });

  it('reports a failed start instead of stranding the busy flag', async () => {
    const { component, toast, fixture } = setup({ filterRadioFails: true });
    await settle(fixture);
    await component.start(component.tiles().find((t) => t.kind === 'vibe')!);
    expect(toast.show).toHaveBeenCalledWith({
      message: "Couldn't start radio — try again",
      kind: 'error',
    });
    expect(component.starting()).toBeNull();
  });

  // One failing endpoint must cost its own tiles, not the whole mosaic.
  it('still renders when a source fails', async () => {
    const { component, fixture, libraryApi } = setup({ genres: [] });
    libraryApi.getRandomSongs.mockReturnValue(throwError(() => new Error('down')) as never);
    await settle(fixture);
    expect(component.tiles().filter((t) => t.kind === 'vibe')).toHaveLength(8);
  });

  it('seeds keep-the-vibe from the recent plays, and skips the call without them', async () => {
    const withHistory = setup({ recentPlays: [recent({ songId: 'r1' })] });
    await settle(withHistory.fixture);
    expect(withHistory.libraryApi.getListRadio).toHaveBeenCalledWith(
      ['r1'],
      LANE_MIX.keepVibe.pool,
    );

    const without = setup({ recentPlays: [] });
    await settle(without.fixture);
    expect(without.libraryApi.getListRadio).not.toHaveBeenCalled();
  });

  it('fetches each lane at its LANE_MIX pool size, and a whole budget of breakers', async () => {
    const { fixture, libraryApi, historyApi } = setup({ recentPlays: [recent({ songId: 'r1' })] });
    await settle(fixture);
    expect(historyApi.getRecentPlays).toHaveBeenCalledWith(LANE_MIX.recent.pool);
    // The breakers fetch the whole song budget, not their usual share: with no
    // history the other two lanes are empty and this one has to fill the field.
    expect(libraryApi.getRandomSongs).toHaveBeenCalledWith(LANE_MIX.songSlots);
  });

  it('has no tile for the current track — the mini-player is the one-tap continue', async () => {
    const { component, fixture, player } = setup({ tasteBreakers: [song({ id: 'b1' })] });
    player.currentTrack.set({ id: 'now', title: 'Now', artist: 'A' });
    await settle(fixture);
    expect(component.tiles().find((t) => t.key === 'song:now')).toBeUndefined();
  });

  it('exposes every tile in a focusable list, since pooled tiles cannot hold focus order', async () => {
    const { fixture, component } = setup({
      tasteBreakers: [song({ id: 'a' })],
      genres: [{ value: 'rock', songCount: 3, albumCount: 1 }],
    });
    await settle(fixture);
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '[data-testid="mosaic-tile-link"]',
    );
    expect(buttons).toHaveLength(component.tiles().length);
  });

  it('resolves vibe labels through i18n but leaves real titles alone', async () => {
    const { component, fixture } = setup({
      tasteBreakers: [song({ id: 'a', title: 'Real Title' })],
    });
    await settle(fixture);
    const vibe = component.tiles().find((t) => t.kind === 'vibe')!;
    const track = component.tiles().find((t) => t.kind === 'song')!;
    expect(component.label(vibe)).not.toBe('');
    expect(component.label(track)).toBe('Real Title');
  });
});

/**
 * The private surface the next suites drive directly. jsdom gives the stage no
 * size, so the packing — and everything pointer- or frame-driven — never runs
 * through the DOM here; these tests exercise the glue behind it instead.
 */
interface MosaicInternals {
  schedulePress(t: MosaicTile, at: { x: number; y: number }, el?: HTMLElement | null): void;
  markHeld(el: HTMLElement | null): void;
  cancelPress(): void;
  onStageClick(e: MouseEvent): void;
  onStageContextMenu(e: MouseEvent): void;
  tileFromEvent(e: Event): MosaicTile | null;
  suppressTap: boolean;
  packing: Packing | null;
  byId: Map<number, PackedTile>;
  cx: number;
  cy: number;
  now: () => number;
  anchor: { x: number; y: number; trackId: string | null } | null;
  cells: Map<string, unknown>;
  loadCell(cell: string): Promise<void>;
  enterCell(cell: string): unknown;
  frame(): void;
  wake(): void;
  running: boolean;
  raf: number;
  dragging: boolean;
  vx: number;
  vy: number;
  live: Map<string, { el: HTMLElement; content: string }>;
  html: Map<string, string>;
  reveals: Map<HTMLElement, OverflowReveal[]>;
  tileHtml(p: PackedTile, t: MosaicTile): string;
  repack(): void;
  moved: number;
  anchorOn(x: number, y: number, tile: MosaicTile): void;
  playing: {
    spot: { id: number; i: number; j: number; x: number; y: number };
    trackId: string | null;
  } | null;
  stepPx: number;
  random: () => number;
}

const preservedMeta = (over: Partial<PreservedTrackMeta> = {}): PreservedTrackMeta => ({
  id: 'p1',
  title: 'Downloaded',
  artist: 'Artist',
  album: 'Album',
  size: 1000,
  format: 'flac',
  preservedAt: 1,
  lastAccessedAt: 1,
  source: 'user',
  ...over,
});
const internals = (c: unknown): MosaicInternals => c as MosaicInternals;

const packedStub = (id: number, size: number, title = ''): PackedTile => ({
  tile: {
    key: `slot:${id}`,
    kind: 'song',
    title,
    subtitle: '',
    score: 0.5,
    action: { type: 'song', track: { id: `slot${id}`, title: '', artist: '' } },
  },
  id,
  x: 0,
  y: 0,
  size,
  half: size / 2,
});

describe('hold-for-menu (#1298)', () => {
  it('a held press on a song tile opens the song menu at the finger and swallows the tap', async () => {
    vi.useFakeTimers();
    try {
      const { component, entityMenu, songMenu, player, fixture } = setup({
        tasteBreakers: [song({ id: 'a', title: 'T', artist: 'A' })],
      });
      await settle(fixture);
      const c = internals(component);
      c.schedulePress(
        component.tiles().find((t) => t.kind === 'song')!,
        { x: 12, y: 34 },
      );
      vi.advanceTimersByTime(450);
      expect(songMenu.build).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
      expect(entityMenu.open).toHaveBeenCalledWith({
        actions: expect.arrayContaining([expect.objectContaining({ label: 'Song info' })]),
        at: { x: 12, y: 34 },
      });
      // The release that follows the hold must not start a radio under the
      // menu it just opened — the suppress flag eats exactly one click — and
      // must not bubble to the document, where the host would close the menu.
      expect(c.suppressTap).toBe(true);
      const release = new MouseEvent('click', { bubbles: true });
      const stop = vi.spyOn(release, 'stopPropagation');
      c.onStageClick(release);
      expect(c.suppressTap).toBe(false);
      expect(stop).toHaveBeenCalled();
      expect(player.startRadio).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('the hold ticks `hold` when the menu opens, and a released press never ticks (#1659)', async () => {
    vi.useFakeTimers();
    vi.mocked(haptic).mockClear();
    try {
      const { component, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
      await settle(fixture);
      const c = internals(component);
      const tile = component.tiles().find((t) => t.kind === 'song')!;
      c.schedulePress(tile, { x: 0, y: 0 });
      vi.advanceTimersByTime(200);
      c.cancelPress();
      vi.advanceTimersByTime(1000);
      expect(haptic).not.toHaveBeenCalled();
      c.schedulePress(tile, { x: 0, y: 0 });
      vi.advanceTimersByTime(449);
      expect(haptic).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(haptic).toHaveBeenCalledExactlyOnceWith('hold');
    } finally {
      vi.useRealTimers();
    }
  });

  it('a press released before the hold threshold opens nothing', async () => {
    vi.useFakeTimers();
    try {
      const { component, entityMenu, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
      await settle(fixture);
      const c = internals(component);
      c.schedulePress(
        component.tiles().find((t) => t.kind === 'song')!,
        { x: 0, y: 0 },
      );
      vi.advanceTimersByTime(200);
      c.cancelPress();
      vi.advanceTimersByTime(1000);
      expect(entityMenu.open).not.toHaveBeenCalled();
      expect(c.suppressTap).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('every tile kind draws its menu from one source: song → song menu, playlist/genre → entity menu, vibe → its one verb', async () => {
    const { component, entityMenu, fixture } = setup({
      tasteBreakers: [song({ id: 'a' })],
      playlists: [playlist({ id: 'p1', name: 'P', kind: 'curated' })],
      genres: [{ value: 'jazz', songCount: 3, albumCount: 1 }],
    });
    await settle(fixture);
    const byKind = (kind: string) => component.tiles().find((t) => t.kind === kind)!;
    expect(component.tileActions(byKind('song')).map((a) => a.label)).toContain('Song info');
    component.tileActions(byKind('playlist'));
    expect(entityMenu.build).toHaveBeenCalledWith({ kind: 'playlist', id: 'p1', name: 'P' });
    component.tileActions(byKind('genre'));
    expect(entityMenu.build).toHaveBeenCalledWith({ kind: 'genre', value: 'jazz' });
    expect(component.tileActions(byKind('vibe')).map((a) => a.label)).toEqual(['Start radio']);
  });

  it('right-click on a tile opens its menu at the pointer and suppresses the browser menu', async () => {
    const { component, entityMenu, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
    await settle(fixture);
    const c = internals(component);
    const tile = component.tiles().find((t) => t.kind === 'song')!;
    // The stage's delegated resolution is covered by the tap tests; here the
    // event → tile step is stubbed so the assertion is about the menu.
    vi.spyOn(c, 'tileFromEvent').mockReturnValue(tile);
    const e = new MouseEvent('contextmenu', { cancelable: true, clientX: 5, clientY: 6 });
    c.onStageContextMenu(e);
    expect(e.defaultPrevented).toBe(true);
    expect(entityMenu.open).toHaveBeenCalledWith({
      actions: expect.any(Array),
      at: { x: 5, y: 6 },
    });
  });

  it("a press on a face's ⋯ is the button's, not a pan", async () => {
    const { component, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
    await settle(fixture);
    const start = vi.spyOn(component.drag, 'start');
    const more = document.createElement('button');
    more.setAttribute('data-more', '');
    const e = new MouseEvent('pointerdown') as unknown as PointerEvent;
    Object.defineProperty(e, 'target', { value: more });
    component.onStagePointerDown(e);
    expect(start).not.toHaveBeenCalled();
  });
});

describe('mosaic depth (#1638)', () => {
  const tileEl = (): { el: HTMLElement; target: HTMLElement } => {
    const el = document.createElement('div');
    el.className = 'mosaic-tile';
    el.dataset['tileId'] = '0';
    const target = document.createElement('b');
    el.appendChild(target);
    return { el, target };
  };

  it('a hold lifts the tile whose menu it opened, and the menu closing lets it down', async () => {
    vi.useFakeTimers();
    try {
      const { component, entityMenu, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
      await settle(fixture);
      const c = internals(component);
      const { el } = tileEl();
      c.schedulePress(
        component.tiles().find((t) => t.kind === 'song')!,
        { x: 1, y: 2 },
        el,
      );
      expect(el.classList.contains('is-held')).toBe(false);
      vi.advanceTimersByTime(450);
      expect(el.classList.contains('is-held')).toBe(true);
      expect(component.holding()).toBe(true);
      // Escape, an outside tap, Back and running an item all end in close().
      entityMenu.close();
      fixture.detectChanges();
      expect(el.classList.contains('is-held')).toBe(false);
      expect(component.holding()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('right-click lifts the tile under the pointer, and a second menu moves the lift', async () => {
    const { component, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
    await settle(fixture);
    const c = internals(component);
    vi.spyOn(c, 'tileFromEvent').mockReturnValue(component.tiles().find((t) => t.kind === 'song')!);
    const first = tileEl();
    const second = tileEl();
    for (const { target } of [first, second]) {
      const e = new MouseEvent('contextmenu', { cancelable: true });
      Object.defineProperty(e, 'target', { value: target });
      c.onStageContextMenu(e);
      fixture.detectChanges();
    }
    expect(first.el.classList.contains('is-held')).toBe(false);
    expect(second.el.classList.contains('is-held')).toBe(true);
  });

  it("a face's type and padding scale with its size, so a small tile's label is not clipped", async () => {
    const { component, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
    await settle(fixture);
    const html = (size: number) =>
      (component as unknown as { tileHtml(p: PackedTile, t: MosaicTile): string }).tileHtml(
        packedStub(0, size),
        component.tiles().find((t) => t.kind === 'song')!,
      );
    expect(html(60)).toContain('--face-pad:5px');
    // The type's natural size rides on the face; styles.css clamps it to
    // 9–17 px (title) and 7–12 px (subtitle) against the zoom (#2020).
    expect(html(60)).toContain('--face-title:7.20px');
    expect(html(60)).toContain('--face-sub:5.10px');
    expect(html(220)).toContain('--face-pad:12px');
    expect(html(220)).toContain('--face-title:26.40px');
    // No size is baked into the label any more: a baked size could not follow the zoom.
    expect(html(60)).not.toMatch(/<b[^>]*font-size/);
  });

  // The clamp the faces used to bake in now lives in the stylesheet.
  it("the stylesheet clamps a face's type to the old limits, divided by the zoom", () => {
    const css = readFileSync(join(__dirname, '../../../styles.css'), 'utf8').replace(/\s+/g, ' ');
    expect(css).toContain(
      'font-size: clamp( calc(9px * var(--mosaic-inv, 1)), var(--face-title, 13px), calc(17px * var(--mosaic-inv, 1)) )',
    );
    expect(css).toContain(
      'font-size: clamp( calc(7px * var(--mosaic-inv, 1)), var(--face-sub, 12px), calc(12px * var(--mosaic-inv, 1)) )',
    );
    expect(css).toContain(".mosaic-tile[data-text='title'] span.mosaic-name");
    expect(css).toContain(".mosaic-tile[data-text='cover'] .mosaic-scrim");
  });

  describe('in the loop', () => {
    const drawn = async () => {
      const { component, fixture, player } = setup();
      await settle(fixture);
      const c = internals(component);
      cancelAnimationFrame(c.raf);
      const realRaf = globalThis.requestAnimationFrame.bind(globalThis);
      vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) =>
        cb === c.frame ? 1 : realRaf(cb),
      );
      const stage = document.createElement('div');
      Object.defineProperty(component, 'stageRef', { value: () => ({ nativeElement: stage }) });
      c.raf = 0;
      c.running = true;
      c.dragging = false;
      c.vx = 0;
      c.vy = 0;
      c.packing = { W: 500, tiles: [packedStub(0, 100)] };
      c.frame();
      const el = stage.querySelector<HTMLElement>('.mosaic-tile')!;
      return { component, c, el, player, fixture };
    };

    afterEach(() => vi.restoreAllMocks());

    it('a pooled tile is its face plus shadow room on every side, centred where the lens put the face', async () => {
      const { el } = await drawn();
      // `contain: strict` clips paint at the box, so the shadow needs room inside it.
      expect(el.style.width).toBe(`${100 + 2 * TILE_INSET}px`);
      expect(el.style.height).toBe(`${100 + 2 * TILE_INSET}px`);
      // The lens places a 100px face at (-50, -50); the bigger box shifts back by the inset.
      // Read back in the browser's serialized form, which is what jsdom ≥ 31 returns.
      expect(el.style.transform).toContain(
        `translate(${-50 - TILE_INSET}px, ${-50 - TILE_INSET}px)`,
      );
    });

    /** Drive the stage's drag the way the browser does: down on the stage, the rest on document. */
    const pointer = (drag: MosaicHomeComponent['drag'], type: string, x: number): void => {
      const e = new MouseEvent(type, { clientX: x, clientY: 0, bubbles: true });
      if (type === 'pointerdown') drag.start(e as unknown as PointerEvent);
      else document.dispatchEvent(e);
    };

    it('a pan stands the rim blur down, and the coast coming to rest brings it back', async () => {
      const { component, c, el } = await drawn();
      const stage = el.parentElement!;
      pointer(component.drag, 'pointerdown', 0);
      pointer(component.drag, 'pointermove', 20);
      // Measured on a weak GPU: the blur re-renders the whole field every
      // frame of a pan and quadrupled the dropped frames (#1638).
      expect(stage.classList.contains('is-moving')).toBe(true);
      pointer(component.drag, 'pointerup', 20);
      let frames = 0;
      while ((c.vx !== 0 || c.vy !== 0) && frames++ < 1_000) c.frame();
      c.frame();
      expect(stage.classList.contains('is-moving')).toBe(false);
    });

    it('a tap or a still hold leaves the blur alone — no flicker on every press', async () => {
      const { component, c, el } = await drawn();
      const stage = el.parentElement!;
      pointer(component.drag, 'pointerdown', 0);
      pointer(component.drag, 'pointermove', 3); // inside the tap slop
      c.frame();
      expect(stage.classList.contains('is-moving')).toBe(false);
      pointer(component.drag, 'pointerup', 3);
      c.frame();
      expect(stage.classList.contains('is-moving')).toBe(false);
    });

    // #2020: zoom by wheel and pinch.
    describe('zoom', () => {
      const scaleOf = (el: HTMLElement) => Number(/scale\(([\d.]+)\)/.exec(el.style.transform)![1]);
      const touch = (type: string, id: number, x: number) =>
        new PointerEvent(type, {
          pointerId: id,
          clientX: x,
          clientY: 0,
          pointerType: 'touch',
          bubbles: true,
        });

      it('scales the tiles, and hands the stage the inverse for the type to hold its size', async () => {
        const { component, c, el } = await drawn();
        const stage = el.parentElement!;
        const before = scaleOf(el);
        component.setZoom(2);
        c.frame();
        expect(scaleOf(el)).toBeCloseTo(before * 2, 2);
        expect(stage.style.getPropertyValue('--mosaic-inv')).toBe('0.5000');
        expect(stage.dataset['zoom']).toBe('2.00');
      });

      // A tile's layer is drawn once at its packed size; zoomed in, a field at
      // rest is flagged so styles.css lets the browser redraw it sharp.
      it('flags a zoomed-in field, and counts a zoom as motion until the loop finds it at rest', async () => {
        const { component, c, el } = await drawn();
        const stage = el.parentElement!;
        component.setZoom(1.5);
        expect(stage.classList.contains('is-zoomed-in')).toBe(true);
        expect(stage.classList.contains('is-moving')).toBe(true);
        c.frame();
        expect(stage.classList.contains('is-moving')).toBe(false);
        component.setZoom(0.8);
        expect(stage.classList.contains('is-zoomed-in')).toBe(false);
        const css = readFileSync(join(__dirname, '../../../styles.css'), 'utf8');
        expect(css).toContain('.mosaic-stage-contain.is-zoomed-in:not(.is-moving) .mosaic-tile');
      });

      it('stops at 60% and 220%', async () => {
        const { component, el } = await drawn();
        const stage = el.parentElement!;
        component.setZoom(50);
        expect(stage.dataset['zoom']).toBe('2.20');
        component.setZoom(0.01);
        expect(stage.dataset['zoom']).toBe('0.60');
      });

      it('a small face drops its subtitle, then its title, as the field zooms out', async () => {
        const { component, c } = await drawn();
        const level = (size: number) => {
          c.packing = { W: 500, tiles: [packedStub(7, size)] };
          c.frame();
          return [...c.live.values()].find((r) => r.el.dataset['tileId'] === '7')!.el.dataset[
            'text'
          ];
        };
        expect(level(50)).toBe('full');
        component.setZoom(0.6); // 50 → 30 px, 40 → 24 px
        expect(level(50)).toBe('title');
        expect(level(40)).toBe('cover');
        component.setZoom(1);
        expect(level(40)).toBe('full');
      });

      it('a pan covers less of the plane when zoomed in, so the content still tracks the finger', async () => {
        const { component, c } = await drawn();
        const travel = (zoom: number) => {
          component.setZoom(zoom);
          const from = c.cx;
          pointer(component.drag, 'pointerdown', 0);
          pointer(component.drag, 'pointermove', 40);
          const moved = from - c.cx;
          pointer(component.drag, 'pointerup', 40);
          c.vx = 0;
          c.vy = 0;
          return moved;
        };
        const at1 = travel(1);
        expect(travel(2)).toBeCloseTo(at1 / 2, 5);
      });

      it('two fingers zoom: the pan under the first finger stops and its release is not a tap', async () => {
        const { component, c, el } = await drawn();
        const stage = el.parentElement!;
        component.onStagePointerDown(touch('pointerdown', 1, 100));
        expect(c.dragging).toBe(true);
        component.onStagePointerDown(touch('pointerdown', 2, 200));
        expect(c.dragging).toBe(false);
        const camera = c.cx;
        document.dispatchEvent(touch('pointermove', 2, 300)); // 100 → 200 px apart
        expect(stage.dataset['zoom']).toBe('2.00');
        expect(c.cx).toBe(camera);
        // One finger lifts; the other is spent and does not start a pan.
        document.dispatchEvent(touch('pointerup', 2, 300));
        document.dispatchEvent(touch('pointermove', 1, 400));
        expect(c.cx).toBe(camera);
        expect((c as unknown as { suppressTap: boolean }).suppressTap).toBe(true);
        document.dispatchEvent(touch('pointerup', 1, 400));
      });

      it('one finger still pans', async () => {
        const { component, c } = await drawn();
        const from = c.cx;
        component.onStagePointerDown(touch('pointerdown', 1, 100));
        document.dispatchEvent(touch('pointermove', 1, 160));
        expect(c.cx).not.toBe(from);
        document.dispatchEvent(touch('pointerup', 1, 160));
      });
    });

    /** Run frames on a fake clock until the glide lands (or a cap is hit). */
    const settleGlide = (c: MosaicInternals, from: number, ms: number): void => {
      for (let t = from; t <= from + ms; t += 16) {
        c.now = () => t;
        c.frame();
      }
    };

    it('a tile zoomed past the usual focus side comes forward larger, never smaller', async () => {
      const { component, c, el } = await drawn();
      c.byId.set(0, c.packing!.tiles[0]);
      const stage = el.parentElement!;
      Object.defineProperty(stage, 'clientWidth', { value: 1400 });
      Object.defineProperty(stage, 'clientHeight', { value: 940 });
      component.setZoom(2.2);
      const drawnSide = 100 * CENTER_SCALE * 2.2;
      expect(drawnSide).toBeGreaterThan(320);
      component.focus(c.packing!.tiles[0].tile, el);
      const f = component.focused()!;
      expect(f.side).toBe(Math.round(drawnSide * FOCUS_LIFT));
      expect(f.rest).toBeCloseTo(drawnSide / f.side, 5);

      // At 100% the same tile is smaller than the usual side, and gets the usual side.
      component.setZoom(1);
      component.focus(c.packing!.tiles[0].tile, el);
      expect(component.focused()!.side).toBe(320);
    });

    it('a tap centres the tapped copy with a glide and brings it forward, and starts nothing (#2019)', async () => {
      const { component, c, el, player } = await drawn();
      c.byId.set(0, c.packing!.tiles[0]);
      c.cells.set('1,0', 'base');
      el.dataset['cell'] = '1,0';
      c.now = () => 0;
      const click = new MouseEvent('click', { bubbles: true });
      Object.defineProperty(click, 'target', { value: el });
      c.onStageClick(click);
      expect(component.focused()?.tile.key).toBe('slot:0');
      expect(player.startRadio).not.toHaveBeenCalled();
      expect(player.nowPlayingOpen()).toBe(false);
      // Copy (1,0) of a tile at plane (0,0) sits one patch width (500) along.
      c.now = () => 120;
      c.frame();
      expect(c.cx).toBeGreaterThan(0);
      expect(c.cx).toBeLessThan(500);
      settleGlide(c, 120, 1_000);
      expect(c.cx).toBeCloseTo(500, 3);
      expect(c.cy).toBeCloseTo(0, 3);
    });

    describe('the playing tile is sticky', () => {
      const locked = async () => {
        const ctx = await drawn();
        ctx.c.anchor = { x: 0, y: 0, trackId: 'slot0' };
        ctx.c.cx = 0;
        ctx.c.cy = 0;
        ctx.player.isPlaying.set(true);
        ctx.player.currentTrack.set({ id: 'slot0', title: '', artist: '' } as Track);
        return ctx;
      };

      it('a short drag only gives a little, and springs back on release', async () => {
        const { component, c } = await locked();
        pointer(component.drag, 'pointerdown', 0);
        pointer(component.drag, 'pointermove', 15);
        expect(Math.abs(c.cx)).toBeGreaterThan(0);
        expect(Math.abs(c.cx)).toBeLessThan(15 * 0.5);
        c.now = () => 0;
        pointer(component.drag, 'pointerup', 15);
        settleGlide(c, 0, 1_000);
        expect(c.cx).toBeCloseTo(0, 3);
        expect(c.anchor).not.toBeNull();
      });

      it('a drag past the detent breaks free and pans', async () => {
        const { component, c } = await locked();
        pointer(component.drag, 'pointerdown', 0);
        pointer(component.drag, 'pointermove', 20);
        pointer(component.drag, 'pointermove', 60);
        pointer(component.drag, 'pointermove', 100);
        expect(c.anchor).toBeNull();
        expect(Math.abs(c.cx)).toBeGreaterThan(20);
        pointer(component.drag, 'pointerup', 100);
      });

      it('nothing sticks once that tile is no longer what is playing', async () => {
        const { component, c, player } = await locked();
        player.currentTrack.set({ id: 'other', title: '', artist: '' } as Track);
        pointer(component.drag, 'pointerdown', 0);
        pointer(component.drag, 'pointermove', 15);
        expect(Math.abs(c.cx)).toBeGreaterThan(15 * 0.5);
        pointer(component.drag, 'pointerup', 15);
      });
    });

    describe('the playing tile walks the field', () => {
      const chip = (fixture: { nativeElement: HTMLElement }) =>
        fixture.nativeElement.querySelector<HTMLButtonElement>(
          '[data-testid="mosaic-now-playing"]',
        )!;
      /** A 5×5 grid of 100px tiles, 120px apart, in a 600px patch; tile 12 is the middle. */
      const walking = async () => {
        const ctx = await drawn();
        const stage = ctx.el.parentElement!;
        Object.defineProperty(stage, 'clientWidth', { value: 900 });
        Object.defineProperty(stage, 'clientHeight', { value: 900 });
        const tiles = Array.from({ length: 25 }, (_, n) => ({
          ...packedStub(n, 100, n === 12 ? 'Seed' : ''),
          x: 60 + (n % 5) * 120,
          y: 60 + Math.floor(n / 5) * 120,
        }));
        ctx.c.packing = { W: 600, tiles };
        ctx.c.byId = new Map(tiles.map((t) => [t.id, t]));
        for (const t of tiles) ctx.c.html.set(`h:${t.id}`, ctx.c.tileHtml(t, t.tile));
        ctx.c.stepPx = 120;
        // Signal queries do not resolve under this JIT setup; stageRef is stubbed the same way.
        const chipEl = chip(ctx.fixture);
        Object.defineProperty(ctx.component, 'chipRef', {
          value: () => ({ nativeElement: chipEl }),
        });
        ctx.c.random = () => 0; // the first knight's move: one right, two down
        ctx.c.now = () => 0;
        ctx.c.cx = 300;
        ctx.c.cy = 300;
        ctx.player.isPlaying.set(true);
        ctx.player.currentTrack.set({ id: 'slot12', title: 'Seed', artist: 'A' } as Track);
        ctx.c.anchorOn(300, 300, tiles[12].tile);
        settleGlide(ctx.c, 0, 1_000);
        return { ...ctx, stage, tiles };
      };
      const ringed = (stage: HTMLElement) =>
        [...stage.querySelectorAll<HTMLElement>('.mosaic-tile.is-playing')].map(
          (el) => `${el.dataset['tileId']}@${el.dataset['cell']}`,
        );
      const next = (ctx: Awaited<ReturnType<typeof walking>>, id = 'n1', title = 'Second Song') => {
        ctx.c.now = () => 0;
        ctx.player.currentTrack.set({ id, title, artist: 'B' } as Track);
        TestBed.tick();
      };

      it('the tile Play started wears the ring, and the seed song is not a next song', async () => {
        const { c, stage, fixture } = await walking();
        TestBed.tick();
        expect(ringed(stage)).toEqual(['12@0,0']);
        expect(c.playing!.spot.id).toBe(12);
        expect(chip(fixture).hidden).toBe(true);
      });

      it("a next song lands a knight's move away, wears that tile's face, and the camera follows", async () => {
        const ctx = await walking();
        next(ctx);
        // One right, two down: (420, 540) is tile 23.
        expect(ctx.c.playing!.spot).toMatchObject({ id: 23, i: 0, j: 0, x: 420, y: 540 });
        expect(ctx.c.anchor).toMatchObject({ x: 420, y: 540, trackId: 'n1' });
        settleGlide(ctx.c, 0, 1_000);
        expect([ctx.c.cx, ctx.c.cy]).toEqual([420, 540]);
        expect(ringed(ctx.stage)).toEqual(['23@0,0']);
        const faces = [...ctx.stage.querySelectorAll<HTMLElement>('.mosaic-tile')];
        const face = faces.find(
          (el) => el.dataset['tileId'] === '23' && el.dataset['cell'] === '0,0',
        )!;
        expect(face.innerHTML).toContain('Second Song');
        // The tile it left goes back to what it was, and the walk never doubles back.
        expect(faces.filter((el) => el.innerHTML.includes('Second Song'))).toHaveLength(1);
        next(ctx, 'n2', 'Third');
        expect(ctx.c.playing!.spot.id).not.toBe(12);
        expect(ctx.c.playing!.spot.id).not.toBe(23);
      });

      it('a tap on the walked-to face is that song, not the tile under it', async () => {
        const ctx = await walking();
        next(ctx);
        settleGlide(ctx.c, 0, 1_000);
        const el = [...ctx.stage.querySelectorAll<HTMLElement>('.mosaic-tile')].find(
          (e) => e.dataset['tileId'] === '23' && e.dataset['cell'] === '0,0',
        )!;
        const e = new MouseEvent('click');
        Object.defineProperty(e, 'target', { value: el });
        const tile = ctx.c.tileFromEvent(e)!;
        expect(tile.title).toBe('Second Song');
        expect(tile.action).toMatchObject({ type: 'song', track: { id: 'n1' } });
      });

      it('panned away, the camera stays put, and the chip brings the playing tile back', async () => {
        const ctx = await walking();
        ctx.c.anchor = null;
        ctx.c.cx = 300 + 3_000;
        ctx.c.frame();
        expect(chip(ctx.fixture).hidden).toBe(false);
        next(ctx);
        ctx.c.frame();
        expect([ctx.c.cx, ctx.c.cy]).toEqual([3_300, 300]);
        expect(ctx.c.anchor).toBeNull();
        expect(chip(ctx.fixture).hidden).toBe(false);

        chip(ctx.fixture).click();
        settleGlide(ctx.c, 0, 1_000);
        // The copy nearest where the listener is, not a glide back across the plane.
        expect(Math.abs(ctx.c.cx - 3_300)).toBeLessThanOrEqual(300);
        expect(ctx.c.playing!.spot.id).toBe(23);
        expect(ctx.c.anchor).toMatchObject({ trackId: 'n1' });
        expect(chip(ctx.fixture).hidden).toBe(true);
        expect(ringed(ctx.stage)).toHaveLength(1);
      });

      it('the chip brings back the song that is playing, not what a discovery cell holds in that slot (#2054)', async () => {
        const ctx = await walking();
        // Far away, the slot's nearest copy is in a discovery cell with its own random song.
        const stranger = { ...ctx.tiles[12].tile, key: 'song:stranger', title: 'Stranger' };
        ctx.c.cells.set('5,0', new Map([[12, stranger]]));
        ctx.c.anchor = null;
        ctx.c.cx = 300 + 3_000;
        ctx.c.frame();

        chip(ctx.fixture).click();
        settleGlide(ctx.c, 0, 1_000);
        expect(ctx.c.playing!.spot).toMatchObject({ id: 12, i: 5, j: 0 });
        const el = [...ctx.stage.querySelectorAll<HTMLElement>('.mosaic-tile.is-playing')][0];
        expect(el.dataset['cell']).toBe('5,0');
        expect(el.innerHTML).toContain('Seed');
        expect(el.innerHTML).not.toContain('Stranger');
      });

      it('starting the walk does not redraw the face that was tapped', async () => {
        const ctx = await walking();
        const el = [...ctx.stage.querySelectorAll<HTMLElement>('.mosaic-tile.is-playing')][0];
        const face = el.firstElementChild;
        ctx.c.frame();
        expect(el.firstElementChild).toBe(face);
      });

      it('a start from the accessible list pins the tile on a copy that held another song', async () => {
        const ctx = await walking();
        const stranger = { ...ctx.tiles[12].tile, key: 'song:stranger', title: 'Stranger' };
        ctx.c.cells.set('1,0', new Map([[12, stranger]]));
        ctx.c.cx = 900;
        ctx.c.frame();
        ctx.c.anchorOn(900, 300, ctx.tiles[12].tile);
        settleGlide(ctx.c, 0, 1_000);
        const el = [...ctx.stage.querySelectorAll<HTMLElement>('.mosaic-tile.is-playing')][0];
        expect(el.dataset['cell']).toBe('1,0');
        expect(el.innerHTML).toContain('Seed');
        expect(el.innerHTML).not.toContain('Stranger');
      });

      it('a tile brought forward keeps the centre: the ring moves, the camera does not', async () => {
        const ctx = await walking();
        ctx.c.anchor = null;
        ctx.component.focused.set({ seq: 1, tile: ctx.tiles[0].tile } as never);
        next(ctx);
        settleGlide(ctx.c, 0, 1_000);
        expect([ctx.c.cx, ctx.c.cy]).toEqual([300, 300]);
        expect(ctx.c.anchor).toBeNull();
        expect(ctx.c.playing!.spot.id).toBe(23);
      });

      it('a playback the mosaic did not start leaves the field alone', async () => {
        const { c, player, el } = await drawn();
        player.currentTrack.set({ id: 'elsewhere', title: 'X', artist: 'Y' } as Track);
        TestBed.tick();
        c.frame();
        expect(c.playing).toBeNull();
        expect(ringed(el.parentElement!)).toEqual([]);
      });

      it('a repack, or coming back home, picks the walk up from what is playing, on the centre tile', async () => {
        const ctx = await walking();
        ctx.c.repack();
        const { packing, cx, cy } = ctx.c;
        expect([cx, cy]).toEqual([packing!.W / 2, packing!.W / 2]);
        const centre = nearestSpot(packing!.tiles, packing!.W, cx, cy)!;
        expect(ctx.c.playing).toMatchObject({ trackId: 'slot12', spot: centre });
        expect(ctx.c.anchor).toEqual({ x: centre.x, y: centre.y, trackId: 'slot12' });
        ctx.c.frame();
        const rings = [...ctx.stage.querySelectorAll<HTMLElement>('.mosaic-tile.is-playing')];
        expect(rings).toHaveLength(1);
        expect(rings[0].innerHTML).toContain('Seed');

        // And the walk goes on from there.
        next(ctx);
        expect(ctx.c.playing!.trackId).toBe('n1');
        expect(spotKey(ctx.c.playing!.spot)).not.toBe(spotKey(centre));
      });

      it('a repack with nothing playing draws no ring', async () => {
        const ctx = await walking();
        ctx.player.currentTrack.set(null);
        TestBed.tick();
        ctx.c.repack();
        expect(ctx.c.playing).toBeNull();
        ctx.c.frame();
        expect(ringed(ctx.stage)).toEqual([]);
      });
    });

    it("gives a face's names their reveal at rest, never mid-pan, and drops it with the face (#1707)", async () => {
      const { c, el, fixture } = await drawn();
      const slot = c.packing!.tiles[0];
      const long = { ...slot.tile, title: 'A title far too long for any tile', subtitle: 'Artist' };
      c.html.set('h:0', c.tileHtml(slot, long));
      const rewrite = (): void => [...c.live.values()].forEach((r) => (r.content = ''));

      // Mid-pan the face is rewritten but nothing measures it.
      rewrite();
      c.dragging = true;
      c.frame();
      const names = el.querySelectorAll('[data-overflow-reveal]');
      expect([...names].map((n) => n.tagName)).toEqual(['B', 'SPAN']);
      expect(c.reveals.has(el)).toBe(false);

      // At rest: one reveal per name.
      c.dragging = false;
      c.frame();
      expect(c.reveals.get(el)).toHaveLength(2);

      const destroy = vi.spyOn(OverflowReveal.prototype, 'destroy');
      rewrite();
      c.dragging = true;
      c.frame();
      expect(destroy, 'a recycled face releases its old reveals').toHaveBeenCalledTimes(2);
      expect(c.reveals.has(el)).toBe(false);
      c.dragging = false;
      c.frame();
      expect(c.reveals.get(el)).toHaveLength(2);
      destroy.mockClear();
      fixture.destroy();
      expect(destroy).toHaveBeenCalledTimes(2);
      expect(c.reveals.size).toBe(0);
    });

    it('a held tile that leaves the lens is let down as it is parked', async () => {
      const { component, c, el } = await drawn();
      c.markHeld(el);
      expect(component.holding()).toBe(true);
      c.packing = { W: 500, tiles: [] };
      c.frame();
      expect(el.classList.contains('is-held')).toBe(false);
      expect(component.holding()).toBe(false);
    });
  });
});

describe('discovery cells', () => {
  it('fills a sighted cell with fresh songs, the hottest into the biggest slot', async () => {
    const { component, libraryApi, fixture } = setup();
    await settle(fixture);
    const c = internals(component);
    c.packing = { W: 500, tiles: [packedStub(0, 200), packedStub(1, 100)] };
    c.cells.set('1,0', 'loading');
    libraryApi.getRandomSongs.mockReturnValue(
      of([song({ id: 'y', popularity: 0 }), song({ id: 'x', popularity: 1 })]) as never,
    );
    await c.loadCell('1,0');
    const state = c.cells.get('1,0') as Map<number, MosaicTile>;
    expect(state.get(0)!.key).toBe('song:x');
    expect(state.get(1)!.key).toBe('song:y');
    // The accessible list mirrors what discovery surfaced.
    expect(component.discovered().map((t) => t.key)).toEqual(
      expect.arrayContaining(['song:x', 'song:y']),
    );
  });

  it('falls back to the home copy when the fetch fails — never a hole, never a retry loop', async () => {
    const { component, libraryApi, fixture } = setup();
    await settle(fixture);
    const c = internals(component);
    c.packing = { W: 500, tiles: [packedStub(0, 100)] };
    c.cells.set('0,1', 'loading');
    libraryApi.getRandomSongs.mockReturnValue(throwError(() => new Error('down')) as never);
    await c.loadCell('0,1');
    expect(c.cells.get('0,1')).toBe('base');
    expect(component.discovered()).toEqual([]);
  });

  it('fetches nothing at all while offline — a doomed request per cell is worse than a repeat', async () => {
    const { component, libraryApi, fixture } = setup({
      offline: true,
      preserved: [preservedMeta({ id: 'd1' })],
    });
    await settle(fixture);
    libraryApi.getRandomSongs.mockClear();
    const c = internals(component);
    c.packing = { W: 500, tiles: [packedStub(0, 100)] };
    expect(c.enterCell('1,1')).toBe('base');
    expect(libraryApi.getRandomSongs).not.toHaveBeenCalled();
  });

  it('drops a batch drawn for a field that has since been repacked', async () => {
    const { component, libraryApi, fixture } = setup();
    await settle(fixture);
    const c = internals(component);
    c.packing = { W: 500, tiles: [packedStub(0, 100)] };
    c.cells.set('1,0', 'loading');
    libraryApi.getRandomSongs.mockReturnValue(of([song({ id: 'old' })]) as never);
    const pending = c.loadCell('1,0');
    c.packing = { W: 500, tiles: [packedStub(0, 100)] };
    await pending;
    expect(c.cells.get('1,0')).toBe('loading');
    expect(component.discovered()).toEqual([]);
  });

  it('drops a batch that lands after its cell was evicted', async () => {
    const { component, libraryApi, fixture } = setup();
    await settle(fixture);
    const c = internals(component);
    c.packing = { W: 500, tiles: [packedStub(0, 100)] };
    libraryApi.getRandomSongs.mockReturnValue(of([song({ id: 'late' })]) as never);
    await c.loadCell('2,2'); // never marked 'loading' — the cell was evicted meanwhile
    expect(c.cells.has('2,2')).toBe(false);
    expect(component.discovered()).toEqual([]);
  });
});

describe('the loop sleeps at rest', () => {
  let scheduled: FrameRequestCallback[];

  const ready = async () => {
    const { component, libraryApi, fixture } = setup();
    await settle(fixture);
    const c = internals(component);
    // Take the loop over from whatever the mount scheduled.
    cancelAnimationFrame(c.raf);
    scheduled = [];
    // Only the mosaic's own frames: Angular's zoneless scheduler races a
    // requestAnimationFrame of its own against a timeout.
    const realRaf = globalThis.requestAnimationFrame.bind(globalThis);
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      if (cb !== c.frame) return realRaf(cb);
      scheduled.push(cb);
      return scheduled.length;
    });
    // jsdom renders no stage for this fixture's field; frames need one.
    const stage = document.createElement('div');
    Object.defineProperty(component, 'stageRef', { value: () => ({ nativeElement: stage }) });
    c.raf = 0;
    c.running = true;
    c.dragging = false;
    c.vx = 0;
    c.vy = 0;
    c.packing = { W: 500, tiles: [packedStub(0, 100)] };
    return { c, libraryApi };
  };

  afterEach(() => vi.restoreAllMocks());

  it('draws a frame and asks for no other while nothing moves', async () => {
    const { c } = await ready();
    c.frame();
    expect(scheduled).toHaveLength(0);
  });

  it('keeps drawing while it coasts, then stops once friction brings it to rest', async () => {
    const { c } = await ready();
    c.vx = 40;
    c.frame();
    let frames = 1;
    while (scheduled.length > 0 && frames < 1_000) {
      scheduled.shift()!(0);
      frames++;
    }
    expect(scheduled).toHaveLength(0);
    expect(c.vx).toBe(0);
    expect(frames).toBeGreaterThan(2);
    expect(frames).toBeLessThan(1_000);
  });

  it('keeps drawing for as long as a drag is held', async () => {
    const { c } = await ready();
    c.dragging = true;
    c.frame();
    expect(scheduled).toHaveLength(1);
  });

  it('wake asks for one frame however often it is called, and none off screen', async () => {
    const { c } = await ready();
    c.running = false;
    c.wake();
    expect(scheduled).toHaveLength(0);
    c.running = true;
    c.wake();
    c.wake();
    expect(scheduled).toHaveLength(1);
  });

  it('a discovery batch landing wakes the sleeping loop to draw it', async () => {
    const { c, libraryApi } = await ready();
    c.cells.set('1,0', 'loading');
    libraryApi.getRandomSongs.mockReturnValue(of([song({ id: 'x' })]) as never);
    await c.loadCell('1,0');
    expect(scheduled).toHaveLength(1);
  });
});

describe('offline', () => {
  it('fills with the downloaded set instead of dead server-backed tiles', async () => {
    const { component, fixture, libraryApi, historyApi } = setup({
      offline: true,
      preserved: [preservedMeta({ id: 'd1' }), preservedMeta({ id: 'd2' })],
    });
    await settle(fixture);

    expect(component.tiles().filter((t) => t.kind === 'song')).toHaveLength(2);
    // None of the online lanes should even have been attempted.
    expect(libraryApi.getRandomSongs).not.toHaveBeenCalled();
    expect(libraryApi.getGenres).not.toHaveBeenCalled();
    expect(historyApi.getRecentPlays).not.toHaveBeenCalled();
    // And no vibe tiles, whose filters can only be resolved by the server.
    expect(component.tiles().filter((t) => t.kind === 'vibe')).toHaveLength(0);
  });

  it('plays a downloaded tile with the whole downloaded set as its queue', async () => {
    const { component, player, fixture } = setup({
      offline: true,
      preserved: [preservedMeta({ id: 'd1' }), preservedMeta({ id: 'd2' })],
    });
    await settle(fixture);

    await component.start(component.tiles().find((t) => t.key === 'song:d2')!);
    expect(player.playWithContext).toHaveBeenCalledWith(
      [expect.objectContaining({ id: 'd1' }), expect.objectContaining({ id: 'd2' })],
      1,
      { type: 'saved-offline', name: 'Downloaded' },
    );
    // Radio would need the server to supply a next track.
    expect(player.startRadio).not.toHaveBeenCalled();
  });

  it('routes the downloads tile to the list rather than starting playback', async () => {
    const { component, player, router, fixture } = setup({
      offline: true,
      preserved: [preservedMeta({ id: 'd1' })],
    });
    await settle(fixture);

    await component.start(component.tiles().find((t) => t.kind === 'downloads')!);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/library');
    expect(player.playWithContext).not.toHaveBeenCalled();
    // A navigation must not raise the Now Playing sheet over the page it opens.
    expect(player.nowPlayingOpen()).toBe(false);
  });

  it('swaps to the downloaded set when the network drops mid-session', async () => {
    const { component, fixture, isOffline, preserve } = setup({
      tasteBreakers: [song({ id: 'online-only' })],
      preserved: [preservedMeta({ id: 'd1' })],
    });
    await settle(fixture);
    expect(component.tiles().some((t) => t.key === 'song:online-only')).toBe(true);

    isOffline.set(true);
    fixture.detectChanges();
    await settle(fixture);

    expect(preserve.refreshList).toHaveBeenCalled();
    expect(component.tiles().some((t) => t.key === 'song:online-only')).toBe(false);
    expect(component.tiles().some((t) => t.kind === 'downloads')).toBe(true);
  });

  it('restores the real sources on reconnect', async () => {
    const { component, fixture, isOffline, reconnects } = setup({
      offline: true,
      preserved: [preservedMeta({ id: 'd1' })],
      tasteBreakers: [song({ id: 'back' })],
    });
    await settle(fixture);
    expect(component.tiles().some((t) => t.kind === 'downloads')).toBe(true);

    isOffline.set(false);
    reconnects.set(1);
    fixture.detectChanges();
    await settle(fixture);

    expect(component.tiles().some((t) => t.key === 'song:back')).toBe(true);
    expect(component.tiles().some((t) => t.kind === 'downloads')).toBe(false);
  });

  describe('first run (#1739)', () => {
    it('an empty library gets the empty state with a scan, not radio tiles', async () => {
      const { fixture, component } = setup({ emptyLibrary: true });
      await settle(fixture);
      expect(component.tiles()).toEqual([]);
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="empty-library"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="empty-library-scan"]')).not.toBeNull();
    });

    it('hides the vibes no song in the library matches', async () => {
      const { fixture, component } = setup({
        tasteBreakers: [song({ id: 'tb' })],
        vibeMatches: false,
      });
      await settle(fixture);
      expect(component.tiles().some((t) => t.kind === 'vibe')).toBe(false);
      expect(component.tiles().some((t) => t.key === 'song:tb')).toBe(true);
    });

    it('a failed emptiness check is not taken for an empty library', async () => {
      const { fixture, component, libraryApi } = setup({ tasteBreakers: [song({ id: 'tb' })] });
      libraryApi.getAllSongs.mockImplementation((() =>
        throwError(() => new Error('down'))) as never);
      component.ngOnInit();
      await settle(fixture);
      expect(component.tiles().some((t) => t.key === 'song:tb')).toBe(true);
    });
  });

  it('says it is offline rather than telling you to add music', async () => {
    const { fixture, component } = setup({ offline: true, preserved: [] });
    await settle(fixture);
    expect(component.tiles()).toEqual([]);
    expect(component.isEmpty()).toBe(true);
    const text = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="mosaic-empty"]',
    )?.textContent;
    expect(text).toContain("You're offline");
    expect(text).not.toContain('add some music');
  });
});

describe('a tile brought forward (#2019)', () => {
  const songs = (prefix: string, n: number): Song[] =>
    Array.from({ length: n }, (_, i) => song({ id: `${prefix}${i + 1}`, title: `T${i + 1}` }));
  const ids = (tracks: Array<{ id: string }>): string[] => tracks.map((t) => t.id);

  it("Play starts a song's radio, lets the focus go, and anchors the field on it", async () => {
    const { component, player, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
    await settle(fixture);
    const tile = component.tiles().find((t) => t.kind === 'song')!;
    component.focus(tile, null);
    expect(component.focused()?.tile).toBe(tile);
    expect(component.preview()).toEqual(NO_PREVIEW);
    expect(player.startRadio).not.toHaveBeenCalled();
    await component.playFocused();
    expect(player.startRadio).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
    expect(component.focused()).toBeNull();
    expect(internals(component).anchor).toEqual(expect.objectContaining({ trackId: 'a' }));
    expect(player.nowPlayingOpen()).toBe(false);
  });

  it('a vibe lists what it starts with, and Play starts exactly that list from one fetch', async () => {
    const { component, player, libraryApi, fixture } = setup({ filterRadio: songs('f', 5) });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.key === 'vibe:happy')!,
      null,
    );
    expect(component.preview().status).toBe('loading');
    await settle(fixture);
    expect(component.preview().status).toBe('ready');
    expect(ids(component.preview().tracks)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5']);
    await component.playFocused();
    expect(libraryApi.getFilterRadio).toHaveBeenCalledTimes(1);
    expect(player.startRadioWithFilter).toHaveBeenCalledTimes(1);
    const [list, filter] = player.startRadioWithFilter.mock.calls[0];
    expect(ids(list)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5']);
    expect(filter).toEqual({ moods: ['happy'] });
    expect(component.focused()).toBeNull();
  });

  it('a playlist starts in the order shown, anchored on the playlist', async () => {
    const { component, player, fixture } = setup({
      playlists: [playlist({ id: 'p7' })],
      playlistSongs: songs('ps', 5),
    });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.kind === 'playlist')!,
      null,
    );
    await settle(fixture);
    await component.playFocused();
    const [list, opts] = player.startRadioWithTracks.mock.calls[0];
    expect(ids(list)).toEqual(['ps1', 'ps2', 'ps3', 'ps4', 'ps5']);
    expect(opts).toEqual(expect.objectContaining({ seedIds: ['ps1', 'ps2', 'ps3', 'ps4', 'ps5'] }));
  });

  it("bringing a tile forward releases a playing tile's hold", async () => {
    const { component, player, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
    await settle(fixture);
    const c = internals(component);
    c.anchor = { x: 0, y: 0, trackId: null };
    player.isPlaying.set(true);
    component.focus(
      component.tiles().find((t) => t.kind === 'song')!,
      null,
    );
    expect(c.anchor).toBeNull();
  });

  it('Shuffle on a vibe fetches again without the tracks already shown', async () => {
    const { component, libraryApi, fixture } = setup({ filterRadio: songs('f', 5) });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.key === 'vibe:happy')!,
      null,
    );
    await settle(fixture);
    libraryApi.getFilterRadio.mockReturnValueOnce(of(songs('g', 4)));
    await component.shuffleFocused();
    expect(libraryApi.getFilterRadio).toHaveBeenLastCalledWith(
      { moods: ['happy'] },
      ['f1', 'f2', 'f3'],
      20,
    );
    expect(ids(component.preview().tracks)).toEqual(['g1', 'g2', 'g3', 'g4']);
  });

  it('Shuffle starts over once every track has been shown', async () => {
    const { component, libraryApi, fixture } = setup({ filterRadio: songs('f', 5) });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.key === 'vibe:happy')!,
      null,
    );
    await settle(fixture);
    libraryApi.getFilterRadio.mockReturnValueOnce(of([]));
    await component.shuffleFocused();
    expect(libraryApi.getFilterRadio).toHaveBeenLastCalledWith({ moods: ['happy'] }, [], 20);
    expect(component.preview().status).toBe('ready');
  });

  it('Shuffle on a playlist rotates the list it already has', async () => {
    const { component, playlistsApi, fixture } = setup({
      playlists: [playlist({ id: 'p7' })],
      playlistSongs: songs('ps', 5),
    });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.kind === 'playlist')!,
      null,
    );
    await settle(fixture);
    await component.shuffleFocused();
    expect(ids(component.preview().tracks)).toEqual(['ps4', 'ps5', 'ps1', 'ps2', 'ps3']);
    expect(playlistsApi.getPlaylist).toHaveBeenCalledTimes(1);
  });

  it('an empty vibe says so and Play starts nothing', async () => {
    const { component, player, toast, fixture } = setup({ filterRadio: [] });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.kind === 'vibe')!,
      null,
    );
    await settle(fixture);
    expect(component.preview().status).toBe('empty');
    await component.playFocused();
    expect(player.startRadioWithFilter).not.toHaveBeenCalled();
    expect(toast.show).not.toHaveBeenCalled();
  });

  it('a preview that cannot be fetched lets the tile go and says so', async () => {
    const { component, toast, fixture } = setup({ filterRadioFails: true });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.kind === 'vibe')!,
      null,
    );
    await settle(fixture);
    expect(component.focused()).toBeNull();
    expect(toast.show).toHaveBeenCalledWith({
      message: "Couldn't start radio — try again",
      kind: 'error',
    });
  });

  it('a preview that lands after the focus moved on is dropped', async () => {
    const { component, libraryApi, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
    await settle(fixture);
    const late = new Subject<Song[]>();
    libraryApi.getFilterRadio.mockReturnValueOnce(late);
    component.focus(
      component.tiles().find((t) => t.kind === 'vibe')!,
      null,
    );
    component.focus(
      component.tiles().find((t) => t.kind === 'song')!,
      null,
    );
    late.next(songs('f', 5));
    late.complete();
    await settle(fixture);
    expect(component.preview()).toEqual(NO_PREVIEW);
    expect(component.focused()?.tile.kind).toBe('song');
  });

  it('Play pressed before the preview lands waits for it and starts once, with that list', async () => {
    const { component, player, libraryApi, fixture } = setup();
    await settle(fixture);
    const late = new Subject<Song[]>();
    libraryApi.getFilterRadio.mockReturnValueOnce(late);
    component.focus(
      component.tiles().find((t) => t.key === 'vibe:happy')!,
      null,
    );
    const playing = component.playFocused();
    expect(player.startRadioWithFilter).not.toHaveBeenCalled();
    late.next(songs('f', 2));
    late.complete();
    await playing;
    expect(player.startRadioWithFilter).toHaveBeenCalledTimes(1);
    expect(ids(player.startRadioWithFilter.mock.calls[0][0])).toEqual(['f1', 'f2']);
  });

  it('a tap on empty space, a pan, a repack and a connectivity swap each let the focus go', async () => {
    const { component, fixture, isOffline } = setup({ tasteBreakers: [song({ id: 'a' })] });
    await settle(fixture);
    const c = internals(component);
    const tile = component.tiles().find((t) => t.kind === 'song')!;

    component.focus(tile, null);
    c.moved = 0;
    c.onStageClick(new MouseEvent('click'));
    expect(component.focused()).toBeNull();

    component.focus(tile, null);
    const move = (type: string, x: number): void => {
      const e = new MouseEvent(type, { clientX: x, clientY: 0, bubbles: true });
      if (type === 'pointerdown') component.drag.start(e as unknown as PointerEvent);
      else document.dispatchEvent(e);
    };
    move('pointerdown', 0);
    move('pointermove', 3);
    expect(component.focused()).not.toBeNull();
    move('pointermove', 40);
    expect(component.focused()).toBeNull();
    move('pointerup', 40);

    component.focus(tile, null);
    c.repack();
    expect(component.focused()).toBeNull();

    component.focus(tile, null);
    isOffline.set(true);
    fixture.detectChanges();
    await settle(fixture);
    expect(component.focused()).toBeNull();
  });

  it('Now Playing rising over the field lets the focus go', async () => {
    const { component, player, fixture } = setup({ tasteBreakers: [song({ id: 'a' })] });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.kind === 'song')!,
      null,
    );
    player.nowPlayingOpen.set(true);
    fixture.detectChanges();
    expect(component.focused()).toBeNull();
  });

  it('the downloads shortcut still navigates on the first tap', async () => {
    const { component, router, fixture } = setup({
      offline: true,
      preserved: [preservedMeta({ id: 'd1' })],
    });
    await settle(fixture);
    const c = internals(component);
    vi.spyOn(c, 'tileFromEvent').mockReturnValue(
      component.tiles().find((t) => t.kind === 'downloads')!,
    );
    c.moved = 0;
    c.onStageClick(new MouseEvent('click'));
    expect(router.navigateByUrl).toHaveBeenCalledWith('/library');
    expect(component.focused()).toBeNull();
    vi.restoreAllMocks();
  });

  it('offline, a downloaded tile comes forward with no tag and no fetch, and plays from the device', async () => {
    const { component, player, libraryApi, playlistsApi, fixture } = setup({
      offline: true,
      preserved: [preservedMeta({ id: 'd1' }), preservedMeta({ id: 'd2' })],
    });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.key === 'song:d2')!,
      null,
    );
    expect(component.focused()?.tagKey).toBeNull();
    expect(component.preview()).toEqual(NO_PREVIEW);
    await component.playFocused();
    expect(libraryApi.getFilterRadio).not.toHaveBeenCalled();
    expect(playlistsApi.getPlaylist).not.toHaveBeenCalled();
    expect(player.playWithContext).toHaveBeenCalledWith(
      [expect.objectContaining({ id: 'd1' }), expect.objectContaining({ id: 'd2' })],
      1,
      { type: 'saved-offline', name: 'Downloaded' },
    );
    expect(player.startRadio).not.toHaveBeenCalled();
  });

  it('a song says where it came from, and reads artist and album once forward', async () => {
    const { component, fixture } = setup({
      recentPlays: [recent({ songId: 'r9', artist: 'Ana', album: 'Mar' })],
    });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.key === 'song:r9')!,
      null,
    );
    expect(component.focused()?.tagKey).toBe('mosaic.tag.recent');
    expect(component.focused()?.subtitle).toBe('Ana · Mar');
  });

  it("⋯ on the tile brought forward opens that tile's own menu at the button", async () => {
    const { component, entityMenu, songMenu, fixture } = setup({
      tasteBreakers: [song({ id: 'a' })],
    });
    await settle(fixture);
    component.focus(
      component.tiles().find((t) => t.kind === 'song')!,
      null,
    );
    const anchor = document.createElement('button');
    component.openFocusedMenu(anchor);
    expect(songMenu.build).toHaveBeenCalled();
    expect(entityMenu.open).toHaveBeenCalledWith(expect.objectContaining({ anchor }));
  });
});
