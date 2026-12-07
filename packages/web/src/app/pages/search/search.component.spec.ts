import { TestBed } from '@angular/core/testing';
import { Component, NO_ERRORS_SCHEMA, input, signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { SearchComponent } from './search.component';
import { SearchApiService } from '../../services/api/search-api.service';
import { DownloadsApiService } from '../../services/api/downloads-api.service';
import { LibraryApiService } from '../../services/api/library-api.service';
import { SystemApiService } from '../../services/api/system-api.service';
import type { CatalogAlbum } from '../../services/api/api-types';
import { SearchService } from '../../services/search.service';
import { TransferService } from '../../services/transfer.service';
import { AcquireService } from '../../services/acquire.service';
import type { AcquireJob } from '../../services/acquire.service';
import { PluginService, type PluginInfo } from '../../services/plugin.service';
import { AutoHuntService } from '../../services/auto-hunt.service';
import type { AlbumHuntStatus } from '../../lib/album-hunt-status';
import { PullToRefreshService } from '../../services/pull-to-refresh.service';
import { AuthService } from '../../services/auth.service';
import type { FolderGroup } from '../../lib/folder-utils';
import { GetThenHearService } from '../../services/get-then-hear.service';
import { ConfirmService } from '../../services/confirm.service';
import { formatBytes } from '../../lib/disk-usage';
import { SourceChipComponent } from '../../components/source-chip/source-chip.component';

let registeredHandler: (() => Promise<void> | void) | null = null;

const CATALOG_ALBUM: CatalogAlbum = {
  foreignAlbumId: 'dsotm-rg',
  title: 'The Dark Side of the Moon',
  artistName: 'Pink Floyd',
  artistMbid: 'pf-mbid',
  year: '1973',
  albumType: 'Album',
  secondaryTypes: [],
  coverUrl: 'http://x/c.jpg',
  trackCount: 10,
};

/** Shared across setup() calls; reset per test below so assertions don't leak. */
const transferKickPoll = vi.fn(() => Promise.resolve());

function setup(
  apiOverrides: Partial<Record<keyof SearchApiService, unknown>> = {},
  acquireOverrides: { submit?: () => Promise<string> } = {},
  // PWA share-target query params (?url=/?text=/?title=), consumed by ngOnInit
  // via this.route.snapshot.queryParamMap. Empty by default (no share intent).
  shareParams: { url?: string; text?: string; title?: string } = {},
  downloadsOverrides: object = {},
) {
  registeredHandler = null;
  transferKickPoll.mockClear();
  const acquireSubmit = vi.fn(acquireOverrides.submit ?? (() => Promise.resolve('job1')));
  const acquireCancel = vi.fn(() => Promise.resolve());
  const acquireRefresh = vi.fn(() => Promise.resolve());
  const acquireJobs = signal<AcquireJob[]>([]);
  const retryAcquireJob = vi.fn(() => of({ jobId: 'job2' }));
  const autoHunt = {
    hunt: vi.fn(),
    cancel: vi.fn(() => Promise.resolve()),
    failureFor: vi.fn((_id: number | null | undefined): string | null => null),
    beginSearch: vi.fn(),
    endSearch: vi.fn(),
    statusFor: vi.fn((_id: number): AlbumHuntStatus => ({ phase: 'idle' })),
    statusForAlbum: vi.fn(
      (_target: { artist?: string | null; title?: string | null; lidarrAlbumId?: number | null }) =>
        ({ phase: 'idle' }) as AlbumHuntStatus,
    ),
  };
  const p2rStub = {
    register: (h: () => Promise<void> | void) => {
      registeredHandler = h;
    },
    refreshing: signal(false),
    hasHandler: signal(true),
    trigger: vi.fn(),
  };
  const searchApi = {
    catalogSearch: () =>
      of({ artists: [{ mbid: 'pf-mbid', name: 'Pink Floyd' }], albums: [CATALOG_ALBUM] }),
    search: () =>
      of({ searchId: '11111111-1111-1111-1111-111111111111', errors: [], networkAvailable: false }),
    catalogResolve: () =>
      of({
        lidarrAlbumId: 55,
        totalTracks: 10,
        title: 'The Dark Side of the Moon',
        artistName: 'Pink Floyd',
      }),
    sourcesSearch: () => of({ candidates: [], sources: [] }),
    cancelSearch: () => of({ ok: true }),
    deleteSearch: () => of({ ok: true }),
    ...apiOverrides,
  };

  TestBed.configureTestingModule({
    imports: [SearchComponent],
    providers: [
      provideRouter([]),
      { provide: SearchApiService, useValue: searchApi },
      {
        provide: SystemApiService,
        useValue: {
          getSoulseekStatus: () => of({ connected: true }),
          getDownloadSettings: () =>
            of({
              transcodeLossless: { enabled: true, format: 'opus', bitRate: 192 },
              ffmpegAvailable: true,
            }),
        },
      },
      {
        provide: DownloadsApiService,
        useValue: {
          enqueueDownload: () => of({ ok: true }),
          retryAcquireJob,
          ...downloadsOverrides,
        },
      },
      { provide: LibraryApiService, useValue: { resolveArtistIdByName: () => of(null) } },
      {
        provide: TransferService,
        useValue: {
          poll: () => {},
          getStatus: () => undefined,
          kickPoll: transferKickPoll,
          acquisitionJobs: signal<unknown[]>([]),
        },
      },
      {
        provide: AcquireService,
        useValue: {
          submit: acquireSubmit,
          cancel: acquireCancel,
          refresh: acquireRefresh,
          jobs: acquireJobs,
        },
      },
      { provide: AutoHuntService, useValue: autoHunt },
      { provide: PullToRefreshService, useValue: p2rStub },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(shareParams) } },
      },
      SearchService,
      PluginService,
    ],
    schemas: [NO_ERRORS_SCHEMA],
  });

  const fixture = TestBed.createComponent(SearchComponent);
  return {
    component: fixture.componentInstance,
    fixture,
    search: TestBed.inject(SearchService),
    plugins: TestBed.inject(PluginService),
    acquireSubmit,
    acquireCancel,
    acquireRefresh,
    acquireJobs,
    retryAcquireJob,
    autoHunt,
  };
}

/** Flip a resolve-capable plugin on so link-intent detection is active. */
function enableResolve(plugins: PluginService): void {
  plugins.plugins.set([
    { id: 'ytdlp', enabled: true, capabilities: ['resolve'] } as unknown as PluginInfo,
  ]);
}

/** Flip the archive plugin on in the (real) PluginService so hasArchive() is true.
 *  'bundled-archive' is the id the server really reports (#1728). */
function enableArchive(plugins: PluginService): void {
  plugins.plugins.set([
    { id: 'bundled-archive', enabled: true, capabilities: ['resolve'] } as unknown as PluginInfo,
  ]);
}

// of() resolves on the microtask queue; flush twice for the chained catalog promise.
async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

// #1796: the empty state used raw zinc-600/700, about 1.6–2.6:1 on the dark presets.
describe('SearchComponent — empty state', () => {
  it('uses theme text tokens, never a hardcoded zinc', () => {
    const { fixture } = setup();
    fixture.detectChanges();
    const empty = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="search-empty-state"]',
    )!;
    expect(empty).toBeTruthy();
    expect(empty.innerHTML).not.toMatch(/zinc-/);
    expect(empty.querySelectorAll('.text-theme-secondary, .text-theme-muted')).toHaveLength(2);
  });
});

