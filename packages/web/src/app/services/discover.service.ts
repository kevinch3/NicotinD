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
/** Failed reads in a row a running lookup survives before the tab gives up on it. */
export const DISCOVER_POLL_FAILURES = 3;

@Injectable({ providedIn: 'root' })
export class DiscoverService {
  private readonly api = inject(DiscoverApiService);

  readonly suggestions = signal<DiscoverSuggestions | null>(null);
  readonly failed = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Bumped by stop(): ends the poll loop of the tab that closed. */
  private session = 0;
  /** Bumped by reset(): a read that started before a sign-out is dropped. */
  private epoch = 0;
  /** The server's last answer; what is shown is this minus `hidden`. */
  private latest: DiscoverSuggestions | null = null;
  /** Artists dismissed this sign-in, pending or done: an older read never brings one back. */
  private readonly hidden = new Set<string>();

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
      if (outcome !== 'paused' && session === this.session) this.schedule(session, 0);
      return;
    }
    if (first.state === 'filling') this.schedule(session, 0);
  }

  /** The tab closed: stop following the run. */
  stop(): void {
    this.session += 1;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Restored in Settings: show the artist again without a reload. */
  unhide(mbid: string): void {
    if (this.hidden.delete(mbid)) this.show();
  }

  reset(): void {
    this.stop();
    this.epoch += 1;
    this.latest = null;
    this.hidden.clear();
    this.suggestions.set(null);
    this.failed.set(false);
  }

  /** Not interested: gone at once, back if the server refuses. */
  async dismiss(artist: Pick<DiscoverSuggestion, 'mbid' | 'name'>): Promise<boolean> {
    const epoch = this.epoch;
    this.hidden.add(artist.mbid);
    this.show();
    try {
      await firstValueFrom(this.api.dismiss(artist.mbid, artist.name));
      return true;
    } catch {
      if (epoch === this.epoch) {
        this.hidden.delete(artist.mbid);
        this.show();
      }
      return false;
    }
  }

  private show(): void {
    const latest = this.latest;
    this.suggestions.set(
      latest && {
        ...latest,
        rows: latest.rows.map((r) => ({
          ...r,
          suggestions: r.suggestions.filter((s) => !this.hidden.has(s.mbid)),
        })),
      },
    );
  }

  private async load(): Promise<DiscoverSuggestions | null> {
    // A read from before a sign-out, or from a tab that closed and reopened, is
    // older than what may already be shown.
    const { epoch, session } = this;
    try {
      const next = await firstValueFrom(this.api.suggestions());
      if (epoch !== this.epoch || session !== this.session) return null;
      this.latest = next;
      this.show();
      this.failed.set(false);
      return next;
    } catch {
      if (epoch === this.epoch && session === this.session && !this.latest) {
        this.failed.set(true);
      }
      return null;
    }
  }

  private schedule(session: number, failures: number): void {
    this.timer = setTimeout(async () => {
      if (session !== this.session) return;
      const next = await this.load();
      if (session !== this.session) return;
      if (!next) {
        // A blip mid-run is retried; reads that keep failing end the wait, so the
        // tab does not say "Looking up…" over a run it can no longer see.
        if (failures + 1 < DISCOVER_POLL_FAILURES) return this.schedule(session, failures + 1);
        if (this.latest) this.latest = { ...this.latest, state: 'unavailable' };
        this.show();
        return;
      }
      // Follow the run until it ends; the first read after it shows its result.
      if (next.state === 'filling') this.schedule(session, 0);
    }, DISCOVER_POLL_MS);
  }
}
