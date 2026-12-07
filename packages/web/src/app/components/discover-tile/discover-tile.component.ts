import { Component, computed, input, output } from '@angular/core';
import type { DiscoverSuggestion } from '@nicotind/core';
import { GetAlbumCardComponent } from '../get-album-card/get-album-card.component';
import { IconComponent } from '../icon/icon.component';
import { OverflowRevealDirective } from '../../directives/overflow-reveal.directive';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { IDLE_HUNT, type AlbumHuntStatus } from '../../lib/album-hunt-status';

/**
 * One suggested artist on the Discover tab (docs/discover.md): the Add tab's
 * album card for its first release, unchanged, and a footer for More and Not
 * interested. Dumb on purpose: the pane owns the Get.
 */
@Component({
  selector: 'app-discover-tile',
  imports: [OverflowRevealDirective, GetAlbumCardComponent, IconComponent, TranslatePipe],
  templateUrl: './discover-tile.component.html',
})
export class DiscoverTileComponent {
  // Not `input.required()`: see the note in album-tile.component.ts.
  readonly suggestion = input<DiscoverSuggestion | null>(null);
  readonly coverSrc = input<string | undefined>(undefined);
  readonly status = input<AlbumHuntStatus>(IDLE_HUNT);
  readonly preparing = input(false);
  readonly failed = input<string | null>(null);
  readonly expanded = input(false);

  readonly get = output<void>();
  readonly cancel = output<string>();
  readonly more = output<void>();
  readonly dismiss = output<void>();
  /** A failed card's copies button and cover: the pane opens a search on Add. */
  readonly copies = output<void>();

  readonly album = computed(() => this.suggestion()?.albums[0] ?? null);
  readonly meta = computed(() => {
    const a = this.album();
    return a ? [a.year, a.albumType].filter(Boolean).join(' · ') : '';
  });
}
