import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SearchApiService } from './api/search-api.service';
import { DownloadsApiService } from './api/downloads-api.service';
import type { CatalogAlbum, DiscographyAlbum, ProvisioningAccepted } from './api/api-types';
import { awaitProvisioning, isProvisioningAccepted } from '../lib/await-provisioning';
import { httpErrorCode } from '../lib/http-error';

export interface CatalogGetOptions {
  /** False once the view that asked has gone: the wait stops polling. */
  alive?: () => boolean;
  /**
   * Lidarr adds one artist at a time and answers 409 `PROVISIONING_BUSY` to a
   * second. With this set the request waits for the other artist and is sent
   * once more instead of failing, up to `BUSY_RETRIES` times (docs/discover.md).
   */
  queueWhenBusy?: boolean;
  /** Test seam for the provisioning poll. */
  sleep?: (ms: number) => Promise<void>;
}

/** Busy answers a queued Get waits through before it gives up. */
export const BUSY_RETRIES = 5;

/** A waiting Get dropped by a sign-out or server switch; nothing to tell anyone. */
export class CatalogGetCancelled extends Error {
  constructor() {
    super('Get cancelled by a session change');
    this.name = 'CatalogGetCancelled';
  }
}

export interface ResolvedCatalogAlbum {
  discAlbum: DiscographyAlbum;
  artistName: string;
}

/** A Get's next step: hunt the Lidarr album, or fall back to a plain search. */
export type CatalogGetOutcome =
  ({ kind: 'resolved' } & ResolvedCatalogAlbum) | { kind: 'not-in-lidarr' } | { kind: 'no-lidarr' };

/**
 * Turns a catalog album card into a Lidarr album the hunt can run against,
 * waiting out an artist add (#644). Root-scoped so a wait survives the page or
 * tab that started it; shared by the Add tab and Discover.
 */
@Injectable({ providedIn: 'root' })
export class CatalogGetService {
  private readonly api = inject(SearchApiService);
  private readonly downloadsApi = inject(DownloadsApiService);

  /** Catalog album id → the Lidarr album it resolved to. */
  readonly resolvedLidarrIds = signal<ReadonlyMap<string, number>>(new Map());
  /** The artist Lidarr is adding for a waiting Get, if any. */
  readonly provisioningArtist = signal<string | null>(null);
  private readonly provisioningWaits = new Map<string, number>();
  /** Bumped by reset(): every wait from before stops and never sends again. */
  private epoch = 0;

  /** Sign-out or server switch: drop every wait and what was resolved. */
  reset(): void {
    this.epoch += 1;
    this.provisioningWaits.clear();
    this.provisioningArtist.set(null);
    this.resolvedLidarrIds.set(new Map());
  }

  /** Resolve, telling the two "Lidarr cannot take it" answers apart from a failure. */
  async get(album: CatalogAlbum, opts: CatalogGetOptions = {}): Promise<CatalogGetOutcome> {
    try {
      return { kind: 'resolved', ...(await this.resolve(album, opts)) };
    } catch (err) {
      const code = httpErrorCode(err);
      if (code === 'ALBUM_NOT_IN_LIDARR') return { kind: 'not-in-lidarr' };
      if (code === 'LIDARR_NOT_CONFIGURED') return { kind: 'no-lidarr' };
      throw err;
    }
  }

  /** The catalog album as a Lidarr album the hunt can run against (#644 waits included). */
  async resolve(album: CatalogAlbum, opts: CatalogGetOptions = {}): Promise<ResolvedCatalogAlbum> {
    const resolved = await this.untilProvisioned(
      () =>
        firstValueFrom(
          this.api.catalogResolve({
            foreignAlbumId: album.foreignAlbumId,
            artistMbid: album.artistMbid,
            artistName: album.artistName,
            albumTitle: album.title,
          }),
        ),
      album.artistName,
      opts,
    );
    this.resolvedLidarrIds.update((m) =>
      new Map(m).set(album.foreignAlbumId, resolved.lidarrAlbumId),
    );
    return {
      artistName: resolved.artistName || album.artistName,
      discAlbum: {
        lidarrId: resolved.lidarrAlbumId,
        foreignAlbumId: album.foreignAlbumId,
        title: resolved.title || album.title,
        releaseDate: album.year,
        albumType: album.albumType,
        secondaryTypes: album.secondaryTypes,
        totalTracks: resolved.totalTracks || album.trackCount,
        // A partly-held album completes: the server skips the tracks on disk.
        localTrackCount: album.library?.songs ?? 0,
        ...(album.library ? { localAlbumId: album.library.albumId } : {}),
        status: 'missing',
        coverArtUrl: album.coverUrl,
        tracks: [],
      },
    };
  }

  /**
   * A catalog POST answers 202 while Lidarr adds the artist (#644): show the
   * pending state, wait for the job, then send the same request once more.
   */
  async untilProvisioned<T extends object>(
    send: () => Promise<T | ProvisioningAccepted>,
    artistName: string,
    opts: CatalogGetOptions = {},
  ): Promise<T> {
    const epoch = this.epoch;
    const current = () => epoch === this.epoch;
    const wait = { alive: () => current() && (opts.alive?.() ?? true), sleep: opts.sleep };
    // A sign-out or server switch, or the asking page closing: never send again.
    const stillOurs = () => {
      if (!wait.alive()) throw new CatalogGetCancelled();
    };
    const poll = () => firstValueFrom(this.downloadsApi.getArtistProvisioning());
    let first: T | ProvisioningAccepted | undefined;
    for (let busy = 0; first === undefined; busy++) {
      try {
        first = await send();
      } catch (err) {
        const queued = opts.queueWhenBusy && busy < BUSY_RETRIES;
        if (!queued || httpErrorCode(err) !== 'PROVISIONING_BUSY') throw err;
        stillOurs();
        this.trackProvisioning(artistName, 1);
        try {
          await awaitProvisioning(poll, () => true, wait);
        } finally {
          if (current()) this.trackProvisioning(artistName, -1);
        }
        stillOurs();
      }
    }
    stillOurs();
    if (!isProvisioningAccepted(first)) return first;
    const target = first.status.target;
    const isOurs = (t: typeof target) =>
      t?.artistName === target?.artistName &&
      (t?.artistMbid ?? null) === (target?.artistMbid ?? null);
    this.trackProvisioning(artistName, 1);
    try {
      const status = await awaitProvisioning(poll, (s) => isOurs(s.target), wait);
      stillOurs();
      if (status && isOurs(status.target) && status.lastOutcome === 'failed') {
        throw new Error(status.lastError ?? `Couldn't add ${artistName} to Lidarr`);
      }
    } finally {
      if (current()) this.trackProvisioning(artistName, -1);
    }
    const second = await send();
    stillOurs();
    if (isProvisioningAccepted(second)) {
      throw new Error(`${artistName} is still being added to Lidarr — try again shortly`);
    }
    return second;
  }

  private trackProvisioning(artistName: string, delta: 1 | -1): void {
    const left = (this.provisioningWaits.get(artistName) ?? 0) + delta;
    if (left > 0) this.provisioningWaits.set(artistName, left);
    else this.provisioningWaits.delete(artistName);
    const names = [...this.provisioningWaits.keys()];
    this.provisioningArtist.set(names.length ? names[names.length - 1] : null);
  }
}
