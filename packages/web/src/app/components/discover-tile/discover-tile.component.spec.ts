import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import type { DiscoverSuggestion } from '@nicotind/core';
import { By } from '@angular/platform-browser';
import { DiscoverTileComponent } from './discover-tile.component';
import { ServerConfigService } from '../../services/server-config.service';
import { TranslateService, interpolate } from '../../services/translate.service';
import { setInputValue } from '../../../testing/signal-input';
import EN from '../../../../public/i18n/en.json';

const suggestion: DiscoverSuggestion = {
  mbid: 'mb-soda',
  name: 'Soda Stereo',
  because: [{ id: 'a1', name: 'Fito Páez' }],
  genres: ['rock'],
  albums: [
    {
      foreignAlbumId: 'rg-1',
      title: 'Canción animal',
      artistName: 'Soda Stereo',
      artistMbid: 'mb-soda',
      year: '1990',
      albumType: 'Album',
      secondaryTypes: [],
      trackCount: 0,
      listenCount: 900,
    },
  ],
};

function render() {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [DiscoverTileComponent],
    providers: [
      provideRouter([]),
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
  const fixture = TestBed.createComponent(DiscoverTileComponent);
  setInputValue(fixture.componentInstance.suggestion, suggestion);
  fixture.detectChanges();
  return fixture;
}

const q = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe('DiscoverTileComponent', () => {
  // The nested album card's inputs do not bind under the JIT harness
  // (testing/signal-input.ts), so what it is handed is read off the tile.
  it('hands the album card the artist’s first release', () => {
    const tile = render().componentInstance;
    expect(tile.album()?.title).toBe('Canción animal');
    expect(tile.meta()).toBe('1990 · Album');
  });

  it("passes on a failed card's copies, so its copies button and cover do something", () => {
    const fixture = render();
    let asked = 0;
    fixture.componentInstance.copies.subscribe(() => (asked += 1));
    // The JIT harness wires a nested component's outputs as host DOM listeners
    // (testing/signal-input.ts), so the card's output is raised as that event.
    const card = fixture.debugElement.query(By.css('app-get-album-card'));
    card.nativeElement.dispatchEvent(new CustomEvent('copies'));
    expect(asked).toBe(1);
  });

  it('asks for More and Not interested', () => {
    const fixture = render();
    const seen: string[] = [];
    fixture.componentInstance.more.subscribe(() => seen.push('more'));
    fixture.componentInstance.dismiss.subscribe(() => seen.push('dismiss'));
    const el: HTMLElement = fixture.nativeElement;
    q(el, 'discover-tile-more')!.click();
    q(el, 'discover-tile-dismiss')!.click();
    expect(seen).toEqual(['more', 'dismiss']);
    expect(q(el, 'discover-tile-dismiss')!.getAttribute('aria-label')).toBe(
      'Not interested in Soda Stereo',
    );
  });
});
