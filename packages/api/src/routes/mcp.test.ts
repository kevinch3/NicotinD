import { describe, expect, it, beforeEach, afterAll, mock } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ADDON_PROTOCOL_VERSION, type AddonManifest } from '@nicotind/core';
import type { Lidarr } from '../lidarr/index.js';
import { applySchema } from '../db.js';
import { mintAgentToken } from '../services/agent-tokens.js';
import { RUN_IDLE_MS, getAgentRun, listAgentRuns, revertAgentRun } from '../services/agent-runs.js';
import { ShareRescanScheduler } from '../services/share-rescan-scheduler.js';
import { LibraryCurator } from '../services/library-curator.js';
import { artistIdFor } from '../services/library-scanner.js';
import { RemoteAddonPlugin } from '../services/addons/remote-addon-plugin.js';
import { AddonRequestError, type AddonClient } from '../services/addons/client.js';
import { getMbid, isMbidTombstoned, upsertMbid } from '../services/mbid-store.js';
import type { LyricsResult } from '@nicotind/core';
import type { PluginRegistry } from '../services/plugins/registry.js';
import type { TrackGetRequest } from '../services/track-get.service.js';
import { getLyrics } from '../services/lyrics-store.js';
import { libraryEvents, type StampedEvent } from '../services/library-events.js';
import {
  dispatchTool,
  checkToolAccess,
  missingRequiredArgs,
  htmlEntityArgs,
  unknownArgs,
  MCP_TOOLS,
  type McpToolContext,
} from './mcp.js';

const testDb = new Database(':memory:');
applySchema(testDb);
testDb.run(
  "INSERT INTO users (id, username, password_hash, role) VALUES ('u1', 'u', 'h', 'refiner')",
);

mock.module('../db.js', () => ({ getDatabase: () => testDb, applySchema }));

const { mcpRoutes } = await import('./mcp.js');

function seedSong(
  id: string,
  title: string,
  path = `p/${id}.opus`,
  albumId = 'al',
  opts?: { landedAt?: number | null; genre?: string | null },
) {
  const landedAt = opts?.landedAt === undefined ? 1 : opts.landedAt;
  const genre = opts?.genre ?? null;
  testDb.run(
    `INSERT INTO library_songs (id, album_id, title, artist, artist_id, duration, path, size, created, synced_at, landed_at, genre)
     VALUES (?, ?, ?, 'Artist', 'art', 0, ?, 1, '2024', 1, ?, ?)`,
    [id, albumId, title, path, landedAt, genre],
  );
}

const musicDir = mkdtempSync(join(tmpdir(), 'nicotind-mcp-test-'));
afterAll(() => rmSync(musicDir, { recursive: true, force: true }));

beforeEach(() => {
  testDb.run('DELETE FROM agent_tokens');
  testDb.run('DELETE FROM library_songs');
  testDb.run('DELETE FROM library_albums');
  testDb.run('DELETE FROM library_artists');
  testDb.run('DELETE FROM audit_log');
  testDb.run('DELETE FROM library_artist_aliases');
  testDb.run('DELETE FROM library_song_genres');
  testDb.run('DELETE FROM library_genre_overrides');
  testDb.run('DELETE FROM curation_flags');
  testDb.run('DELETE FROM library_lyrics');
});

