import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  DEFAULT_DISCOVER_PREFERENCES,
  DISCOVER_RELEASE_TYPES,
  DISCOVER_SEED_SOURCES,
  type DiscoverDismissal,
  type DiscoverPreferences,
  type DiscoverReleaseType,
} from '@nicotind/core';
import { SettingsGroupComponent } from '../../../components/settings-group/settings-group.component';
import { GenreChipPickerComponent } from '../../../components/genre-chip-picker/genre-chip-picker.component';
import { OverflowRevealDirective } from '../../../directives/overflow-reveal.directive';
import { TranslatePipe } from '../../../pipes/translate.pipe';
import { DiscoverApiService } from '../../../services/api/discover-api.service';
import { LibraryApiService } from '../../../services/api/library-api.service';
import { ToastService } from '../../../services/toast.service';
import { TranslateService } from '../../../services/translate.service';
import { PageBackService } from '../../../services/page-back.service';

type GenreList = 'genresFavoured' | 'genresAvoided';
type YearBound = 'yearFrom' | 'yearTo';

/**
 * Settings → Discover (docs/discover.md): what Discover learns from, the genres
 * it favours and avoids, the release types and era it offers, and the artists
 * hidden with Not interested. Every control saves on change.
 */
@Component({
  selector: 'app-discover-settings',
  imports: [
    OverflowRevealDirective,
    SettingsGroupComponent,
    GenreChipPickerComponent,
    TranslatePipe,
  ],
  templateUrl: './discover-settings.component.html',
})
export class DiscoverSettingsComponent implements OnInit {
  constructor() {
    inject(PageBackService).registerRoute(['/settings']);
  }

  private readonly api = inject(DiscoverApiService);
  private readonly library = inject(LibraryApiService);
  private readonly toasts = inject(ToastService);
  private readonly i18n = inject(TranslateService);

  readonly sources = DISCOVER_SEED_SOURCES;
  readonly types = DISCOVER_RELEASE_TYPES;
  readonly prefs = signal<DiscoverPreferences>(DEFAULT_DISCOVER_PREFERENCES);
  readonly genreOptions = signal<string[]>([]);
  readonly hidden = signal<DiscoverDismissal[]>([]);
  /** An era being typed that ends before it starts; not saved until it is fixed. */
  private readonly draftEra = signal<Pick<DiscoverPreferences, YearBound> | null>(null);
  readonly era = computed(() => this.draftEra() ?? this.prefs());
  readonly eraInvalid = computed(() => {
    const { yearFrom, yearTo } = this.era();
    return yearFrom !== null && yearTo !== null && yearFrom > yearTo;
  });

  async ngOnInit(): Promise<void> {
    const [prefs, genres, hidden] = await Promise.all([
      firstValueFrom(this.api.preferences()).catch(() => DEFAULT_DISCOVER_PREFERENCES),
      firstValueFrom(this.library.getGenres()).catch(() => []),
      firstValueFrom(this.api.dismissals()).catch(() => ({ dismissals: [] })),
    ]);
    this.prefs.set(prefs);
    this.genreOptions.set(genres.map((g) => g.value));
    this.hidden.set(hidden.dismissals);
  }

  setSource(seedSource: DiscoverPreferences['seedSource']): void {
    this.save({ ...this.prefs(), seedSource });
  }

  setGenres(list: GenreList, genres: string[]): void {
    this.save({ ...this.prefs(), [list]: genres });
  }

  toggleType(type: DiscoverReleaseType): void {
    const current = this.prefs().releaseTypes;
    const next = current.includes(type)
      ? current.filter((t) => t !== type)
      : DISCOVER_RELEASE_TYPES.filter((t) => t === type || current.includes(t));
    if (next.length === 0) return;
    this.save({ ...this.prefs(), releaseTypes: next });
  }

  setYear(bound: YearBound, raw: string): void {
    const n = Number(raw);
    const era = { ...this.era(), [bound]: raw.trim() && Number.isInteger(n) ? n : null };
    this.draftEra.set(era);
    if (this.eraInvalid()) return;
    this.draftEra.set(null);
    this.save({ ...this.prefs(), ...era });
  }

  async restore(d: DiscoverDismissal): Promise<void> {
    try {
      await firstValueFrom(this.api.restore(d.mbid));
      this.hidden.update((list) => list.filter((h) => h.mbid !== d.mbid));
    } catch {
      this.toasts.show({ kind: 'error', message: this.i18n.t('discoverSettings.saveFailed') });
    }
  }

  private save(next: DiscoverPreferences): void {
    const before = this.prefs();
    this.prefs.set(next);
    this.api.savePreferences(next).subscribe({
      next: (saved) => this.prefs.set(saved),
      error: () => {
        this.prefs.set(before);
        this.toasts.show({ kind: 'error', message: this.i18n.t('discoverSettings.saveFailed') });
      },
    });
  }
}
