import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { DiscoverSuggestion, DiscoverSuggestions } from '@nicotind/core';
import { DiscoverApiService } from './api/discover-api.service';

/** How often the tab re-reads its rows while the server's lookups fill them. */
export const DISCOVER_POLL_MS = 3_000;

/**
 * The Discover tab's rows (docs/discover.md). Opening the tab reads what the
 * server has, asks it once to look up what is missing, and re-reads while a
 * lookup run is filling the rows.
 */
@Injectable({ providedIn: 'root' })
export class DiscoverService {
  private readonly api = inject(DiscoverApiService);

  readonly suggestions = signal<DiscoverSuggestions | null>(null);
  readonly failed = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private session = 0;

  /** The tab opened: read, ask once for what is missing, and follow the run. */
  async start(): Promise<void> {
    this.stop();
    const session = this.session;
    const first = await this.load();
    if (!first || session !== this.session) return;
    if (first.pending > 0 && first.state !== 'filling') {
      const { outcome } = await firstValueFrom(this.api.refresh()).catch(() => ({
        outcome: 'paused' as const,
      }));
      if (outcome !== 'paused' && session === this.session) this.schedule(session);
      return;
    }
    if (first.state === 'filling') this.schedule(session);
  }

  /** The tab closed: stop following the run. */
  stop(): void {
    this.session += 1;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  reset(): void {
    this.stop();
    this.suggestions.set(null);
    this.failed.set(false);
  }

  /** Not interested: gone at once, back if the server refuses. */
  async dismiss(artist: Pick<DiscoverSuggestion, 'mbid' | 'name'>): Promise<boolean> {
    const before = this.suggestions();
    if (before) {
      this.suggestions.set({
        ...before,
        rows: before.rows.map((r) => ({
          ...r,
          suggestions: r.suggestions.filter((s) => s.mbid !== artist.mbid),
        })),
      });
    }
    try {
      await firstValueFrom(this.api.dismiss(artist.mbid, artist.name));
      return true;
    } catch {
      if (before) this.suggestions.set(before);
      return false;
    }
  }

  private async load(): Promise<DiscoverSuggestions | null> {
    try {
      const next = await firstValueFrom(this.api.suggestions());
      this.suggestions.set(next);
      this.failed.set(false);
      return next;
    } catch {
      this.failed.set(true);
      return null;
    }
  }

  private schedule(session: number): void {
    this.timer = setTimeout(async () => {
      if (session !== this.session) return;
      const next = await this.load();
      // Follow the run until it ends; the first read after it shows its result.
      if (next?.state === 'filling' && session === this.session) this.schedule(session);
    }, DISCOVER_POLL_MS);
  }
}
