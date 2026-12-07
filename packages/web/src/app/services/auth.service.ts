import { Injectable, signal, computed, inject, Injector } from '@angular/core';
import { PlayerService } from './player.service';
import { UserPreferencesService } from './user-preferences.service';
import { SearchService } from './search.service';
import { TransferService } from './transfer.service';
import { AcquireService } from './acquire.service';
import { PlaylistService } from './playlist.service';
import { LikeService } from './like.service';
import { WatchlistService } from './watchlist.service';
import { DiscoverService } from './discover.service';
import { CatalogGetService } from './catalog-get.service';
import { RemotePlaybackService } from './remote-playback.service';
import { ShareSessionService } from './share-session.service';
import { AutoHuntService } from './auto-hunt.service';
import { ToastService } from './toast.service';
import { ListControlsService } from './list-controls.service';
import { LibraryApiService } from './api/library-api.service';
import { AuthApiService } from './api/auth-api.service';
import {
  asRole,
  canAcquire as canAcquireRole,
  canCurate as canCurateRole,
  isAdmin as isAdminRole,
} from '../../types/core';
import { clearStashedSession } from '../lib/server-registry';
import { clearGroupStates } from '../lib/group-state';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private injector = inject(Injector);
  private player = inject(PlayerService);
  private prefs = inject(UserPreferencesService);
  private search = inject(SearchService);
  private transfers = inject(TransferService);
  private acquire = inject(AcquireService);
  private playlists = inject(PlaylistService);
  private likes = inject(LikeService);
  private watchlist = inject(WatchlistService);
  private discover = inject(DiscoverService);
  private catalogGet = inject(CatalogGetService);
  private shareSession = inject(ShareSessionService);
  private autoHunt = inject(AutoHuntService);
  private toasts = inject(ToastService);
  private listControls = inject(ListControlsService);
  private libraryApi = inject(LibraryApiService);
  private authApi = inject(AuthApiService);

  readonly token = signal<string | null>(localStorage.getItem('nicotind_token'));
  readonly username = signal<string | null>(localStorage.getItem('nicotind_username'));
  /** Bumped by login and resetSession (sign-out, server or profile switch), never by a token renewal. */
  readonly session = signal(0);
  readonly role = signal<string | null>(localStorage.getItem('nicotind_role') ?? 'user');
  readonly isAuthenticated = computed(() => !!this.token());

  /**
   * Stable per-user credential for media URLs (#1329), from `GET /me`. Covers
   * and streams carry it in `?token=` instead of the session JWT, which rotates
   * on every refresh and so made every cover a new URL to the browser cache.
   * Falls back to the JWT until `/me` has answered (and on an older server).
   */
  readonly mediaKey = signal<string | null>(localStorage.getItem('nicotind_media_key'));
  readonly mediaToken = computed(() => this.mediaKey() ?? this.token());

  setMediaKey(key: string | null): void {
    if (key) localStorage.setItem('nicotind_media_key', key);
    else localStorage.removeItem('nicotind_media_key');
    this.mediaKey.set(key);
  }

  /**
   * Deployment-wide acquisition kill-switch (#235), mirrored from `GET /me`'s
   * `acquisitionEnabled`. When false the whole acquisition module is off for
   * this install — `canAcquire()` is forced false so every acquisition surface
   * (Downloads nav, Search's acquire lane, hunt, URL acquire, guards) hides,
   * regardless of role. Defaults true (matches an older server without the field).
   */
  readonly serverAcquisitionEnabled = signal<boolean>(true);

  /** Capability computeds — the single source of truth for role-gated UI. Mirror
   * the server-side guards (requireAcquirer / requireCurator / requireAdmin). */
  readonly isAdmin = computed(() => isAdminRole(asRole(this.role())));
  /** Can use acquisition surfaces (Downloads, hunt, URL acquire, network search).
   * Requires BOTH the role capability AND the deployment kill-switch being on. */
  readonly canAcquire = computed(
    () => this.serverAcquisitionEnabled() && canAcquireRole(asRole(this.role())),
  );
  /**
   * Can add music from their own machine (the `/api/import` upload lane).
   *
   * Same role bar as `canAcquire` but **not** gated on the kill-switch, mirroring
   * the server, which mounts `/api/import` outside `requireAcquisitionEnabled`.
   * A streaming-only install has no acquisition stack and is precisely the
   * deployment most likely to need to fill its library from a folder — gating
   * import on the acquisition switch would stand down the one lane that still
   * works there.
   */
  readonly canImport = computed(() => canAcquireRole(asRole(this.role())));
  /** Can curate the library (edit/merge/delete albums, metadata, identity). */
  readonly canCurate = computed(() => canCurateRole(asRole(this.role())));
  readonly welcomeDismissed = signal<boolean>(false);

  login(token: string, username: string, role: string): void {
    localStorage.setItem('nicotind_token', token);
    localStorage.setItem('nicotind_username', username);
    localStorage.setItem('nicotind_role', role);
    this.token.set(token);
    this.username.set(username);
    this.role.set(role);
    this.session.update((n) => n + 1);
    // Signing in over another account skips resetSession: drop what it left waiting.
    this.discover.reset();
    this.catalogGet.reset();
    // A key from an earlier session is never another user's credential; `/me`
    // supplies this one, and the JWT serves media until it does.
    this.setMediaKey(null);
  }

  /**
   * Swap in a renewed access token (sliding session) without disturbing the
   * cached username/role. Used by the boot-time silent refresh.
   */
  setToken(token: string): void {
    localStorage.setItem('nicotind_token', token);
    this.token.set(token);
  }

  /**
   * Update the cached role (signal + localStorage) from the authoritative server
   * profile on boot. The refresh re-reads role from the DB, so an admin's role
   * change takes effect on the user's next load — not only on a full re-login.
   */
  setRole(role: string): void {
    localStorage.setItem('nicotind_role', role);
    this.role.set(role);
  }

  /** Explicit sign-out: also forgets the per-server stashed session for the
   * current server — otherwise switching servers and back would silently
   * restore the session the user just ended. */
  logout(): void {
    clearStashedSession(localStorage, localStorage.getItem('nicotind_server_url') ?? '');
    this.resetSession();
  }

  /**
   * Clear the active session + all per-server client state (player queue,
   * search, transfers, caches…). Used by logout above and by the native
   * server-picker when switching servers — a switch must not leak the old
   * server's queue/covers/caches into the new one, but must keep the stashed
   * sessions that make switching back seamless.
   */
  resetSession(): void {
    this.session.update((n) => n + 1);
    this.player.clear();
    this.search.reset();
    this.transfers.reset();
    this.acquire.reset();
    this.playlists.reset();
    this.likes.reset();
    this.watchlist.reset();
    this.discover.reset();
    this.catalogGet.reset();
    // Lazy resolve to break circular dependency (RemotePlaybackService injects AuthService)
    this.injector.get(RemotePlaybackService).reset();
    this.shareSession.reset();
    this.autoHunt.reset();
    this.toasts.reset();
    this.listControls.reset();
    this.libraryApi.invalidateLibraryReads();

    // The per-user preferences mirror (#1299) belongs to the person, not the device.
    this.prefs.clear();

    localStorage.removeItem('nicotind_token');
    localStorage.removeItem('nicotind_media_key');
    localStorage.removeItem('nicotind_username');
    localStorage.removeItem('nicotind_role');
    localStorage.removeItem('nicotind_player_state');
    localStorage.removeItem('nicotind:search-history');
    localStorage.removeItem('nicotind:downloaded-folders');
    localStorage.removeItem('nicotind-library-state');
    localStorage.removeItem('nicotind-library-mode');
    localStorage.removeItem('nicotind-library-show-hidden');
    clearGroupStates(localStorage);

    this.token.set(null);
    this.mediaKey.set(null);
    this.username.set(null);
    this.role.set(null);
    this.welcomeDismissed.set(false);
  }
}