// A single-track or song Get could only be stopped from the Activity tab.
describe('SearchComponent — cancel a track from its row', () => {
  it('cancels the job carrying the file and frees the row', async () => {
    const { component, search, autoHunt } = setup();
    search.addDownloading('peer:a.flac');
    await component.cancelTrack('peer', 'a.flac', 'job-4');
    expect(autoHunt.cancel).toHaveBeenCalledWith('job-4');
    expect(search.downloading().has('peer:a.flac')).toBe(false);
  });

  it('a cancelled row reads idle over the failed item its job left, until the next Get', async () => {
    const { component } = setup();
    const transfers = TestBed.inject(TransferService) as unknown as {
      getStatus: (u: string, f: string) => unknown;
    };
    transfers.getStatus = () => ({ state: 'Completed, Errored' });
    const row = {
      id: 'n',
      source: 'network',
      sourceLabel: 'Peers',
      title: 'A',
      subtitle: '',
      score: 1,
      acquire: { via: 'enqueue', username: 'peer', file: { filename: 'a.flac', size: 1 } },
    } as const;
    expect(component.blendedState(row)).toBe('failed');
    await component.cancelTrack('peer', 'a.flac', 'job-4');
    expect(component.blendedState(row)).toBe('idle');
    await component.handleDownload('peer', { filename: 'a.flac', size: 1 });
    expect(component.blendedState(row)).toBe('failed');
  });

  it('a blended row finds its job through the transfer feed; a link row has none', () => {
    const { component } = setup();
    const transfers = TestBed.inject(TransferService) as unknown as {
      getStatus: (u: string, f: string) => unknown;
    };
    transfers.getStatus = (u, f) =>
      u === 'peer' && f === 'a.flac' ? { state: 'InProgress', jobId: 'job-4' } : undefined;
    const network = {
      id: 'n',
      source: 'network',
      sourceLabel: 'Peers',
      title: 'A',
      subtitle: '',
      score: 1,
      acquire: { via: 'enqueue', username: 'peer', file: { filename: 'a.flac', size: 1 } },
    } as const;
    const link = { ...network, acquire: { via: 'url', url: 'https://x' } } as const;
    expect(component.blendedJobId(network)).toBe('job-4');
    expect(component.blendedJobId(link)).toBeNull();
  });

  it('a row can cancel the Get it just made, before the feed lists the job', async () => {
    const { component } = setup(
      {},
      {},
      {},
      {
        enqueueDownload: () => of({ ok: true, queued: 1, jobId: 'job-new' }),
      },
    );
    const row = {
      id: 'n',
      source: 'network',
      sourceLabel: 'Peers',
      title: 'A',
      subtitle: '',
      score: 1,
      acquire: { via: 'enqueue', username: 'peer', file: { filename: 'b.flac', size: 1 } },
    } as const;
    expect(component.blendedJobId(row)).toBeNull();
    await component.getBlended(row);
    expect(component.blendedState(row)).toBe('working');
    expect(component.blendedJobId(row)).toBe('job-new');
  });

  // #1885: a track Get is a server job — the server finds the song and picks the copy.
  describe('server track Get', () => {
    const song = {
      id: 'network:peer:c.flac',
      source: 'network',
      sourceLabel: 'Peers',
      title: "L'estasi dell'oro",
      subtitle: '',
      score: 1,
      acquire: { via: 'enqueue', username: 'peer', file: { filename: 'c.flac', size: 1 } },
      work: { artist: 'Ennio Morricone', title: "L'estasi dell'oro", album: 'Il buono' },
    } as const;

    function serverSetup() {
      const getTrack = vi.fn((_w: unknown) => of({ jobId: 'tj-1' }));
      const enqueueDownload = vi.fn(() => of({ ok: true, queued: 1, jobId: 'direct' }));
      const ctx = setup({}, {}, {}, { getTrack, enqueueDownload });
      const feed = (
        TestBed.inject(TransferService) as unknown as {
          acquisitionJobs: ReturnType<typeof signal<unknown[]>>;
        }
      ).acquisitionJobs;
      return { ...ctx, getTrack, enqueueDownload, feed };
    }

    it('posts the song, not the copy, and follows its job on the feed', async () => {
      const { component, getTrack, enqueueDownload, feed } = serverSetup();
      await component.getBlended(song);
      expect(getTrack).toHaveBeenCalledWith(song.work);
      expect(enqueueDownload).not.toHaveBeenCalled();
      // Busy and cancellable from the click, before the feed lists the job.
      expect(component.blendedState(song)).toBe('working');
      expect(component.blendedJobId(song)).toBe('tj-1');

      feed.set([{ id: 'tj-1', state: 'done' }]);
      expect(component.blendedState(song)).toBe('done');
      expect(component.blendedJobId(song)).toBeNull();
    });

    it('a song nobody has reads failed; a cancel here reads idle', async () => {
      const { component, feed, autoHunt } = serverSetup();
      await component.getBlended(song);
      feed.set([{ id: 'tj-1', state: 'failed', error: 'No copy of "x" was found.' }]);
      expect(component.blendedState(song)).toBe('failed');

      await component.getBlended(song);
      feed.set([{ id: 'tj-1', state: 'active' }]);
      component.cancelBlended(song, 'tj-1');
      expect(autoHunt.cancel).toHaveBeenCalledWith('tj-1');
      expect(component.blendedState(song)).toBe('idle');
    });

    it('a row with no artist gets the very copy it shows', async () => {
      const { component, getTrack, enqueueDownload } = serverSetup();
      const { work: _drop, ...noArtist } = song;
      await component.getBlended(noArtist);
      expect(getTrack).not.toHaveBeenCalled();
      expect(enqueueDownload).toHaveBeenCalled();
    });
  });
});

// The page stacked five banners in raw red/blue/amber that vanished on the light
// themes, with the discography note detached below the results it explains.
describe('SearchComponent — notices', () => {
  it('puts every notice in one column, with no raw palette colours', () => {
    const { component, fixture } = setup();
    component.searchError.set('boom');
    component.resolveError.set('Lidarr said no');
    component.provisioningArtist.set('Pink Floyd');
    component.errors.set(['peer slow']);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const column = el.querySelector('[data-testid="get-notices"]')!;
    for (const id of ['search-error', 'resolve-error', 'artist-provisioning', 'source-errors']) {
      expect(column.querySelector(`[data-testid="${id}"]`), id).not.toBeNull();
    }
    expect(el.innerHTML).not.toMatch(/(red|blue|amber)-9\d\d/);
  });

  it('the catalog note sits with the notices, above the results it explains', () => {
    const { component, fixture } = setup();
    component.catalog.set({ artists: [], albums: [], albumLookupFailed: true });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const note = el.querySelector('[data-testid="discography-note"]');
    expect(note?.closest('[data-testid="get-notices"]')).not.toBeNull();
  });
});

// #1734: "No acquisition sources enabled" was a dead end. An admin gets a link
// to Extensions; anyone else who may acquire is told who can fix it.
describe('SearchComponent — no sources enabled', () => {
  function statusLine(role: string) {
    const { component, fixture } = setup();
    TestBed.inject(AuthService).role.set(role);
    component.networkConnected.set(false);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('[data-testid="source-status"]')!;
  }

  it('links an admin to Extensions', () => {
    const line = statusLine('admin');
    const link = line.querySelector('[data-testid="source-status-extensions-link"]');
    expect(link?.getAttribute('href')).toBe('/settings/plugins');
  });

  it('tells a non-admin to ask an admin, with no link they could not use', () => {
    const line = statusLine('curator');
    expect(line.querySelector('[data-testid="source-status-extensions-link"]')).toBeNull();
    expect(line.textContent).toContain('acquire.noSourcesAskAdmin'); // harness renders keys
  });
});

