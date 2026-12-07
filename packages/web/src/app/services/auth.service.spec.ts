import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AuthService } from './auth.service';
import { PlayerService } from './player.service';
import { SearchService } from './search.service';
import { TransferService } from './transfer.service';
import { AcquireService } from './acquire.service';
import { PlaylistService } from './playlist.service';
import { WatchlistService } from './watchlist.service';
import { CatalogGetService } from './catalog-get.service';
import { DiscoverService } from './discover.service';
import { RemotePlaybackService } from './remote-playback.service';
import { ShareSessionService } from './share-session.service';
import { AutoHuntService } from './auto-hunt.service';
import { ToastService } from './toast.service';
import { ListControlsService } from './list-controls.service';
import { LibraryApiService } from './api/library-api.service';
import { AuthApiService } from './api/auth-api.service';

describe('AuthService', () => {
  let auth: AuthService;
  let player: { clear: ReturnType<typeof vi.fn> };
  let search: { reset: ReturnType<typeof vi.fn> };
  let transfers: { reset: ReturnType<typeof vi.fn> };
  let acquire: { reset: ReturnType<typeof vi.fn> };
  let playlists: { reset: ReturnType<typeof vi.fn> };
  let watchlist: { reset: ReturnType<typeof vi.fn> };
  let catalogGet: { reset: ReturnType<typeof vi.fn> };
  let remote: { reset: ReturnType<typeof vi.fn> };
  let shareSession: { reset: ReturnType<typeof vi.fn> };
  let autoHunt: { reset: ReturnType<typeof vi.fn> };
  let toasts: { reset: ReturnType<typeof vi.fn> };
  let listControls: { reset: ReturnType<typeof vi.fn> };
  let libraryApi: { invalidateLibraryReads: ReturnType<typeof vi.fn> };
  let authApi: { setFeedbackCapture: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    player = { clear: vi.fn() };
    search = { reset: vi.fn() };
    transfers = { reset: vi.fn() };
    acquire = { reset: vi.fn() };
    playlists = { reset: vi.fn() };
    watchlist = { reset: vi.fn() };
    catalogGet = { reset: vi.fn() };
    remote = { reset: vi.fn() };
    shareSession = { reset: vi.fn() };
    autoHunt = { reset: vi.fn() };
    toasts = { reset: vi.fn() };
    listControls = { reset: vi.fn() };
    libraryApi = { invalidateLibraryReads: vi.fn() };
    authApi = { setFeedbackCapture: vi.fn().mockReturnValue({ subscribe: () => ({}) }) };

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        { provide: PlayerService, useValue: player },
        { provide: SearchService, useValue: search },
        { provide: TransferService, useValue: transfers },
        { provide: AcquireService, useValue: acquire },
        { provide: PlaylistService, useValue: playlists },
        { provide: WatchlistService, useValue: watchlist },
        { provide: CatalogGetService, useValue: catalogGet },
        { provide: RemotePlaybackService, useValue: remote },
        { provide: ShareSessionService, useValue: shareSession },
        { provide: AutoHuntService, useValue: autoHunt },
        { provide: ToastService, useValue: toasts },
        { provide: ListControlsService, useValue: listControls },
        { provide: LibraryApiService, useValue: libraryApi },
        { provide: AuthApiService, useValue: authApi },
      ],
    });
    auth = TestBed.inject(AuthService);
  });

  describe('media key (#1329)', () => {
    it('serves media with the JWT until a key arrives, then with the key across refreshes', () => {
      auth.login('jwt-1', 'alice', 'user');
      expect(auth.mediaToken()).toBe('jwt-1');

      auth.setMediaKey('mk1.u.abc');
      expect(auth.mediaToken()).toBe('mk1.u.abc');
      expect(localStorage.getItem('nicotind_media_key')).toBe('mk1.u.abc');

      // A sliding-session refresh changes the JWT but not the cover URLs.
      auth.setToken('jwt-2');
      expect(auth.mediaToken()).toBe('mk1.u.abc');
    });

    it('drops the key on a new login and on logout, never serving another session with it', () => {
      auth.login('jwt-1', 'alice', 'user');
      auth.setMediaKey('mk1.alice.abc');
      auth.login('jwt-bob', 'bob', 'user');
      expect(auth.mediaKey()).toBeNull();
      expect(auth.mediaToken()).toBe('jwt-bob');

      auth.setMediaKey('mk1.bob.def');
      auth.logout();
      expect(auth.mediaKey()).toBeNull();
      expect(localStorage.getItem('nicotind_media_key')).toBeNull();
    });
  });

  describe('setToken (sliding-session renewal)', () => {
    it('updates the token signal and localStorage', () => {
      auth.setToken('fresh-token');

      expect(auth.token()).toBe('fresh-token');
      expect(localStorage.getItem('nicotind_token')).toBe('fresh-token');
    });

    it('leaves the cached username and role untouched', () => {
      localStorage.setItem('nicotind_token', 'old-token');
      localStorage.setItem('nicotind_username', 'alice');
      localStorage.setItem('nicotind_role', 'admin');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          AuthService,
          { provide: PlayerService, useValue: player },
          { provide: SearchService, useValue: search },
          { provide: TransferService, useValue: transfers },
          { provide: AcquireService, useValue: acquire },
          { provide: PlaylistService, useValue: playlists },
          { provide: WatchlistService, useValue: watchlist },
          { provide: RemotePlaybackService, useValue: remote },
          { provide: ShareSessionService, useValue: shareSession },
          { provide: AutoHuntService, useValue: autoHunt },
          { provide: ToastService, useValue: toasts },
          { provide: ListControlsService, useValue: listControls },
          { provide: LibraryApiService, useValue: libraryApi },
          { provide: AuthApiService, useValue: authApi },
        ],
      });
      const freshAuth = TestBed.inject(AuthService);

      freshAuth.setToken('renewed-token');

      expect(freshAuth.username()).toBe('alice');
      expect(freshAuth.role()).toBe('admin');
      expect(localStorage.getItem('nicotind_username')).toBe('alice');
      expect(localStorage.getItem('nicotind_role')).toBe('admin');
      expect(freshAuth.isAuthenticated()).toBe(true);
    });
  });

  it('starts a new session on login, and keeps it through a token renewal', () => {
    const before = auth.session();
    auth.login('t1', 'alice', 'user');
    const alice = auth.session();
    expect(alice).toBeGreaterThan(before);
    auth.setToken('t1-renewed');
    expect(auth.session()).toBe(alice);
    auth.login('t2', 'bob', 'user');
    expect(auth.session()).toBeGreaterThan(alice);
  });

  it('a sign-in drops what the last person left waiting in Discover and Get', () => {
    const discover = vi.spyOn(TestBed.inject(DiscoverService), 'reset');
    auth.login('t2', 'bob', 'user');
    expect(discover).toHaveBeenCalled();
    expect(catalogGet.reset).toHaveBeenCalled();
  });

  it('login then setToken keeps identity but swaps the token', () => {
    auth.login('t1', 'bob', 'user');
    auth.setToken('t2');

    expect(auth.token()).toBe('t2');
    expect(auth.username()).toBe('bob');
    expect(auth.role()).toBe('user');
  });

  describe('deployment acquisition kill-switch (#235)', () => {
    it('canAcquire requires BOTH the role capability and the deployment flag', () => {
      auth.setRole('user'); // role can acquire

      // Default (server flag unset → enabled): role decides.
      expect(auth.serverAcquisitionEnabled()).toBe(true);
      expect(auth.canAcquire()).toBe(true);

      // Deployment-off forces canAcquire false even for an acquire-capable role.
      auth.serverAcquisitionEnabled.set(false);
      expect(auth.canAcquire()).toBe(false);

      // Back on → role decides again.
      auth.serverAcquisitionEnabled.set(true);
      expect(auth.canAcquire()).toBe(true);

      // A listener never acquires regardless of the flag.
      auth.setRole('listener');
      expect(auth.canAcquire()).toBe(false);
    });
  });

  describe('logout', () => {
    it('calls reset on all services and clears user-specific localStorage', () => {
      auth.login('token123', 'alice', 'admin');
      localStorage.setItem('nicotind:downloaded-folders', '["a","b"]');
      localStorage.setItem('nicotind-library-state', '{"type":"newest"}');
      localStorage.setItem('nicotind-library-mode', 'albums');
      localStorage.setItem('nicotind-library-show-hidden', '1');
      localStorage.setItem('nicotind-theme', '{"state":{}}');
      localStorage.setItem('nicotind_device_id', 'device-123');
      localStorage.setItem('nicotind-group-system-health', 'true');
      localStorage.setItem('nicotind-admin-group-user-management', 'true');
      localStorage.setItem('nicotind-prefs', '{"theme":"eink"}');

      const sessionBefore = auth.session();
      auth.logout();

      // The per-user mirror (#1299) belongs to the person, not the device.
      expect(localStorage.getItem('nicotind-prefs')).toBeNull();

      expect(player.clear).toHaveBeenCalled();
      expect(search.reset).toHaveBeenCalled();
      expect(transfers.reset).toHaveBeenCalled();
      expect(acquire.reset).toHaveBeenCalled();
      expect(playlists.reset).toHaveBeenCalled();
      expect(watchlist.reset).toHaveBeenCalled();
      // A Get waiting on Lidarr must never resend to the next server or person.
      expect(catalogGet.reset).toHaveBeenCalled();
      // Work queued under the old session can tell it ended; a token renewal does not bump it.
      expect(auth.session()).toBe(sessionBefore + 1);
      expect(remote.reset).toHaveBeenCalled();
      expect(shareSession.reset).toHaveBeenCalled();
      expect(autoHunt.reset).toHaveBeenCalled();
      expect(toasts.reset).toHaveBeenCalled();
      expect(listControls.reset).toHaveBeenCalled();
      expect(libraryApi.invalidateLibraryReads).toHaveBeenCalled();

      expect(auth.token()).toBeNull();
      expect(auth.username()).toBeNull();
      expect(auth.role()).toBeNull();
      expect(auth.isAuthenticated()).toBe(false);

      expect(localStorage.getItem('nicotind_token')).toBeNull();
      expect(localStorage.getItem('nicotind_username')).toBeNull();
      expect(localStorage.getItem('nicotind_role')).toBeNull();
      expect(localStorage.getItem('nicotind_player_state')).toBeNull();
      expect(localStorage.getItem('nicotind:search-history')).toBeNull();
      expect(localStorage.getItem('nicotind:downloaded-folders')).toBeNull();
      expect(localStorage.getItem('nicotind-library-state')).toBeNull();
      expect(localStorage.getItem('nicotind-library-mode')).toBeNull();
      expect(localStorage.getItem('nicotind-library-show-hidden')).toBeNull();
      expect(localStorage.getItem('nicotind-group-system-health')).toBeNull();
      expect(localStorage.getItem('nicotind-admin-group-user-management')).toBeNull();

      expect(localStorage.getItem('nicotind-theme')).toBe('{"state":{}}');
      expect(localStorage.getItem('nicotind_device_id')).toBe('device-123');
    });
  });
});

// #907/PR2: importing is role-gated but NOT kill-switch-gated. A streaming-only
// install (`NICOTIND_ACQUISITION=off`) has no acquisition stack and is exactly
// the deployment most likely to need to fill its library from a folder — the
// server mounts `/api/import` outside the kill-switch for the same reason.
describe('AuthService — canImport (#907)', () => {
  function auth(role: string, acquisitionEnabled: boolean) {
    localStorage.setItem('nicotind_role', role);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const svc = TestBed.inject(AuthService);
    svc.serverAcquisitionEnabled.set(acquisitionEnabled);
    return svc;
  }

  it('survives the acquisition kill-switch, unlike canAcquire', () => {
    const svc = auth('user', false);
    expect(svc.canAcquire()).toBe(false);
    expect(svc.canImport()).toBe(true);
  });

  it('still refuses a listener', () => {
    expect(auth('listener', true).canImport()).toBe(false);
  });

  it('allows every role that can acquire', () => {
    for (const role of ['user', 'refiner', 'admin']) {
      expect(auth(role, true).canImport()).toBe(true);
    }
  });
});