async function rpc(token: string | null, method: string, params?: unknown) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return mcpRoutes(musicDir).request('http://x/', {
    method: 'POST',
    headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
}

describe('MCP endpoint (issue #232)', () => {
  it('401s without a valid agent token', async () => {
    expect((await rpc(null, 'tools/list')).status).toBe(401);
    expect((await rpc('nca_bogus', 'tools/list')).status).toBe(401);
  });

  it('initialize reports server info + the refiner cap', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const res = await rpc(token, 'initialize');
    const body = (await res.json()) as {
      result: { serverInfo: { name: string }; instructions: string };
    };
    expect(body.result.serverInfo.name).toBe('nicotind-mcp');
    expect(body.result.instructions).toContain('refiner');
  });

  it('tools/list returns the registered tools with input schemas', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (await rpc(token, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string; inputSchema: unknown }> };
    };
    const names = body.result.tools.map((t) => t.name);
    expect(names).toContain('search_library');
    expect(names).toContain('delete_song');
    expect(names).toContain('delete_album');
    expect(body.result.tools[0]!.inputSchema).toBeDefined();
  });

  it('tools/call runs a read tool', async () => {
    seedSong('s1', 'Hello World');
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (
      await rpc(token, 'tools/call', { name: 'search_library', arguments: { query: 'Hello' } })
    ).json()) as { result: { content: Array<{ text: string }> } };
    expect(body.result.content[0]!.text).toContain('s1');
  });

  // issue #706 — `search_library` is the only discovery tool on the agent
  // surface, so accent-blind matching made an agent conclude a canonical artist
  // did not exist and mint a duplicate instead of merging into it.
  describe('search_library matches accent-insensitively', () => {
    const seedArtist = (id: string, name: string) =>
      testDb.run(
        `INSERT INTO library_artists (id, name, album_count, synced_at) VALUES (?, ?, 1, 1)`,
        [id, name],
      );
    const searchArtists = async (query: string): Promise<string[]> => {
      const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
      const body = (await (
        await rpc(token, 'tools/call', { name: 'search_library', arguments: { query } })
      ).json()) as { result: { content: Array<{ text: string }> } };
      const parsed = JSON.parse(body.result.content[0]!.text) as {
        artists: Array<{ name: string }>;
      };
      return parsed.artists.map((a) => a.name);
    };

    it('finds an accented artist from an unaccented query', async () => {
      seedArtist('a1', 'Américo');
      expect(await searchArtists('Americo')).toEqual(['Américo']);
    });

    it('finds an accented artist typed in upper case', async () => {
      // `COLLATE NOCASE` case-folds ASCII only, so "É" never equalled "é" —
      // even the correctly-spelled query missed.
      seedArtist('a1', 'Américo');
      expect(await searchArtists('AMÉRICO')).toEqual(['Américo']);
    });

    it('finds "Niño Bravo" from "Nino"', async () => {
      seedArtist('a1', 'Niño Bravo');
      expect(await searchArtists('Nino')).toEqual(['Niño Bravo']);
    });

    it('ANDs every token, so a multi-word query is not dropped to its first', async () => {
      seedArtist('a1', 'Héroes del Silencio');
      seedArtist('a2', 'Héroes de la Cumbia');
      expect(await searchArtists('heroes silencio')).toEqual(['Héroes del Silencio']);
    });

    it('matches songs and albums on the same folded rules', async () => {
      testDb.run(
        `INSERT INTO library_albums (id, name, artist, artist_id, song_count, synced_at)
         VALUES ('al1', 'Canción Animal', 'Soda Stereo', 'art', 1, 1)`,
      );
      seedSong('s1', 'Corazón Delator', 'p/s1.opus', 'al1');
      const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
      const body = (await (
        await rpc(token, 'tools/call', { name: 'search_library', arguments: { query: 'cancion' } })
      ).json()) as { result: { content: Array<{ text: string }> } };
      const parsed = JSON.parse(body.result.content[0]!.text) as {
        albums: Array<{ name: string }>;
      };
      expect(parsed.albums.map((a) => a.name)).toEqual(['Canción Animal']);
    });
  });

  it('tools/list includes list_recent_songs', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (await rpc(token, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string }> };
    };
    expect(body.result.tools.map((t) => t.name)).toContain('list_recent_songs');
  });

  it('list_recent_songs orders newest-first by landed_at', async () => {
    seedSong('old', 'Old Song', undefined, undefined, { landedAt: 100 });
    seedSong('new', 'New Song', undefined, undefined, { landedAt: 200 });
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (
      await rpc(token, 'tools/call', { name: 'list_recent_songs', arguments: {} })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(body.result.content[0]!.text) as { songs: Array<{ id: string }> };
    expect(parsed.songs.map((s) => s.id)).toEqual(['new', 'old']);
  });

  it('list_recent_songs missingGenre filters to genre-less songs only', async () => {
    seedSong('has-genre', 'Has Genre', undefined, undefined, { landedAt: 100, genre: 'Techno' });
    seedSong('no-genre', 'No Genre', undefined, undefined, { landedAt: 200, genre: null });
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'list_recent_songs',
        arguments: { missingGenre: true },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(body.result.content[0]!.text) as { songs: Array<{ id: string }> };
    expect(parsed.songs.map((s) => s.id)).toEqual(['no-genre']);
  });

  it('list_recent_songs filters by a genre anywhere in the set, and returns the full set', async () => {
    // #1129: the YouTube category "Music" had no way to be listed at all.
    seedSong('yt', 'YT', undefined, undefined, { landedAt: 300, genre: 'Music' });
    seedSong('mixed', 'Mixed', undefined, undefined, { landedAt: 200, genre: 'Tango' });
    seedSong('other', 'Other', undefined, undefined, { landedAt: 100, genre: 'Rock' });
    const link = testDb.prepare(
      'INSERT INTO library_song_genres (song_id, genre, position) VALUES (?, ?, ?)',
    );
    link.run('yt', 'Music', 0);
    link.run('mixed', 'Tango', 0);
    link.run('mixed', 'Music', 1);
    link.run('other', 'Rock', 0);
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (
      await rpc(token, 'tools/call', { name: 'list_recent_songs', arguments: { genre: 'music' } })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(body.result.content[0]!.text) as {
      songs: Array<{ id: string; genres: string[] }>;
    };
    expect(parsed.songs.map((s) => [s.id, s.genres])).toEqual([
      ['yt', ['Music']],
      // A non-primary match still lists, with its whole set, so a replace can keep "Tango".
      ['mixed', ['Tango', 'Music']],
    ]);
  });

  it('list_recent_songs pages with limit + offset, no overlap or gap', async () => {
    seedSong('s1', 'S1', undefined, undefined, { landedAt: 400 });
    seedSong('s2', 'S2', undefined, undefined, { landedAt: 300 });
    seedSong('s3', 'S3', undefined, undefined, { landedAt: 200 });
    seedSong('s4', 'S4', undefined, undefined, { landedAt: 100 });
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const page1 = (await (
      await rpc(token, 'tools/call', {
        name: 'list_recent_songs',
        arguments: { limit: 2, offset: 0 },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const page2 = (await (
      await rpc(token, 'tools/call', {
        name: 'list_recent_songs',
        arguments: { limit: 2, offset: 2 },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const ids1 = (
      JSON.parse(page1.result.content[0]!.text) as { songs: Array<{ id: string }> }
    ).songs.map((s) => s.id);
    const ids2 = (
      JSON.parse(page2.result.content[0]!.text) as { songs: Array<{ id: string }> }
    ).songs.map((s) => s.id);
    expect(ids1).toEqual(['s1', 's2']);
    expect(ids2).toEqual(['s3', 's4']);
  });

  it('tools/list includes set_song_genre', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (await rpc(token, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string }> };
    };
    expect(body.result.tools.map((t) => t.name)).toContain('set_song_genre');
  });

  it('set_song_genre appends by default and audit-logs it (issue #677)', async () => {
    seedSong('s1', 'Song', undefined, undefined, { genre: 'Techno' });
    // `library_songs.genre` is only the primary mirror — the set itself lives in
    // library_song_genres, which is what append reads and rewrites.
    testDb.run(
      `INSERT INTO library_song_genres (song_id, genre, position) VALUES ('s1', 'Techno', 0)`,
    );
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'set_song_genre',
        arguments: { songId: 's1', genre: 'Minimal Techno' },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(body.result.content[0]!.text) as { ok: boolean; genres: string[] };
    expect(parsed.ok).toBe(true);
    // Append still adds rather than clobbers — `Techno` survives. It now leads
    // with the curated genre because the durable override is what a rescan
    // re-applies, and `applyGenreOverride` resolves override genres ahead of
    // tag genres (issue #762). Mirroring anything else here would only disagree
    // with the very next scan.
    expect(parsed.genres).toEqual(['Minimal Techno', 'Techno']);

    const stored = testDb
      .query<{ genre: string }, [string]>(
        'SELECT genre FROM library_song_genres WHERE song_id = ? ORDER BY position',
      )
      .all('s1');
    expect(stored.map((g) => g.genre)).toEqual(['Minimal Techno', 'Techno']);
    const audit = testDb.query('SELECT action, detail FROM audit_log').all() as Array<{
      action: string;
      detail: string;
    }>;
    const entry = audit.find((a) => a.action === 'song.genre');
    expect(entry?.detail).toContain('via MCP agent');
  });

  it("set_song_genre mode 'replace' writes a song-scoped override", async () => {
    seedSong('s1', 'Song', undefined, undefined, { genre: 'Techno' });
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    await rpc(token, 'tools/call', {
      name: 'set_song_genre',
      arguments: { songId: 's1', genre: 'Ambient;Drone', mode: 'replace' },
    });
    const override = testDb
      .query<{ genres: string }, [string]>(
        `SELECT genres FROM library_genre_overrides WHERE scope = 'song' AND key = ?`,
      )
      .get('s1');
    expect(override?.genres).toContain('Ambient');
    const primary = testDb
      .query<{ genre: string | null }, [string]>('SELECT genre FROM library_songs WHERE id = ?')
      .get('s1');
    expect(primary?.genre).toBe('Ambient');
  });

  it('set_song_genre reports an unknown song instead of writing', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'set_song_genre',
        arguments: { songId: 'nope', genre: 'Techno' },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    expect(body.result.content[0]!.text).toContain('not found');
    expect(testDb.query('SELECT action FROM audit_log').all()).toHaveLength(0);
  });

  it('refuses set_song_genre for a read-only token', async () => {
    seedSong('s1', 'Song');
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'set_song_genre',
        arguments: { songId: 's1', genre: 'Techno' },
      })
    ).json()) as { result: { isError: boolean; content: Array<{ text: string }> } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('read-only');
    expect(testDb.query('SELECT song_id FROM library_song_genres').all()).toHaveLength(0);
  });

  it('deletes a song file + row when confirmed with a curate token, and audit-logs it', async () => {
    mkdirSync(join(musicDir, 'Artist', 'Album'), { recursive: true });
    const filePath = join(musicDir, 'Artist', 'Album', 's1.opus');
    writeFileSync(filePath, 'audio');
    seedSong('s1', 'Song', 'Artist/Album/s1.opus');
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });

    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'delete_song',
        arguments: { songId: 's1', confirm: true },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };

    expect(body.result.content[0]!.text).toContain('"ok":true');
    expect(existsSync(filePath)).toBe(false);
    expect(testDb.query('SELECT id FROM library_songs WHERE id = ?').get('s1')).toBeNull();
    const audit = testDb.query('SELECT action FROM audit_log').all() as Array<{ action: string }>;
    expect(audit.map((a) => a.action)).toContain('song.delete');
  });

  it('refuses delete_song without confirm:true, even with a curate token', async () => {
    seedSong('s1', 'Song');
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const body = (await (
      await rpc(token, 'tools/call', { name: 'delete_song', arguments: { songId: 's1' } })
    ).json()) as { result: { isError: boolean; content: Array<{ text: string }> } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('confirm');
    expect(testDb.query('SELECT id FROM library_songs WHERE id = ?').get('s1')).not.toBeNull();
  });

  it('refuses delete_album for a read-only token even with confirm:true', async () => {
    testDb.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, synced_at) VALUES ('al1', 'Album', 'Artist', 'art', 1)`,
    );
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'delete_album',
        arguments: { albumId: 'al1', confirm: true },
      })
    ).json()) as { result: { isError: boolean; content: Array<{ text: string }> } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('read-only');
    expect(testDb.query('SELECT id FROM library_albums WHERE id = ?').get('al1')).not.toBeNull();
  });

  it('delete_album deletes every song on the album and audit-logs it', async () => {
    testDb.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, synced_at) VALUES ('al2', 'Album Two', 'Artist', 'art', 1)`,
    );
    mkdirSync(join(musicDir, 'Artist', 'Album Two'), { recursive: true });
    writeFileSync(join(musicDir, 'Artist', 'Album Two', 't1.opus'), 'audio');
    writeFileSync(join(musicDir, 'Artist', 'Album Two', 't2.opus'), 'audio');
    seedSong('t1', 'Track 1', 'Artist/Album Two/t1.opus', 'al2');
    seedSong('t2', 'Track 2', 'Artist/Album Two/t2.opus', 'al2');
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });

    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'delete_album',
        arguments: { albumId: 'al2', confirm: true },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };

    expect(body.result.content[0]!.text).toContain('"deletedCount":2');
    expect(testDb.query('SELECT id FROM library_albums WHERE id = ?').get('al2')).toBeNull();
    const audit = testDb.query('SELECT action FROM audit_log').all() as Array<{ action: string }>;
    expect(audit.map((a) => a.action)).toContain('album.delete');
  });

  it('tools/list includes merge_artist', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (await rpc(token, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string }> };
    };
    expect(body.result.tools.map((t) => t.name)).toContain('merge_artist');
  });

  it('merge_artist mints an alias, audit-logs it, and reports the target artist id', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });

    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'merge_artist',
        arguments: { rawName: 'Ke Personajes', mergeInto: 'Ke Personaje', confirm: true },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };

    const parsed = JSON.parse(body.result.content[0]!.text) as { kind: string; artistId: string };
    expect(parsed.kind).toBe('merged');
    expect(parsed.artistId).toBeTruthy();
    const alias = testDb
      .query<{ canonical_name: string }, []>(`SELECT canonical_name FROM library_artist_aliases`)
      .get();
    expect(alias?.canonical_name).toBe('Ke Personaje');
    const audit = testDb.query('SELECT action, detail FROM audit_log').all() as Array<{
      action: string;
      detail: string;
    }>;
    const entry = audit.find((a) => a.action === 'artist.identity');
    expect(entry?.detail).toContain('merge → Ke Personaje');
  });

  it('split_artist stores the members and audit-logs them (#1600)', async () => {
    testDb.run('DELETE FROM library_artist_identity');
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });

    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'split_artist',
        arguments: { rawName: 'Mina/Miguel Bosé', members: ['Mina', 'Miguel Bosé'], confirm: true },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };

    expect(JSON.parse(body.result.content[0]!.text)).toMatchObject({ ok: true, kind: 'split' });
    const row = testDb
      .query<{ decision: string; members: string; source: string }, []>(
        'SELECT decision, members, source FROM library_artist_identity',
      )
      .get();
    expect(row).toEqual({
      decision: 'split',
      members: JSON.stringify(['Mina', 'Miguel Bosé']),
      source: 'user',
    });
    const audit = testDb.query('SELECT action, detail FROM audit_log').all() as Array<{
      action: string;
      detail: string;
    }>;
    expect(audit.find((a) => a.action === 'artist.identity')?.detail).toContain(
      'split → Mina, Miguel Bosé',
    );
  });

  it('split_artist refuses without confirm, and with fewer than two members', async () => {
    testDb.run('DELETE FROM library_artist_identity');
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const text = async (args: Record<string, unknown>) =>
      JSON.stringify(
        await (await rpc(token, 'tools/call', { name: 'split_artist', arguments: args })).json(),
      );

    expect(await text({ rawName: 'A/B', members: ['A', 'B'] })).toContain('confirm');
    expect(await text({ rawName: 'A/B', members: ['A'], confirm: true })).toContain('at least 2');
    expect(testDb.query('SELECT 1 FROM library_artist_identity').get()).toBeNull();
  });

  it('keep_artist_whole records one act (#1600)', async () => {
    testDb.run('DELETE FROM library_artist_identity');
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });

    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'keep_artist_whole',
        arguments: { rawName: 'AC/DC', confirm: true },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };

    expect(JSON.parse(body.result.content[0]!.text)).toMatchObject({ ok: true, kind: 'single' });
    expect(
      testDb.query<{ decision: string }, []>('SELECT decision FROM library_artist_identity').get(),
    ).toEqual({ decision: 'single' });
  });

  it('list_review_flags shows a report on a joint credit as servable (#1600)', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    seedSong('joint', 'Agua y sal');
    testDb.run(`UPDATE library_songs SET artist = 'Mina/Miguel Bosé' WHERE id = 'joint'`);
    seedSong('solo', 'Solo');
    testDb.run(`UPDATE library_songs SET artist = 'Miguel Bosé' WHERE id = 'solo'`);
    testDb.run(
      `INSERT INTO curation_flags (target_kind, target_id, reason, created_by, created_at, source, report_count)
       VALUES ('song', 'joint', 'misplaced', 'u1', 1, 'listener', 1)`,
    );

    const body = (await (
      await rpc(token, 'tools/call', { name: 'list_review_flags', arguments: {} })
    ).json()) as { result: { content: Array<{ text: string }> } };

    const { flags } = JSON.parse(body.result.content[0]!.text) as {
      flags: Array<{ servable: boolean; question: string }>;
    };
    expect(flags[0]!.servable).toBe(true);
    expect(flags[0]!.question).toContain('Mina/Miguel Bosé');
  });

  it('merge_artist merges a batch of rawNames into one target (issue #680)', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'merge_artist',
        arguments: {
          rawNames: ['Enrico Sangiuliano - Biomorph', 'Enrico Sangiuliano @ Awakenings'],
          mergeInto: 'Enrico Sangiuliano',
          confirm: true,
        },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(body.result.content[0]!.text) as {
      ok: boolean;
      merged: Array<{ rawName: string }>;
      failed: unknown[];
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.merged).toHaveLength(2);
    expect(parsed.failed).toHaveLength(0);

    const aliases = testDb
      .query<{ canonical_name: string }, []>(`SELECT canonical_name FROM library_artist_aliases`)
      .all();
    expect(aliases).toHaveLength(2);
    expect(aliases.every((a) => a.canonical_name === 'Enrico Sangiuliano')).toBe(true);
    // One audit row per merge, so the log stays greppable per artist.
    const audit = testDb
      .query<{ target_id: string }, []>(
        `SELECT target_id FROM audit_log WHERE action = 'artist.identity'`,
      )
      .all();
    expect(audit.map((a) => a.target_id).sort()).toEqual([
      'Enrico Sangiuliano - Biomorph',
      'Enrico Sangiuliano @ Awakenings',
    ]);
  });

  it('merge_artist reports per-name failures without aborting the batch', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'merge_artist',
        // The second name normalizes to the target itself — a no-op merge the
        // service rejects; the first must still land.
        arguments: {
          rawNames: ['Bad Spelling', 'Good Artist'],
          mergeInto: 'Good Artist',
          confirm: true,
        },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(body.result.content[0]!.text) as {
      ok: boolean;
      merged: Array<{ rawName: string }>;
      failed: Array<{ rawName: string }>;
    };
    expect(parsed.ok).toBe(false);
    expect(parsed.merged.map((m) => m.rawName)).toEqual(['Bad Spelling']);
    expect(parsed.failed.map((f) => f.rawName)).toEqual(['Good Artist']);
    expect(testDb.query('SELECT alias_norm FROM library_artist_aliases').all()).toHaveLength(1);
  });

  // issue #707 — a case/accent duplicate is the common real duplication, and it
  // routes to the rename path. A batch can therefore hold both kinds at once.
  it('merge_artist reports a case/accent duplicate as a rename, per name', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'merge_artist',
        arguments: {
          rawNames: ['Héroes Del Silencio', 'Heroes del Silencio (Rock)'],
          mergeInto: 'Héroes del Silencio',
          confirm: true,
        },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(body.result.content[0]!.text) as {
      ok: boolean;
      kind: string;
      merged: Array<{ rawName: string; kind: string }>;
      failed: unknown[];
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.failed).toHaveLength(0);
    expect(parsed.merged).toEqual([
      { rawName: 'Héroes Del Silencio', kind: 'renamed' },
      { rawName: 'Heroes del Silencio (Rock)', kind: 'merged' },
    ]);
    // The batch is not one kind any more, so the top-level field says so
    // rather than picking one and mislabelling the other.
    expect(parsed.kind).toBe('mixed');
  });

  it('merge_artist audit-logs a respelling as a rename, not a merge', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    await rpc(token, 'tools/call', {
      name: 'merge_artist',
      arguments: { rawName: 'BANDANA', mergeInto: 'Bandana', confirm: true },
    });
    const entry = testDb
      .query<{ detail: string }, []>(
        `SELECT detail FROM audit_log WHERE action = 'artist.identity'`,
      )
      .get();
    expect(entry?.detail).toContain('rename → Bandana');
  });

  it('merge_artist without rawName or rawNames is refused', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'merge_artist',
        arguments: { mergeInto: 'B', confirm: true },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    expect(body.result.content[0]!.text).toContain('required');
    expect(testDb.query('SELECT alias_norm FROM library_artist_aliases').get()).toBeNull();
  });

  it('refuses merge_artist without confirm:true, even with a curate token', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'merge_artist',
        arguments: { rawName: 'A', mergeInto: 'B' },
      })
    ).json()) as { result: { isError: boolean; content: Array<{ text: string }> } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('confirm');
    expect(testDb.query('SELECT alias_norm FROM library_artist_aliases').get()).toBeNull();
  });

  it('refuses merge_artist for a read-only token even with confirm:true', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'merge_artist',
        arguments: { rawName: 'A', mergeInto: 'B', confirm: true },
      })
    ).json()) as { result: { isError: boolean; content: Array<{ text: string }> } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('read-only');
    expect(testDb.query('SELECT alias_norm FROM library_artist_aliases').get()).toBeNull();
  });

  it('flag_for_review records a flag and audit-logs it (issue #682)', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'flag_for_review',
        arguments: {
          targetKind: 'artist',
          targetId: 'Secret Cinema B2B Egbert',
          reason: 'b2b set — two acts, no single merge target',
        },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(body.result.content[0]!.text) as { ok: boolean; created: boolean };
    expect(parsed.ok).toBe(true);
    expect(parsed.created).toBe(true);

    const row = testDb
      .query<{ target_id: string; reason: string; created_by: string }, []>(
        'SELECT target_id, reason, created_by FROM curation_flags WHERE resolved_at IS NULL',
      )
      .get();
    expect(row?.target_id).toBe('Secret Cinema B2B Egbert');
    expect(row?.created_by).toStartWith('agent:');
    const audit = testDb.query('SELECT action FROM audit_log').all() as Array<{ action: string }>;
    expect(audit.map((a) => a.action)).toContain('curation.flag');
  });

  it('flag_for_review is not destructive — it needs no confirm, and writes no library data', async () => {
    seedSong('s1', 'Song');
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    await rpc(token, 'tools/call', {
      name: 'flag_for_review',
      arguments: { targetKind: 'song', targetId: 's1', reason: 'wrong artist?' },
    });
    // Flagging is inert: the song row is untouched.
    const song = testDb
      .query<{ artist: string }, [string]>('SELECT artist FROM library_songs WHERE id = ?')
      .get('s1');
    expect(song?.artist).toBe('Artist');
  });

  const flagCall = async (token: string, args: Record<string, unknown>) => {
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'flag_for_review',
        arguments: {
          targetKind: 'song',
          targetId: 's1',
          reason: 'whose recording is this?',
          ...args,
        },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    return body.result.content[0]!.text;
  };

  const options = [
    {
      id: 'retag',
      label: 'Credit Pharrell',
      rationale: 'The recording is Pharrell ft. Gwen',
      effect: { type: 'song-metadata', songId: 's1', fields: { artist: 'Pharrell' } },
    },
  ];

  it('flag_for_review round-trips a typed case: kind, question and options', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const text = await flagCall(token, {
      caseKind: 'placement',
      question: 'Whose recording?',
      options,
    });
    expect(JSON.parse(text)).toMatchObject({ ok: true, created: true, servedToHuman: true });

    const row = testDb
      .query<
        { case_kind: string | null; options_json: string | null; question: string | null },
        []
      >('SELECT case_kind, options_json, question FROM curation_flags WHERE resolved_at IS NULL')
      .get();
    expect(row?.case_kind).toBe('placement');
    expect(row?.question).toBe('Whose recording?');
    expect(JSON.parse(row!.options_json!)).toEqual(options);
  });

  it('flag_for_review refuses an unknown caseKind instead of dropping it', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const text = await flagCall(token, { caseKind: 'Placement' });
    expect(text).toContain('caseKind');
    expect(text).toContain('placement');
    expect(testDb.query('SELECT id FROM curation_flags').all()).toHaveLength(0);
  });

  // A half card is refused, not stored: an agent that thinks it offered
  // choices and did not would never learn, and the human would get a card
  // with nothing to press.
  it('flag_for_review refuses options without a question, a question without options, and unusable options', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    expect(await flagCall(token, { options })).toContain('required together');
    expect(await flagCall(token, { question: 'Whose?' })).toContain('required together');
    expect(await flagCall(token, { question: 'Whose?', options: { id: 'retag' } })).toContain(
      'options must be an array',
    );
    expect(
      await flagCall(token, {
        question: 'Whose?',
        options: [{ id: 'keep', label: 'Keep', effect: { type: 'resolve-only' } }],
      }),
    ).toContain('changes data');
    expect(
      await flagCall(token, {
        question: 'Whose?',
        options: [{ ...options[0], label: 'x'.repeat(81) }],
      }),
    ).toContain('options[0] label is over 80');
    expect(await flagCall(token, { question: 'x'.repeat(161), options })).toContain(
      'question is over 160',
    );
    expect(testDb.query('SELECT id FROM curation_flags').all()).toHaveLength(0);
  });

  it('flag_for_review still files a prose flag, and says no human will see it', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const text = await flagCall(token, { reason: 'prose only' });
    expect(JSON.parse(text)).toMatchObject({ ok: true, servedToHuman: false });
    expect(text).toContain('No options');
    const row = testDb
      .query<
        { case_kind: string | null; options_json: string | null; question: string | null },
        []
      >('SELECT case_kind, options_json, question FROM curation_flags WHERE resolved_at IS NULL')
      .get();
    expect(row?.case_kind).toBeNull();
    expect(row?.options_json).toBeNull();
    expect(row?.question).toBeNull();
  });

  it('flag_for_review rejects an unknown target kind', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:curate' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'flag_for_review',
        arguments: { targetKind: 'playlist', targetId: 'p1', reason: 'x' },
      })
    ).json()) as { result: { content: Array<{ text: string }> } };
    expect(body.result.content[0]!.text).toContain('targetKind');
    expect(testDb.query('SELECT id FROM curation_flags').all()).toHaveLength(0);
  });

  it('refuses flag_for_review for a read-only token', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'flag_for_review',
        arguments: { targetKind: 'artist', targetId: 'A', reason: 'x' },
      })
    ).json()) as { result: { isError: boolean; content: Array<{ text: string }> } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('read-only');
    expect(testDb.query('SELECT id FROM curation_flags').all()).toHaveLength(0);
  });

  it('list_review_flags returns the open queue oldest-first, for a read-only token', async () => {
    const curate = mintAgentToken(testDb, { userId: 'u1', name: 'c', scope: 'refiner:curate' });
    await rpc(curate.token, 'tools/call', {
      name: 'flag_for_review',
      arguments: { targetKind: 'artist', targetId: 'A', reason: 'first' },
    });
    await rpc(curate.token, 'tools/call', {
      name: 'flag_for_review',
      arguments: { targetKind: 'artist', targetId: 'B', reason: 'second' },
    });
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'r', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', { name: 'list_review_flags', arguments: {} })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(body.result.content[0]!.text) as {
      flags: Array<{ targetId: string }>;
    };
    expect(parsed.flags.map((f) => f.targetId)).toEqual(['A', 'B']);
  });

  // The agent's own view of what the human will and will not see, so the
  // next pass knows which open flags are still its work.
  it('list_review_flags marks a prose flag as not servable and a gone target as missing', async () => {
    seedSong('s1', 'Song');
    const curate = mintAgentToken(testDb, { userId: 'u1', name: 'c', scope: 'refiner:curate' });
    await flagCall(curate.token, { reason: 'prose' });
    await rpc(curate.token, 'tools/call', {
      name: 'flag_for_review',
      arguments: { targetKind: 'song', targetId: 'gone', reason: 'r', question: 'Whose?', options },
    });
    const body = (await (
      await rpc(curate.token, 'tools/call', { name: 'list_review_flags', arguments: {} })
    ).json()) as { result: { content: Array<{ text: string }> } };
    const parsed = JSON.parse(body.result.content[0]!.text) as {
      flags: Array<{
        targetId: string;
        servable: boolean;
        targetMissing: boolean;
        question: string | null;
      }>;
    };
    expect(parsed.flags).toEqual([
      expect.objectContaining({
        targetId: 's1',
        servable: false,
        targetMissing: false,
        question: null,
      }),
      expect.objectContaining({
        targetId: 'gone',
        servable: true,
        targetMissing: true,
        question: 'Whose?',
      }),
    ]);
  });

  it('unknown method → JSON-RPC -32601', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (await rpc(token, 'nonsense/method')).json()) as {
      error: { code: number };
    };
    expect(body.error.code).toBe(-32601);
  });
});