describe('SearchComponent — metadata-driven search', () => {
  it('populates catalog results when there are hits', async () => {
    const { component, search } = setup();
    search.setQuery('pink floyd');

    component.handleSearch(new Event('submit'));
    await flush();

    expect(component.hasCatalog()).toBe(true);
    expect(component.catalog()?.albums[0]?.title).toBe('The Dark Side of the Moon');
  });

  // #1536: the proxied catalog cover is behind auth and an <img> sends no
  // header — without the media token every card fell back to its placeholder.
  // The template binds catalogCoverUrl(); the JIT harness cannot drive the
  // child's signal input, so the binding's value is asserted here.
  it('requests a proxied catalog cover with the media token', async () => {
    const remote = `/api/cover/remote?u=${encodeURIComponent('https://images.lidarr.audio/c.jpg')}`;
    const { component, search } = setup({
      catalogSearch: () => of({ artists: [], albums: [{ ...CATALOG_ALBUM, coverUrl: remote }] }),
    });
    TestBed.inject(AuthService).setMediaKey('mk-1');
    search.setQuery('pink floyd');

    component.handleSearch(new Event('submit'));
    await flush();

    const album = component.catalog()!.albums[0]!;
    expect(component.catalogCoverUrl(album)).toBe(`${remote}&token=mk-1`);
  });

  // #1543: the album cards land ~10 s before Results; the collapsed lane header
  // must say peers are still answering.
  it('spins on the collapsed network header while peers are answering', async () => {
    const { component, search, fixture } = setup({
      search: () =>
        of({
          searchId: '11111111-1111-1111-1111-111111111111',
          errors: [],
          networkAvailable: true,
        }),
    });
    TestBed.inject(AuthService).role.set('admin');
    search.setQuery('pink floyd');
    component.handleSearch(new Event('submit'));
    await flush();
    search.setNetworkState('searching');
    fixture.detectChanges();
    const header = () =>
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="network-searching-header"]',
      );
    expect(header()).not.toBeNull();
    search.setNetworkState('complete');
    fixture.detectChanges();
    expect(header()).toBeNull();
  });

  // #1563: every search used to call the logout wipe, emptying the history
  // dropdown and the persisted "✓ Done" folder marks.
  it('a search keeps the history and the folder marks, and holds its album cards app-wide', async () => {
    const { component, search } = setup();
    search.addToHistory('christian löffler');
    search.addDownloadedFolder('peer::Music\\Mare');
    search.setQuery('pink floyd');
    component.handleSearch(new Event('submit'));
    await flush();
    expect(search.history()).toEqual(['pink floyd', 'christian löffler']);
    expect(search.downloadedFolders().has('peer::Music\\Mare')).toBe(true);
    // #1544: the cards live on the service, so the Add tab restores them.
    expect(search.catalog()?.albums.length).toBeGreaterThan(0);
    expect(component.catalog).toBe(search.catalog);
  });

  it('records which query the results answer, so editing the box does not claim them', async () => {
    const { component, search } = setup();
    search.setQuery('  pink floyd ');
    component.handleSearch(new Event('submit'));
    await flush();
    search.setQuery('pink floyd live');
    expect(search.resultsFor()).toBe('pink floyd');
  });

  // #1544: the app's own links wrote ?tab=find / ?tab=downloads (legacy, still
  // parsed for bookmarks) beside ?tab=add / ?tab=activity.
  it('navigates with the canonical tab name', () => {
    const { component } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.navigateAndSearch('mare');
    expect(navigate).toHaveBeenCalledWith(['/get'], { queryParams: { tab: 'add' } });
  });

  it('renders the catalog albums grid as an appTvNavGroup with grid axis', async () => {
    const { component, search, fixture } = setup();
    search.setQuery('pink floyd');

    component.handleSearch(new Event('submit'));
    await flush();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const group = el
      .querySelector('[data-testid="catalog-album-cover"]')
      ?.closest('[appTvNavGroup]');
    expect(group?.getAttribute('axis')).toBe('grid');
  });

  // #1841: a card's cancel stops that job and starts nothing.
  it('a card cancel stops that job', () => {
    const { component, autoHunt } = setup();
    component.cancelGet('job-7');
    expect(autoHunt.cancel).toHaveBeenCalledWith('job-7');
    expect(autoHunt.hunt).not.toHaveBeenCalled();
  });

  // One album preparing used to disable every card, on the page built to queue
  // a discography.
  it('a card resolving leaves the other cards clickable', () => {
    const second: CatalogAlbum = {
      ...CATALOG_ALBUM,
      foreignAlbumId: 'wywh-rg',
      title: 'Wish You Were Here',
    };
    const catalogResolve = vi.fn(() => NEVER);
    const { component } = setup({ catalogResolve });

    void component.huntCatalogAlbum(CATALOG_ALBUM);
    void component.huntCatalogAlbum(second);
    void component.huntCatalogAlbum(CATALOG_ALBUM);

    expect(catalogResolve).toHaveBeenCalledTimes(2);
    expect([...component.resolvingAlbums()]).toEqual(['dsotm-rg', 'wywh-rg']);
  });

  // The assertion above only proves the ATTRIBUTE is in the DOM, which
  // NO_ERRORS_SCHEMA would let pass even with the directives unimported. This
  // one proves the group's item list is actually populated and navigable —
  // the exact thing an empty items() (cross-component boundary bug) breaks.
  it('ArrowRight moves focus across the catalog albums grid (real D-pad behaviour)', async () => {
    const second: CatalogAlbum = {
      ...CATALOG_ALBUM,
      foreignAlbumId: 'wywh-rg',
      title: 'Wish You Were Here',
    };
    const { component, search, fixture } = setup({
      catalogSearch: () =>
        of({ artists: [{ mbid: 'pf-mbid', name: 'Pink Floyd' }], albums: [CATALOG_ALBUM, second] }),
    });
    search.setQuery('pink floyd');

    component.handleSearch(new Event('submit'));
    await flush();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const group = el
      .querySelector('[data-testid="catalog-album-cover"]')!
      .closest('[appTvNavGroup]')!;
    const cards: HTMLElement[] = Array.from(group.querySelectorAll('[appTvNavItem]'));
    expect(cards.length).toBe(2);
    expect(cards[0]!.getAttribute('tabindex')).toBe('0');
    expect(cards[1]!.getAttribute('tabindex')).toBe('-1');
    cards[0]!.focus();
    cards[0]!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    expect(document.activeElement).toBe(cards[1]);
  });

  it('has no catalog when the catalog has no hits', async () => {
    const { component, search } = setup({ catalogSearch: () => of({ artists: [], albums: [] }) });
    search.setQuery('zzz nothing');

    component.handleSearch(new Event('submit'));
    await flush();

    expect(component.hasCatalog()).toBe(false);
  });

  it('flags unavailability when catalog lookup fails (no Lidarr)', async () => {
    const { component, search } = setup({
      catalogSearch: () => throwError(() => new Error('404')),
    });
    search.setQuery('anything');

    component.handleSearch(new Event('submit'));
    await flush();

    expect(component.catalogUnavailable()).toBe(true);
  });

  it('resolves a searched album and calls autoHunt.hunt() with the real Lidarr id', async () => {
    const { component, autoHunt } = setup();

    await component.huntCatalogAlbum(CATALOG_ALBUM);

    expect(autoHunt.hunt).toHaveBeenCalledWith(
      expect.objectContaining({ lidarrId: 55, totalTracks: 10 }),
      'Pink Floyd',
      expect.any(Function),
    );
    expect(component.resolvingAlbums().size).toBe(0);
    // "Find manually" on a failed Get opens this album's copies, not a modal.
    const openManual = autoHunt.hunt.mock.calls[0]![2] as () => void;
    openManual();
    expect(component.copiesOpen()?.title).toBe(CATALOG_ALBUM.title);
  });

  // Hunt status is keyed by the Lidarr id, which a catalog card only learns on
  // resolve — before that it can only be idle; after, it follows its own hunt.
  // #1539: the card asks by its album — any lane's job shows on it, before any
  // click — and adds its Lidarr id once it has resolved one.
  it('a catalog card asks by its album, and by its Lidarr id once resolved', async () => {
    const { component, autoHunt } = setup();
    autoHunt.statusForAlbum.mockImplementation((target) =>
      target.lidarrAlbumId === 55
        ? { phase: 'job', stage: 'downloading', delivered: 4, expected: 10 }
        : { phase: 'idle' },
    );
    expect(component.catalogHuntStatus(CATALOG_ALBUM)).toEqual({ phase: 'idle' });
    expect(autoHunt.statusForAlbum).toHaveBeenLastCalledWith({
      artist: 'Pink Floyd',
      title: 'The Dark Side of the Moon',
      lidarrAlbumId: null,
    });

    await component.huntCatalogAlbum(CATALOG_ALBUM);

    const status = component.catalogHuntStatus(CATALOG_ALBUM);
    expect(status).toMatchObject({ phase: 'job', stage: 'downloading' });
    expect(component.catalogHuntLabel(status)).toBe('Downloading · 4/10');
  });

  it('surfaces a resolve failure without opening the modal', async () => {
    const { component, autoHunt } = setup({
      catalogResolve: () => throwError(() => new Error('not yet available')),
    });

    await component.huntCatalogAlbum(CATALOG_ALBUM);

    expect(autoHunt.hunt).not.toHaveBeenCalled();
    expect(component.resolveError()).toMatch(/not yet available/);
  });

  const archiveHit = {
    source: 'archive',
    sourceLabel: 'Internet Archive',
    kind: 'album',
    title: 'Album',
    artist: 'Artist',
    year: 2016,
    trackCount: 9,
    acquire: { via: 'url', url: 'https://archive.org/details/a1' },
  };
  const spotifyHit = {
    source: 'spotify',
    sourceLabel: 'Spotify',
    kind: 'single',
    title: 'Single',
    artist: 'Artist',
    acquire: { via: 'url', url: 'https://open.spotify.com/album/s1' },
  };

  it('asks every metadata source in one request, in parallel with the network', async () => {
    const sourcesSearch = vi.fn((_q: string) =>
      of({ candidates: [archiveHit], sources: ['archive'] }),
    );
    const { component, search } = setup({ sourcesSearch });
    search.setQuery('pink floyd');

    component.handleSearch(new Event('submit'));
    await flush();

    expect(sourcesSearch).toHaveBeenCalledTimes(1);
    expect(sourcesSearch).toHaveBeenCalledWith('pink floyd');
    expect(search.sourcesState()).toBe('complete');
    expect(search.sources().map((x) => x.title)).toEqual(['Album']);
  });

  it('blends every source into one ranked list, chip and facts from the server', async () => {
    const { component, search } = setup({
      sourcesSearch: () =>
        of({ candidates: [archiveHit, spotifyHit], sources: ['archive', 'spotify'] }),
    });
    search.setQuery('pink floyd');
    component.handleSearch(new Event('submit'));
    await flush();

    const blended = component.blendedResults();
    expect(blended.map((c) => c.id)).toEqual([
      'archive:https://archive.org/details/a1',
      'spotify:https://open.spotify.com/album/s1',
    ]);
    expect(blended[0]).toMatchObject({
      sourceLabel: 'Internet Archive',
      subtitle: 'Artist · 2016 · 9 tracks · album',
    });
    expect(component.hasSpotifyRows()).toBe(true);
  });

  it('a failed sources request leaves the network rows standing', async () => {
    const { component, search } = setup({
      sourcesSearch: () => throwError(() => new Error('down')),
    });
    search.setQuery('pink floyd');
    component.handleSearch(new Event('submit'));
    await flush();
    expect(search.sourcesState()).toBe('complete');
    expect(search.sources()).toEqual([]);
  });

  // Search is now acquisition-only (#227): local-library results were removed
  // from this page. The unified-search `res.local` payload still arrives but is
  // intentionally ignored — a search must not throw or surface owned-library rows
  // here anymore ("find what I own" lives in Library/Radio).
  it('ignores the unified-search local payload without error (acquisition-only Search)', async () => {
    const localAlbum = {
      id: 'loc-album-1',
      name: 'Ídolo',
      artist: 'C. Tangana',
      year: 2021,
      coverArt: 'loc-album-1',
      songCount: 11,
      classification: 'album',
    };
    const { component, search } = setup({
      search: () =>
        of({
          searchId: '11111111-1111-1111-1111-111111111111',
          errors: [],
          networkAvailable: false,
          local: { artists: [], albums: [localAlbum], songs: [] },
        }),
    });
    search.setQuery('C. Tangana Ídolo');

    component.handleSearch(new Event('submit'));
    await flush();

    // No local-results signal remains; the search settled cleanly.
    expect((component as unknown as { libraryAlbums?: unknown }).libraryAlbums).toBeUndefined();
    expect(component.searchError()).toBeNull();
  });

  it('getBlended submits a url candidate through the acquire pipeline and marks it queued, not in the library', async () => {
    const { component, acquireSubmit } = setup();
    const candidate = {
      id: 'archive:a1',
      source: 'archive' as const,
      sourceLabel: 'Internet Archive',
      title: 'Album',
      subtitle: 'Artist',
      score: 62,
      acquire: { via: 'url' as const, url: 'https://archive.org/details/a1' },
    };

    await component.getBlended(candidate);

    expect(acquireSubmit).toHaveBeenCalledWith('https://archive.org/details/a1');
    expect(component.blendedState(candidate)).toBe('queued');
  });

  // A failed album.lookup surfaces as a retryable outage note, never as the
  // misleading "no albums" + Lidarr-mutating discography CTA (#665).
  it('retryCatalog re-runs only the catalog lookup and replaces the failed result', async () => {
    let calls = 0;
    const failed = {
      artists: [{ mbid: 'od', name: 'One Direction' }],
      albums: [],
      scopedArtist: 'One Direction',
      discographyUnavailable: true,
      albumLookupFailed: true,
    };
    const { component, search } = setup({
      catalogSearch: () => {
        calls++;
        return calls === 1
          ? of(failed)
          : of({ artists: [{ mbid: 'od', name: 'One Direction' }], albums: [CATALOG_ALBUM] });
      },
    });
    search.setQuery('One Direction');
    component.handleSearch(new Event('submit'));
    await flush();

    expect(component.discographyNote()?.kind).toBe('lookup-failed');
    expect(component.canLoadDiscography()).toBe(false); // outage hides the mutating CTA

    await component.retryCatalog();
    expect(calls).toBe(2);
    expect(component.catalog()?.albums.length).toBe(1);
    expect(component.discographyNote()).toBeNull();
  });

  it('retryCatalog retries the searched query, not an unsent edit in the box', async () => {
    const catalogSearch = vi.fn(() => of({ artists: [], albums: [], albumLookupFailed: true }));
    const { component, search } = setup({ catalogSearch });
    search.setQuery('Soda Stereo');
    component.handleSearch(new Event('submit'));
    await flush();
    search.setQuery('Cerati');
    await component.retryCatalog();
    expect(catalogSearch).toHaveBeenLastCalledWith('Soda Stereo');
    expect(search.resultsFor()).toBe('Soda Stereo');
  });

  it('a failing retryCatalog flips catalogUnavailable instead of throwing', async () => {
    const catalogSearch = vi.fn(() => of({ artists: [], albums: [], albumLookupFailed: true }));
    const { component, search } = setup({ catalogSearch });
    search.setQuery('One Direction');
    component.handleSearch(new Event('submit'));
    await flush();

    catalogSearch.mockReturnValue(throwError(() => new Error('catalog down')));
    await component.retryCatalog();
    expect(component.catalogUnavailable()).toBe(true);
  });

  // The unified feed carries no per-file percent (#663), so completion must key
  // off the transfer state — the old `percent === 100` check could never fire.
  it('blendedState reaches done for an enqueue candidate when its transfer completes', () => {
    const { component } = setup();
    const transfers = TestBed.inject(TransferService) as { getStatus: unknown };
    transfers.getStatus = () => ({ state: 'Completed, Succeeded' });

    const candidate = {
      id: 'network:u:f.flac',
      source: 'network' as const,
      sourceLabel: 'Soulseek',
      title: 'Song',
      subtitle: 'peer',
      score: 80,
      acquire: { via: 'enqueue' as const, username: 'u', file: { filename: 'f.flac', size: 1 } },
    };

    expect(component.blendedState(candidate)).toBe('done');
  });
});

