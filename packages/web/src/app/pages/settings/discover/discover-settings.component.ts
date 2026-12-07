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
import { AuthService } from '../../../services/auth.service';
import { DiscoverService } from '../../../services/discover.service';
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
  private readonly auth = inject(AuthService);
  private readonly discover = inject(DiscoverService);

  readonly sources = DISCOVER_SEED_SOURCES;
  readonly types = DISCOVER_RELEASE_TYPES;
  readonly prefs = signal<DiscoverPreferences>(DEFAULT_DISCOVER_PREFERENCES);
  readonly genreOptions = signal<string[]>([]);
  readonly hidden = signal<DiscoverDismissal[]>([]);
  /** Edits wait for the stored preferences: a save is the whole object, so saving defaults would wipe them. */
  readonly loaded = signal(false);
  readonly loadFailed = signal(false);
  private saving = false;
  /** The newest edit made while a save was in flight; each save carries everything. */
  private queued: DiscoverPreferences | null = null;
  /** An era being typed that ends before it starts; not saved until it is fixed. */
  private readonly draftEra = signal<Pick<DiscoverPreferences, YearBound> | null>(null);
  readonly era = computed(() => this.draftEra() ?? this.prefs());
  readonly eraInvalid = computed(() => {
    const { yearFrom, yearTo } = this.era();
    return yearFrom !== null && yearTo !== null && yearFrom > yearTo;
  });

  ngOnInit(): void {
    void this.loadPreferences();
    firstValueFrom(this.library.getGenres())
      .then((genres) => this.genreOptions.set(genres.map((g) => g.value)))
      .catch(() => {});
    firstValueFrom(this.api.dismissals())
      .then((r) => this.hidden.set(r.dismissals))
      .catch(() => {});
  }

  async loadPreferences(): Promise<void> {
    this.loadFailed.set(false);
    try {
      this.prefs.set(await firstValueFrom(this.api.preferences()));
      this.loaded.set(true);
    } catch {
      this.loadFailed.set(true);
    }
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
    const { yearFrom, yearTo } = this.era();
    const era = { yearFrom, yearTo, [bound]: raw.trim() && Number.isInteger(n) ? n : null };
    this.draftEra.set(era);
    if (this.eraInvalid()) return;
    this.draftEra.set(null);
    this.save({ ...this.prefs(), ...era });
  }

  async restore(d: DiscoverDismissal): Promise<void> {
    try {
      await firstValueFrom(this.api.restore(d.mbid));
      this.discover.unhide(d.mbid);
      this.hidden.update((list) => list.filter((h) => h.mbid !== d.mbid));
    } catch {
      this.toasts.show({ kind: 'error', message: this.i18n.t('discoverSettings.saveFailed') });
    }
  }

  private save(next: DiscoverPreferences): void {
    if (!this.loaded()) return;
    this.prefs.set(next);
    if (this.saving) {
      this.queued = next;
      return;
    }
    void this.send(next);
  }

  /** One save at a time, so an older answer can never land after a newer edit. */
  private async send(next: DiscoverPreferences): Promise<void> {
    this.saving = true;
    const session = this.auth.session();
    try {
      await firstValueFrom(this.api.savePreferences(next));
    } catch {
      // The server's copy is the truth again; edits made meanwhile go with it,
      // and none are taken until it is read, or the read would undo them.
      this.queued = null;
      this.saving = false;
      this.loaded.set(false);
      this.toasts.show({ kind: 'error', message: this.i18n.t('discoverSettings.saveFailed') });
      await this.loadPreferences();
      return;
    }
    // A sign-out or server switch meanwhile: the edit belonged to that session.
    const queued = this.auth.session() === session ? this.queued : null;
    this.queued = null;
    this.saving = false;
    if (queued) void this.send(queued);
  }
}
