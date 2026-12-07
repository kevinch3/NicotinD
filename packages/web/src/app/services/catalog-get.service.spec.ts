import { TestBed, getTestBed } from '@angular/core/testing';
import { of, throwError, Subject } from 'rxjs';
import { vi } from 'vitest';
import { CatalogGetCancelled, CatalogGetService } from './catalog-get.service';
import { SearchApiService } from './api/search-api.service';
import { DownloadsApiService } from './api/downloads-api.service';
import type { ArtistProvisioningStatus, CatalogAlbum } from './api/api-types';

const album: CatalogAlbum = {
  foreignAlbumId: 'rg-1',
  title: 'Canción animal',
  artistName: 'Soda Stereo',
  artistMbid: 'mb-soda',
  year: '1990',
  albumType: 'Album',
  secondaryTypes: [],
  coverUrl: '/c.jpg',
  trackCount: 0,
} as CatalogAlbum;

const resolved = {
  lidarrAlbumId: 42,
  totalTracks: 10,
  title: 'Canción Animal',
  artistName: 'Soda Stereo',
};
const accepted = (artistName = 'Soda Stereo') => ({
  provisioning: true as const,
  code: 'ARTIST_PROVISIONING' as const,
  status: status('running', artistName),
});
function status(
  phase: ArtistProvisioningStatus['phase'],
  artistName = 'Soda Stereo',
  over: Partial<ArtistProvisioningStatus> = {},
): ArtistProvisioningStatus {
  return {
    phase,
    target: { artistName, artistMbid: null },
    lidarrId: null,
    startedAt: null,
    finishedAt: null,
    lastOutcome: null,
    lastError: null,
    startedBy: null,
    ...over,
  };
}
const httpError = (code: string, error = code) => ({ status: 409, error: { code, error } });

function setup(resolve: ReturnType<typeof vi.fn>, provisioning: ArtistProvisioningStatus[] = []) {
  const polls = [...provisioning];
  const search = { catalogResolve: resolve };
  const downloads = {
    getArtistProvisioning: vi.fn(() => of(polls.shift() ?? status('idle'))),
  };
  getTestBed().resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: SearchApiService, useValue: search },
      { provide: DownloadsApiService, useValue: downloads },
    ],
  });
  const svc = TestBed.inject(CatalogGetService);
  return { svc, downloads };
}

const fast = { sleep: () => Promise.resolve() };