describe('SearchComponent — what the provider holds (#1538)', () => {
  const peer = (username: string, dir: string, n: number) => ({
    username,
    freeUploadSlots: 1,
    uploadSpeed: 1,
    queueLength: 0,
    files: Array.from({ length: n }, (_, i) => ({
      filename: `${dir}\\0${i + 1} T.flac`,
      size: 10,
    })),
  });
  const WYWH: CatalogAlbum = {
    ...CATALOG_ALBUM,
    foreignAlbumId: 'wywh',
    title: 'Wish You Were Here',
    trackCount: 5,
  };

  function seeded(state: 'searching' | 'complete') {
    const ctx = setup();
    ctx.component.catalog.set({
      artists: [],
      albums: [CATALOG_ALBUM, WYWH],
      scopedArtist: 'Pink Floyd',
    });
    ctx.search.network.set([
      peer('a', 'Music\\Pink Floyd\\The Dark Side of the Moon (1973)', 10),
      peer('b', 'Pink Floyd - The Dark Side of the Moon [FLAC]', 10),
      peer('c', 'Music\\Pink Floyd\\1979 - The Wall', 26),
    ] as never);
    ctx.search.setNetworkState(state);
    return ctx;
  }

  it('marks a catalog card with the peers holding it', () => {
    const { component } = seeded('complete');
    expect(component.catalogAvailabilityOf(CATALOG_ALBUM)).toMatchObject({
      peers: 2,
      complete: true,
      lossless: true,
    });
    expect(component.availabilityLabel(component.catalogAvailabilityOf(CATALOG_ALBUM)!)).toContain(
      'FLAC',
    );
  });

  // A slow peer must never demote an album: "none" is a fact only once every peer answered.
  it('says "no copy" only after the network search completed', () => {
    const { component, search } = seeded('searching');
    expect(component.catalogAvailabilityOf(WYWH)).toBeUndefined();
    search.setNetworkState('complete');
    expect(component.catalogAvailabilityOf(WYWH)).toBeNull();
  });

  // A card that moves after it is drawn moves under the pointer.
  it('keeps the catalog order when the search completes', () => {
    const { component, search } = seeded('searching');
    component.catalog.set({
      artists: [],
      albums: [WYWH, CATALOG_ALBUM],
      scopedArtist: 'Pink Floyd',
    });
    search.setNetworkState('complete');
    expect(component.catalogAvailabilityOf(WYWH)).toBeNull();
    expect(component.orderedCatalogAlbums().map((a) => a.foreignAlbumId)).toEqual([
      'wywh',
      'dsotm-rg',
    ]);
  });

  it("opens a catalog card's copies in the picker, and gets the chosen one", () => {
    const { component } = seeded('complete');
    const download = vi.spyOn(component, 'downloadFolder').mockResolvedValue(undefined as never);
    component.showCatalogCopies(CATALOG_ALBUM);
    const open = component.copiesOpen()!;
    const copies = open.copies();
    expect(open.title).toBe(CATALOG_ALBUM.title);
    expect(copies.length).toBeGreaterThan(0);
    expect(copies[0]!.totalTracks).toBe(CATALOG_ALBUM.trackCount);

    component.getCopy(copies[0]!, false);
    expect(download).toHaveBeenCalledWith(copies[0]!.folder, false);
    expect(component.copiesOpen()).toBeNull();
  });

  it('upgrades the picker rows with the hunt scores, and gets a scored copy with alternates', async () => {
    const candidate = (username: string, matchPct: number) => ({
      username,
      directory: `Music\\${username}\\The Dark Side of the Moon`,
      files: [{ filename: `${username}/01.flac`, size: 10 }],
      matchedTracks: 10,
      totalTracks: 10,
      matchPct,
      format: 'FLAC',
      estimatedSizeMb: 300,
      isLive: false,
      freeUploadSlots: 1,
      queueLength: 0,
      uploadSpeed: 1,
    });
    const huntDownload = vi.fn((..._args: unknown[]) => of({ ok: true, queued: 10 }));
    const ctx = setup(
      {},
      {},
      {},
      {
        huntAlbumBase: () =>
          of({
            candidates: [candidate('z', 98), candidate('y', 70)],
            totalTracks: 10,
            skewNeeded: false,
          }),
        huntAlbumSkew: () => of({ candidates: [] }),
        huntDownload,
      },
    );
    ctx.plugins.plugins.set([
      {
        id: 'slskd',
        name: 'Soulseek',
        enabled: true,
        remote: true,
        kind: 'acquisition',
        capabilities: ['download'],
      } as unknown as PluginInfo,
    ]);
    ctx.component.catalog.set({ artists: [], albums: [CATALOG_ALBUM], scopedArtist: 'Pink Floyd' });
    ctx.search.network.set([
      peer('a', 'Music\\Pink Floyd\\The Dark Side of the Moon (1973)', 10),
    ] as never);
    ctx.search.setNetworkState('complete');

    ctx.component.showCatalogCopies(CATALOG_ALBUM);
    expect(ctx.component.copiesSearching()).toBe(true);
    for (let i = 0; i < 5; i++) await flush();

    const rows = ctx.component.pickerCopies();
    expect(rows.map((r) => r.username)).toEqual(['z', 'y', 'a']);
    expect(rows[0]!.matchPct).toBe(98);
    expect(ctx.component.copiesSearching()).toBe(false);

    ctx.component.getCopy(rows[1]!, false);
    await flush();
    expect(huntDownload).toHaveBeenCalledTimes(1);
    const [lidarrId, payload, replace] = huntDownload.mock.calls[0]! as [
      number,
      { selected: { username: string }; alternates: { username: string }[] },
      boolean,
    ];
    expect(lidarrId).toBe(55);
    expect(payload.selected.username).toBe('y');
    expect(payload.alternates.map((a) => a.username)).toEqual(['z']);
    expect(replace).toBe(false);
    expect(ctx.component.copiesOpen()).toBeNull();
  });

  it('a card shows the failure of its last Get, once it knows its Lidarr id', async () => {
    const { component, autoHunt } = setup();
    autoHunt.failureFor.mockImplementation((id) => (id === 55 ? 'no peer had it' : null));
    expect(component.catalogFailure(CATALOG_ALBUM)).toBeNull();
    await component.huntCatalogAlbum(CATALOG_ALBUM);
    expect(component.catalogFailure(CATALOG_ALBUM)).toBe('no peer had it');
  });

  it('a source-only album opens its copies in the same picker', () => {
    const { component } = seeded('complete');
    const [wall] = component.providerAlbums();
    component.openProviderCopies(wall!);
    expect(
      component
        .copiesOpen()!
        .copies()
        .map((c) => c.username),
    ).toEqual(['c']);
  });

  it("prefers the server's library mark, which sees the whole library", () => {
    const { component, search } = seeded('complete');
    search.localAlbums.set([]);
    const held = { ...CATALOG_ALBUM, trackCount: 10, library: { albumId: 'lib-1', songs: 7 } };
    expect(component.catalogLibraryState(held)).toEqual({ albumId: 'lib-1', partial: true });
    expect(
      component.catalogLibraryState({ ...held, library: { albumId: 'lib-1', songs: 10 } }),
    ).toEqual({ albumId: 'lib-1', partial: false });
    expect(component.catalogLibraryState(CATALOG_ALBUM)).toBeNull();
  });

  it('a partly-held album completes: its Get names the library album', async () => {
    const { component, autoHunt } = setup();
    await component.huntCatalogAlbum({
      ...CATALOG_ALBUM,
      library: { albumId: 'lib-1', songs: 7 },
    });
    expect(autoHunt.hunt).toHaveBeenCalledWith(
      expect.objectContaining({ localAlbumId: 'lib-1', localTrackCount: 7 }),
      'Pink Floyd',
      expect.any(Function),
    );
  });

  it('marks a card whose album the library holds, whole or in part', () => {
    const { component, search } = seeded('complete');
    search.localAlbums.set([
      { id: 'a1', name: 'The Dark Side Of The Moon', artist: 'Pink Floyd', songCount: 10 },
    ]);
    expect(component.libraryStateOf('Pink Floyd', 'The Dark Side of the Moon', 10)).toEqual({
      albumId: 'a1',
      partial: false,
    });
    expect(component.libraryStateOf('Pink Floyd', 'The Dark Side of the Moon', 12)).toEqual({
      albumId: 'a1',
      partial: true,
    });
    expect(component.libraryStateOf('Pink Floyd', 'Animals', 5)).toBeNull();
  });

  it('offers the albums only the provider holds', () => {
    const { component } = seeded('complete');
    const [wall] = component.providerAlbums();
    expect(wall).toMatchObject({ title: 'The Wall', artist: 'Pink Floyd' });
  });

  it('All copies opens every folder the search saw in the picker, live, with Get all', () => {
    const { component, search } = seeded('searching');
    component.openAllCopies();
    const open = component.copiesOpen()!;
    expect(open.all).toBe(true);
    expect(component.pickerCopies().length).toBe(component.folderGroups().length);
    search.network.update((n) => [
      ...n,
      {
        username: 'late',
        freeUploadSlots: 1,
        uploadSpeed: 1,
        queueLength: 0,
        files: [{ filename: 'Music\\Late\\Animals\\01 Dogs.flac', size: 1_000_000 }],
      } as never,
    ]);
    expect(component.pickerCopies().map((c) => c.username)).toContain('late');
  });

  it('a provider card gets the fullest copy', () => {
    const { component } = seeded('complete');
    const download = vi.spyOn(component, 'downloadFolder').mockResolvedValue(undefined as never);
    const [wall] = component.providerAlbums();
    component.getBestProviderCopy(wall!);
    expect(download).toHaveBeenCalledWith(wall!.availability.folders[0]);
  });
});

