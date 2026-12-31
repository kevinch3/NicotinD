/**
 * UserPreferencesService — the one door for what follows a person across
 * devices (issue #1299): home view, mosaic tiles, theme, language, radio variety, welcome,
 * and whether a track got from search joins the queue when it lands (#1294).
 *
 * Two stores, one precedence rule:
 * - a **per-device mirror** in localStorage, read synchronously at construction
 *   so the first paint after a reload already shows the remembered choice;
 * - the **server** (`/api/me/preferences`, embedded in `/api/auth/me`), which
 *   wins whenever it answers (`hydrate`).
 *
 * Writes are optimistic: state and mirror move first, the PATCH follows, and a
 * failed write reverts. PATCHes go one at a time, so an older answer never
 * undoes a newer choice. Nothing is sent without a stored session — the login,
 * setup and share pages carry a language picker before any user exists, and a
 * 401 from there would make the auth interceptor bounce the user mid-login.
 *
 * Owning services (ThemeService, TranslateService, PlayerService) keep their
 * own signals and device storage; they call `patch()` on a user choice and
 * follow this service's signals when the server hydrates. That direction —
 * owners depend on this, never the reverse — is what keeps the graph acyclic.
 * `HttpClient` is optional so a spec that never provides it still runs. The
 * validator is the zod-free `parseUserPreferences`: zod must not enter the
 * initial bundle for a handful of keys.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  DEFAULT_MOSAIC_KINDS,
  EMPTY_USER_PREFERENCES,
  parseUserPreferences,
  queueAcquiredOn,
  type UserPreferences,
  type UserPreferencesPatch,
} from '@nicotind/core';

export const PREFERENCES_MIRROR_KEY = 'nicotind-prefs';
const SESSION_TOKEN_KEY = 'nicotind_token';

export function mergePreferences(
  base: UserPreferences,
  patch: UserPreferencesPatch,
): UserPreferences {
  const next = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) (next as Record<string, unknown>)[key] = value;
  }
  return next;
}

function readMirror(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_MIRROR_KEY);
    if (!raw) return EMPTY_USER_PREFERENCES;
    return parseUserPreferences(JSON.parse(raw)) ?? EMPTY_USER_PREFERENCES;
  } catch {
    return EMPTY_USER_PREFERENCES;
  }
}

function writeMirror(prefs: UserPreferences | null): void {
  try {
    if (prefs) localStorage.setItem(PREFERENCES_MIRROR_KEY, JSON.stringify(prefs));
    else localStorage.removeItem(PREFERENCES_MIRROR_KEY);
  } catch {
    /* storage unavailable — the choice still lives on the server */
  }
}

function hasStoredSession(): boolean {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY) !== null;
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class UserPreferencesService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly state = signal<UserPreferences>(readMirror());

  /** Writes not yet answered, oldest first; only the head is on the wire. */
  private pending: UserPreferencesPatch[] = [];
  /** What the server last held, underneath the pending writes. */
  private confirmed = EMPTY_USER_PREFERENCES;

  readonly preferences = this.state.asReadonly();
  readonly homeView = computed(() => this.state().homeView);
  /** Never chosen reads as the default field. */
  readonly mosaicKinds = computed(() => this.state().mosaicKinds ?? DEFAULT_MOSAIC_KINDS);
  readonly theme = computed(() => this.state().theme);
  readonly followSystemTheme = computed(() => this.state().followSystemTheme);
  readonly language = computed(() => this.state().language);
  readonly radioStrategy = computed(() => this.state().radioStrategy);
  readonly welcomeDismissed = computed(() => this.state().welcomeDismissed);
  /** Get, then hear it (#1294): an opt-out, so never chosen reads as on. */
  readonly queueAcquired = computed(() => queueAcquiredOn(this.state()));

  /** The server's word, on `/me`: replaces the state and the mirror. */
  hydrate(server: UserPreferences): void {
    this.confirmed = server;
    this.show(this.pending.reduce(mergePreferences, server));
  }

  /** A user choice: optimistic locally, then written through; reverted on failure. */
  patch(patch: UserPreferencesPatch): void {
    const before = this.state();
    this.show(mergePreferences(before, patch));
    if (!this.http || !hasStoredSession()) return;
    if (this.pending.length === 0) this.confirmed = before;
    this.pending.push(patch);
    if (this.pending.length === 1) this.send(this.pending);
  }

  /** Logout or a server switch: nothing of the old person stays on the device. */
  clear(): void {
    this.pending = [];
    this.state.set(EMPTY_USER_PREFERENCES);
    writeMirror(null);
  }

  private send(queue: UserPreferencesPatch[]): void {
    const patch = queue[0]!;
    this.http!.patch<UserPreferences>('/api/me/preferences', patch).subscribe({
      next: (merged) => {
        const parsed = parseUserPreferences(merged);
        this.settle(queue, parsed ?? mergePreferences(this.confirmed, patch));
      },
      error: () => this.settle(queue, this.confirmed),
    });
  }

  private settle(queue: UserPreferencesPatch[], confirmed: UserPreferences): void {
    if (queue !== this.pending) return; // answered after a logout
    queue.shift();
    this.confirmed = confirmed;
    this.show(queue.reduce(mergePreferences, confirmed));
    if (queue.length > 0) this.send(queue);
  }

  private show(preferences: UserPreferences): void {
    this.state.set(preferences);
    writeMirror(preferences);
  }
}