describe('CatalogGetService', () => {
  it('resolves at once when the artist is already in Lidarr, and remembers the Lidarr id', async () => {
    const { svc } = setup(vi.fn(() => of(resolved)));
    const out = await svc.resolve(album, fast);
    expect(out.artistName).toBe('Soda Stereo');
    expect(out.discAlbum).toMatchObject({
      lidarrId: 42,
      foreignAlbumId: 'rg-1',
      title: 'Canción Animal',
      releaseDate: '1990',
      totalTracks: 10,
      status: 'missing',
    });
    expect(svc.resolvedLidarrIds().get('rg-1')).toBe(42);
  });

  it('waits while Lidarr adds the artist, naming it, then sends once more', async () => {
    const resolve = vi.fn().mockReturnValueOnce(of(accepted())).mockReturnValueOnce(of(resolved));
    const { svc } = setup(resolve, [status('running'), status('idle')]);
    const seen: Array<string | null> = [];
    const out = svc.resolve(album, {
      sleep: async () => {
        seen.push(svc.provisioningArtist());
      },
    });
    expect((await out).discAlbum.lidarrId).toBe(42);
    expect(seen).toContain('Soda Stereo');
    expect(svc.provisioningArtist()).toBeNull();
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it('throws the reason when adding the artist failed', async () => {
    const resolve = vi.fn(() => of(accepted()));
    const { svc } = setup(resolve, [
      status('idle', 'Soda Stereo', { lastOutcome: 'failed', lastError: 'Lidarr is down' }),
    ]);
    await expect(svc.resolve(album, fast)).rejects.toThrow('Lidarr is down');
    expect(svc.provisioningArtist()).toBeNull();
  });

  it('lets a busy Lidarr fail the request unless asked to wait its turn', async () => {
    const { svc } = setup(vi.fn(() => throwError(() => httpError('PROVISIONING_BUSY'))));
    await expect(svc.resolve(album, fast)).rejects.toMatchObject({
      error: { code: 'PROVISIONING_BUSY' },
    });
  });

  it('waits its turn behind another artist when asked to, then sends once more', async () => {
    const resolve = vi
      .fn()
      .mockReturnValueOnce(throwError(() => httpError('PROVISIONING_BUSY')))
      .mockReturnValueOnce(of(resolved));
    const { svc, downloads } = setup(resolve, [status('running', 'Someone Else'), status('idle')]);
    const out = await svc.resolve(album, { ...fast, queueWhenBusy: true });
    expect(out.discAlbum.lidarrId).toBe(42);
    expect(downloads.getArtistProvisioning).toHaveBeenCalledTimes(2);
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it('keeps waiting its turn when another waiter takes the slot first', async () => {
    const busy = () => throwError(() => httpError('PROVISIONING_BUSY'));
    const resolve = vi
      .fn()
      .mockReturnValueOnce(busy())
      .mockReturnValueOnce(busy())
      .mockReturnValueOnce(of(resolved));
    const { svc } = setup(resolve, [status('idle'), status('idle')]);
    const out = await svc.resolve(album, { ...fast, queueWhenBusy: true });
    expect(out.discAlbum.lidarrId).toBe(42);
    expect(resolve).toHaveBeenCalledTimes(3);
  });

  it('drops a waiting Get on a sign-out or server switch, never sending it again', async () => {
    const resolve = vi.fn().mockReturnValueOnce(of(accepted())).mockReturnValue(of(resolved));
    const { svc } = setup(resolve, [status('running'), status('running'), status('idle')]);
    let polls = 0;
    const out = svc.resolve(album, {
      sleep: async () => {
        polls += 1;
        if (polls === 2) svc.reset();
      },
    });
    await expect(out).rejects.toBeInstanceOf(CatalogGetCancelled);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(svc.provisioningArtist()).toBeNull();
  });

  it('never shows "Adding artist" for an answer that lands after a sign-out', async () => {
    const answer = new Subject<ReturnType<typeof accepted>>();
    const { svc } = setup(vi.fn(() => answer));
    const out = svc.resolve(album, fast);
    svc.reset();
    answer.next(accepted());
    answer.complete();
    await expect(out).rejects.toBeInstanceOf(CatalogGetCancelled);
    expect(svc.provisioningArtist()).toBeNull();
  });

  it('drops the resent answer when a sign-out lands while it is in flight', async () => {
    const second = new Subject<typeof resolved>();
    const resolve = vi.fn().mockReturnValueOnce(of(accepted())).mockReturnValueOnce(second);
    const { svc } = setup(resolve, [status('idle')]);
    const out = svc.resolve(album, fast);
    await vi.waitFor(() => expect(resolve).toHaveBeenCalledTimes(2));
    svc.reset();
    second.next(resolved);
    second.complete();
    await expect(out).rejects.toBeInstanceOf(CatalogGetCancelled);
    expect(svc.resolvedLidarrIds().size).toBe(0);
  });

  it('never sends again for a page that closed while it waited', async () => {
    const resolve = vi.fn().mockReturnValueOnce(of(accepted())).mockReturnValue(of(resolved));
    const { svc } = setup(resolve, [status('running'), status('running'), status('idle')]);
    let open = true;
    const out = svc.resolve(album, {
      alive: () => open,
      sleep: async () => {
        open = false;
      },
    });
    await expect(out).rejects.toBeInstanceOf(CatalogGetCancelled);
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it('answers with what to do instead when Lidarr cannot take the album', async () => {
    const notThere = setup(vi.fn(() => throwError(() => httpError('ALBUM_NOT_IN_LIDARR'))));
    expect(await notThere.svc.get(album, fast)).toEqual({ kind: 'not-in-lidarr' });
    const noLidarr = setup(vi.fn(() => throwError(() => httpError('LIDARR_NOT_CONFIGURED'))));
    expect(await noLidarr.svc.get(album, fast)).toEqual({ kind: 'no-lidarr' });
    const ok = setup(vi.fn(() => of(resolved)));
    expect(await ok.svc.get(album, fast)).toMatchObject({
      kind: 'resolved',
      artistName: 'Soda Stereo',
    });
  });

  it('still throws any other failure from get', async () => {
    const { svc } = setup(vi.fn(() => throwError(() => httpError('INTERNAL_ERROR', 'boom'))));
    await expect(svc.get(album, fast)).rejects.toMatchObject({ error: { error: 'boom' } });
  });
});