describe('SearchComponent — one album = one download in the folder lane (#1539)', () => {
  const folder = (n: number): FolderGroup => ({
    username: 'Johnyboy123',
    uploadSpeed: 1,
    directory:
      'Elektronika\\Damian Lazarus & The Ancient Moons - Message From The Other Side [2015]',
    files: Array.from({ length: n }, (_, i) => ({
      filename: `Elektronika\\Damian Lazarus & The Ancient Moons - Message From The Other Side [2015]\\0${i + 1} T.flac`,
      size: 10,
    })),
  });

  it('names an album-shaped folder by its "Artist - Album" leaf, and a 2-track one not at all', () => {
    const { component } = setup();
    expect(component.folderAlbumTarget(folder(3))).toEqual({
      artist: 'Damian Lazarus & The Ancient Moons',
      title: 'Message From The Other Side',
    });
    expect(component.folderAlbumTarget(folder(2))).toBeNull();
  });

  it('sends the album intent with the folder grab', async () => {
    const enqueueDownload = vi.fn(() => of({ ok: true, queued: 3, jobId: 'j1' }));
    const { component } = setup({}, {}, {}, { enqueueDownload });
    await component.downloadFolder(folder(3));
    expect(enqueueDownload).toHaveBeenCalledWith('Johnyboy123', expect.any(Array), {
      album: { artist: 'Damian Lazarus & The Ancient Moons', title: 'Message From The Other Side' },
      replace: false,
    });
  });

  it("treats the server's already-downloading 409 as news, not an error, and un-marks the folder", async () => {
    const enqueueDownload = vi.fn(() =>
      throwError(() => ({ status: 409, error: { error: 'already-downloading', jobId: 'live' } })),
    );
    const { component, search } = setup({}, {}, {}, { enqueueDownload });
    const group = folder(3);
    await component.downloadFolder(group);
    expect(component.downloadError()).toBeNull();
    expect(search.downloadedFolders().has(`${group.username}:${group.directory}`)).toBe(false);
    expect(transferKickPoll).toHaveBeenCalled();
  });
});

describe('SearchComponent — Download all asks first (#1542)', () => {
  const peer = (username: string, n: number) => ({
    username,
    freeUploadSlots: 1,
    uploadSpeed: 1,
    queueLength: 0,
    files: Array.from({ length: n }, (_, i) => ({
      filename: `Music\\${username}\\0${i + 1} T.flac`,
      size: 1_000_000,
    })),
  });

  function seeded(answer: boolean) {
    const enqueueDownload = vi.fn(() => of({ ok: true, queued: 1, jobId: 'j' }));
    const ctx = setup({}, {}, {}, { enqueueDownload });
    ctx.search.network.set([peer('a', 2), peer('b', 3)] as never);
    const confirm = TestBed.inject(ConfirmService);
    const ask = vi.spyOn(confirm, 'ask').mockResolvedValue(answer);
    return { ...ctx, ask, enqueueDownload };
  }

  it('names the count, the peers and the size before queuing anything', async () => {
    const { component, ask, enqueueDownload } = seeded(false);
    await component.requestDownloadAll();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]![0]).toBe(
      component.i18n.t('acquire.downloadAllConfirm', {
        count: 5,
        peers: 2,
        size: formatBytes(5_000_000),
      }),
    );
    // Queuing downloads loses nothing, so it opens without the destructive `warning` (#1659).
    expect(ask.mock.calls[0]![1]).toMatchObject({ destructive: false });
    expect(enqueueDownload).not.toHaveBeenCalled();
  });

  it('queues one download per peer once confirmed', async () => {
    const { component, enqueueDownload } = seeded(true);
    await component.requestDownloadAll();
    expect(enqueueDownload).toHaveBeenCalledTimes(2);
  });
});

// #1663: the omnibox recognises a link while it is typed/pasted, before submit.
// SourceChipComponent's input.required inputs throw NG0950 when nested under
// this JIT harness (src/testing/signal-input.ts, landmine 1); its own spec covers it.
@Component({ selector: 'app-source-chip', template: '' })
class SourceChipStub {
  readonly source = input<unknown>();
  readonly label = input<unknown>();
}

