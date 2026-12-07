import { Hono } from 'hono';
import type { Database } from 'bun:sqlite';
import type { DiscoverSuggestions } from '@nicotind/core';
import { DiscoverDismissSchema, DiscoverPreferencesSchema } from '@nicotind/core';
import type { AuthEnv } from '../middleware/auth.js';
import { requireAcquirer } from '../middleware/current-user.js';
import { dismissArtist, listDismissals, restoreArtist } from '../services/discover/dismissals.js';
import type { DiscoverLookupService } from '../services/discover/lookup.service.js';
import {
  getDiscoverPreferences,
  setDiscoverPreferences,
} from '../services/discover/preferences.js';
import { buildSuggestions, discoverPlanner } from '../services/discover/suggestions.js';

export interface DiscoverRouteDeps {
  db: Database;
  lookups: Pick<DiscoverLookupService, 'refresh' | 'status'>;
  /** The install-wide history switch; each person's own opt-out is read per request. */
  historyEnabled: () => boolean;
  capabilities: () => DiscoverSuggestions['capabilities'];
  now?: () => number;
}

/**
 * Discover (docs/discover.md). Every route is the caller's own and takes no
 * user id. Reading suggestions never reaches the network: only `POST /refresh`
 * queues lookups, which is why it is a POST.
 */
export function discoverRoutes(deps: DiscoverRouteDeps) {
  const app = new Hono<AuthEnv>();
  const { db } = deps;
  const plan = discoverPlanner(db, deps.historyEnabled, deps.now);

  // A share link's token is its creator's id with read scope; it plays what was
  // shared and never reads the creator's own Discover.
  app.use('*', async (c, next) => {
    if (c.get('user').share === true) {
      return c.json({ error: 'Share sessions cannot use Discover', code: 'FORBIDDEN' }, 403);
    }
    await next();
  });

  const invalid = (error: string) => ({ error, code: 'VALIDATION_ERROR' as const });
  const body = (c: { req: { json(): Promise<unknown> } }) => c.req.json().catch(() => undefined);

  app.get('/suggestions', (c) => {
    const user = requireAcquirer(c);
    return c.json(
      buildSuggestions(plan(user.sub), deps.lookups.status(user.sub), deps.capabilities()),
    );
  });

  app.post('/refresh', (c) => {
    const user = requireAcquirer(c);
    return c.json({ outcome: deps.lookups.refresh(user.sub) }, 202);
  });

  app.get('/preferences', (c) => c.json(getDiscoverPreferences(db, requireAcquirer(c).sub)));

  app.put('/preferences', async (c) => {
    const user = requireAcquirer(c);
    const parsed = DiscoverPreferencesSchema.safeParse(await body(c));
    if (!parsed.success)
      return c.json(invalid(parsed.error.issues[0]?.message ?? 'Invalid preferences'), 400);
    return c.json(setDiscoverPreferences(db, user.sub, parsed.data));
  });

  app.get('/dismissals', (c) => c.json({ dismissals: listDismissals(db, requireAcquirer(c).sub) }));

  app.post('/dismissals', async (c) => {
    const user = requireAcquirer(c);
    const parsed = DiscoverDismissSchema.safeParse(await body(c));
    if (!parsed.success)
      return c.json(invalid('mbid (a MusicBrainz id) and name are required'), 400);
    dismissArtist(db, user.sub, parsed.data.mbid, parsed.data.name);
    return c.json({ ok: true }, 201);
  });

  app.delete('/dismissals/:mbid', (c) => {
    const user = requireAcquirer(c);
    if (!restoreArtist(db, user.sub, c.req.param('mbid'))) {
      return c.json({ error: 'Not hidden', code: 'NOT_FOUND' }, 404);
    }
    return c.json({ ok: true });
  });

  return app;
}
