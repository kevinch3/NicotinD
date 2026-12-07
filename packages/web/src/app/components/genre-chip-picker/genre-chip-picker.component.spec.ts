import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { GenreChipPickerComponent } from './genre-chip-picker.component';
import { TranslateService, interpolate } from '../../services/translate.service';
import { setInputValue } from '../../../testing/signal-input';
import EN from '../../../../public/i18n/en.json';

function render(value: string[], blocked: string[] = []) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [GenreChipPickerComponent],
    providers: [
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
  const fixture = TestBed.createComponent(GenreChipPickerComponent);
  const c = fixture.componentInstance;
  setInputValue(c.value, value);
  setInputValue(c.blocked, blocked);
  setInputValue(c.options, ['Rock', 'Rock Nacional', 'Dub']);
  setInputValue(c.pickerId, 'favour');
  fixture.detectChanges();
  const changes: string[][] = [];
  c.changed.subscribe((v) => changes.push(v));
  return { fixture, c, el: fixture.nativeElement as HTMLElement, changes };
}

describe('GenreChipPickerComponent', () => {
  it('shows the chosen genres as chips with a remove button each', () => {
    const { el, changes } = render(['Dub', 'Rock']);
    const chips = [...el.querySelectorAll<HTMLElement>('[data-testid="genre-chip"]')];
    expect(chips.map((c) => c.textContent?.trim())).toEqual([
      expect.stringContaining('Dub'),
      expect.stringContaining('Rock'),
    ]);
    el.querySelector<HTMLElement>('[data-testid="genre-chip-remove"]')!.click();
    expect(changes).toEqual([['Rock']]);
  });

  it('adds a genre from the library list, or one typed that the library lacks', () => {
    const { c, changes } = render(['Dub']);
    c.add('Rock Nacional');
    c.add('  Cumbia  ');
    expect(changes).toEqual([
      ['Dub', 'Rock Nacional'],
      ['Dub', 'Cumbia'],
    ]);
  });

  it('ignores a blank, a duplicate in any case, and a genre the other list holds', () => {
    const { c, changes } = render(['Dub'], ['Metal']);
    c.add('   ');
    c.add('dub');
    c.add('metal');
    expect(changes).toEqual([]);
    expect(c.isBlocked('METAL')).toBe(true);
  });

  it('offers only library genres not already chosen or blocked', () => {
    const { c } = render(['Dub'], ['Rock']);
    expect(c.suggestions()).toEqual(['Rock Nacional']);
  });
});
