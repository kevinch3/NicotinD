import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import type { DiscoverSuggestion, DiscoverSuggestions } from '@nicotind/core';
import { DiscoverComponent } from './discover.component';
import { DiscoverService } from '../../services/discover.service';
import { CatalogGetService } from '../../services/catalog-get.service';
import { AutoHuntService } from '../../services/auto-hunt.service';
import { GetHandoffService } from '../../services/get-handoff.service';
import { By } from '@angular/platform-browser';
import { ToastService } from '../../services/toast.service';
import { ServerConfigService } from '../../services/server-config.service';
import { TranslateService, interpolate } from '../../services/translate.service';
import { AuthService } from '../../services/auth.service';
import EN from '../../../../public/i18n/en.json';

const album = (artist: string, title: string) => ({
  foreignAlbumId: `rg-${title}`,
  title,
  artistName: artist,
  artistMbid: `mb-${artist}`,
  year: '1990',
  albumType: 'Album',
  secondaryTypes: [],
  trackCount: 0,
  listenCount: 10,
});
const tile = (name: string, albums = 1): DiscoverSuggestion => ({
  mbid: `mb-${name}`,
  name,
  because: [{ id: 'a1', name: 'Fito Páez' }],
  genres: ['rock'],
  albums: Array.from({ length: albums }, (_, i) => album(name, `${name} ${i + 1}`)),
});
const payload = (over: Partial<DiscoverSuggestions> = {}): DiscoverSuggestions => ({
  state: 'ready',
  seedSource: 'history',
  pending: 0,
  capabilities: { catalog: true, source: true },
  rows: [
    { kind: 'across', pending: 0, suggestions: [tile('Soda'), tile('Cerati'), tile('Charly')] },
    {
      kind: 'seed',
      seed: { id: 'a1', name: 'Fito Páez' },
      pending: 2,
      suggestions: [tile('Calamaro', 3)],
    },
  ],
  ...over,
});

