import { Component, computed, inject, signal, viewChild, type ElementRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { SearchComponent } from '../search/search.component';
import { DownloadsComponent } from '../downloads/downloads.component';
import { DiscoverComponent } from '../discover/discover.component';
import { ActivityCountService } from '../../services/activity-count.service';
import { TransferService } from '../../services/transfer.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { TranslateService } from '../../services/translate.service';
import {
  ImportDropCardComponent,
  albumCountOf,
  type ImportDropState,
  type ImportDropSummary,
} from '../../components/import-drop-card/import-drop-card.component';
import { ImportEntryComponent } from '../../components/import-entry/import-entry.component';
import { IconComponent } from '../../components/icon/icon.component';
import {
  IconTabsComponent,
  type IconTabItem,
} from '../../components/icon-tabs/icon-tabs.component';
import { ImportUploadService, NothingToUploadError } from '../../services/import-upload.service';
import { filesFromDataTransfer, filesFromInput } from '../../lib/dropped-files';
import { buildUploadManifest, type DroppedFile } from '../../lib/upload-plan';
import { httpErrorMessage } from '../../lib/http-error';

export type GetTab = 'add' | 'discover' | 'activity';

/**
 * One verb for putting music in — **add** — and one honest noun for the feed.
 *
 * The feed now carries peer downloads, link jobs *and* imports; calling it
 * "Downloads" made the card that says 📁 Imported sit under a heading claiming
 * it was downloaded (#664). The nav already said "Add"; the page did not.
 */
const TABS: ReadonlyArray<IconTabItem & { value: GetTab }> = [
  { value: 'add', label: 'get.tab.add', icon: 'add', testid: 'get-tab-find' },
  { value: 'discover', label: 'get.tab.discover', icon: 'compass', testid: 'get-tab-discover' },
  {
    value: 'activity',
    label: 'get.tab.activity',
    icon: 'download',
    testid: 'get-tab-downloads',
    badgeTestid: 'get-tab-downloads-badge',
  },
];

/**
 * `?tab=` is free-form user input; anything unrecognized means the default.
 *
 * `find`/`downloads` stay accepted forever: `/downloads` and `/search` redirect
 * here carrying them, they are in users' bookmarks and in shared links, and a
 * renamed tab is not a reason to break a URL. The test ids keep their old names
 * for the same reason — they are a selector contract, not prose.
 */
export function parseGetTab(raw: string | null): GetTab {
  if (raw === 'discover') return 'discover';
  return raw === 'activity' || raw === 'downloads' ? 'activity' : 'add';
}

// ─── Component ──────────────────────────────────────────────────────
// The merged acquisition workspace: "ask for music" (Find) and "watch it
// arrive" (Downloads) are two halves of one job, so they're one nav item with
// an internal tab rather than two top-level destinations.
//
// This is deliberately a *shell*: it owns the tab bar and the `?tab=` param and
// nothing else, mounting the untouched SearchComponent/DownloadsComponent as
// children. The `@if` (never `[hidden]`) is load-bearing — destroying the
// inactive tab is what unregisters its PullToRefreshService handler (that
// service is a stack spliced on the registrant's destroy) and tears down
// SearchComponent's result poll. Swap in `[hidden]` and both leak.
//
// Tab state lives in the URL, unlike the Library page's localStorage mode,
// because "show me my downloads" has to be linkable — /downloads redirects here.
@Component({
  selector: 'app-get',
  imports: [
    SearchComponent,
    DownloadsComponent,
    DiscoverComponent,
    TranslatePipe,
    ImportDropCardComponent,
    ImportEntryComponent,
    IconComponent,
    IconTabsComponent,
  ],
  templateUrl: './get.component.html',
})
export class GetComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly transfers = inject(TransferService);
  private readonly auth = inject(AuthService);
  private readonly uploads = inject(ImportUploadService);
  private readonly toasts = inject(ToastService);
  private readonly i18n = inject(TranslateService);

  readonly folderInput = viewChild<ElementRef<HTMLInputElement>>('folderInput');

  /** Import outlives the acquisition kill-switch, so this is `canImport`. */
  readonly canImport = this.auth.canImport;

  /** A drag is over the Add tab. Coarse on purpose: the whole workspace is the
   *  target, because aiming at a small rectangle with a folder is fiddly. */
  readonly dragging = signal(false);
  private dragDepth = 0;

  readonly dropped = signal<DroppedFile[] | null>(null);
  readonly dropState = signal<ImportDropState>('manifest');
  readonly dropPercent = signal(0);
  readonly dropError = signal<string | null>(null);

  readonly dropSummary = computed<ImportDropSummary | null>(() => {
    const files = this.dropped();
    if (!files) return null;
    const plan = buildUploadManifest(files);
    return {
      fileCount: plan.files.length,
      albumCount: albumCountOf(plan.files.map((f) => f.path)),
      totalBytes: plan.totalBytes,
      skipped: plan.skipped,
    };
  });

  /** The tab bar's items; the Activity tab carries the count both nav badges print. */
  readonly tabItems = computed<IconTabItem[]>(() =>
    TABS.filter((t) => t.value !== 'discover' || this.auth.canAcquire()).map((t) =>
      t.value === 'activity' ? { ...t, badge: this.activeCount() } : t,
    ),
  );
  private readonly chosen = signal<GetTab>(
    parseGetTab(this.route.snapshot.queryParamMap.get('tab')),
  );
  /** Discover is for people who can acquire; for anyone else its link opens Add. */
  readonly tab = computed<GetTab>(() =>
    this.chosen() === 'discover' && !this.auth.canAcquire() ? 'add' : this.chosen(),
  );

  // The tab follows the URL while the page is open: a hand-off from another
  // page, or Back, changes only the query and does not re-create this page.
  private readonly followUrl = this.route.queryParamMap
    .pipe(takeUntilDestroyed())
    .subscribe((p) => this.chosen.set(parseGetTab(p.get('tab'))));

  /** Import is an Add-tab action (#1664); `canImport` is the role bar. */
  readonly acceptsDrop = computed(() => this.canImport() && this.tab() === 'add');

  /**
   * What Activity shows of an upload started on Add: the page owns it, so it
   * keeps running across the switch. A failure is shown too, so it is not
   * silently stranded on a tab the user left; a manifest awaiting confirmation
   * is not — nothing is happening yet.
   */
  readonly backgroundImport = computed(() => {
    const summary = this.dropSummary();
    const state = this.dropState();
    if (!summary || state === 'manifest') return null;
    return { state, percent: this.dropPercent(), albumCount: summary.albumCount };
  });

  // The number both nav badges print, and the Downloads header's (#1938).
  readonly activeCount = inject(ActivityCountService).count;

  // Drag events fire per element, so a naive enter/leave pair flickers as the
  // pointer crosses children. Counting depth is the standard fix.
  onDragEnter(e: DragEvent): void {
    if (!this.acceptsDrop() || !e.dataTransfer?.types.includes('Files')) return;
    this.dragDepth += 1;
    this.dragging.set(true);
  }

  onDragLeave(): void {
    this.dragDepth = Math.max(0, this.dragDepth - 1);
    if (this.dragDepth === 0) this.dragging.set(false);
  }

  onDragOver(e: DragEvent): void {
    if (!e.dataTransfer?.types.includes('Files')) return;
    // Without preventDefault the browser navigates to the dropped file, which
    // discards the SPA and everything in it — so a drop this tab does not take
    // is still swallowed, just with a "no drop" cursor.
    e.preventDefault();
    e.dataTransfer.dropEffect = this.acceptsDrop() ? 'copy' : 'none';
  }

  async onDrop(e: DragEvent): Promise<void> {
    this.dragDepth = 0;
    this.dragging.set(false);
    if (!e.dataTransfer) return;
    e.preventDefault();
    if (!this.acceptsDrop()) return;
    this.stageFiles(await filesFromDataTransfer(e.dataTransfer));
  }

  pickFolder(): void {
    this.folderInput()?.nativeElement.click();
  }

  onFolderPicked(e: Event): void {
    const el = e.target as HTMLInputElement;
    const files = el.files ? filesFromInput(el.files) : [];
    // Clear so re-picking the same folder fires `change` again.
    el.value = '';
    this.stageFiles(files);
  }

  /** Show the manifest and wait — a drop is a proposal, not a command. */
  private stageFiles(files: DroppedFile[]): void {
    if (files.length === 0) return;
    this.dropState.set('manifest');
    this.dropPercent.set(0);
    this.dropError.set(null);
    this.dropped.set(files);
  }

  async startImport(): Promise<void> {
    const files = this.dropped();
    if (!files) return;
    this.dropState.set('uploading');
    this.dropError.set(null);
    try {
      await this.uploads.upload(files, {
        onProgress: (p) => this.dropPercent.set(p),
        onCommitting: () => this.dropState.set('committing'),
      });
      // The job now owns this work — the feed is where it lives from here, so
      // the card retires rather than shadowing a Downloads row (#673's shape).
      this.dismissDrop();
      await this.transfers.kickPoll();
      this.setTab('activity');
    } catch (err) {
      this.dropState.set('error');
      this.dropError.set(
        err instanceof NothingToUploadError
          ? this.i18n.t('import.dropNothing')
          : httpErrorMessage(err, this.i18n.t('import.dropFailed')),
      );
    }
  }

  dismissDrop(): void {
    this.dropped.set(null);
    this.dropState.set('manifest');
    this.dropPercent.set(0);
    this.dropError.set(null);
  }

  setTab(tab: GetTab): void {
    if (this.tab() === tab) return;
    this.chosen.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
