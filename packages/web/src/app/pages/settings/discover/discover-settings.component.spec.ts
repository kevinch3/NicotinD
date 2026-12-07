import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { DEFAULT_DISCOVER_PREFERENCES, type DiscoverPreferences } from '@nicotind/core';
import { DiscoverSettingsComponent } from './discover-settings.component';
import { DiscoverApiService } from '../../../services/api/discover-api.service';
import { LibraryApiService } from '../../../services/api/library-api.service';
import { AuthService } from '../../../services/auth.service';
import { DiscoverService } from '../../../services/discover.service';
import { ToastService } from '../../../services/toast.service';
import { TranslateService, interpolate } from '../../../services/translate.service';
import { expandAllGroups } from '../../../../testing/expand-groups';
import EN from '../../../../../public/i18n/en.json';

async function setup(over: Record<string, unknown> = {}) {
  const api = {
    preferences: vi.fn(() => of(DEFAULT_DISCOVER_PREFERENCES)),
    savePreferences: vi.fn((p: DiscoverPreferences) => of(p)),
    dismissals: vi.fn(() => of({ dismissals: [{ mbid: 'mb-1', name: 'Soda Stereo', at: 1 }] })),
    restore: vi.fn(() => of({ ok: true })),
    ...over,
  };
  const toasts = { show: vi.fn() };
  const auth = { token: signal<string | null>('me'), session: signal(0) };
  const discover = { unhide: vi.fn() };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [DiscoverSettingsComponent],
    providers: [
      provideRouter([]),
      { provide: DiscoverApiService, useValue: api },
      {
        provide: LibraryApiService,
        useValue: { getGenres: () => of([{ value: 'Rock', songCount: 3, albumCount: 1 }]) },
      },
      { provide: ToastService, useValue: toasts },
      { provide: AuthService, useValue: auth },
      { provide: DiscoverService, useValue: discover },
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
  const fixture = TestBed.createComponent(DiscoverSettingsComponent);
  fixture.detectChanges();
  // ngOnInit awaits three reads; let them settle before rendering.
  await new Promise((r) => setTimeout(r, 0));
  fixture.detectChanges();
  expandAllGroups(fixture);
  return {
    fixture,
    c: fixture.componentInstance,
    el: fixture.nativeElement as HTMLElement,
    api,
    toasts,
    auth,
    discover,
  };
}

const one = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe('DiscoverSettingsComponent', () => {
  it('loads the preferences, the library genres and the hidden artists', async () => {
    const { c, el } = await setup();
    expect(c.prefs()).toEqual(DEFAULT_DISCOVER_PREFERENCES);
    expect(c.genreOptions()).toEqual(['Rock']);
    expect(one(el, 'discover-hidden-row')?.textContent).toContain('Soda Stereo');
  });

  it('saves what it learns from', async () => {
    const { el, api } = await setup();
    const liked = el.querySelector<HTMLInputElement>('[data-testid="discover-source-liked"]')!;
    liked.click();
    expect(api.savePreferences).toHaveBeenCalledWith({
      ...DEFAULT_DISCOVER_PREFERENCES,
      seedSource: 'liked',
    });
  });

  it('saves the genres, and says avoiding is best-effort', async () => {
    const { c, el, api } = await setup();
    c.setGenres('genresAvoided', ['Metal']);
    expect(api.savePreferences).toHaveBeenLastCalledWith({
      ...DEFAULT_DISCOVER_PREFERENCES,
      genresAvoided: ['Metal'],
    });
    expect(one(el, 'discover-avoid-note')).not.toBeNull();
  });

  it('saves the release types, and never none', async () => {
    const { c, el, api } = await setup();
    el.querySelector<HTMLInputElement>('[data-testid="discover-type-ep"]')!.click();
    expect(api.savePreferences).toHaveBeenLastCalledWith({
      ...DEFAULT_DISCOVER_PREFERENCES,
      releaseTypes: ['album', 'ep'],
    });
    api.savePreferences.mockClear();
    c.toggleType('album');
    c.toggleType('ep');
    expect(c.prefs().releaseTypes).toEqual(['ep']);
  });

  it('saves the era, and ignores one that ends before it starts', async () => {
    const { c, api } = await setup();
    c.setYear('yearFrom', '1980');
    expect(api.savePreferences).toHaveBeenLastCalledWith({
      ...DEFAULT_DISCOVER_PREFERENCES,
      yearFrom: 1980,
    });
    c.setYear('yearTo', '1970');
    expect(c.eraInvalid()).toBe(true);
    expect(api.savePreferences).toHaveBeenCalledTimes(1);
    c.setYear('yearFrom', '');
    await new Promise((r) => setTimeout(r, 0)); // after the first save answers
    expect(api.savePreferences).toHaveBeenLastCalledWith({
      ...DEFAULT_DISCOVER_PREFERENCES,
      yearTo: 1970,
    });
  });

  it('restores a hidden artist', async () => {
    const { el, api, fixture } = await setup();
    one(el, 'discover-hidden-restore')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.restore).toHaveBeenCalledWith('mb-1');
    expect(one(el, 'discover-hidden-row')).toBeNull();
  });

  it('changes nothing until the stored preferences have loaded, and offers a retry when they cannot', async () => {
    const stored = new Subject<DiscoverPreferences>();
    const { c, el, api, fixture } = await setup({ preferences: vi.fn(() => stored) });
    c.setSource('liked');
    expect(api.savePreferences).not.toHaveBeenCalled();
    expect(
      el
        .querySelector<HTMLInputElement>('[data-testid="discover-source-liked"]')!
        .matches(':disabled'),
    ).toBe(true);
    stored.error(new Error('down'));
    await new Promise((r) => setTimeout(r, 0));
    fixture.detectChanges();
    expect(one(el, 'discover-settings-load-failed')).not.toBeNull();
    api.preferences.mockReturnValue(
      of({ ...DEFAULT_DISCOVER_PREFERENCES, genresAvoided: ['Metal'] }),
    );
    one(el, 'discover-settings-retry')!.click();
    await new Promise((r) => setTimeout(r, 0));
    fixture.detectChanges();
    expect(c.prefs().genresAvoided).toEqual(['Metal']);
    expect(one(el, 'discover-settings-load-failed')).toBeNull();
  });

  it('sends saves one at a time, so an older answer never undoes a newer edit', async () => {
    const first = new Subject<DiscoverPreferences>();
    const { c, api } = await setup();
    api.savePreferences.mockReturnValueOnce(first);
    c.setSource('liked');
    c.setGenres('genresAvoided', ['Metal']);
    await new Promise((r) => setTimeout(r, 0));
    expect(api.savePreferences).toHaveBeenCalledTimes(1);
    first.next({ ...DEFAULT_DISCOVER_PREFERENCES, seedSource: 'liked' });
    first.complete();
    await new Promise((r) => setTimeout(r, 0));
    expect(api.savePreferences).toHaveBeenCalledTimes(2);
    expect(api.savePreferences).toHaveBeenLastCalledWith({
      ...DEFAULT_DISCOVER_PREFERENCES,
      seedSource: 'liked',
      genresAvoided: ['Metal'],
    });
    expect(c.prefs()).toEqual({
      ...DEFAULT_DISCOVER_PREFERENCES,
      seedSource: 'liked',
      genresAvoided: ['Metal'],
    });
  });

  it('keeps only the years in a half-typed era, so fixing it never saves an old setting', async () => {
    const { c, api } = await setup();
    c.setYear('yearFrom', '1980');
    c.setYear('yearTo', '1970');
    c.setSource('liked');
    c.setYear('yearTo', '1990');
    await new Promise((r) => setTimeout(r, 0));
    expect(api.savePreferences).toHaveBeenLastCalledWith({
      ...DEFAULT_DISCOVER_PREFERENCES,
      seedSource: 'liked',
      yearFrom: 1980,
      yearTo: 1990,
    });
  });

  it('holds edits while it re-reads after a failed save, so the read cannot undo them', async () => {
    const reread = new Subject<DiscoverPreferences>();
    const { c, api } = await setup({
      savePreferences: vi.fn(() => throwError(() => new Error('down'))),
    });
    api.preferences.mockReturnValue(reread);
    c.setSource('liked');
    await new Promise((r) => setTimeout(r, 0));
    c.setGenres('genresAvoided', ['Metal']);
    expect(api.savePreferences).toHaveBeenCalledTimes(1);
    reread.next(DEFAULT_DISCOVER_PREFERENCES);
    reread.complete();
    await new Promise((r) => setTimeout(r, 0));
    expect(c.loaded()).toBe(true);
  });

  it('drops a queued save when the person signs out or switches server', async () => {
    const first = new Subject<DiscoverPreferences>();
    const { c, api, auth } = await setup();
    api.savePreferences.mockReturnValueOnce(first);
    c.setSource('liked');
    c.setGenres('genresAvoided', ['Metal']);
    auth.session.set(1);
    first.next({ ...DEFAULT_DISCOVER_PREFERENCES, seedSource: 'liked' });
    first.complete();
    await new Promise((r) => setTimeout(r, 0));
    expect(api.savePreferences).toHaveBeenCalledTimes(1);
  });

  it('keeps a queued save through a background token renewal', async () => {
    const first = new Subject<DiscoverPreferences>();
    const { c, api, auth } = await setup();
    api.savePreferences.mockReturnValueOnce(first);
    c.setSource('liked');
    c.setGenres('genresAvoided', ['Metal']);
    auth.token.set('renewed');
    first.next({ ...DEFAULT_DISCOVER_PREFERENCES, seedSource: 'liked' });
    first.complete();
    await new Promise((r) => setTimeout(r, 0));
    expect(api.savePreferences).toHaveBeenCalledTimes(2);
  });

  it('shows a restored artist on the Discover tab again', async () => {
    const { el, fixture, discover } = await setup();
    el.querySelector<HTMLElement>('[data-testid="discover-hidden-restore"]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    fixture.detectChanges();
    expect(discover.unhide).toHaveBeenCalledWith('mb-1');
  });

  it('puts a setting back and says so when saving fails', async () => {
    const { el, c, toasts } = await setup({
      savePreferences: vi.fn(() => throwError(() => new Error('down'))),
    });
    el.querySelector<HTMLInputElement>('[data-testid="discover-source-liked"]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(c.prefs().seedSource).toBe('auto');
    expect(toasts.show).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' }));
  });
});
