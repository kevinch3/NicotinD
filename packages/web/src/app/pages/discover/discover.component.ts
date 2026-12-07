import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type {
  DiscoverAlbum,
  DiscoverRow,
  DiscoverSuggestion,
  DiscoverSuggestions,
} from '@nicotind/core';
import { DiscoverService } from '../../services/discover.service';
import { CatalogGetCancelled, CatalogGetService } from '../../services/catalog-get.service';
import { AutoHuntService } from '../../services/auto-hunt.service';
import { GetHandoffService } from '../../services/get-handoff.service';
import { ToastService } from '../../services/toast.service';
import { TranslateService } from '../../services/translate.service';
import { AuthService } from '../../services/auth.service';
import { DiscoverTileComponent } from '../../components/discover-tile/discover-tile.component';
import { SkeletonComponent } from '../../components/skeleton/skeleton.component';
import { IconComponent } from '../../components/icon/icon.component';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { withMediaToken } from '../../lib/cover-url';
import { httpErrorMessage } from '../../lib/http-error';
import type { AlbumHuntStatus } from '../../lib/album-hunt-status';

const SEED_TITLE: Record<NonNullable<DiscoverSuggestions['seedSource']>, string> = {
  history: 'discover.row.becausePlay',
  liked: 'discover.row.becauseLike',
  library: 'discover.row.becauseHave',
};

/**
 * Get → Discover (docs/discover.md): artists the library lacks, from this
 * person's taste, one row per seed plus one for what the seeds agree on. Get
 * runs the Add tab's guided flow; when Lidarr cannot take the release, a plain
 * search on Add is offered instead.
 */
@Component({
  selector: 'app-discover',
  imports: [DiscoverTileComponent, SkeletonComponent, IconComponent, TranslatePipe, RouterLink],
  templateUrl: './discover.component.html',
})
export class DiscoverComponent implements OnInit, OnDestroy {
  private readonly discover = inject(DiscoverService);
  private readonly catalogGet = inject(CatalogGetService);
  private readonly autoHunt = inject(AutoHuntService);
  private readonly handoff = inject(GetHandoffService);
  private readonly toasts = inject(ToastService);
  private readonly i18n = inject(TranslateService);
  private readonly auth = inject(AuthService);

  readonly data = this.discover.suggestions;
  readonly failed = this.discover.failed;
  readonly rows = computed(() => this.data()?.rows ?? []);
  /** The artist whose "More" is open, by MusicBrainz id. */
  readonly open = signal<string | null>(null);
  readonly preparing = signal<ReadonlySet<string>>(new Set());

  ngOnInit(): void {
    void this.discover.start();
  }

  ngOnDestroy(): void {
    this.discover.stop();
  }

  rowTitle(row: DiscoverRow): string {
    if (row.kind === 'across') return this.i18n.t('discover.row.across');
    const source = this.data()?.seedSource ?? 'library';
    return this.i18n.t(SEED_TITLE[source], { artist: row.seed?.name ?? '' });
  }

  placeholders(row: DiscoverRow): number[] {
    if (this.data()?.state !== 'filling') return [];
    return Array.from({ length: row.pending }, (_, i) => i);
  }

  openIn(row: DiscoverRow): DiscoverSuggestion | null {
    return row.suggestions.find((s) => s.mbid === this.open()) ?? null;
  }

  toggleMore(s: DiscoverSuggestion): void {
    this.open.update((id) => (id === s.mbid ? null : s.mbid));
  }

  coverOf(album: DiscoverAlbum | undefined): string | undefined {
    return withMediaToken(album?.coverUrl, this.auth.mediaToken());
  }

  statusOf(album: DiscoverAlbum | undefined): AlbumHuntStatus {
    return this.autoHunt.statusForAlbum({
      artist: album?.artistName,
      title: album?.title,
      lidarrAlbumId: album
        ? (this.catalogGet.resolvedLidarrIds().get(album.foreignAlbumId) ?? null)
        : null,
    });
  }

  failureOf(album: DiscoverAlbum | undefined): string | null {
    return album
      ? this.autoHunt.failureFor(this.catalogGet.resolvedLidarrIds().get(album.foreignAlbumId))
      : null;
  }

  cancel(jobId: string): void {
    void this.autoHunt.cancel(jobId);
  }

  becauseOf(s: DiscoverSuggestion): string {
    return s.because.map((b) => b.name).join(', ');
  }

  async get(album: DiscoverAlbum | undefined): Promise<void> {
    if (!album || this.preparing().has(album.foreignAlbumId)) return;
    if (!this.data()?.capabilities.catalog) return this.findOnAdd(album);
    this.mark(album.foreignAlbumId, true);
    try {
      // No `alive`: the wait is the root service's, so a Get survives a tab switch.
      const outcome = await this.catalogGet.get(album, { queueWhenBusy: true });
      if (outcome.kind === 'resolved') {
        this.autoHunt.hunt(outcome.discAlbum, outcome.artistName, () => this.findOnAdd(album));
        return;
      }
      this.toasts.show({
        kind: 'info',
        message: this.i18n.t('discover.notInLidarr', { album: album.title }),
        actions: [
          { label: this.i18n.t('discover.findOnAdd'), callback: () => this.findOnAdd(album) },
        ],
      });
    } catch (err) {
      if (err instanceof CatalogGetCancelled) return;
      this.toasts.show({
        kind: 'error',
        message: httpErrorMessage(err, this.i18n.t('getError.prepare')),
      });
    } finally {
      this.mark(album.foreignAlbumId, false);
    }
  }

  findOnAdd(album: Pick<DiscoverAlbum, 'artistName' | 'title'>): void {
    this.handoff.openAdd(`${album.artistName} ${album.title}`, { run: true });
  }

  findArtist(s: DiscoverSuggestion): void {
    this.handoff.openAdd(s.name);
  }

  async dismiss(s: DiscoverSuggestion): Promise<void> {
    if (this.open() === s.mbid) this.open.set(null);
    const ok = await this.discover.dismiss(s);
    this.toasts.show(
      ok
        ? { kind: 'info', message: this.i18n.t('discover.hidden', { artist: s.name }) }
        : { kind: 'error', message: this.i18n.t('discover.dismissFailed', { artist: s.name }) },
    );
  }

  private mark(id: string, on: boolean): void {
    this.preparing.update((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}