describe('song metadata tools (issue #722)', () => {
  const seedPolluted = () => {
    testDb.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, cover_art, song_count, duration, year, synced_at)
       VALUES ('al-yt', 'Pegao (Official Video)', 'Wisin & Yandel', 'art-wy', 'al-yt', 1, 228, NULL, 0)`,
    );
    seedSong('s-yt', 'Pegao (Official Video)', 'p/s-yt.opus', 'al-yt');
  };
  const metadataCtx = (
    scope: 'refiner:read' | 'refiner:curate',
    metadata: McpToolContext['metadata'],
  ): McpToolContext => ({
    db: testDb,
    identity: { tokenId: 't', userId: 'u1', scope },
    deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
    artistIdentity: { dataDir: undefined, runSync: undefined },
    songGenre: { musicDir },
    metadata,
    curation: {},
    acquisition: { getAddon: () => null, isAcquisitionEnabled: () => false, minMatchPct: 80 },
  });

  it('tools/list includes lookup_song_metadata and fix_song_metadata', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (await rpc(token, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string }> };
    };
    const names = body.result.tools.map((t) => t.name);
    expect(names).toContain('lookup_song_metadata');
    expect(names).toContain('fix_song_metadata');
  });

  it('lookup_song_metadata works on a read-only token and suggests the cleaned title offline', async () => {
    seedPolluted();
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'lookup_song_metadata',
        arguments: { songId: 's-yt' },
      })
    ).json()) as { result: { content: Array<{ text: string }>; isError?: boolean } };
    expect(body.result.isError).toBeUndefined();
    const parsed = JSON.parse(body.result.content[0]!.text) as {
      song: { title: string };
      suggested: { title: string; album: string | null } | null;
      sources: Array<{ id: string; ok: boolean }>;
    };
    expect(parsed.song.title).toBe('Pegao (Official Video)');
    expect(parsed.suggested).toMatchObject({ title: 'Pegao', album: 'Pegao' });
  });

  it('lookup_song_metadata reports an unknown song as an error payload', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', { name: 'lookup_song_metadata', arguments: { songId: 'x' } })
    ).json()) as { result: { content: Array<{ text: string }> } };
    expect(JSON.parse(body.result.content[0]!.text)).toEqual({ error: 'Song not found' });
  });

  it('fix_song_metadata writes tags, rescans, and audit-logs as the agent', async () => {
    seedPolluted();
    mkdirSync(join(musicDir, 'p'), { recursive: true });
    writeFileSync(join(musicDir, 'p/s-yt.opus'), 'x');
    const written: Array<Record<string, unknown>> = [];
    const rescanned: string[][] = [];
    const ctx = metadataCtx('refiner:curate', {
      musicDir,
      writeTags: async (_abs, tags) => {
        written.push(tags as Record<string, unknown>);
        return true;
      },
      // Stands in for the real scan — a retag counts as applied only once the
      // rescan has refreshed the row from disk (issue #776).
      scanIncremental: async (paths) => {
        rescanned.push(paths);
        testDb.run(`UPDATE library_songs SET title = 'Pegao' WHERE id = 's-yt'`);
        testDb.run(`UPDATE library_albums SET name = 'Los Extraterrestres' WHERE id = 'al-yt'`);
      },
    });
    const res = await dispatchTool(ctx, 'fix_song_metadata', {
      songId: 's-yt',
      title: 'Pegao',
      album: 'Los Extraterrestres',
    });
    expect(res.isError).toBeUndefined();
    const parsed = JSON.parse(res.content[0]!.text) as { ok: boolean; rescanned: boolean };
    expect(parsed).toMatchObject({ ok: true, rescanned: true });
    expect(written[0]).toEqual({ title: 'Pegao', album: 'Los Extraterrestres' });
    expect(rescanned[0]).toEqual(['p/s-yt.opus']);
    const audit = testDb
      .query<{ action: string; target_id: string; detail: string }, []>(
        'SELECT action, target_id, detail FROM audit_log',
      )
      .all();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: 'song.metadata', target_id: 's-yt' });
    expect(audit[0]?.detail).toContain('(via MCP agent)');
    expect(audit[0]?.detail).toContain('Pegao (Official Video)');
  });

  // Issue #776: a write that never reached the row used to come back ok:true
  // with `applied` echoing the request, so an agent (or a bulk normalize pass)
  // reported a clean run having changed nothing.
  it('fix_song_metadata reports a write that did not persist, and does not audit it', async () => {
    seedPolluted();
    mkdirSync(join(musicDir, 'p'), { recursive: true });
    writeFileSync(join(musicDir, 'p/s-yt.opus'), 'x');
    const ctx = metadataCtx('refiner:curate', {
      musicDir,
      writeTags: async () => true,
      scanIncremental: async () => {
        /* the canonical-tracklist drop: row never refreshed */
      },
    });
    const res = await dispatchTool(ctx, 'fix_song_metadata', { songId: 's-yt', title: 'Pegao' });
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({
      error: 'Tag write did not persist',
      requested: { title: 'Pegao' },
      actual: { title: 'Pegao (Official Video)' },
    });
    expect(testDb.query('SELECT COUNT(*) AS n FROM audit_log').get()).toEqual({ n: 0 });
  });

  // Issue #964: a diverged row used to be blamed on the tag write no matter
  // what the file held. When the file DOES carry the request, the rescan is the
  // culprit and the agent needs the on-disk value to see that.
  it('fix_song_metadata distinguishes a rescan that did not apply the write', async () => {
    seedPolluted();
    mkdirSync(join(musicDir, 'p'), { recursive: true });
    writeFileSync(join(musicDir, 'p/s-yt.opus'), 'x');
    const ctx = metadataCtx('refiner:curate', {
      musicDir,
      writeTags: async () => true,
      // The scanner de-selected this file as a duplicate: the tag is on disk.
      readTags: async () => ({ title: 'Pegao' }),
      scanIncremental: async () => {},
    });
    const res = await dispatchTool(ctx, 'fix_song_metadata', { songId: 's-yt', title: 'Pegao' });
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({
      error: 'Tag write landed but the rescan did not apply it',
      requested: { title: 'Pegao' },
      actual: { title: 'Pegao (Official Video)' },
      onDisk: { title: 'Pegao' },
    });
    expect(testDb.query('SELECT COUNT(*) AS n FROM audit_log').get()).toEqual({ n: 0 });
  });

  it('fix_song_metadata surfaces mutation failures without auditing', async () => {
    const ctx = metadataCtx('refiner:curate', { musicDir });
    const unknown = await dispatchTool(ctx, 'fix_song_metadata', { songId: 'x', title: 'T' });
    expect(JSON.parse(unknown.content[0]!.text)).toEqual({ error: 'Song not found' });
    seedPolluted();
    const empty = await dispatchTool(ctx, 'fix_song_metadata', { songId: 's-yt' });
    expect(JSON.parse(empty.content[0]!.text)).toEqual({ error: 'No applicable fields' });
    expect(testDb.query('SELECT COUNT(*) AS n FROM audit_log').get()).toEqual({ n: 0 });
  });

  it('fix_song_metadata refuses a read-only token', async () => {
    seedPolluted();
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'fix_song_metadata',
        arguments: { songId: 's-yt', title: 'Pegao' },
      })
    ).json()) as { result: { content: Array<{ text: string }>; isError?: boolean } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('read-only');
  });
});

describe('album curation tools (issue #735)', () => {
  const albumCtx = (
    scope: 'refiner:read' | 'refiner:curate',
    curation?: McpToolContext['curation'],
  ): McpToolContext => ({
    db: testDb,
    identity: { tokenId: 't', userId: 'u1', scope },
    deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
    artistIdentity: { dataDir: undefined, runSync: undefined },
    songGenre: { musicDir },
    metadata: { musicDir },
    curation: curation ?? { curator: new LibraryCurator(testDb) },
    acquisition: { getAddon: () => null, isAcquisitionEnabled: () => false, minMatchPct: 80 },
  });

  const seedAlbum = () => {
    testDb.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, cover_art, song_count, duration, year, classification, synced_at)
       VALUES ('al-fix', 'Pegao (Official Video)', 'Wisin & Yandel', 'ar-wy', 'al-fix', 1, 228, NULL, 'single', 0)`,
    );
    seedSong('s-fix', 'Pegao', 'p/s-fix.opus', 'al-fix');
  };

  const audits = () =>
    testDb
      .query<{ action: string; target_id: string; detail: string }, []>(
        'SELECT action, target_id, detail FROM audit_log',
      )
      .all();

  it('tools/list includes the four album curation tools', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (await rpc(token, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string }> };
    };
    const names = body.result.tools.map((t) => t.name);
    for (const n of [
      'lookup_album_metadata',
      'fix_album_metadata',
      'set_album_cover',
      'set_album_classification',
    ]) {
      expect(names).toContain(n);
    }
  });

  it('lookup_album_metadata works on a read-only token and reports per-source status', async () => {
    seedAlbum();
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'lookup_album_metadata',
        arguments: { albumId: 'al-fix' },
      })
    ).json()) as { result: { content: Array<{ text: string }>; isError?: boolean } };
    expect(body.result.isError).toBeUndefined();
    const parsed = JSON.parse(body.result.content[0]!.text) as {
      album: { name: string };
      sources: Array<{ id: string; ok: boolean }>;
    };
    expect(parsed.album.name).toBe('Pegao (Official Video)');
    expect(Array.isArray(parsed.sources)).toBe(true);
  });

  it('lookup_album_metadata reports an unknown album as an error payload', async () => {
    const res = await dispatchTool(albumCtx('refiner:read'), 'lookup_album_metadata', {
      albumId: 'nope',
    });
    expect(JSON.parse(res.content[0]!.text)).toEqual({ error: 'Album not found' });
  });

  it('fix_album_metadata re-buckets the album, returns the NEW id, and audit-logs old → new', async () => {
    seedAlbum();
    const res = await dispatchTool(albumCtx('refiner:curate'), 'fix_album_metadata', {
      albumId: 'al-fix',
      album: 'Los Extraterrestres',
      year: 2007,
    });
    const parsed = JSON.parse(res.content[0]!.text) as {
      ok: boolean;
      albumId: string;
      album: string;
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.album).toBe('Los Extraterrestres');
    expect(parsed.albumId).not.toBe('al-fix');
    const row = testDb
      .query<{ name: string; year: number | null }, [string]>(
        'SELECT name, year FROM library_albums WHERE id = ?',
      )
      .get(parsed.albumId);
    expect(row).toEqual({ name: 'Los Extraterrestres', year: 2007 });
    const audit = audits();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: 'album.metadata', target_id: parsed.albumId });
    expect(audit[0]!.detail).toContain('Pegao (Official Video)');
    expect(audit[0]!.detail).toContain('(via MCP agent)');
  });

  it('fix_album_metadata refuses an empty body and an unknown album without auditing', async () => {
    seedAlbum();
    const empty = await dispatchTool(albumCtx('refiner:curate'), 'fix_album_metadata', {
      albumId: 'al-fix',
    });
    expect(JSON.parse(empty.content[0]!.text)).toEqual({ error: 'Nothing to apply' });
    const unknown = await dispatchTool(albumCtx('refiner:curate'), 'fix_album_metadata', {
      albumId: 'nope',
      album: 'X',
    });
    expect(JSON.parse(unknown.content[0]!.text)).toEqual({ error: 'Album not found' });
    expect(audits()).toHaveLength(0);
  });

  it('fix_album_metadata refuses a read-only token', async () => {
    seedAlbum();
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'fix_album_metadata',
        arguments: { albumId: 'al-fix', album: 'X' },
      })
    ).json()) as { result: { content: Array<{ text: string }>; isError?: boolean } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('read-only');
  });

  it('set_album_cover stores a canonical URL and audit-logs it', async () => {
    seedAlbum();
    const res = await dispatchTool(albumCtx('refiner:curate'), 'set_album_cover', {
      albumId: 'al-fix',
      coverUrl: 'https://img/real.jpg',
    });
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({ ok: true, mode: 'canonical-url' });
    const row = testDb
      .query<{ cover_url: string; kind: string }, [string]>(
        'SELECT cover_url, kind FROM library_artwork WHERE id = ?',
      )
      .get('al-fix');
    expect(row).toEqual({ cover_url: 'https://img/real.jpg', kind: 'album' });
    const audit = audits();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: 'album.cover', target_id: 'al-fix' });
    expect(audit[0]!.detail).toContain('(via MCP agent)');
  });

  it('set_album_cover surfaces mutation errors without auditing', async () => {
    const unknown = await dispatchTool(albumCtx('refiner:curate'), 'set_album_cover', {
      albumId: 'nope',
      coverUrl: 'https://x/c.jpg',
    });
    expect(JSON.parse(unknown.content[0]!.text)).toEqual({ error: 'Album not found' });
    seedAlbum();
    const neither = await dispatchTool(albumCtx('refiner:curate'), 'set_album_cover', {
      albumId: 'al-fix',
    });
    expect(JSON.parse(neither.content[0]!.text)).toEqual({
      error: 'Provide coverUrl or songId',
    });
    expect(audits()).toHaveLength(0);
  });

  it('set_album_classification sets the manual override and audit-logs old → new', async () => {
    seedAlbum();
    const res = await dispatchTool(albumCtx('refiner:curate'), 'set_album_classification', {
      albumId: 'al-fix',
      classification: 'ep',
    });
    expect(JSON.parse(res.content[0]!.text)).toEqual({ ok: true });
    const row = testDb
      .query<{ classification: string; manual_override: number }, [string]>(
        'SELECT classification, manual_override FROM library_albums WHERE id = ?',
      )
      .get('al-fix');
    expect(row).toEqual({ classification: 'ep', manual_override: 1 });
    const audit = audits();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: 'album.classify', target_id: 'al-fix' });
    expect(audit[0]!.detail).toContain('single → ep');
    expect(audit[0]!.detail).toContain('(via MCP agent)');
  });

  it('set_album_classification can hide/unhide without touching classification', async () => {
    seedAlbum();
    const res = await dispatchTool(albumCtx('refiner:curate'), 'set_album_classification', {
      albumId: 'al-fix',
      hidden: true,
    });
    expect(JSON.parse(res.content[0]!.text)).toEqual({ ok: true });
    const row = testDb
      .query<{ hidden: number; classification: string }, [string]>(
        'SELECT hidden, classification FROM library_albums WHERE id = ?',
      )
      .get('al-fix');
    expect(row).toEqual({ hidden: 1, classification: 'single' });
  });

  it('set_album_classification validates input and dependencies', async () => {
    seedAlbum();
    const bad = await dispatchTool(albumCtx('refiner:curate'), 'set_album_classification', {
      albumId: 'al-fix',
      classification: 'mixtape',
    });
    expect(JSON.parse(bad.content[0]!.text)).toEqual({ error: 'Invalid classification' });
    const none = await dispatchTool(albumCtx('refiner:curate'), 'set_album_classification', {
      albumId: 'al-fix',
    });
    expect(JSON.parse(none.content[0]!.text)).toEqual({
      error: 'Provide classification and/or hidden',
    });
    const unknown = await dispatchTool(albumCtx('refiner:curate'), 'set_album_classification', {
      albumId: 'nope',
      classification: 'ep',
    });
    expect(JSON.parse(unknown.content[0]!.text)).toEqual({ error: 'Album not found' });
    const noCurator = await dispatchTool(
      albumCtx('refiner:curate', { curator: null }),
      'set_album_classification',
      { albumId: 'al-fix', classification: 'ep' },
    );
    expect(JSON.parse(noCurator.content[0]!.text)).toEqual({ error: 'Curator not available' });
    expect(audits()).toHaveLength(0);
  });
});