describe('SearchComponent — live link recognition', () => {
  beforeEach(() => {
    TestBed.overrideComponent(SearchComponent, {
      remove: { imports: [SourceChipComponent] },
      add: { imports: [SourceChipStub] },
    });
  });

  function render(query: string, resolvers: Partial<PluginInfo>[] | null) {
    const ctx = setup();
    TestBed.inject(AuthService).role.set('admin');
    if (resolvers) {
      ctx.plugins.plugins.set(
        resolvers.map(
          (r) => ({ id: 'r', enabled: true, capabilities: ['resolve'], ...r }) as PluginInfo,
        ),
      );
    }
    ctx.search.setQuery(query);
    ctx.fixture.detectChanges();
    const el: HTMLElement = ctx.fixture.nativeElement;
    const q = (id: string) => el.querySelector(`[data-testid="${id}"]`);
    return { ...ctx, el, q };
  }

  it('shows the chip and flips the button to Get as a link is pasted, without submitting', () => {
    const { q, component, acquireSubmit } = render('https://www.youtube.com/watch?v=x', [
      { urlPatterns: ['^https?://'] },
    ]);
    const chip = q('search-link-chip');
    expect(chip?.getAttribute('data-source')).toBe('youtube');
    // The visible host + kind are the name: an aria-label would hide the kind.
    expect(chip?.hasAttribute('aria-label')).toBe(false);
    expect(chip?.textContent).toContain('acquire.linkRecognised');
    expect(chip?.textContent).toContain('acquire.linkKind.video');
    expect(chip?.closest('[role="status"]')).toBe(q('search-link-status'));
    expect(q('search-link-kind')?.textContent?.trim()).toBe('acquire.linkKind.video');
    expect(q('search-submit')?.textContent?.trim()).toBe('acquire.get');
    // Owner decision on #1663: a paste never submits by itself.
    expect(component.linkIntent()).toBeNull();
    expect(acquireSubmit).not.toHaveBeenCalled();
    expect(q('search-link-unsupported')).toBeNull();
  });

  it('shows no chip and no detection before a resolver is enabled (compliance)', () => {
    const { q, component } = render('https://www.youtube.com/watch?v=x', null);
    expect(component.liveLinkIntent()).toBeNull();
    expect(q('search-link-chip')).toBeNull();
    // The live region exists before the chip, so the chip's arrival announces.
    expect(q('search-link-status')?.getAttribute('role')).toBe('status');
    expect(q('search-link-unsupported')).toBeNull();
    expect(q('search-submit')?.textContent?.trim()).toBe('acquire.search');
  });

  it('keeps the Search label for ordinary text', () => {
    const { q } = render('pink floyd', [{ urlPatterns: ['^https?://'] }]);
    expect(q('search-link-chip')).toBeNull();
    expect(q('search-submit')?.textContent?.trim()).toBe('acquire.search');
  });

  it('says so when no enabled resolver claims the link', () => {
    const archive = '^https?://([a-z0-9-]+\\.)?archive\\.org/';
    const { q, fixture, search } = render('https://youtu.be/x', [{ urlPatterns: [archive] }]);
    expect(q('search-link-chip')).not.toBeNull();
    expect(q('search-link-unsupported')).not.toBeNull();
    expect(q('search-input')?.getAttribute('aria-describedby')).toBe('search-link-unsupported');

    search.setQuery('https://archive.org/details/x');
    fixture.detectChanges();
    expect(q('search-link-unsupported')).toBeNull();
  });

  it('never calls a link unsupported when a resolver lists no patterns', () => {
    const { q } = render('https://youtu.be/x', [{}]);
    expect(q('search-link-chip')).not.toBeNull();
    expect(q('search-link-unsupported')).toBeNull();
  });

  it('Enter on a recognised link opens the card, not a search', async () => {
    const { component, fixture, q } = render('https://youtu.be/x', [
      { urlPatterns: ['^https?://'] },
    ]);
    component.handleSearch(new Event('submit'));
    await flush();
    fixture.detectChanges();
    expect(component.linkIntent()).toEqual(expect.objectContaining({ source: 'youtube' }));
    expect(q('link-intent-card')).not.toBeNull();
  });
});

describe('SearchComponent — link-intent card (merged URL acquisition)', () => {
  it('does not treat a pasted URL as a link intent when no resolve plugin is enabled', async () => {
    const { component, search } = setup();
    search.setQuery('https://youtu.be/dQw4w9WgXcQ');

    component.handleSearch(new Event('submit'));
    await flush();

    expect(component.linkIntent()).toBeNull();
  });

  it('renders a link intent and fires no search when a resolve plugin is enabled', async () => {
    const searchSpy = vi.fn(() =>
      of({ searchId: '11111111-1111-1111-1111-111111111111', errors: [], networkAvailable: false }),
    );
    const { component, search, plugins } = setup({ search: searchSpy });
    enableResolve(plugins);
    search.setQuery('https://youtu.be/dQw4w9WgXcQ');

    component.handleSearch(new Event('submit'));
    await flush();

    expect(component.linkIntent()).toEqual(
      expect.objectContaining({ source: 'youtube', sourceLabel: 'YouTube' }),
    );
    expect(searchSpy).not.toHaveBeenCalled();
  });

  it('leaves normal text search unaffected when a resolve plugin is enabled', async () => {
    const { component, search, plugins } = setup();
    enableResolve(plugins);
    search.setQuery('pink floyd');

    component.handleSearch(new Event('submit'));
    await flush();

    expect(component.linkIntent()).toBeNull();
    expect(component.hasCatalog()).toBe(true);
  });

  it('clears stale search results when a link intent follows a prior search', async () => {
    const { component, search, plugins } = setup();
    enableResolve(plugins);
    search.setQuery('pink floyd');

    component.handleSearch(new Event('submit'));
    await flush();

    expect(component.hasCatalog()).toBe(true);

    search.setQuery('https://youtu.be/dQw4w9WgXcQ');
    component.handleSearch(new Event('submit'));
    await flush();

    expect(component.hasCatalog()).toBe(false);
    expect(component.linkIntent()).toEqual(
      expect.objectContaining({ source: 'youtube', sourceLabel: 'YouTube' }),
    );
  });

  // Issue #595 — the Downloads feed polls on a 30s idle timer, so without an
  // explicit kick a pasted link showed a nav badge and no card for up to half a
  // minute. `kickPoll`'s own contract is "call after initiating a download".
  it('submitLinkIntent kicks an immediate transfer poll so the card appears at once', async () => {
    const { component } = setup();
    component.linkIntent.set({
      url: 'https://www.youtube.com/playlist?list=PL123',
      source: 'youtube',
      sourceLabel: 'YouTube',
      host: 'www.youtube.com',
      kind: null,
    });

    await component.submitLinkIntent();

    expect(transferKickPoll).toHaveBeenCalled();
  });

  it('submitLinkIntent does not kick a poll when the submit failed', async () => {
    const { component, acquireSubmit } = setup();
    acquireSubmit.mockRejectedValueOnce(new Error('nope'));
    component.linkIntent.set({
      url: 'https://youtu.be/dQw4w9WgXcQ',
      source: 'youtube',
      sourceLabel: 'YouTube',
      host: 'youtu.be',
      kind: null,
    });

    await component.submitLinkIntent();

    expect(transferKickPoll).not.toHaveBeenCalled();
  });

  it('submitLinkIntent submits the URL through the acquire pipeline', async () => {
    const { component, acquireSubmit } = setup();
    component.linkIntent.set({
      url: 'https://youtu.be/dQw4w9WgXcQ',
      source: 'youtube',
      sourceLabel: 'YouTube',
      host: 'youtu.be',
      kind: null,
    });

    await component.submitLinkIntent();

    // YouTube single-watch URLs (no `&list=`) don't carry a playlist signal
    // and aren't archive.org, so `as` is undefined here.
    expect(acquireSubmit).toHaveBeenCalledWith('https://youtu.be/dQw4w9WgXcQ', undefined, {
      as: undefined,
    });
  });

  it('does not submit twice while the first submit is still in flight', async () => {
    // The regression this pins: the acquire job list only shows the new job on
    // the next poll, so between click and response there is nothing to hide the
    // Get button — a second click used to start a second download of the same link.
    let resolveSubmit!: (id: string) => void;
    const { component, acquireSubmit } = setup(
      {},
      { submit: () => new Promise<string>((res) => (resolveSubmit = res)) },
    );
    component.linkIntent.set({
      url: 'https://youtu.be/dQw4w9WgXcQ',
      source: 'youtube',
      sourceLabel: 'YouTube',
      host: 'youtu.be',
      kind: null,
    });

    const first = component.submitLinkIntent();
    expect(component.linkSubmitting()).toBe(true);
    await component.submitLinkIntent(); // second click, still in flight
    expect(acquireSubmit).toHaveBeenCalledTimes(1);

    resolveSubmit('job1');
    await first;
    expect(component.linkSubmitting()).toBe(false);
  });

  it('does not resubmit once a job for the link already exists', async () => {
    const { component, acquireSubmit, acquireJobs } = setup();
    component.linkIntent.set({
      url: 'https://youtu.be/dQw4w9WgXcQ',
      source: 'youtube',
      sourceLabel: 'YouTube',
      host: 'youtu.be',
      kind: null,
    });
    acquireJobs.set([
      {
        id: 'job1',
        backend: 'ytdlp',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        label: null,
        state: 'running',
        progress: null,
        error: null,
        created_at: 0,
      },
    ]);

    await component.submitLinkIntent();

    expect(acquireSubmit).not.toHaveBeenCalled();
  });

  it('clears the in-flight guard after a failed submit so the user can retry', async () => {
    const { component } = setup({}, { submit: () => Promise.reject(new Error('boom')) });
    component.linkIntent.set({
      url: 'https://example.com/track.mp3',
      source: 'link',
      sourceLabel: 'Link',
      host: 'example.com',
      kind: null,
    });

    await component.submitLinkIntent();

    expect(component.linkSubmitting()).toBe(false);
  });

  it('surfaces a submit failure on the card instead of throwing', async () => {
    const { component } = setup(
      {},
      { submit: () => Promise.reject(new Error('no plugin available')) },
    );
    component.linkIntent.set({
      url: 'https://example.com/track.mp3',
      source: 'link',
      sourceLabel: 'Link',
      host: 'example.com',
      kind: null,
    });

    await component.submitLinkIntent();

    expect(component.linkSubmitError()).toBe('no plugin available');
  });

  it('opens Spotify instead of submitting when spotDL is unavailable', async () => {
    const { component, acquireSubmit } = setup();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    component.linkIntent.set({
      url: 'https://open.spotify.com/album/abc',
      source: 'spotify',
      sourceLabel: 'Spotify',
      host: 'open.spotify.com',
      kind: null,
    });

    await component.submitLinkIntent();

    expect(openSpy).toHaveBeenCalledWith(
      'https://open.spotify.com/album/abc',
      '_blank',
      'noopener',
    );
    expect(acquireSubmit).not.toHaveBeenCalled();
    openSpy.mockRestore();
  });

  it('derives linkJob from the shared acquire job list by URL', () => {
    const { component, acquireJobs } = setup();
    component.linkIntent.set({
      url: 'https://youtu.be/dQw4w9WgXcQ',
      source: 'youtube',
      sourceLabel: 'YouTube',
      host: 'youtu.be',
      kind: null,
    });
    acquireJobs.set([
      {
        id: 'job1',
        backend: 'ytdlp',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        label: null,
        state: 'running',
        progress: { done: 1, total: 3 },
        error: null,
        created_at: Date.now(),
      },
    ]);

    expect(component.linkJob()?.id).toBe('job1');
  });

  it('cancelLinkJob cancels the tracked job', async () => {
    const { component, acquireJobs, acquireCancel } = setup();
    component.linkIntent.set({
      url: 'https://youtu.be/dQw4w9WgXcQ',
      source: 'youtube',
      sourceLabel: 'YouTube',
      host: 'youtu.be',
      kind: null,
    });
    acquireJobs.set([
      {
        id: 'job1',
        backend: 'ytdlp',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        label: null,
        state: 'running',
        progress: null,
        error: null,
        created_at: Date.now(),
      },
    ]);

    await component.cancelLinkJob();

    expect(acquireCancel).toHaveBeenCalledWith('job1');
  });

  it('retryLinkJob calls the retry endpoint and refreshes the job list', async () => {
    const { component, acquireJobs, retryAcquireJob, acquireRefresh } = setup();
    component.linkIntent.set({
      url: 'https://youtu.be/dQw4w9WgXcQ',
      source: 'youtube',
      sourceLabel: 'YouTube',
      host: 'youtu.be',
      kind: null,
    });
    acquireJobs.set([
      {
        id: 'job1',
        backend: 'ytdlp',
        url: 'https://youtu.be/dQw4w9WgXcQ',
        label: null,
        state: 'failed',
        progress: null,
        error: 'boom',
        created_at: Date.now(),
      },
    ]);

    await component.retryLinkJob();

    expect(retryAcquireJob).toHaveBeenCalledWith('job1');
    expect(acquireRefresh).toHaveBeenCalled();
  });

  it('ngOnInit submits a share-target URL even when no resolve plugin is enabled', async () => {
    const { component, plugins, acquireSubmit } = setup(
      {},
      {},
      { url: 'https://youtu.be/dQw4w9WgXcQ' },
    );

    expect(plugins.hasResolve()).toBe(false);

    component.ngOnInit();
    await flush();

    expect(component.linkIntent()).toEqual(
      expect.objectContaining({ url: 'https://youtu.be/dQw4w9WgXcQ', source: 'youtube' }),
    );
    expect(acquireSubmit).toHaveBeenCalledWith('https://youtu.be/dQw4w9WgXcQ', undefined, {
      as: undefined,
    });
  });

  it('dismissLinkIntent clears the card and any error', () => {
    const { component } = setup();
    component.linkIntent.set({
      url: 'https://example.com',
      source: 'link',
      sourceLabel: 'Link',
      host: 'example.com',
      kind: null,
    });
    component.linkSubmitError.set('boom');

    component.dismissLinkIntent();

    expect(component.linkIntent()).toBeNull();
    expect(component.linkSubmitError()).toBeNull();
  });
});

