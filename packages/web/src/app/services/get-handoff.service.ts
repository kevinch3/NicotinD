import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { SearchService } from './search.service';

/** The one way other pages send someone to Get → Add with something to look for (#1663). */
@Injectable({ providedIn: 'root' })
export class GetHandoffService {
  private readonly router = inject(Router);
  private readonly search = inject(SearchService);

  /**
   * Put `query` in the Add tab's search box and open it. Prefilled only, so the
   * person presses Enter there, unless `run` (they already asked for it).
   */
  openAdd(query: string, opts: { run?: boolean } = {}): void {
    // The search state outlives navigation (#1544): another query's results
    // under this one would make their Get buttons fetch something else. Compared
    // with what the results answer, not the box, which may hold an unsent edit.
    if (this.search.resultsFor() !== query.trim()) this.search.resetResults();
    this.search.setQuery(query);
    if (opts.run) this.search.setAutoSearch(true);
    void this.router.navigate(['/get'], { queryParams: { tab: 'add' } });
  }
}