describe('complete_album (issue #735)', () => {
  const MANIFEST: AddonManifest = {
    id: 'fixture-addon',
    name: 'Fixture',
    description: 'x',
    version: '0.1.0',
    protocolVersion: ADDON_PROTOCOL_VERSION,
    kind: 'acquisition',
    capabilities: ['search', 'download'],
  };
  const CANDIDATE = {
    candidateRef: 'ref-1',
    username: 'peer',
    directory: 'Music\\Album',
    matchedTracks: 2,
    totalTracks: 2,
    matchPct: 100,
    format: 'MP3 320kbps',
    estimatedSizeMb: 10,
    isLive: false,
    files: [],
  };

  const artist = 'Queen';
  const arId = artistIdFor(artist);

  beforeEach(() => {
    // The global cleanup predates acquisition tables — clear hunt state too.
    testDb.run('DELETE FROM album_jobs');
    testDb.run('DELETE FROM acquisition_jobs');
  });

  function makeAddon(): RemoteAddonPlugin {
    const client = {
      baseUrl: 'http://addon:9999',
      albumsSearch: async () => ({ candidates: [CANDIDATE], queries: [], skewNeeded: false }),
      createJob: async () => ({ id: 'aj-9', intent: 'album', items: [] }),
    } as unknown as AddonClient;
    return new RemoteAddonPlugin(MANIFEST, client);
  }

  function makeLidarr(o: {
    tracks: string[];
    lookupHits?: Array<{ id: number; title: string }>;
    listCalls?: number[];
    lookupCalls?: string[];
  }): Lidarr {
    return {
      track: {
        listByAlbum: async (id: number) => {
          o.listCalls?.push(id);
          return o.tracks.map((title) => ({ title }));
        },
      },
      album: {
        lookup: async (q: string) => {
          o.lookupCalls?.push(q);
          return (o.lookupHits ?? []).map((h) => ({
            ...h,
            foreignAlbumId: `rg-${h.id}`,
            albumType: 'Album',
            monitored: false,
            artist: { artistName: artist },
          }));
        },
      },
    } as unknown as Lidarr;
  }

  const acquireCtx = (
    acquisition: Partial<McpToolContext['acquisition']> = {},
  ): McpToolContext => ({
    db: testDb,
    identity: { tokenId: 't', userId: 'u1', scope: 'refiner:curate' },
    deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
    artistIdentity: { dataDir: undefined, runSync: undefined },
    songGenre: { musicDir },
    metadata: { musicDir },
    curation: {},
    acquisition: {
      getAddon: () => makeAddon(),
      isAcquisitionEnabled: () => true,
      minMatchPct: 80,
      lidarr: makeLidarr({ tracks: ['Mustapha', 'Fat Bottomed Girls'] }),
      ...acquisition,
    },
  });

  function seedOwned(titles: string[]): void {
    testDb.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, cover_art, song_count, duration, year, classification, synced_at)
       VALUES ('al-jazz', 'Jazz', ?, ?, 'al-jazz', ?, 0, 1978, 'album', 0)`,
      [artist, arId, titles.length],
    );
    titles.forEach((t, i) =>
      testDb.run(
        `INSERT INTO library_songs (id, album_id, title, artist, artist_id, duration, path, size, created, synced_at, landed_at)
         VALUES (?, 'al-jazz', ?, ?, ?, 0, ?, 1, '2024', 1, 1)`,
        [`jz-${i}`, t, artist, arId, `q/jz-${i}.opus`],
      ),
    );
  }

  function addJob(lidarrAlbumId: number): void {
    testDb.run(
      `INSERT INTO album_jobs (lidarr_album_id, username, directory, canonical_tracks_json, alternates_json, state, created_at, artist_name, album_title)
       VALUES (?, 'u', 'd', '["Mustapha","Fat Bottomed Girls"]', '[]', 'exhausted', 1, ?, 'Jazz')`,
      [lidarrAlbumId, artist],
    );
  }

  const audits = () =>
    testDb
      .query<{ action: string; detail: string }, []>('SELECT action, detail FROM audit_log')
      .all();

  it('tools/list includes complete_album', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (await rpc(token, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string }> };
    };
    expect(body.result.tools.map((t) => t.name)).toContain('complete_album');
  });

  it('requires confirm: true even with a curate token', async () => {
    seedOwned(['Mustapha']);
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (
      await rpc(token, 'tools/call', {
        name: 'complete_album',
        arguments: { albumId: 'al-jazz' },
      })
    ).json()) as { result: { content: Array<{ text: string }>; isError?: boolean } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('confirm');
  });

  it('refuses when the acquisition kill-switch is off, without auditing', async () => {
    seedOwned(['Mustapha']);
    const res = await dispatchTool(
      acquireCtx({ isAcquisitionEnabled: () => false }),
      'complete_album',
      { albumId: 'al-jazz', confirm: true },
    );
    expect(JSON.parse(res.content[0]!.text)).toEqual({
      error: 'Acquisition is disabled on this server',
    });
    expect(audits()).toHaveLength(0);
  });

  it('errors on an unknown albumId and on missing identifiers', async () => {
    const unknown = await dispatchTool(acquireCtx(), 'complete_album', {
      albumId: 'nope',
      confirm: true,
    });
    expect(JSON.parse(unknown.content[0]!.text)).toEqual({ error: 'Album not found' });
    const missing = await dispatchTool(acquireCtx(), 'complete_album', { confirm: true });
    expect(JSON.parse(missing.content[0]!.text)).toEqual({
      error: 'Provide albumId, or artist + album',
    });
  });

  it('resolves via the newest album_jobs row first and enqueues only missing tracks', async () => {
    seedOwned(['Mustapha']); // partial: canonical has 2
    addJob(42);
    const listCalls: number[] = [];
    const lookupCalls: string[] = [];
    const ctx = acquireCtx({
      lidarr: makeLidarr({
        tracks: ['Mustapha', 'Fat Bottomed Girls'],
        listCalls,
        lookupCalls,
      }),
    });
    const res = await dispatchTool(ctx, 'complete_album', { albumId: 'al-jazz', confirm: true });
    const parsed = JSON.parse(res.content[0]!.text) as { ok: boolean; outcome: string };
    expect(parsed).toMatchObject({ ok: true, outcome: 'enqueued' });
    expect(listCalls).toEqual([42]);
    expect(lookupCalls).toEqual([]); // job history wins — no network lookup
    const audit = audits();
    expect(audit).toHaveLength(1);
    expect(audit[0]!.action).toBe('album.acquire');
    expect(audit[0]!.detail).toContain('outcome=enqueued');
    expect(audit[0]!.detail).toContain('lidarrAlbumId=42');
    expect(audit[0]!.detail).toContain('(via MCP agent)');
  });

  it('surfaces why the enqueue failed, in the result and the audit (issue #858)', async () => {
    seedOwned(['Mustapha']);
    addJob(42);
    const client = {
      baseUrl: 'http://addon:9999',
      albumsSearch: async () => ({ candidates: [CANDIDATE], queries: [], skewNeeded: false }),
      createJob: async () => {
        throw new AddonRequestError('addon responded 400 for POST /addon/v1/jobs', 400);
      },
    } as unknown as AddonClient;
    const ctx = acquireCtx({ getAddon: () => new RemoteAddonPlugin(MANIFEST, client) });
    const res = await dispatchTool(ctx, 'complete_album', { albumId: 'al-jazz', confirm: true });
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({
      ok: true,
      outcome: 'enqueue-failed',
      detail: 'addon responded 400 for POST /addon/v1/jobs',
    });
    expect(audits()[0]!.detail).toContain('detail=addon responded 400 for POST /addon/v1/jobs');
  });

  it('falls back to a normalize-matched Lidarr lookup hit', async () => {
    seedOwned(['Mustapha', 'Fat Bottomed Girls']); // complete → idempotent notice
    const listCalls: number[] = [];
    const ctx = acquireCtx({
      lidarr: makeLidarr({
        tracks: ['Mustapha', 'Fat Bottomed Girls'],
        lookupHits: [
          { id: 77, title: 'Jazz' },
          { id: 88, title: 'News of the World' },
        ],
        listCalls,
      }),
    });
    const res = await dispatchTool(ctx, 'complete_album', { albumId: 'al-jazz', confirm: true });
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({
      ok: true,
      outcome: 'already-complete',
      lidarrAlbumId: 77,
    });
    expect(listCalls).toEqual([77]);
  });

  it('reports an unresolvable album without hunting or auditing', async () => {
    seedOwned(['Mustapha']);
    const res = await dispatchTool(
      acquireCtx({ lidarr: makeLidarr({ tracks: [], lookupHits: [] }) }),
      'complete_album',
      { albumId: 'al-jazz', confirm: true },
    );
    expect(JSON.parse(res.content[0]!.text)).toEqual({
      error: 'Album not resolvable via Lidarr — use the web catalog flow',
    });
    expect(audits()).toHaveLength(0);
  });

  it("get_library_health reconciles the confirmed worklist against Lidarr's live tracklist (#1080)", async () => {
    seedOwned(['Mustapha']); // stored canonical has 2 tracks
    addJob(42);
    const metric = async (tracks: string[]) =>
      (
        JSON.parse(
          (
            await dispatchTool(
              acquireCtx({ lidarr: makeLidarr({ tracks }) }),
              'get_library_health',
              {},
            )
          ).content[0]!.text,
        ) as { dimensions: { completeness: { metric: Record<string, unknown> } } }
      ).dimensions.completeness.metric;
    // Lidarr's current release has only the track we hold: the hunt would say
    // already-complete, so the worklist must not recommend it.
    expect(await metric(['Mustapha'])).toMatchObject({ confirmedIncomplete: 0, liveTracklists: 1 });
    expect(await metric(['Mustapha', 'Fat Bottomed Girls'])).toMatchObject({
      confirmedIncomplete: 1,
    });
  });

  it('errors cleanly when Lidarr is not configured', async () => {
    seedOwned(['Mustapha']);
    const res = await dispatchTool(acquireCtx({ lidarr: null }), 'complete_album', {
      albumId: 'al-jazz',
      confirm: true,
    });
    expect(JSON.parse(res.content[0]!.text)).toEqual({ error: 'Lidarr not configured' });
  });
});

describe('library health & flag tools (issue #734)', () => {
  const ctx = (scope: 'refiner:read' | 'refiner:curate'): McpToolContext => ({
    db: testDb,
    identity: { tokenId: 't', userId: 'u1', scope },
    deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
    artistIdentity: { dataDir: undefined, runSync: undefined },
    songGenre: { musicDir },
    metadata: { musicDir },
    curation: {},
    acquisition: { getAddon: () => null, isAcquisitionEnabled: () => false, minMatchPct: 80 },
  });

  it('tools/list includes get_library_health and resolve_review_flag', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const body = (await (await rpc(token, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string }> };
    };
    const names = body.result.tools.map((t) => t.name);
    expect(names).toContain('get_library_health');
    expect(names).toContain('resolve_review_flag');
  });

  it('get_library_health works on a read-only token and counts a coverless album', async () => {
    testDb.run(
      `INSERT INTO library_artists (id, name, album_count, synced_at) VALUES ('art', 'Artist', 1, 1)`,
    );
    testDb.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, cover_art, song_count, classification, hidden, year, synced_at)
       VALUES ('al', 'Album', 'Artist', 'art', 'al', 1, 'album', 0, 2000, 1)`,
    );
    seedSong('s1', 'One');
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', { name: 'get_library_health', arguments: { sample: 5 } })
    ).json()) as { result: { content: Array<{ text: string }>; isError?: boolean } };
    expect(body.result.isError).toBeUndefined();
    const parsed = JSON.parse(body.result.content[0]!.text) as {
      totals: { albums: number };
      dimensions: { albumCovers: { metric: { missing: number }; worklist: unknown[] } };
    };
    expect(parsed.totals.albums).toBe(1);
    expect(parsed.dimensions.albumCovers.metric.missing).toBe(1);
    expect(parsed.dimensions.albumCovers.worklist).toHaveLength(1);
  });

  it('get_library_health returns only the requested dimensions, and refuses an unknown one (#1391)', async () => {
    const narrowed = await dispatchTool(ctx('refiner:read'), 'get_library_health', {
      dimensions: ['genres', 'flags'],
    });
    const parsed = JSON.parse(narrowed.content[0]!.text) as {
      totals: unknown;
      dimensions: Record<string, unknown>;
    };
    expect(parsed.totals).toBeDefined();
    expect(Object.keys(parsed.dimensions).sort()).toEqual(['flags', 'genres']);

    const typo = await dispatchTool(ctx('refiner:read'), 'get_library_health', {
      dimensions: ['genre'],
    });
    expect(typo.isError).toBe(true);
    expect(typo.content[0]!.text).toContain('Unknown dimension(s): genre');
    expect(typo.content[0]!.text).toContain('genres');
  });

  it('resolve_review_flag resolves an open flag as the agent and audit-logs it', async () => {
    const flagged = await dispatchTool(ctx('refiner:curate'), 'flag_for_review', {
      targetKind: 'album',
      targetId: 'al-x',
      reason: 'which edition is canonical?',
    });
    const flagId = (JSON.parse(flagged.content[0]!.text) as { id: number }).id;
    testDb.run('DELETE FROM audit_log');

    const res = await dispatchTool(ctx('refiner:curate'), 'resolve_review_flag', {
      flagId,
      note: 'kept the 2001 pressing',
    });
    expect(JSON.parse(res.content[0]!.text)).toEqual({ ok: true, id: flagId });
    const row = testDb
      .query<{ resolved_at: number | null; resolved_by: string | null }, [number]>(
        'SELECT resolved_at, resolved_by FROM curation_flags WHERE id = ?',
      )
      .get(flagId);
    expect(row?.resolved_at).not.toBeNull();
    expect(row?.resolved_by).toBe('agent:t');
    const audit = testDb
      .query<{ action: string; detail: string }, []>('SELECT action, detail FROM audit_log')
      .all();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: 'curation.flag' });
    expect(audit[0]?.detail).toContain('resolved: kept the 2001 pressing');
    expect(audit[0]?.detail).toContain('(via MCP agent)');
  });

  it('resolve_review_flag reports unknown or already-resolved flags without auditing', async () => {
    const res = await dispatchTool(ctx('refiner:curate'), 'resolve_review_flag', { flagId: 999 });
    expect(JSON.parse(res.content[0]!.text)).toEqual({
      error: 'Flag not found or already resolved',
    });
    expect(testDb.query('SELECT COUNT(*) AS n FROM audit_log').get()).toEqual({ n: 0 });
  });

  it('resolve_review_flag refuses a read-only token', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a', scope: 'refiner:read' });
    const body = (await (
      await rpc(token, 'tools/call', { name: 'resolve_review_flag', arguments: { flagId: 1 } })
    ).json()) as { result: { content: Array<{ text: string }>; isError?: boolean } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('read-only');
  });

  it('get_album_tracks reports the album header (classification, cover status) and per-song format', async () => {
    testDb.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, cover_art, song_count, classification, hidden, year, synced_at)
       VALUES ('al', 'Album', 'Artist', 'art', 'al', 1, 'ep', 0, 1999, 1)`,
    );
    testDb.run(
      `INSERT INTO library_artwork (id, kind, cover_url, updated_at) VALUES ('al', 'album', 'u', 1)`,
    );
    testDb.run(
      `INSERT INTO library_songs (id, album_id, title, artist, artist_id, duration, path, size, created, synced_at, landed_at, track, disc, suffix, bit_rate)
       VALUES ('s1', 'al', 'One', 'Artist', 'art', 0, 'p/s1.opus', 1, '2024', 1, 1, 3, 1, 'opus', 192)`,
    );
    const res = await dispatchTool(ctx('refiner:read'), 'get_album_tracks', { id: 'al' });
    const parsed = JSON.parse(res.content[0]!.text) as {
      album: {
        classification: string;
        year: number;
        hasCanonicalCover: boolean;
        songCount: number;
      } | null;
      songs: Array<{
        track: number | null;
        disc: number | null;
        suffix: string;
        bitRateKbps: number;
      }>;
    };
    expect(parsed.album).toMatchObject({
      classification: 'ep',
      year: 1999,
      hasCanonicalCover: true,
      songCount: 1,
    });
    expect(parsed.songs[0]).toMatchObject({ track: 3, disc: 1, suffix: 'opus', bitRateKbps: 192 });
  });

  it("get_album_tracks carries each song's full genre set, not just position 0 (#1516)", async () => {
    testDb.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, cover_art, song_count, classification, hidden, year, synced_at)
       VALUES ('al', 'Album', 'Artist', 'art', 'al', 1, 'album', 0, 1999, 1)`,
    );
    seedSong('s1', 'One', 'p/s1.opus', 'al', { genre: 'Dance' });
    testDb.run(
      `INSERT INTO library_song_genres (song_id, genre, position) VALUES ('s1', 'Dance', 0), ('s1', 'Electronic', 1), ('s1', 'House', 2)`,
    );
    const res = await dispatchTool(ctx('refiner:read'), 'get_album_tracks', { id: 'al' });
    const parsed = JSON.parse(res.content[0]!.text) as {
      songs: Array<{ genre: string; genres: string[] }>;
    };
    expect(parsed.songs[0]).toMatchObject({
      genre: 'Dance',
      genres: ['Dance', 'Electronic', 'House'],
    });
  });

  it('get_album_tracks returns album: null for an unknown album', async () => {
    const res = await dispatchTool(ctx('refiner:read'), 'get_album_tracks', { id: 'nope' });
    const parsed = JSON.parse(res.content[0]!.text) as { album: unknown; songs: unknown[] };
    expect(parsed.album).toBeNull();
    expect(parsed.songs).toEqual([]);
  });
});