function setup(data: DiscoverSuggestions | null, over: { get?: unknown; failed?: boolean } = {}) {
  const suggestions = signal<DiscoverSuggestions | null>(data);
  const discover = {
    suggestions,
    failed: signal(over.failed ?? false),
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn(),
    dismiss: vi.fn().mockResolvedValue(true),
  };
  const catalogGet = {
    get:
      over.get ??
      vi
        .fn()
        .mockResolvedValue({ kind: 'resolved', discAlbum: { lidarrId: 7 }, artistName: 'Soda' }),
    resolvedLidarrIds: signal(new Map()),
  };
  const autoHunt = {
    hunt: vi.fn(),
    statusForAlbum: () => ({ phase: 'idle' }),
    failureFor: () => null,
    cancel: vi.fn(),
  };
  const handoff = { openAdd: vi.fn() };
  const toasts = { show: vi.fn() };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [DiscoverComponent],
    providers: [
      provideRouter([]),
      { provide: DiscoverService, useValue: discover },
      { provide: CatalogGetService, useValue: catalogGet },
      { provide: AutoHuntService, useValue: autoHunt },
      { provide: GetHandoffService, useValue: handoff },
      { provide: ToastService, useValue: toasts },
      { provide: AuthService, useValue: { mediaToken: signal(null) } },
      { provide: ServerConfigService, useValue: { apiUrl: (u: string) => u } },
      {
        provide: TranslateService,
        useValue: {
          lang: signal('en'),
          revision: signal(0),
          t: (key: string, params?: Record<string, string | number>) =>
            interpolate((EN as Record<string, string>)[key] ?? key, params),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(DiscoverComponent);
  fixture.detectChanges();
  return {
    fixture,
    el: fixture.nativeElement as HTMLElement,
    discover,
    catalogGet,
    autoHunt,
    handoff,
    toasts,
    suggestions,
  };
}

const all = (el: HTMLElement, id: string) => [
  ...el.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`),
];
const one = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe('DiscoverComponent', () => {
  it('starts following the rows when it opens, and stops when it closes', () => {
    const { fixture, discover } = setup(payload());
    expect(discover.start).toHaveBeenCalled();
    fixture.destroy();
    expect(discover.stop).toHaveBeenCalled();
  });

  it('shows the across row first, then a row per seed titled by where the taste comes from', () => {
    const { el } = setup(payload({ state: 'filling' }));
    expect(all(el, 'discover-row-title').map((t) => t.textContent?.trim())).toEqual([
      'Across your taste',
      'Because you play Fito Páez',
    ]);
    expect(all(el, 'discover-tile')).toHaveLength(4);
    expect(all(el, 'discover-tile-pending')).toHaveLength(2);
  });

  it('shows waiting tiles only while lookups are running, never as a stuck skeleton', () => {
    // A run that ends on its budget, or on failures, leaves `pending` above 0 with
    // nothing in flight: pulsing tiles would then read as loading forever.
    expect(
      all(setup(payload({ state: 'ready', pending: 2 })).el, 'discover-tile-pending'),
    ).toHaveLength(0);
    expect(
      all(setup(payload({ state: 'filling', pending: 2 })).el, 'discover-tile-pending'),
    ).toHaveLength(2);
  });

  it('keeps waiting its turn after the pane closes, so a tab switch never loses a Get', async () => {
    const { fixture, catalogGet } = setup(payload());
    await fixture.componentInstance.get(payload().rows[0]!.suggestions[0]!.albums[0]);
    expect(catalogGet.get).toHaveBeenCalledWith(
      expect.anything(),
      expect.not.objectContaining({ alive: expect.anything() }),
    );
  });

  it('titles a seed row by likes or by the library when that is the source', () => {
    expect(
      all(setup(payload({ seedSource: 'liked' })).el, 'discover-row-title')[1]!.textContent,
    ).toContain('Because you like Fito Páez');
    expect(
      all(setup(payload({ seedSource: 'library' })).el, 'discover-row-title')[1]!.textContent,
    ).toContain('Because you have Fito Páez');
  });

  it('gets a release through Lidarr, waiting its turn, then hunts it', async () => {
    const { fixture, catalogGet, autoHunt } = setup(payload());
    await fixture.componentInstance.get(payload().rows[0]!.suggestions[0]!.albums[0]);
    expect(catalogGet.get).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Soda 1' }),
      expect.objectContaining({ queueWhenBusy: true }),
    );
    expect(autoHunt.hunt).toHaveBeenCalledWith({ lidarrId: 7 }, 'Soda', expect.any(Function));
  });

  it('offers a plain search when Lidarr cannot take the release', async () => {
    const { fixture, toasts, handoff } = setup(payload(), {
      get: vi.fn().mockResolvedValue({ kind: 'not-in-lidarr' }),
    });
    await fixture.componentInstance.get(payload().rows[0]!.suggestions[0]!.albums[0]);
    const toast = toasts.show.mock.calls[0]![0];
    expect(toast.actions[0].label).toBe('Find on Add');
    toast.actions[0].callback();
    expect(handoff.openAdd).toHaveBeenCalledWith('Soda Soda 1', { run: true });
  });

  it('goes straight to a search when there is no Lidarr', async () => {
    const { fixture, catalogGet, handoff } = setup(
      payload({ capabilities: { catalog: false, source: true } }),
    );
    await fixture.componentInstance.get(payload().rows[0]!.suggestions[0]!.albums[0]);
    expect(catalogGet.get).not.toHaveBeenCalled();
    expect(handoff.openAdd).toHaveBeenCalledWith('Soda Soda 1', { run: true });
  });

  it("opens a failed tile's copies as a search on Add", () => {
    const { fixture, handoff } = setup(payload());
    // Raised as the host DOM event the JIT harness wires the output to.
    const tile = fixture.debugElement.query(By.css('app-discover-tile'));
    tile.nativeElement.dispatchEvent(new CustomEvent('copies'));
    expect(handoff.openAdd).toHaveBeenCalledWith('Soda Soda 1', { run: true });
  });

  it('hides an artist on Not interested', async () => {
    const { fixture, discover, toasts } = setup(payload());
    await fixture.componentInstance.dismiss(tile('Soda'));
    expect(discover.dismiss).toHaveBeenCalledWith(expect.objectContaining({ mbid: 'mb-Soda' }));
    expect(toasts.show).toHaveBeenCalledWith(expect.objectContaining({ kind: 'info' }));
  });

  it('opens more from an artist under its row, with why it is suggested', () => {
    const { el, fixture, handoff } = setup(payload());
    fixture.componentInstance.toggleMore(tile('Calamaro', 3));
    fixture.detectChanges();
    const more = one(el, 'discover-more')!;
    expect(more.textContent).toContain('Fito Páez');
    expect(more.textContent).toContain('More from Calamaro');
    expect(all(more, 'discover-more-release')).toHaveLength(2);
    one(more, 'discover-more-find')!.click();
    expect(handoff.openAdd).toHaveBeenCalledWith('Calamaro');
  });

  it('explains that there is nothing to learn from yet', () => {
    const { el } = setup(payload({ state: 'no-seeds', rows: [], seedSource: null }));
    expect(one(el, 'discover-no-seeds')).not.toBeNull();
  });

  it('says when nothing is left to suggest', () => {
    expect(one(setup(payload({ rows: [] })).el, 'discover-empty')).not.toBeNull();
  });

  it('says lookups are filling the rows, or held back', () => {
    expect(
      one(setup(payload({ state: 'filling', pending: 12 })).el, 'discover-filling')?.textContent,
    ).toContain('12');
    expect(
      one(setup(payload({ state: 'unavailable', pending: 3 })).el, 'discover-unavailable'),
    ).not.toBeNull();
  });

  it('shows placeholders before the first answer, and an error when it failed', () => {
    expect(one(setup(null).el, 'discover-loading')).not.toBeNull();
    expect(one(setup(null, { failed: true }).el, 'discover-failed')).not.toBeNull();
  });
});
