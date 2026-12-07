import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

/**
 * A fixture ListenBrainz + MusicBrainz, so Discover runs end to end without the
 * real sources (docs/discover.md, "Testing seam"). The server reads
 * NICOTIND_LISTENBRAINZ_URL, NICOTIND_LISTENBRAINZ_LABS_URL and
 * NICOTIND_MUSICBRAINZ_URL once at boot, so one process answers all three, one
 * path family each:
 *
 *   /labs/similar-artists/json?artist_mbids=<mbid>   who listeners also play
 *   /lb/1/popularity/release-group  (POST)            listen counts, batched
 *   /mb/release-group?query=arid:<mbid> AND primarytype:<type> …
 *
 * It answers only what a spec seeded. Anything else is a harmless "nothing":
 * an empty list, or a 404 for a MusicBrainz path it does not model, so the
 * rest of the suite never reaches musicbrainz.org through this seam.
 *
 * Shapes follow what `listenbrainz-client.ts` and `musicbrainz-client.ts` parse,
 * not a recording of either service: this proves the wiring, not the sources.
 */
export const FIXTURE_METABRAINZ_PORT = process.env.E2E_METABRAINZ_PORT ?? '8591';
export const FIXTURE_METABRAINZ_URL = `http://127.0.0.1:${FIXTURE_METABRAINZ_PORT}`;

export interface FixtureSimilar {
  artist_mbid: string;
  name: string;
  score: number;
}

export interface FixtureReleaseGroup {
  id: string;
  title: string;
  type: 'album' | 'ep' | 'single';
  firstReleaseDate?: string;
  tags?: string[];
  listens?: number;
}

export interface FixtureMetabrainzSeed {
  /** Seed artist MBID → the artists its listeners also play. */
  similar?: Record<string, FixtureSimilar[]>;
  /** Artist MBID → its studio release groups. */
  releaseGroups?: Record<string, FixtureReleaseGroup[]>;
}

async function post(path: string, body: unknown): Promise<void> {
  const res = await fetch(`${FIXTURE_METABRAINZ_URL}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`fixture metabrainz ${path} failed: ${res.status}`);
}

/** Add to what the fixture knows; a key seeded again replaces its old value. */
export const seedFixtureMetabrainz = (seed: FixtureMetabrainzSeed): Promise<void> =>
  post('/__fixture/seed', seed);

/** Forget the named artists, seeds and suggestions alike. */
export const clearFixtureMetabrainz = (mbids: string[]): Promise<void> =>
  post('/__fixture/clear', { mbids });

interface State {
  similar: Map<string, FixtureSimilar[]>;
  releaseGroups: Map<string, FixtureReleaseGroup[]>;
}

async function bodyOf(req: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

async function handle(state: State, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', FIXTURE_METABRAINZ_URL);
  const path = url.pathname;
  const json = (body: unknown, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  if (path === '/__fixture/health') return json({ ok: true });
  if (path === '/__fixture/seed' && req.method === 'POST') {
    const seed = (await bodyOf(req)) as FixtureMetabrainzSeed;
    for (const [k, v] of Object.entries(seed.similar ?? {})) state.similar.set(k, v);
    for (const [k, v] of Object.entries(seed.releaseGroups ?? {})) state.releaseGroups.set(k, v);
    return json({ ok: true });
  }
  if (path === '/__fixture/clear' && req.method === 'POST') {
    for (const m of ((await bodyOf(req)).mbids as string[]) ?? []) {
      state.similar.delete(m);
      state.releaseGroups.delete(m);
    }
    return json({ ok: true });
  }

  if (path === '/labs/similar-artists/json') {
    return json(state.similar.get(url.searchParams.get('artist_mbids') ?? '') ?? []);
  }

  if (path.startsWith('/lb/1/popularity/') && req.method === 'POST') {
    if (path !== '/lb/1/popularity/release-group') return json([]);
    const ids = ((await bodyOf(req)).release_group_mbids as string[]) ?? [];
    const all = [...state.releaseGroups.values()].flat();
    return json(
      ids.map((id) => {
        const rg = all.find((r) => r.id === id);
        return {
          release_group_mbid: id,
          total_listen_count: rg?.listens ?? null,
          total_user_count: rg?.listens == null ? null : 1,
        };
      }),
    );
  }

  if (path === '/mb/release-group' && url.searchParams.has('query')) {
    const query = url.searchParams.get('query') ?? '';
    const arid = /arid:([0-9a-f-]+)/i.exec(query)?.[1] ?? '';
    const type = /primarytype:(\w+)/i.exec(query)?.[1]?.toLowerCase() ?? '';
    const groups = (state.releaseGroups.get(arid) ?? []).filter((r) => r.type === type);
    return json({
      count: groups.length,
      'release-groups': groups.map((r) => ({
        id: r.id,
        title: r.title,
        'primary-type': r.type[0].toUpperCase() + r.type.slice(1),
        'secondary-types': [],
        'first-release-date': r.firstReleaseDate ?? '',
        tags: (r.tags ?? []).map((name) => ({ name, count: 3 })),
      })),
    });
  }

  return json({ error: `fixture metabrainz has no ${req.method} ${path}` }, 404);
}

export function startFixtureMetabrainz(port = Number(FIXTURE_METABRAINZ_PORT)) {
  const state: State = { similar: new Map(), releaseGroups: new Map() };
  const server = createServer((req, res) => {
    handle(state, req, res).catch((err: unknown) => {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ message: String(err) }));
    });
  });
  server.listen(port, '127.0.0.1');
  return server;
}

if (import.meta.main) startFixtureMetabrainz();