describe('identify_song (fingerprint lane, issue #777)', () => {
  const identifyCtx = (outcome: unknown | null): McpToolContext => ({
    db: testDb,
    identity: { tokenId: 't', userId: 'u1', scope: 'refiner:read' },
    deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
    artistIdentity: {},
    songGenre: { musicDir },
    metadata: {
      musicDir,
      plugins: (outcome === null
        ? { getEnabledWithCapability: () => [], getConfig: () => ({}) }
        : {
            getEnabledWithCapability: (cap: string) =>
              cap === 'identify'
                ? [
                    {
                      manifest: { id: 'acoustid' },
                      identify: { identifyTrackDetailed: async () => outcome },
                    },
                  ]
                : [],
            getConfig: () => ({ apiKey: 'k' }),
          }) as never,
    },
    curation: {},
    acquisition: { getAddon: () => null, isAcquisitionEnabled: () => false, minMatchPct: 80 },
  });

  beforeEach(() => {
    mkdirSync(join(musicDir, 'p'), { recursive: true });
    writeFileSync(join(musicDir, 'p/s1.opus'), 'x');
    seedSong('s1', 'CD A 2000');
  });

  it('returns the recording identity for a junk-named file', async () => {
    const result = {
      acoustId: 'ac-1',
      score: 0.9,
      artist: 'Los Chichos',
      title: 'Quiero Ser Libre',
    };
    const res = await dispatchTool(identifyCtx({ kind: 'match', result }), 'identify_song', {
      songId: 's1',
    });
    expect(res.isError).toBeUndefined();
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({
      songId: 's1',
      outcome: 'match',
      result,
    });
  });

  it('reports "no plugin configured" distinctly from "the audio matched nothing"', async () => {
    const unconfigured = JSON.parse(
      (await dispatchTool(identifyCtx(null), 'identify_song', { songId: 's1' })).content[0]!.text,
    ) as { outcome?: string; error?: string };
    const noMatch = JSON.parse(
      (await dispatchTool(identifyCtx({ kind: 'no-match' }), 'identify_song', { songId: 's1' }))
        .content[0]!.text,
    ) as { outcome?: string; error?: string };
    expect(unconfigured.outcome).toBeUndefined();
    expect(unconfigured.error).toContain('AcoustID');
    expect(noMatch).toMatchObject({ outcome: 'no-match', result: null });
  });

  it('surfaces undecodable audio as its own outcome (a corrupt-file signal)', async () => {
    const res = await dispatchTool(identifyCtx({ kind: 'undecodable' }), 'identify_song', {
      songId: 's1',
    });
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({
      outcome: 'undecodable',
      result: null,
    });
  });

  it('requires songId (the #778 guard covers the new tool too)', async () => {
    const res = await dispatchTool(identifyCtx({ kind: 'no-match' }), 'identify_song', {
      id: 's1',
    });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toContain('songId');
  });

  it('is a read tool — a read-only agent token can fingerprint', async () => {
    const tool = MCP_TOOLS.find((t) => t.name === 'identify_song');
    expect(tool?.access).toBe('read');
    expect(tool?.destructive).toBeUndefined();
  });
});

/**
 * #1112: the 19 MCP tools could patch every *symptom* of a homonym collision
 * durably — `set_artist_origin`, `set_song_genre` — and nothing could touch the
 * cause, so each new MusicBrainz-derived surface (the portrait, the bio, the
 * release list) inherited the same wrong identity with no tool to catch it.
 */
describe('set_artist_mbid (#1112)', () => {
  const WRONG = 'c7b8495c-8cec-4aac-b051-19578bbd4ade';
  const RIGHT = 'ac0ee862-a6ca-4d39-a7a4-d8460534ba30';

  const mbidCtx = (scope: 'refiner:read' | 'refiner:curate'): McpToolContext => ({
    db: testDb,
    identity: { tokenId: 't-mbid', userId: 'u1', scope },
    deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
    artistIdentity: { dataDir: undefined, runSync: undefined },
    songGenre: { musicDir },
    metadata: { musicDir },
    curation: {},
    acquisition: { getAddon: () => null, isAcquisitionEnabled: () => false, minMatchPct: 80 },
  });

  beforeEach(() => {
    testDb.run(`DELETE FROM library_mbids WHERE key = 'rocky'`);
    testDb.run(
      `INSERT OR REPLACE INTO library_artists (id, name, album_count, hidden, synced_at)
       VALUES ('art-rocky', 'Rocky', 1, 0, 1)`,
    );
  });

  it('is a curate tool, not a read one', () => {
    expect(MCP_TOOLS.find((t) => t.name === 'set_artist_mbid')?.access).toBe('curate');
  });

  it('pins a replacement identity', async () => {
    const res = await dispatchTool(mbidCtx('refiner:curate'), 'set_artist_mbid', {
      artistId: 'art-rocky',
      mbid: RIGHT,
    });
    expect(res.isError).toBeUndefined();
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({
      ok: true,
      mbid: { id: RIGHT, source: 'user' },
    });
  });

  /**
   * The tombstone is the reason the tool exists, and `null` must survive the arg
   * gate to reach the handler — the #1111 failure mode, where `set_artist_origin`'s
   * `country: null` was rejected before its own handler ever ran.
   */
  it('accepts an explicit null and tombstones the identity', async () => {
    upsertMbid(testDb, {
      scope: 'artist',
      key: 'rocky',
      mbid: WRONG,
      source: 'lidarr',
      confidence: 0.8,
    });
    const res = await dispatchTool(mbidCtx('refiner:curate'), 'set_artist_mbid', {
      artistId: 'art-rocky',
      mbid: null,
    });
    expect(res.isError).toBeUndefined();
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({ ok: true, mbid: { id: null } });
    expect(isMbidTombstoned(getMbid(testDb, 'artist', 'rocky'))).toBe(true);
  });

  it('still requires the key to be sent at all', async () => {
    const res = await dispatchTool(mbidCtx('refiner:curate'), 'set_artist_mbid', {
      artistId: 'art-rocky',
    });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toContain('mbid');
  });

  it('audit-logs as the agent, naming what it replaced', async () => {
    upsertMbid(testDb, {
      scope: 'artist',
      key: 'rocky',
      mbid: WRONG,
      source: 'lidarr',
      confidence: 0.8,
    });
    await dispatchTool(mbidCtx('refiner:curate'), 'set_artist_mbid', {
      artistId: 'art-rocky',
      mbid: null,
    });
    const audit = testDb
      .query<{ username: string; detail: string }, []>(
        `SELECT username, detail FROM audit_log WHERE action = 'artist.mbid' ORDER BY rowid DESC LIMIT 1`,
      )
      .get();
    expect(audit?.username).toBe('agent:t-mbid');
    expect(audit?.detail).toContain(WRONG);
    expect(audit?.detail).toContain('tombstoned');
    expect(audit?.detail).toContain('via MCP agent');
  });

  it('search_library hides a resolved compound artist but keeps an unresolved one', async () => {
    testDb.run(
      `INSERT OR REPLACE INTO library_artists (id, name, album_count, hidden, split_compound, synced_at)
       VALUES ('c-done', 'Zed/Yan', 0, 0, 1, 1), ('c-open', 'Zed/Xia', 1, 0, 0, 1)`,
    );
    const res = await dispatchTool(mbidCtx('refiner:read'), 'search_library', { query: 'zed' });
    expect(JSON.parse(res.content[0]!.text).artists.map((a: { name: string }) => a.name)).toEqual([
      'Zed/Xia',
    ]);
  });

  it('lists an album credited to the artist, not only one it is owned by', async () => {
    testDb.run(
      `INSERT OR REPLACE INTO library_artists (id, name, album_count, hidden, synced_at)
       VALUES ('art-guest', 'Guest', 1, 0, 1)`,
    );
    testDb.run(
      `INSERT OR REPLACE INTO library_albums (id, name, artist, artist_id, synced_at)
       VALUES ('al-joint', 'Joint Single', 'Rocky/Guest', 'art-rocky', 1)`,
    );
    testDb.run(
      `INSERT OR REPLACE INTO library_album_artists (album_id, artist_id, role, position)
       VALUES ('al-joint', 'art-rocky', 'primary', 0), ('al-joint', 'art-guest', 'primary', 1)`,
    );
    const res = await dispatchTool(mbidCtx('refiner:read'), 'get_artist', { id: 'art-guest' });
    expect(JSON.parse(res.content[0]!.text).albums.map((a: { id: string }) => a.id)).toEqual([
      'al-joint',
    ]);
  });

  it('reports a tombstone distinctly on get_artist, not as "no mbid"', async () => {
    await dispatchTool(mbidCtx('refiner:curate'), 'set_artist_mbid', {
      artistId: 'art-rocky',
      mbid: null,
    });
    const res = await dispatchTool(mbidCtx('refiner:read'), 'get_artist', { id: 'art-rocky' });
    // "a curator detached this" and "never looked up" are different facts; an
    // agent shown a bare null would go resolve the id again.
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({
      mbid: { id: null, tombstoned: true },
    });
  });
});