describe('SearchComponent — transcode reminder', () => {
  it('transcodeActive only when the setting is enabled AND ffmpeg is present', () => {
    const { component } = setup();

    component.downloadSettings.set({
      transcodeLossless: { enabled: true, format: 'opus', bitRate: 192 },
      ffmpegAvailable: true,
    });
    expect(component.transcodeActive()).toBe(true);
    expect(component.transcodeBitRate()).toBe(192);

    component.downloadSettings.set({
      transcodeLossless: { enabled: false, format: 'opus', bitRate: 192 },
      ffmpegAvailable: true,
    });
    expect(component.transcodeActive()).toBe(false);

    component.downloadSettings.set({
      transcodeLossless: { enabled: true, format: 'opus', bitRate: 192 },
      ffmpegAvailable: false,
    });
    expect(component.transcodeActive()).toBe(false);
  });

  it('isLosslessCandidate is true only for a lossless enqueue pick', () => {
    const { component } = setup();
    const base = {
      id: 'x',
      source: 'network' as const,
      sourceLabel: 'Soulseek',
      title: 't',
      subtitle: '',
      score: 1,
    };
    const flac = {
      ...base,
      acquire: { via: 'enqueue' as const, username: 'u', file: { filename: 'song.flac', size: 1 } },
    };
    const mp3 = {
      ...base,
      acquire: { via: 'enqueue' as const, username: 'u', file: { filename: 'song.mp3', size: 1 } },
    };
    const url = { ...base, acquire: { via: 'url' as const, url: 'http://x' } };

    expect(component.isLosslessCandidate(flac)).toBe(true);
    expect(component.isLosslessCandidate(mp3)).toBe(false);
    expect(component.isLosslessCandidate(url)).toBe(false);
  });
});

describe('SearchComponent — Top result, sections and scope (#1885)', () => {
  const tracks = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      filename: `Artist/${i}-Title${i}.flac`,
      size: 1000,
      artist: 'Artist',
      title: `Title ${i}`,
    }));

  it('an artist + album query tops with that album and keeps it out of the grid', async () => {
    const { component, search } = setup();
    search.setQuery('pink floyd dark side of the moon');
    component.handleSearch(new Event('submit'));
    await flush();
    const top = component.topResult();
    expect(top?.kind).toBe('album');
    expect(component.gridCatalogAlbums()).toHaveLength(0);
  });

  it('a bare artist query tops with the artist', async () => {
    const { component, search } = setup({
      catalogSearch: () =>
        of({
          artists: [{ mbid: 'pf-mbid', name: 'Pink Floyd' }],
          albums: [CATALOG_ALBUM],
          scopedArtist: 'Pink Floyd',
        }),
    });
    search.setQuery('Pink Floyd');
    component.handleSearch(new Event('submit'));
    await flush();
    expect(component.topResult()).toMatchObject({ kind: 'artist', artist: { name: 'Pink Floyd' } });
    expect(component.gridCatalogAlbums()).toHaveLength(1);
  });

  it('a track query tops with the first track, pinned while more peers answer', async () => {
    const { component, search } = setup({ catalogSearch: () => of({ artists: [], albums: [] }) });
    search.setQuery('title');
    component.handleSearch(new Event('submit'));
    await flush();
    search.setNetwork([{ username: 'p1', freeUploadSlots: 1, uploadSpeed: 1, files: tracks(3) }]);
    const first = component.topResult();
    expect(first?.kind).toBe('track');
    TestBed.tick();
    const firstId = first?.kind === 'track' ? first.track.id : '';
    expect(component.trackResults().some((c) => c.id === firstId)).toBe(false);

    // A faster peer would now rank first; the Top result does not move.
    search.setNetwork([
      { username: 'p0', freeUploadSlots: 1, uploadSpeed: 999, files: tracks(3).slice(2) },
      { username: 'p1', freeUploadSlots: 1, uploadSpeed: 1, files: tracks(3) },
    ]);
    const after = component.topResult();
    expect(after?.kind === 'track' && after.track.id).toBe(firstId);
  });

  it('the Tracks scope lists more tracks; Albums hides them', () => {
    const { component, search } = setup();
    search.setNetwork([{ username: 'p', freeUploadSlots: 1, uploadSpeed: 1, files: tracks(12) }]);
    expect(component.visibleBlendedResults()).toHaveLength(5);
    component.setScope('tracks');
    expect(component.scope()).toBe('tracks');
    expect(component.visibleBlendedResults()).toHaveLength(12);
  });

  it('reads the scope from the URL, and writes it back on a chip', () => {
    const { component } = setup({}, {}, { scope: 'albums' } as never);
    expect(component.scope()).toBe('albums');
    const navigate = vi.spyOn(component.router, 'navigate').mockResolvedValue(true);
    component.setScope('all');
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { scope: null }, queryParamsHandling: 'merge' }),
    );
  });
});

