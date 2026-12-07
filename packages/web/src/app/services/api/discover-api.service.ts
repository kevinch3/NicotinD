import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type { Observable } from 'rxjs';
import type { DiscoverDismissal, DiscoverPreferences, DiscoverSuggestions } from '@nicotind/core';

/** `/api/discover` (docs/discover.md). Every route is the caller's own. */
@Injectable({ providedIn: 'root' })
export class DiscoverApiService {
  private http = inject(HttpClient);

  /** Rows from what the server has stored; never waits on the network. */
  suggestions(): Observable<DiscoverSuggestions> {
    return this.http.get<DiscoverSuggestions>('/api/discover/suggestions');
  }

  /** Ask the server to look up what the rows still lack. */
  refresh(): Observable<{ outcome: 'started' | 'running' | 'paused' }> {
    return this.http.post<{ outcome: 'started' | 'running' | 'paused' }>(
      '/api/discover/refresh',
      {},
    );
  }

  preferences(): Observable<DiscoverPreferences> {
    return this.http.get<DiscoverPreferences>('/api/discover/preferences');
  }

  savePreferences(preferences: DiscoverPreferences): Observable<DiscoverPreferences> {
    return this.http.put<DiscoverPreferences>('/api/discover/preferences', preferences);
  }

  dismissals(): Observable<{ dismissals: DiscoverDismissal[] }> {
    return this.http.get<{ dismissals: DiscoverDismissal[] }>('/api/discover/dismissals');
  }

  dismiss(mbid: string, name: string): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>('/api/discover/dismissals', { mbid, name });
  }

  restore(mbid: string): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(
      `/api/discover/dismissals/${encodeURIComponent(mbid)}`,
    );
  }
}