describe('dispatchTool guards', () => {
  const ctx = (scope: 'refiner:read' | 'refiner:curate'): McpToolContext => ({
    db: testDb,
    identity: { tokenId: 't', userId: 'u1', scope },
    deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
    artistIdentity: { dataDir: undefined, runSync: undefined },
    songGenre: { musicDir },
    metadata: { musicDir },
    curation: {},
    acquisition: { getAddon: () => null, isAcquisitionEnabled: () => false, minMatchPct: 80 },
  });

  it('an unknown tool returns an error result, not a throw', async () => {
    const res = await dispatchTool(ctx('refiner:curate'), 'does_not_exist', {});
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toContain('Unknown tool');
  });

  // Issue #778: a wrong argument key used to resolve to `undefined`, get
  // queried, miss, and be reported as data — "this album has no tracks"
  // rather than "you did not give me an id".
  it('a missing required argument is a validation error, not an empty result', async () => {
    const res = await dispatchTool(ctx('refiner:read'), 'get_album_tracks', { albumId: 'al' });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toContain('id');
    // The empty-data shape must NOT be what the caller sees.
    expect(res.content[0]!.text).not.toContain('"songs"');
  });

  it('names the keys the caller actually sent, so a wrong key is visible', async () => {
    const res = await dispatchTool(ctx('refiner:read'), 'get_artist', { name: 'Los Chichos' });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toContain('name');
    expect(res.content[0]!.text).not.toContain('artist not found');
  });

  it('treats a blank string as missing', async () => {
    const res = await dispatchTool(ctx('refiner:read'), 'get_artist', { id: '   ' });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toContain('id');
  });

  it('lets a satisfied required argument through to the handler', async () => {
    const res = await dispatchTool(ctx('refiner:read'), 'get_artist', { id: 'nope' });
    expect(res.isError).toBeUndefined();
    expect(JSON.parse(res.content[0]!.text)).toEqual({ error: 'artist not found' });
  });

  // The guard reads the tool's own schema; it must not invent requirements.
  // `complete_album` requires only `confirm` because albumId and artist+album
  // are alternatives, and its handler owns that either/or message.
  it('does not invent a requirement the schema does not declare', async () => {
    const res = await dispatchTool(ctx('refiner:curate'), 'complete_album', { confirm: true });
    expect(res.isError).toBeUndefined();
    expect(JSON.parse(res.content[0]!.text)).toEqual({
      error: 'Provide albumId, or artist + album',
    });
  });

  it('a required boolean present-and-false is the confirm gate, not a missing argument', async () => {
    const res = await dispatchTool(ctx('refiner:curate'), 'delete_song', {
      songId: 's1',
      confirm: false,
    });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toContain('confirm: true');
  });
});

describe('missingRequiredArgs', () => {
  const tool = (required: string[]) => ({
    name: 't',
    inputSchema: { type: 'object', properties: {}, required },
  });

  it('returns null when every declared requirement is satisfied', () => {
    expect(missingRequiredArgs(tool(['id']), { id: 'x' })).toBeNull();
  });

  it('returns null for a tool that declares no requirements', () => {
    expect(missingRequiredArgs({ name: 't', inputSchema: { type: 'object' } }, {})).toBeNull();
  });

  it('reports every missing key at once, not just the first', () => {
    const msg = missingRequiredArgs(tool(['artistId', 'country']), {});
    expect(msg).toContain('artistId');
    expect(msg).toContain('country');
  });

  it('accepts false and 0 as present values', () => {
    expect(missingRequiredArgs(tool(['confirm']), { confirm: false })).toBeNull();
    expect(missingRequiredArgs(tool(['year']), { year: 0 })).toBeNull();
  });

  it('rejects null, undefined, blank strings and empty arrays', () => {
    expect(missingRequiredArgs(tool(['id']), { id: null })).toContain('id');
    expect(missingRequiredArgs(tool(['id']), {})).toContain('id');
    expect(missingRequiredArgs(tool(['id']), { id: '' })).toContain('id');
    expect(missingRequiredArgs(tool(['ids']), { ids: [] })).toContain('ids');
  });

  // Issue #1111: set_artist_origin's country:null tombstone was rejected here
  // before its own handler — which already distinguishes null from "not
  // sent" — ever ran.
  it('accepts an explicit null for a key whose schema declares null a valid type', () => {
    const nullableTool = {
      name: 'set_artist_origin',
      inputSchema: {
        type: 'object',
        properties: { artistId: { type: 'string' }, country: { type: ['string', 'null'] } },
        required: ['artistId', 'country'],
      },
    };
    expect(missingRequiredArgs(nullableTool, { artistId: 'a1', country: null })).toBeNull();
    // The key must still be sent — genuinely omitting it is still missing.
    expect(missingRequiredArgs(nullableTool, { artistId: 'a1' })).toContain('country');
  });

  it('still rejects null for a key whose schema does not declare null', () => {
    const tightTool = {
      name: 't',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
    };
    expect(missingRequiredArgs(tightTool, { id: null })).toContain('id');
  });
});

// Issue #787. Both cases below actually reached the library during curation
// passes and each needed a destructive merge to undo, which is what separates
// this from #778: a wrong key bounces, an entity is stored.
describe('htmlEntityArgs', () => {
  const tool = { name: 'merge_artist', inputSchema: { type: 'object', properties: {} } };

  it('refuses the ampersand that produced `Wisin &amp; Yandel`', () => {
    const refusal = htmlEntityArgs(tool, { mergeInto: 'Wisin &amp; Yandel' });
    expect(refusal).toContain('&amp;');
    expect(refusal).toContain('"&"');
    expect(refusal).toContain('mergeInto');
  });

  it('refuses the escape that produced the album `while(1&lt;2)`', () => {
    expect(htmlEntityArgs(tool, { album: 'while(1&lt;2)' })).toContain('"<"');
  });

  it('walks arrays, since the name lists are where identities live', () => {
    const refusal = htmlEntityArgs(tool, { rawNames: ['Los Rodríguez', 'Wisin &amp; Yandel'] });
    expect(refusal).toContain('rawNames');
  });

  it('refuses numeric and hex character references too', () => {
    expect(htmlEntityArgs(tool, { artist: 'AC&#47;DC' })).not.toBeNull();
    expect(htmlEntityArgs(tool, { artist: 'AC&#x2F;DC' })).not.toBeNull();
  });

  it('allows an ordinary name carrying the real characters', () => {
    expect(htmlEntityArgs(tool, { mergeInto: 'Wisin & Yandel' })).toBeNull();
    expect(htmlEntityArgs(tool, { album: 'while(1<2)' })).toBeNull();
    expect(htmlEntityArgs(tool, { artist: 'Sam & Dave', confirm: true })).toBeNull();
  });

  it('leaves free text alone — a note may legitimately quote an entity', () => {
    expect(htmlEntityArgs(tool, { note: 'the tag literally says &amp; here' })).toBeNull();
    expect(htmlEntityArgs(tool, { reason: 'title contains &lt;' })).toBeNull();
  });

  it('ignores non-string arguments', () => {
    expect(htmlEntityArgs(tool, { confirm: true, year: 0, ids: [1, 2] })).toBeNull();
  });
});

describe('checkToolAccess (scope + confirm gates)', () => {
  const readTool = { name: 'r', access: 'read' as const };
  const curateTool = { name: 'c', access: 'curate' as const };
  const destructiveTool = { name: 'd', access: 'curate' as const, destructive: true };

  it('a read tool is allowed for any scope', () => {
    expect(checkToolAccess(readTool, 'refiner:read', {})).toBeNull();
    expect(checkToolAccess(readTool, 'refiner:curate', {})).toBeNull();
  });

  it('a curate tool needs the :curate scope', () => {
    expect(checkToolAccess(curateTool, 'refiner:read', {})).toContain('read-only');
    expect(checkToolAccess(curateTool, 'refiner:curate', {})).toBeNull();
  });

  it('a destructive tool needs confirm:true even with the :curate scope', () => {
    expect(checkToolAccess(destructiveTool, 'refiner:curate', {})).toContain('confirm');
    expect(checkToolAccess(destructiveTool, 'refiner:curate', { confirm: false })).toContain(
      'confirm',
    );
    expect(checkToolAccess(destructiveTool, 'refiner:curate', { confirm: true })).toBeNull();
    // …and scope still comes first: a read-only token can't reach a destructive
    // tool even with confirm.
    expect(checkToolAccess(destructiveTool, 'refiner:read', { confirm: true })).toContain(
      'read-only',
    );
  });
});

describe('checkToolAccess — refiner:auto (#1516)', () => {
  it('allows reads and the allowlisted writes, refuses every other write and any destructive tool', () => {
    const byName = (n: string) => MCP_TOOLS.find((t) => t.name === n)!;
    expect(checkToolAccess(byName('search_library'), 'refiner:auto', {})).toBeNull();
    expect(checkToolAccess(byName('set_song_genre'), 'refiner:auto', {})).toBeNull();
    expect(checkToolAccess(byName('flag_for_review'), 'refiner:auto', {})).toBeNull();
    for (const name of [
      'delete_song',
      'delete_album',
      'merge_artist',
      'complete_album',
      'set_genre_alias',
      'set_artist_mbid',
      'fix_song_metadata',
      'resolve_review_flag',
    ]) {
      expect(checkToolAccess(byName(name), 'refiner:auto', { confirm: true })).toContain(
        'refiner:auto',
      );
    }
  });
});

describe('unknownArgs', () => {
  const tool = {
    name: 't',
    inputSchema: { type: 'object', properties: { songId: {}, genre: {} } },
  };
  it('names the undeclared keys and the declared ones', () => {
    expect(unknownArgs(tool, { songId: 'x', genre: 'y' })).toBeNull();
    const refusal = unknownArgs(tool, { songId: 'x', force: true });
    expect(refusal).toContain('"force"');
    expect(refusal).toContain('songId, genre');
  });
});

/**
 * Give an unattended token the track record that earns auto-apply (#1516 P6):
 * judged genre cards on which a person picked its first option.
 */
function earnAutoApply(tokenId: string, accepted = 20): void {
  const options = JSON.stringify([
    { id: 'genre-1', label: 'X', effect: { type: 'song-genre', songIds: [], genre: 'X' } },
  ]);
  for (let i = 0; i < accepted; i++) {
    testDb.run(
      `INSERT INTO curation_flags
         (target_kind, target_id, reason, created_by, created_at, resolved_at, resolved_by,
          options_json, resolved_option)
       VALUES ('album', ?, 'earned', ?, 1, 2, 'owner', ?, 'genre-1')`,
      [`earned-${tokenId}-${i}`, `agent:${tokenId}`, options],
    );
  }
}

describe('MCP refiner:auto token end to end (#1516)', () => {
  beforeEach(() => {
    testDb.run('DELETE FROM library_genres');
    testDb.run(
      `INSERT INTO library_genres (name, song_count, album_count, synced_at) VALUES ('Tech House', 12, 3, 1)`,
    );
  });

  const call = async (token: string, name: string, args: Record<string, unknown>) =>
    (
      (await (await rpc(token, 'tools/call', { name, arguments: args })).json()) as {
        result: { content: Array<{ text: string }>; isError?: boolean };
      }
    ).result;

  const autoToken = () => {
    const minted = mintAgentToken(testDb, { userId: 'u1', name: 'cron', scope: 'refiner:auto' });
    earnAutoApply(minted.id);
    return minted.token;
  };

  it('lists only the tools it may call, and says so in initialize', async () => {
    const token = autoToken();
    const listed = (await (await rpc(token, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string }> };
    };
    const names = listed.result.tools.map((t) => t.name);
    expect(names).toContain('search_library');
    expect(names).toContain('set_song_genre');
    expect(names).toContain('flag_for_review');
    expect(names).not.toContain('delete_song');
    expect(names).not.toContain('merge_artist');
    expect(names).not.toContain('set_genre_alias');
    const init = (await (await rpc(token, 'initialize')).json()) as {
      result: { instructions: string };
    };
    expect(init.result.instructions).toContain('unattended');
  });

  it('list_genre_vocabulary returns exactly the genres set_song_genre will accept', async () => {
    testDb.run(
      `INSERT INTO library_genres (name, song_count, album_count, synced_at) VALUES ('Electronic', 99, 9, 1), ('Typo Genre', 1, 1, 1)`,
    );
    const res = await call(autoToken(), 'list_genre_vocabulary', {});
    expect(JSON.parse(res.content[0]!.text)).toEqual({ genres: ['Tech House'] });
  });

  it('refuses a destructive tool even with confirm:true, and the song survives', async () => {
    seedSong('s1', 'Song');
    const res = await call(autoToken(), 'delete_song', { songId: 's1', confirm: true });
    expect(res.isError).toBe(true);
    expect(testDb.query('SELECT id FROM library_songs WHERE id = ?').get('s1')).not.toBeNull();
  });

  it('fills a catch-all-only song with a vocabulary genre, and reads back', async () => {
    seedSong('s1', 'Song', undefined, undefined, { genre: 'Electronic' });
    testDb.run(
      `INSERT INTO library_song_genres (song_id, genre, position) VALUES ('s1', 'Electronic', 0)`,
    );
    const res = await call(autoToken(), 'set_song_genre', {
      songId: 's1',
      genre: 'Tech House',
      mode: 'replace',
    });
    expect(res.isError).toBeUndefined();
    const stored = testDb
      .query<{ genre: string }, [string]>(
        'SELECT genre FROM library_song_genres WHERE song_id = ? ORDER BY position',
      )
      .all('s1');
    expect(stored.map((g) => g.genre)).toEqual(['Tech House']);
  });

  it('refuses to write for a token that has not earned auto-apply, and writes nothing (P6)', async () => {
    seedSong('s1', 'Song', undefined, undefined, { genre: 'Electronic' });
    testDb.run(
      `INSERT INTO library_song_genres (song_id, genre, position) VALUES ('s1', 'Electronic', 0)`,
    );
    const unearned = mintAgentToken(testDb, {
      userId: 'u1',
      name: 'new-model',
      scope: 'refiner:auto',
    }).token;
    const res = await call(unearned, 'set_song_genre', {
      songId: 's1',
      genre: 'Tech House',
      mode: 'replace',
    });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toContain('Auto-apply not earned: 0 of 0 judged proposals');
    expect(
      testDb
        .query<{ genre: string }, [string]>(
          'SELECT genre FROM library_song_genres WHERE song_id = ?',
        )
        .all('s1')
        .map((g) => g.genre),
    ).toEqual(['Electronic']);
    // Proposing is still open to it: that is how the record gets built.
    const tools = (await (await rpc(unearned, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string }> };
    };
    expect(tools.result.tools.map((t) => t.name)).toContain('flag_for_review');
  });

  it('refuses an invented genre, a song with a real genre, and an unknown key — writing nothing', async () => {
    seedSong('s1', 'Song', undefined, undefined, { genre: 'Electronic' });
    testDb.run(
      `INSERT INTO library_song_genres (song_id, genre, position) VALUES ('s1', 'Electronic', 0), ('s1', 'Techno', 1)`,
    );
    seedSong('s2', 'Other', 'p/s2.opus');
    const token = autoToken();
    const refusals = [
      await call(token, 'set_song_genre', { songId: 's2', genre: 'Psybient', mode: 'replace' }),
      await call(token, 'set_song_genre', { songId: 's1', genre: 'Tech House', mode: 'replace' }),
      await call(token, 'set_song_genre', {
        songId: 's2',
        genre: 'Tech House',
        mode: 'replace',
        force: true,
      }),
    ];
    for (const r of refusals) expect(r.isError).toBe(true);
    expect(testDb.query('SELECT 1 FROM library_genre_overrides').all()).toHaveLength(0);
  });

  it('stops at the daily budget', async () => {
    const { id, token } = mintAgentToken(testDb, {
      userId: 'u1',
      name: 'cron',
      scope: 'refiner:auto',
    });
    const now = Date.now();
    for (let i = 0; i < 200; i++) {
      testDb.run(
        `INSERT INTO audit_log (at, user_id, username, action) VALUES (?, 'u1', ?, 'song.genre')`,
        [now, `agent:${id}`],
      );
    }
    seedSong('s1', 'Song');
    const res = await call(token, 'set_song_genre', {
      songId: 's1',
      genre: 'Tech House',
      mode: 'replace',
    });
    expect(res.isError).toBe(true);
    expect(res.content[0]!.text).toContain('budget exhausted');
  });
});

