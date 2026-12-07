import { lazy } from './lib/stale-chunk';
import { inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { type CanActivateFn, RedirectFunction, Router, Routes } from '@angular/router';
import { LibraryApiService } from './services/api/library-api.service';
import { isTvBuild } from './lib/platform';
import {
  authGuard,
  adminGuard,
  acquireGuard,
  curatorGuard,
  serverGuard,
} from './guards/auth.guard';
import type { GetTab } from './pages/get/get.component';

/** Redirect a legacy acquisition path onto the merged /get route's tab, keeping
 *  whatever query params came in (a bookmarked /search?q=… still arrives with
 *  its query). A `RedirectFunction` runs in an injection context, so it can
 *  build the UrlTree itself — which a string `redirectTo` cannot do, because
 *  that form can only *preserve* params, never add the `tab` one. */
function redirectToGetTab(tab: GetTab): RedirectFunction {
  return ({ queryParams }) =>
    inject(Router).createUrlTree(['/get'], { queryParams: { ...queryParams, tab } });
}

/** Shareable addon install link (issue #517 PR3): `/extensions/install?catalog=<id>`
 *  (as an addon README's "Add to NicotinD" button would use) deep-links into the
 *  Extensions marketplace with the entry highlighted. Translates `catalog` →
 *  `install` so the plugins page can act on it; adminGuard on the target does the
 *  auth. A function redirect so it can rename the param a string form can't. */
function redirectToInstall(): RedirectFunction {
  return ({ queryParams }) =>
    inject(Router).createUrlTree(['/settings/plugins'], {
      queryParams: { install: queryParams['catalog'] ?? queryParams['id'] },
    });
}

/** Sends a song link to the song's album; home when the song is unknown. */
export const songToAlbumGuard: CanActivateFn = async (route) => {
  const router = inject(Router);
  try {
    const song = await firstValueFrom(
      inject(LibraryApiService).getSong(route.paramMap.get('id') ?? ''),
    );
    return router.createUrlTree(['/library/albums', song.albumId]);
  } catch {
    return router.createUrlTree(['/']);
  }
};

export const routes: Routes = [
  {
    path: 'server',
    loadComponent: lazy(() =>
      import('./pages/server-config/server-config.component').then((m) => m.ServerConfigComponent),
    ),
  },
  {
    path: 'login',
    canActivate: [serverGuard],
    loadComponent: lazy(() =>
      import('./pages/login/login.component').then((m) => m.LoginComponent),
    ),
  },
  {
    // Public pairing landing page — the QR's `/pair#t=…` link opens here when
    // scanned with a plain camera app; claims the token and signs the browser in.
    path: 'pair',
    loadComponent: lazy(() => import('./pages/pair/pair.component').then((m) => m.PairComponent)),
  },
  {
    // Phone-side approval for a TV's sign-in code — the TV's QR encodes
    // `/approve#c=…` (code in the fragment, like /pair). Auth-guarded: an
    // unauthenticated scan round-trips through login and returns here with
    // the fragment intact (sanitizeReturnUrl keeps in-app paths).
    path: 'approve',
    canActivate: [serverGuard, authGuard],
    loadComponent: lazy(() =>
      import('./pages/approve-login/approve-login.component').then((m) => m.ApproveLoginComponent),
    ),
  },
  {
    // Invitation landing (docs/email-invitations.md): `/invite#t=…`, token in
    // the fragment like /pair. No guards — the invitee has no account yet, and
    // an already-signed-in visitor is handled on the page, not bounced.
    path: 'invite',
    loadComponent: lazy(() =>
      import('./pages/invite/invite-accept.component').then((m) => m.InviteAcceptComponent),
    ),
  },
  {
    // Reset-link landing (docs/email-invitations.md): `/reset-password#t=…`.
    // Public for the same reason as /invite — whoever opens it cannot sign in.
    path: 'reset-password',
    loadComponent: lazy(() =>
      import('./pages/reset-password/reset-password.component').then(
        (m) => m.ResetPasswordComponent,
      ),
    ),
  },
  {
    // "Forgot password?" (docs/email-invitations.md, increment 5). Public for the
    // same reason as /reset-password; the page itself says when recovery is off.
    path: 'forgot-password',
    loadComponent: lazy(() =>
      import('./pages/forgot-password/forgot-password.component').then(
        (m) => m.ForgotPasswordComponent,
      ),
    ),
  },
  {
    // Email verification landing: `/verify-email#t=…`. No guards — the link may
    // be opened on a device that was never signed in.
    path: 'verify-email',
    loadComponent: lazy(() =>
      import('./pages/verify-email/verify-email.component').then((m) => m.VerifyEmailComponent),
    ),
  },
  {
    path: 'setup',
    loadComponent: lazy(() =>
      import('./pages/setup/setup.component').then((m) => m.SetupComponent),
    ),
  },
  {
    path: 'share/:token',
    loadComponent: lazy(() =>
      import('./pages/share/share-view.component').then((m) => m.ShareViewComponent),
    ),
  },
  {
    // Public radio-evaluation poll wizard (docs/radio-eval-polls.md): the poll
    // token is the credential, so no guards — like /share, an anonymous rater
    // must never be bounced through /login.
    path: 'poll/:token',
    loadComponent: lazy(() =>
      import('./pages/poll/poll-view.component').then((m) => m.PollViewComponent),
    ),
  },
  // The authenticated shell. TV gets its OWN tree (docs/tv-ux.md): a route that
  // does not exist cannot be reached by a stray routerLink and cannot accumulate
  // a focus trap nobody is watching, which is why the TV surface subtracts
  // routes rather than hiding them with CSS.
  //
  // `isTvBuild()` (environment-baked), NOT `isTvUi()` (reads the `tv-build`
  // root class). This module's body is evaluated when main.ts imports
  // appConfig — and ES imports are hoisted, so that happens BEFORE main.ts
  // calls `applyTvBuildClass()`. A DOM-based check here is always false and the
  // TV tree silently never registers. Anything picking a route tree at module
  // scope must use the build-time signal.
  // "Who's listening?" (#1406): server-guarded only, so it is reachable with
  // NO session — picking a person is how the TV signs in. It sits outside the
  // shell, so it has no status line (deliberate). A fresh boot with stored
  // people still lands on /login (authGuard's bounce); /login's back-link
  // leads here.
  ...(isTvBuild()
    ? [
        {
          path: 'who',
          canActivate: [serverGuard],
          loadComponent: lazy(() =>
            import('./pages/tv/tv-who.component').then((m) => m.TvWhoComponent),
          ),
        },
      ]
    : []),
  ...(isTvBuild() ? [tvShellRoute()] : []),
  {
    path: '',
    loadComponent: lazy(() =>
      import('./components/layout/layout.component').then((m) => m.LayoutComponent),
    ),
    canActivate: [serverGuard, authGuard],
    children: [
      {
        // The home shell (#1300): renders the view the user chose — the mosaic
        // or the classic shelves — and the switch between them; only the
        // chosen view's chunk is loaded.
        path: '',
        loadComponent: lazy(() =>
          import('./pages/home/home.component').then((m) => m.HomeComponent),
        ),
      },
      {
        // The shelf-based landing, also reachable directly; the home shell
        // renders the same component when the user chooses "Shelves".
        path: 'classic',
        loadComponent: lazy(() =>
          import('./pages/radio-landing/radio-landing.component').then(
            (m) => m.RadioLandingComponent,
          ),
        ),
      },
      {
        // The merged acquisition workspace. "Acquire" (find new music) and
        // "Downloads" (watch it arrive) are two halves of one job, so they're
        // one route with an internal `?tab=` rather than two nav destinations.
        // The whole route is acquireGuard'ed — previously only /downloads was,
        // while /acquire soft-gated itself with an in-template empty state.
        path: 'get',
        canActivate: [acquireGuard],
        loadComponent: lazy(() => import('./pages/get/get.component').then((m) => m.GetComponent)),
      },
      // Preserve every existing /search, /acquire and /downloads link, bookmark
      // and e2e goto. A function redirect is required (not a string) because
      // the target needs a `tab` param *added* while the incoming ones — e.g.
      // ?q=… — are carried through; a string redirectTo can only preserve.
      { path: 'search', pathMatch: 'full', redirectTo: redirectToGetTab('add') },
      { path: 'acquire', pathMatch: 'full', redirectTo: redirectToGetTab('add') },
      { path: 'downloads', pathMatch: 'full', redirectTo: redirectToGetTab('activity') },
      {
        path: 'library',
        loadComponent: lazy(() =>
          import('./pages/library/library.component').then((m) => m.LibraryComponent),
        ),
      },
      {
        // Curator triage rounds (docs/curator-triage.md). Placed ahead of the
        // parameterised library/:id-style routes below on principle, though
        // none of them is a bare `library/:something` today, so nothing
        // actually shadows this path yet.
        path: 'library/curate',
        canActivate: [curatorGuard],
        loadComponent: lazy(() => import('./pages/curate/curate.component').then((m) => m.default)),
      },
      {
        path: 'library/albums/:id',
        loadComponent: lazy(() =>
          import('./pages/library/album-detail.component').then((m) => m.AlbumDetailComponent),
        ),
      },
      {
        path: 'library/songs/:id',
        loadComponent: lazy(() =>
          import('./pages/library/song-detail.component').then((m) => m.SongDetailComponent),
        ),
      },
      {
        path: 'library/artists/:id',
        loadComponent: lazy(() =>
          import('./pages/library/artist-detail.component').then((m) => m.ArtistDetailComponent),
        ),
      },
      {
        path: 'library/genres/:slug',
        loadComponent: lazy(() =>
          import('./pages/library/genre-detail.component').then((m) => m.GenreDetailComponent),
        ),
      },
      {
        path: 'library/playlists/:id',
        loadComponent: lazy(() =>
          import('./pages/library/playlist-detail.component').then(
            (m) => m.PlaylistDetailComponent,
          ),
        ),
      },
      {
        path: 'settings',
        loadComponent: lazy(() =>
          import('./pages/settings/settings.component').then((m) => m.SettingsComponent),
        ),
      },
      {
        path: 'settings/about',
        loadComponent: lazy(() =>
          import('./pages/settings/about/about.component').then((m) => m.AboutComponent),
        ),
      },
      {
        path: 'settings/account',
        loadComponent: lazy(() =>
          import('./pages/settings/account/account-settings.component').then(
            (m) => m.AccountSettingsComponent,
          ),
        ),
      },
      {
        path: 'settings/devices',
        loadComponent: lazy(() =>
          import('./pages/settings/devices/devices.component').then((m) => m.DevicesComponent),
        ),
      },
      {
        path: 'settings/privacy',
        loadComponent: lazy(() =>
          import('./pages/settings/privacy/privacy.component').then(
            (m) => m.PrivacySettingsComponent,
          ),
        ),
      },
      {
        path: 'settings/discover',
        canActivate: [acquireGuard],
        loadComponent: lazy(() =>
          import('./pages/settings/discover/discover-settings.component').then(
            (m) => m.DiscoverSettingsComponent,
          ),
        ),
      },
      {
        path: 'settings/recommendations',
        loadComponent: lazy(() =>
          import('./pages/settings/recommendations/recommendations.component').then(
            (m) => m.RecommendationsSettingsComponent,
          ),
        ),
      },
      {
        path: 'settings/agent-tokens',
        loadComponent: lazy(() =>
          import('./pages/settings/agent-tokens/agent-tokens.component').then(
            (m) => m.AgentTokensComponent,
          ),
        ),
        canActivate: [curatorGuard],
      },
      {
        path: 'settings/subsonic',
        loadComponent: lazy(() =>
          import('./pages/settings/subsonic-keys/subsonic-keys.component').then(
            (m) => m.SubsonicKeysComponent,
          ),
        ),
      },
      // The README and the UI call this page "Extensions"; a guessed /extensions
      // used to fall through to Home (#1734). adminGuard on the target applies.
      { path: 'extensions', pathMatch: 'full', redirectTo: '/settings/plugins' },
      {
        path: 'settings/plugins',
        loadComponent: lazy(() =>
          import('./pages/plugins/plugins.component').then((m) => m.PluginsComponent),
        ),
        canActivate: [adminGuard],
      },
      {
        path: 'admin',
        loadComponent: lazy(() =>
          import('./pages/admin/admin.component').then((m) => m.AdminComponent),
        ),
        canActivate: [adminGuard],
      },
    ],
  },
  {
    path: 'extensions/install',
    pathMatch: 'full',
    redirectTo: redirectToInstall(),
  },
  { path: '**', redirectTo: '' },
];

/**
 * The TV route tree — five screens and nothing else. Acquire, Downloads, Admin,
 * artist/genre/playlist detail and the settings sub-pages are all absent by
 * construction: each is search- or form-driven, and a remote has no Tab to
 * escape a native control with (issue #438).
 */
function tvShellRoute() {
  return {
    path: '',
    loadComponent: lazy(() =>
      import('./components/tv-shell/tv-shell.component').then((m) => m.TvShellComponent),
    ),
    canActivate: [serverGuard, authGuard],
    children: [
      {
        path: '',
        loadComponent: lazy(() =>
          import('./pages/tv/tv-home.component').then((m) => m.TvHomeComponent),
        ),
      },
      {
        path: 'library',
        loadComponent: lazy(() =>
          import('./pages/tv/tv-browse.component').then((m) => m.TvBrowseComponent),
        ),
      },
      {
        path: 'library/albums/:id',
        loadComponent: lazy(() =>
          import('./pages/tv/tv-album.component').then((m) => m.TvAlbumComponent),
        ),
      },
      // TV has no song page: a song link lands on the song's album (#2004).
      { path: 'library/songs/:id', canActivate: [songToAlbumGuard], children: [] },
      {
        path: 'player',
        loadComponent: lazy(() =>
          import('./pages/tv/tv-player.component').then((m) => m.TvPlayerComponent),
        ),
      },
      {
        path: 'settings',
        loadComponent: lazy(() =>
          import('./pages/tv/tv-settings.component').then((m) => m.TvSettingsComponent),
        ),
      },
    ],
  };
}