describe('SearchComponent — catalog-miss fallback', () => {
  // httpErrorCode reads err.error.code; this shape triggers the raw fallback.
  const notInLidarr = () => throwError(() => ({ error: { code: 'ALBUM_NOT_IN_LIDARR' } }));

  it("opens the album's copies with the note, keeping the query, without loading the discography", async () => {
    const catalogDiscography = vi.fn(() => of({ artists: [], albums: [] }));
    const { component, search } = setup({ catalogResolve: notInLidarr, catalogDiscography });
    search.setQuery('pink floyd');

    await component.huntCatalogAlbum(CATALOG_ALBUM);
    await flush();

    expect(component.rawFallbackAlbum()?.title).toBe(CATALOG_ALBUM.title);
    expect(component.copiesOpen()).toMatchObject({ title: CATALOG_ALBUM.title, fallback: true });
    // The person's query is theirs: no silent rewrite to "<artist> <album>".
    expect(search.query()).toBe('pink floyd');
    // Discography load auto-adds the artist to Lidarr — must be opt-in now.
    expect(catalogDiscography).not.toHaveBeenCalled();
  });

  it('browseFallbackDiscography loads the discography only on demand', async () => {
    const catalogDiscography = vi.fn(() =>
      of({ artists: [], albums: [CATALOG_ALBUM], scopedArtist: 'Pink Floyd' }),
    );
    const { component } = setup({ catalogResolve: notInLidarr, catalogDiscography });

    await component.huntCatalogAlbum(CATALOG_ALBUM);
    await flush();
    await component.browseFallbackDiscography();

    expect(catalogDiscography).toHaveBeenCalled();
  });

  it('searches the network for the album only when asked, then shows every copy', async () => {
    const { component, search } = setup({ catalogResolve: notInLidarr });
    search.setQuery('pink floyd');
    await component.huntCatalogAlbum(CATALOG_ALBUM);
    await flush();

    component.searchFallbackAlbum();
    expect(search.query()).toBe('Pink Floyd The Dark Side of the Moon');
    expect(component.copiesOpen()?.all).toBe(true);
  });
});

// #644: a catalog POST answers 202 while Lidarr adds the artist; the page shows a
// pending state, waits for the job and re-sends the same request once.
describe('SearchComponent — artist provisioning', () => {
  const target = { artistName: 'Pink Floyd', artistMbid: 'pf-mbid' };
  const accepted = {
    provisioning: true,
    code: 'ARTIST_PROVISIONING',
    status: { phase: 'running', target },
  };

  afterEach(() => vi.useRealTimers());

  it('waits for the add, then resolves again and opens the hunt', async () => {
    vi.useFakeTimers();
    const catalogResolve = vi
      .fn()
      .mockReturnValueOnce(of(accepted))
      .mockReturnValue(
        of({ lidarrAlbumId: 55, totalTracks: 10, title: 'Animals', artistName: 'Pink Floyd' }),
      );
    const getArtistProvisioning = vi.fn(() =>
      of({ phase: 'idle', target, lastOutcome: 'completed', lastError: null }),
    );
    const { component, autoHunt } = setup({ catalogResolve }, {}, {}, { getArtistProvisioning });

    const hunting = component.huntCatalogAlbum(CATALOG_ALBUM);
    await flush();
    expect(component.provisioningArtist()).toBe('Pink Floyd');

    await vi.advanceTimersByTimeAsync(2_000);
    await hunting;
    expect(catalogResolve).toHaveBeenCalledTimes(2);
    expect(component.provisioningArtist()).toBeNull();
    expect(autoHunt.hunt).toHaveBeenCalledWith(
      expect.objectContaining({ lidarrId: 55 }),
      'Pink Floyd',
      expect.any(Function),
    );
  });

  it('shows the job error when the add failed, without re-sending', async () => {
    vi.useFakeTimers();
    const catalogDiscography = vi.fn(() => of(accepted));
    const { component } = setup(
      { catalogDiscography },
      {},
      {},
      {
        getArtistProvisioning: () =>
          of({ phase: 'idle', target, lastOutcome: 'failed', lastError: 'Lidarr said no' }),
      },
    );

    const loading = component.activateArtist({ mbid: 'pf-mbid', name: 'Pink Floyd' });
    await flush();
    await vi.advanceTimersByTimeAsync(2_000);
    await loading;
    expect(catalogDiscography).toHaveBeenCalledTimes(1);
    expect(component.resolveError()).toBe('Lidarr said no');
    expect(component.loadingDiscography()).toBe(false);
  });
});

describe('SearchComponent — results cap', () => {
  it('caps the long blended Results list and expands on demand', () => {
    const { component, search } = setup();
    const files = Array.from({ length: 12 }, (_, i) => ({
      filename: `Artist/${i}-Title${i}.flac`,
      size: 1000,
      artist: 'Artist',
      title: `Title ${i}`,
    }));
    search.setNetwork([{ username: 'peer', freeUploadSlots: 1, uploadSpeed: 100, files }]);

    expect(component.blendedResults().length).toBe(12);
    expect(component.visibleBlendedResults().length).toBe(5); // RESULTS_CAP under All
    expect(component.hiddenResultCount()).toBe(7);

    component.resultsExpanded.set(true);
    expect(component.visibleBlendedResults().length).toBe(12);
  });

  // Asserts the rendered chips, not just the computed: binding the `@for` back
  // to the uncapped `catalog()!.artists` passes a signal-only test.
  it('caps the catalog artist row and expands on demand (#669)', () => {
    const { component, fixture } = setup();
    component.catalog.set({
      artists: Array.from({ length: 9 }, (_, i) => ({ mbid: `a${i}`, name: `Artist ${i}` })),
      albums: [],
    });

    expect(component.visibleArtists().length).toBe(5); // ARTISTS_CAP
    expect(component.hiddenArtistCount()).toBe(4);

    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('[data-testid="catalog-artist"]').length).toBe(5);
    const showAll = el.querySelector<HTMLButtonElement>(
      '[data-testid="catalog-artists-show-all"]',
    )!;
    expect(showAll).toBeTruthy();

    showAll.click();
    fixture.detectChanges();

    expect(component.artistsExpanded()).toBe(true);
    expect(component.visibleArtists().length).toBe(9);
    expect(component.hiddenArtistCount()).toBe(4);
    expect(el.querySelectorAll('[data-testid="catalog-artist"]').length).toBe(9);
    expect(el.querySelector('[data-testid="catalog-artists-show-all"]')).toBeNull();
  });
});

describe('SearchComponent — pull-to-refresh', () => {
  it('pull-to-refresh re-runs the current query', async () => {
    const { component, search } = setup();
    search.setQuery('pink floyd');
    const spy = vi.spyOn(component as never, 'executeSearch' as never);
    (spy as unknown as { mockResolvedValue: (v: unknown) => void }).mockResolvedValue(undefined);

    await registeredHandler!();

    expect(spy).toHaveBeenCalled();
  });

  it('pull-to-refresh is a no-op when the query is empty or a link-intent card is showing', async () => {
    const { component, search } = setup();
    const spy = vi.spyOn(component as never, 'executeSearch' as never);

    await registeredHandler!(); // empty query
    expect(spy).not.toHaveBeenCalled();

    search.setQuery('pink floyd');
    component.linkIntent.set({} as never); // link-intent card showing
    await registeredHandler!();
    expect(spy).not.toHaveBeenCalled();
  });

  it('pull-to-refresh is a no-op while a search is already in flight', async () => {
    const { component, search } = setup();
    search.setQuery('pink floyd');
    const spy = vi.spyOn(component as never, 'executeSearch' as never);
    component.loading.set(true);

    await registeredHandler!();

    expect(spy).not.toHaveBeenCalled();
  });
});

// #1294: every Get from search leaves an intent behind, keyed on the job it made.
describe('SearchComponent — get, then hear it', () => {
  function withJobIds() {
    const ctx = setup();
    const downloads = TestBed.inject(DownloadsApiService) as unknown as {
      enqueueDownload: (u: string, files: unknown[]) => unknown;
    };
    downloads.enqueueDownload = vi.fn(() => of({ ok: true, queued: 1, jobId: 'core-job' }));
    const remember = vi.spyOn(TestBed.inject(GetThenHearService), 'remember');
    return { ...ctx, remember };
  }

  it('a single peer file is remembered to play next', async () => {
    const { component, remember } = withJobIds();
    await component.handleDownload('peer', { filename: 'Music\\A\\01 Song.flac', size: 10 });
    expect(remember).toHaveBeenCalledWith('core-job', 'next');
  });

  it('a folder is remembered to join the end of the queue', async () => {
    const { component, remember } = withJobIds();
    await component.downloadFolder({
      username: 'peer',
      directory: 'Music\\A',
      files: [
        { filename: 'Music\\A\\01.flac', size: 10 },
        { filename: 'Music\\A\\02.flac', size: 10 },
      ],
    } as never);
    expect(remember).toHaveBeenCalledWith('core-job', 'later');
  });

  it('a link is remembered with no mode: its size is known only once it lands', async () => {
    const { component, remember, plugins } = withJobIds();
    enableArchive(plugins);
    await component.getBlended({
      id: 'archive:x',
      source: 'archive',
      acquire: { via: 'url', url: 'https://archive.org/details/x' },
    } as never);
    expect(remember).toHaveBeenCalledWith('job1');
  });

  it('a failed enqueue remembers nothing', async () => {
    const { component, remember } = withJobIds();
    const downloads = TestBed.inject(DownloadsApiService) as unknown as {
      enqueueDownload: unknown;
    };
    downloads.enqueueDownload = vi.fn(() => throwError(() => new Error('offline')));
    await component.handleDownload('peer', { filename: 'x.flac', size: 10 });
    expect(remember).not.toHaveBeenCalled();
  });
});