/**
 * Lyrics tools. Curators were blind to lyrics entirely until `get_song_lyrics`,
 * and the only write path erased timing — so "the words are right, the clock is
 * wrong" had no remedy at all.
 */
describe('lyrics tools', () => {
  const ctx = (scope: 'refiner:read' | 'refiner:curate'): McpToolContext => ({
    db: testDb,
    identity: { tokenId: 't', userId: 'u1', scope },
    deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
    artistIdentity: { dataDir: undefined, runSync: undefined },
    songGenre: { musicDir },
    metadata: { musicDir },
    curation: {},
    acquisition: { getAddon: () => null, isAcquisitionEnabled: () => false, minMatchPct: 80 },
  });

  /** Seed a song of `durationSec` with an LRC whose last line is at `lastLineSec`. */
  function seedLyrics(opts: {
    durationSec: number;
    lastLineSec: number;
    matched?: number | null;
  }): void {
    seedSong('s-lyr', 'Luna tucumana');
    testDb.run(`UPDATE library_songs SET duration = ? WHERE id = 's-lyr'`, [opts.durationSec]);
    const mm = String(Math.floor(opts.lastLineSec / 60)).padStart(2, '0');
    const ss = String(opts.lastLineSec % 60).padStart(2, '0');
    testDb.run(
      `INSERT INTO library_lyrics
         (song_id, plain_text, synced_text, source, customized, updated_at, matched_duration)
       VALUES ('s-lyr', 'first line\nsecond line', ?, 'lrclib', 0, 1, ?)`,
      [`[00:05.00]first line\n[${mm}:${ss}.00]second line`, opts.matched ?? null],
    );
  }

  const call = async (
    scope: 'refiner:read' | 'refiner:curate',
    name: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>> => {
    const res = await dispatchTool(ctx(scope), name, args);
    return JSON.parse(res.content[0]!.text) as Record<string, unknown>;
  };

  it('registers both tools with the right access levels', () => {
    const read = MCP_TOOLS.find((t) => t.name === 'get_song_lyrics');
    const curate = MCP_TOOLS.find((t) => t.name === 'sync_song_lyrics');
    expect(read?.access).toBe('read');
    expect(curate?.access).toBe('curate');
    // Not destructive: it writes no text and 0 undoes it exactly.
    expect(curate?.destructive).toBeUndefined();
  });

  it('reports a row a listener could not otherwise judge', async () => {
    seedLyrics({ durationSec: 232, lastLineSec: 200, matched: 222 });
    const out = await call('refiner:read', 'get_song_lyrics', { songId: 's-lyr' });
    expect(out.synced).toBe(true);
    expect(out.lineCount).toBe(2);
    expect(out.offsetMs).toBe(0);
    // The source's recording is 10s shorter than this file's.
    expect(out.durationDeltaSec).toBe(-10);
    expect(out.overrunBySec).toBe(-32);
    expect(out.firstLines).toEqual(['[5s] first line', '[200s] second line']);
  });

  it('says a row was never verified rather than implying it is fine', async () => {
    seedLyrics({ durationSec: 232, lastLineSec: 200, matched: null });
    const out = await call('refiner:read', 'get_song_lyrics', { songId: 's-lyr' });
    expect(out.matchedDurationSec).toBeNull();
    expect(out.durationDeltaSec).toBeNull();
  });

  it('surfaces an LRC that outlasts the file — proof without the source', async () => {
    seedLyrics({ durationSec: 180, lastLineSec: 220, matched: null });
    const out = await call('refiner:read', 'get_song_lyrics', { songId: 's-lyr' });
    expect(out.overrunBySec).toBe(40);
  });

  it('reports no lyrics distinctly from an unknown song', async () => {
    seedSong('s-bare', 'Bare');
    expect((await call('refiner:read', 'get_song_lyrics', { songId: 's-bare' })).lyrics).toBeNull();
    expect((await call('refiner:read', 'get_song_lyrics', { songId: 'nope' })).error).toBe(
      'Song not found',
    );
  });

  it('applies an absolute offset and leaves the words alone', async () => {
    seedLyrics({ durationSec: 232, lastLineSec: 200 });
    const out = await call('refiner:curate', 'sync_song_lyrics', {
      songId: 's-lyr',
      offsetMs: 1_500,
    });
    expect(out).toMatchObject({ ok: true, offsetMs: 1_500, clamped: false });

    const after = await call('refiner:read', 'get_song_lyrics', { songId: 's-lyr' });
    expect(after.offsetMs).toBe(1_500);
    // Shifted at render time; the stored text is untouched, so the first line
    // simply reads later than the 5s it was written at.
    expect(after.firstLines).toEqual(['[6s] first line', '[201s] second line']);
    expect(after.plainPreview).toContain('first line');
  });

  it('is absolute, not a nudge — calling twice does not double', async () => {
    seedLyrics({ durationSec: 232, lastLineSec: 200 });
    await call('refiner:curate', 'sync_song_lyrics', { songId: 's-lyr', offsetMs: 1_000 });
    const out = await call('refiner:curate', 'sync_song_lyrics', {
      songId: 's-lyr',
      offsetMs: 1_000,
    });
    expect(out.offsetMs).toBe(1_000);
  });

  it('shows provenance: no recorded choice on an old row, and who re-timed it (#1676)', async () => {
    seedLyrics({ durationSec: 232, lastLineSec: 200 });
    const before = await call('refiner:read', 'get_song_lyrics', { songId: 's-lyr' });
    expect(before.provenance).toMatchObject({ choice: null, customizedBy: null, offsetBy: null });

    await call('refiner:curate', 'sync_song_lyrics', { songId: 's-lyr', offsetMs: 500 });
    const after = await call('refiner:read', 'get_song_lyrics', { songId: 's-lyr' });
    expect(after.provenance).toMatchObject({ offsetBy: { userId: 'u1' } });
  });

  it('clamps out of range and says so', async () => {
    seedLyrics({ durationSec: 232, lastLineSec: 200 });
    const out = await call('refiner:curate', 'sync_song_lyrics', {
      songId: 's-lyr',
      offsetMs: 500_000,
    });
    expect(out).toMatchObject({ offsetMs: 30_000, clamped: true });
  });

  describe('refetch_song_lyrics (#1205)', () => {
    const withSource = (result: LyricsResult | null) => {
      let calls = 0;
      const plugins = {
        hasCapability: () => true,
        getEnabledWithCapability: () => [
          {
            lyrics: {
              fetchLyrics: async () => {
                calls++;
                return result;
              },
            },
          },
        ],
      } as unknown as PluginRegistry;
      const refetch = async (songId: string) => {
        const res = await dispatchTool(
          { ...ctx('refiner:curate'), metadata: { musicDir, plugins } },
          'refetch_song_lyrics',
          { songId },
        );
        return JSON.parse(res.content[0]!.text) as Record<string, unknown>;
      };
      return { refetch, calls: () => calls };
    };

    it('replaces a wrong-take row and reports the before/after match', async () => {
      seedLyrics({ durationSec: 232, lastLineSec: 200, matched: 222 });
      const { refetch } = withSource({
        plain: 'right words',
        synced: null,
        source: 'lrclib',
        matchedDurationSec: 231,
      });
      const out = await refetch('s-lyr');
      expect(out).toMatchObject({
        ok: true,
        replaced: true,
        before: { durationDeltaSec: -10 },
        after: { durationDeltaSec: -1 },
      });
      expect(getLyrics(testDb, 's-lyr')?.plain).toBe('right words');
    });

    it('never discards a user edit', async () => {
      seedLyrics({ durationSec: 232, lastLineSec: 200 });
      testDb.run(`UPDATE library_lyrics SET customized = 1 WHERE song_id = 's-lyr'`);
      const { refetch, calls } = withSource({ plain: 'x', synced: null, source: 'lrclib' });
      expect((await refetch('s-lyr')).error).toBeDefined();
      expect(calls()).toBe(0);
    });

    it('keeps stored timed lyrics when the source only has untimed ones (#1672)', async () => {
      seedLyrics({ durationSec: 232, lastLineSec: 200, matched: 231 });
      const { refetch } = withSource({ plain: 'untimed', synced: null, source: 'lrclib' });
      const out = await refetch('s-lyr');
      expect(out).toMatchObject({ ok: true, replaced: false, before: { synced: true } });
      expect(out.reason).toContain('untimed');
      expect(getLyrics(testDb, 's-lyr')?.synced).toContain('[00:05.00]first line');
    });

    it('leaves the stored row alone on a miss, and says so', async () => {
      seedLyrics({ durationSec: 232, lastLineSec: 200, matched: 222 });
      const { refetch } = withSource(null);
      expect(await refetch('s-lyr')).toMatchObject({ ok: true, replaced: false });
      expect(getLyrics(testDb, 's-lyr')?.plain).toBe('first line\nsecond line');
    });
  });

  it('a curator re-time or re-fetch reaches open clients as lyrics.changed (#1666)', async () => {
    seedLyrics({ durationSec: 232, lastLineSec: 200, matched: 222 });
    libraryEvents.flush();
    const seen: StampedEvent[] = [];
    const off = libraryEvents.on((e) => seen.push(e));
    const ids = () => {
      libraryEvents.flush();
      const out = seen.flatMap((e) => (e.event.type === 'lyrics.changed' ? e.event.songIds : []));
      seen.length = 0;
      return out;
    };
    try {
      await call('refiner:curate', 'sync_song_lyrics', { songId: 's-lyr', offsetMs: 750 });
      expect(ids()).toEqual(['s-lyr']);
      const plugins = {
        hasCapability: () => true,
        getEnabledWithCapability: () => [
          {
            lyrics: {
              fetchLyrics: async () => ({
                plain: 'right words',
                synced: null,
                source: 'lrclib',
                matchedDurationSec: 231,
              }),
            },
          },
        ],
      } as unknown as PluginRegistry;
      await dispatchTool(
        { ...ctx('refiner:curate'), metadata: { musicDir, plugins } },
        'refetch_song_lyrics',
        { songId: 's-lyr' },
      );
      expect(ids()).toEqual(['s-lyr']);
    } finally {
      off();
    }
  });

  it('refuses a song with no lyrics, naming the fix', async () => {
    seedSong('s-bare', 'Bare');
    const out = await call('refiner:curate', 'sync_song_lyrics', {
      songId: 's-bare',
      offsetMs: 500,
    });
    expect(out.error).toContain('Fetch lyrics first');
  });

  it('rejects a non-numeric offset', async () => {
    seedLyrics({ durationSec: 232, lastLineSec: 200 });
    const out = await call('refiner:curate', 'sync_song_lyrics', {
      songId: 's-lyr',
      offsetMs: 'later',
    });
    expect(out.error).toContain('must be a number');
  });

  it('audit-logs the sync', async () => {
    seedLyrics({ durationSec: 232, lastLineSec: 200 });
    await call('refiner:curate', 'sync_song_lyrics', { songId: 's-lyr', offsetMs: -750 });
    const audit = testDb
      .query<{ action: string; target_id: string; detail: string }, []>(
        'SELECT action, target_id, detail FROM audit_log ORDER BY id DESC LIMIT 1',
      )
      .get();
    expect(audit?.action).toBe('song.lyrics');
    expect(audit?.target_id).toBe('s-lyr');
    expect(audit?.detail).toContain('-750');
  });

  it('will not let a read-only token re-time anything', async () => {
    const tool = MCP_TOOLS.find((t) => t.name === 'sync_song_lyrics')!;
    expect(checkToolAccess(tool, 'refiner:read', { songId: 's-lyr', offsetMs: 0 })).toContain(
      'read-only',
    );
  });
});

// #1521: one scoped re-bucket for the whole batch instead of a full scan.
describe('merge_artist re-buckets the merged names', () => {
  it('calls rebucket once with every raw name and the target, never runSync', async () => {
    const rebucket = mock(async (_names: string[]) => ({ songs: 0, albumIds: [], complete: true }));
    const runSync = mock(async () => {});
    const ctx: McpToolContext = {
      db: testDb,
      identity: { tokenId: 't', userId: 'u1', scope: 'refiner:curate' },
      deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
      artistIdentity: { rebucket, runSync },
      songGenre: { musicDir },
      metadata: { musicDir },
      curation: {},
      acquisition: { getAddon: () => null, isAcquisitionEnabled: () => false, minMatchPct: 80 },
    };
    await dispatchTool(ctx, 'merge_artist', {
      rawNames: ['Ke Personajes', 'Ke Personajes Oficial'],
      mergeInto: 'Ke Personaje',
      confirm: true,
    });
    expect(rebucket).toHaveBeenCalledTimes(1);
    expect(rebucket.mock.calls[0]![0].sort()).toEqual(
      ['Ke Personaje', 'Ke Personajes', 'Ke Personajes Oficial'].sort(),
    );
    expect(runSync).not.toHaveBeenCalled();
  });

  // A re-bucket that could not read a folder must not read as a finished rebuild.
  const ctxWith = (complete: boolean): McpToolContext => ({
    db: testDb,
    identity: { tokenId: 't', userId: 'u1', scope: 'refiner:curate' },
    deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
    artistIdentity: {
      rebucket: async () => ({ songs: 0, albumIds: [], complete }),
      runSync: async () => {},
    },
    songGenre: { musicDir },
    metadata: { musicDir },
    curation: {},
    acquisition: { getAddon: () => null, isAcquisitionEnabled: () => false, minMatchPct: 80 },
  });

  it.each([false, true])('merge_artist reports rebuilt: %p', async (complete) => {
    const res = await dispatchTool(ctxWith(complete), 'merge_artist', {
      rawNames: ['Ke Personajes Oficial'],
      mergeInto: 'Ke Personaje',
      confirm: true,
    });
    expect(res.isError).toBeUndefined();
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({ rebuilt: complete });
  });

  it.each([false, true])('keep_artist_whole reports rebuilt: %p', async (complete) => {
    const res = await dispatchTool(ctxWith(complete), 'keep_artist_whole', {
      rawName: 'AC/DC',
      confirm: true,
    });
    expect(res.isError).toBeUndefined();
    expect(JSON.parse(res.content[0]!.text)).toMatchObject({ kind: 'single', rebuilt: complete });
  });
});

describe('unattended runs: log, lock and revert (#1516 P2)', () => {
  beforeEach(() => {
    testDb.run('DELETE FROM agent_run_writes');
    testDb.run('DELETE FROM agent_runs');
    // The file shares one database, and these tests reuse song ids.
    testDb.run(`DELETE FROM library_song_genres WHERE song_id IN ('r1', 'r2')`);
    testDb.run(`DELETE FROM library_songs WHERE id IN ('r1', 'r2', 'f1', 'f2')`);
    testDb.run('DELETE FROM curation_flags');
    testDb.run('DELETE FROM library_genre_overrides');
    vocabulary();
  });

  // A genre write recounts `library_genres` from the rows that exist, and this
  // fixture has only the songs under test, so the vocabulary is put back before
  // each write (an unattended token may only write a genre 3+ songs carry).
  const vocabulary = () => {
    testDb.run('DELETE FROM library_genres');
    testDb.run(
      `INSERT INTO library_genres (name, song_count, album_count, synced_at)
       VALUES ('Tech House', 12, 3, 1), ('Afro House', 9, 2, 1)`,
    );
  };

  const call = async (token: string, name: string, args: Record<string, unknown>) =>
    (
      (await (await rpc(token, 'tools/call', { name, arguments: args })).json()) as {
        result: { content: Array<{ text: string }>; isError?: boolean };
      }
    ).result;
  const token = (scope: 'refiner:auto' | 'refiner:curate', name = 'cron') => {
    const minted = mintAgentToken(testDb, { userId: 'u1', name, scope });
    if (scope === 'refiner:auto') earnAutoApply(minted.id);
    return minted.token;
  };
  const catchAllSong = (id: string) => {
    seedSong(id, `Song ${id}`, undefined, undefined, { genre: 'Electronic' });
    testDb.run(
      `INSERT INTO library_song_genres (song_id, genre, position) VALUES (?, 'Electronic', 0)`,
      [id],
    );
  };
  const genresOf = (id: string) =>
    testDb
      .query<{ genre: string }, [string]>(
        'SELECT genre FROM library_song_genres WHERE song_id = ? ORDER BY position',
      )
      .all(id)
      .map((g) => g.genre);
  const setGenre = (t: string, songId: string, genre: string) => {
    vocabulary();
    return call(t, 'set_song_genre', { songId, genre, mode: 'replace' });
  };

  it('opens a run on the first write and logs what each write replaced and left', async () => {
    catchAllSong('r1');
    catchAllSong('r2');
    const t = token('refiner:auto');
    await setGenre(t, 'r1', 'Tech House');
    await setGenre(t, 'r2', 'Afro House');

    const runs = listAgentRuns(testDb);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ writes: 2, reverted: 0, endedAt: null });
    const log = getAgentRun(testDb, runs[0]!.id)!.log;
    expect(log.map((w) => [w.tool, w.targetId])).toEqual([
      ['set_song_genre', 'r1'],
      ['set_song_genre', 'r2'],
    ]);
    expect(log[0]!.before).toMatchObject({ genres: ['Electronic'], override: null });
    expect(log[0]!.after).toEqual({ genres: ['Tech House'] });
  });

  it('logs nothing for a refused write or a read, and nothing for an attended token', async () => {
    catchAllSong('r1');
    const auto = token('refiner:auto');
    const refused = await setGenre(auto, 'r1', 'Not A Vocabulary Genre');
    expect(refused.isError).toBe(true);
    await call(auto, 'search_library', { query: 'Song' });
    expect(testDb.query('SELECT COUNT(*) AS n FROM agent_run_writes').get()).toEqual({ n: 0 });

    await setGenre(token('refiner:curate', 'human'), 'r1', 'Tech House');
    expect(listAgentRuns(testDb).every((r) => r.writes === 0)).toBe(true);
  });

  it('refuses a second unattended token while a run is open, and lets it in once the run is idle', async () => {
    catchAllSong('r1');
    catchAllSong('r2');
    await setGenre(token('refiner:auto', 'first'), 'r1', 'Tech House');
    const second = token('refiner:auto', 'second');

    const blocked = await setGenre(second, 'r2', 'Afro House');
    expect(blocked.isError).toBe(true);
    expect(blocked.content[0]!.text).toContain('Another unattended run is in progress');
    expect(genresOf('r2')).toEqual(['Electronic']);

    testDb.run('UPDATE agent_runs SET last_at = ?', [Date.now() - RUN_IDLE_MS - 1]);
    const allowed = await setGenre(second, 'r2', 'Afro House');
    expect(allowed.isError).toBeUndefined();
    const runs = listAgentRuns(testDb);
    expect(runs).toHaveLength(2);
    expect(runs.filter((r) => r.endedAt === null)).toHaveLength(1);
  });

  it('reverts a run: the genre and the absence of an override come back', async () => {
    catchAllSong('r1');
    await setGenre(token('refiner:auto'), 'r1', 'Tech House');
    expect(genresOf('r1')).toEqual(['Tech House']);
    const runId = listAgentRuns(testDb)[0]!.id;

    const result = await revertAgentRun(testDb, {}, runId, 'u1');
    expect(result).toEqual({ reverted: 1, skipped: [] });
    expect(genresOf('r1')).toEqual(['Electronic']);
    expect(
      testDb
        .query(`SELECT 1 FROM library_genre_overrides WHERE scope = 'song' AND key = 'r1'`)
        .get(),
    ).toBeNull();
    expect(getAgentRun(testDb, runId)).toMatchObject({ reverted: 1, revertedBy: 'u1' });
    expect(getAgentRun(testDb, runId)!.endedAt).not.toBeNull();
  });

  it('never overwrites a later correction: a song a person changed since is skipped, with the reason', async () => {
    catchAllSong('r1');
    catchAllSong('r2');
    const auto = token('refiner:auto');
    await setGenre(auto, 'r1', 'Tech House');
    await setGenre(auto, 'r2', 'Tech House');
    // A curator corrects r2 after the run.
    await setGenre(token('refiner:curate', 'human'), 'r2', 'Afro House');
    const runId = listAgentRuns(testDb).find((r) => r.writes === 2)!.id;

    const result = (await revertAgentRun(testDb, {}, runId, 'u1'))!;
    expect(result.reverted).toBe(1);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0]).toMatchObject({ targetId: 'r2' });
    expect(result.skipped[0]!.reason).toContain('changed after the run');
    expect(genresOf('r1')).toEqual(['Electronic']);
    expect(genresOf('r2')).toEqual(['Afro House']);
    const log = getAgentRun(testDb, runId)!.log;
    expect(log.find((w) => w.targetId === 'r2')!.revertNote).toContain('Afro House');
  });

  it('a second revert undoes nothing more, and skips a deleted song', async () => {
    catchAllSong('r1');
    catchAllSong('r2');
    const auto = token('refiner:auto');
    await setGenre(auto, 'r1', 'Tech House');
    await setGenre(auto, 'r2', 'Tech House');
    testDb.run(`DELETE FROM library_songs WHERE id = 'r2'`);
    const runId = listAgentRuns(testDb)[0]!.id;

    const first = (await revertAgentRun(testDb, {}, runId, 'u1'))!;
    expect(first.reverted).toBe(1);
    expect(first.skipped[0]!.reason).toContain('no longer exists');
    const second = (await revertAgentRun(testDb, {}, runId, 'u1'))!;
    expect(second.reverted).toBe(0);
    expect(genresOf('r1')).toEqual(['Electronic']);
  });

  it('reverting closes the cards the run filed, and leaves one a person already resolved', async () => {
    seedSong('f1', 'Flagged');
    seedSong('f2', 'Flagged too');
    const auto = token('refiner:auto');
    const flag = (id: string) =>
      call(auto, 'flag_for_review', { targetKind: 'song', targetId: id, reason: 'unsure' });
    const a = JSON.parse((await flag('f1')).content[0]!.text) as { id: number };
    const b = JSON.parse((await flag('f2')).content[0]!.text) as { id: number };
    testDb.run('UPDATE curation_flags SET resolved_at = 5, resolved_by = ? WHERE id = ?', [
      'human',
      b.id,
    ]);
    const runId = listAgentRuns(testDb)[0]!.id;

    const result = (await revertAgentRun(testDb, {}, runId, 'u1'))!;
    expect(result.reverted).toBe(1);
    expect(result.skipped).toHaveLength(1);
    const rows = testDb
      .query<{ id: number; resolved_by: string }, []>(
        'SELECT id, resolved_by FROM curation_flags ORDER BY id',
      )
      .all();
    expect(rows.find((r) => r.id === a.id)!.resolved_by).toBe('run-revert:u1');
    expect(rows.find((r) => r.id === b.id)!.resolved_by).toBe('human');
  });

  it('answers null for a run that does not exist', async () => {
    expect(await revertAgentRun(testDb, {}, 'nope', 'u1')).toBeNull();
    expect(getAgentRun(testDb, 'nope')).toBeNull();
  });
});

describe('improve_song (#2032)', () => {
  const requests: TrackGetRequest[] = [];
  const ctx = (acquisition: Partial<McpToolContext['acquisition']> = {}): McpToolContext => ({
    db: testDb,
    identity: { tokenId: 't', userId: 'u1', scope: 'refiner:curate' },
    deletion: { musicDir, shareRescan: new ShareRescanScheduler(async () => {}) },
    artistIdentity: { dataDir: undefined, runSync: undefined },
    songGenre: { musicDir },
    metadata: { musicDir },
    curation: {},
    acquisition: {
      getAddon: () => null,
      isAcquisitionEnabled: () => true,
      minMatchPct: 80,
      requestTrackGet: (req) => {
        requests.push(req);
        testDb.run(
          `INSERT INTO acquisition_jobs (id, kind, method, state, stage, artist_name, album_title, display_title, created_at, updated_at)
           VALUES ('job-1', 'track-search', 'fixture-addon', 'active', 'resolving', ?, ?, ?, 1, 1)`,
          [req.artist, req.album ?? null, req.title],
        );
        return { status: 'accepted', jobId: 'job-1' };
      },
      ...acquisition,
    },
  });
  const call = async (c: McpToolContext, args: Record<string, unknown>) =>
    JSON.parse((await dispatchTool(c, 'improve_song', args)).content[0]!.text) as Record<
      string,
      unknown
    >;

  beforeEach(() => {
    requests.length = 0;
    testDb.run('DELETE FROM acquisition_jobs');
    testDb.run(
      `INSERT INTO library_albums (id, name, artist, artist_id, song_count, duration, synced_at)
       VALUES ('al-box', 'Box Natiruts', 'Natiruts', 'nat', 1, 0, 1)`,
    );
    testDb.run(
      `INSERT INTO library_songs (id, album_id, title, artist, artist_id, duration, path, synced_at)
       VALUES ('s-glam', 'al-box', 'Glamour Tropical', 'Natiruts', 'nat', 200, 'Natiruts/Box Natiruts/01.mp3', 1)`,
    );
  });

  it('is listed, and refuses without confirm: true', async () => {
    const { token } = mintAgentToken(testDb, { userId: 'u1', name: 'a' });
    const list = (await (await rpc(token, 'tools/list')).json()) as {
      result: { tools: Array<{ name: string }> };
    };
    expect(list.result.tools.map((t) => t.name)).toContain('improve_song');
    const body = (await (
      await rpc(token, 'tools/call', { name: 'improve_song', arguments: { songId: 's-glam' } })
    ).json()) as { result: { content: Array<{ text: string }>; isError?: boolean } };
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0]!.text).toContain('confirm');
    expect(requests).toHaveLength(0);
  });

  it("hunts the song's own artist, title and album, and audits it", async () => {
    expect(await call(ctx(), { songId: 's-glam', confirm: true })).toEqual({
      ok: true,
      outcome: 'started',
      jobId: 'job-1',
    });
    expect(requests).toEqual([
      { artist: 'Natiruts', title: 'Glamour Tropical', album: 'Box Natiruts', userId: 'u1' },
    ]);
    const audit = testDb
      .query<{ action: string; target_id: string; detail: string }, []>(
        'SELECT action, target_id, detail FROM audit_log',
      )
      .all();
    expect(audit).toEqual([
      {
        action: 'song.improve',
        target_id: 's-glam',
        detail: 'Natiruts — Glamour Tropical: started job=job-1 (via MCP agent)',
      },
    ]);
  });

  it('answers in-flight instead of hunting the same song twice', async () => {
    await call(ctx(), { songId: 's-glam', confirm: true });
    expect(await call(ctx(), { songId: 's-glam', confirm: true })).toEqual({
      ok: true,
      outcome: 'in-flight',
      jobId: 'job-1',
    });
    expect(requests).toHaveLength(1);
  });

  it('refuses with the kill-switch off, and for an unknown song, without hunting', async () => {
    expect(
      await call(ctx({ isAcquisitionEnabled: () => false }), { songId: 's-glam', confirm: true }),
    ).toEqual({ error: 'Acquisition is disabled on this server', reason: 'acquisition-disabled' });
    expect(await call(ctx(), { songId: 'nope', confirm: true })).toEqual({
      error: 'Song not found',
      reason: 'song-not-found',
    });
    expect(requests).toHaveLength(0);
  });

  it('says so when no source is registered', async () => {
    const none = ctx({ requestTrackGet: () => ({ status: 'no-addon' }) });
    expect(await call(none, { songId: 's-glam', confirm: true })).toEqual({
      error: 'No acquisition addon registered',
      reason: 'source-unavailable',
    });
  });
});
