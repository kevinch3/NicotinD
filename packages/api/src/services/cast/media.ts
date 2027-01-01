/** What a renderer is told to fetch: the track, its URLs and its DIDL-Lite card. */
import { networkInterfaces } from 'node:os';
import type { Database } from 'bun:sqlite';
import { buildItemElement, wrapDidl } from '@sonn-audio/node-upnp';
import type { Track } from '../playback-state.js';
import { getStreamingSettings } from '../streaming-settings.js';
import { mintCastToken } from './cast-token.js';
import { formatUpnpTime } from './renderer.js';

export type CastTrack = Track & { albumId?: string; suffix: string };

export function loadCastTrack(db: Database, songId: string): CastTrack | null {
  const row = db
    .query<
      {
        title: string;
        artist: string;
        album: string | null;
        album_id: string;
        cover_art: string | null;
        duration: number;
        suffix: string | null;
        path: string;
      },
      [string]
    >(
      `SELECT s.title, s.artist, a.name AS album, s.album_id, s.cover_art, s.duration,
              s.suffix, s.path
         FROM library_songs s LEFT JOIN library_albums a ON a.id = s.album_id
        WHERE s.id = ?`,
    )
    .get(songId);
  if (!row) return null;
  return {
    id: songId,
    title: row.title,
    artist: row.artist,
    album: row.album ?? undefined,
    albumId: row.album_id,
    coverArt: row.cover_art ?? undefined,
    duration: row.duration,
    suffix: (row.suffix || row.path.split('.').pop() || '').toLowerCase(),
  };
}

const MIME_BY_SUFFIX: Record<string, string[]> = {
  mp3: ['audio/mpeg', 'audio/mp3'],
  flac: ['audio/flac', 'audio/x-flac'],
  m4a: ['audio/mp4', 'audio/m4a', 'audio/x-m4a'],
  aac: ['audio/aac', 'audio/x-aac'],
  ogg: ['audio/ogg', 'application/ogg'],
  opus: ['audio/opus'],
  wav: ['audio/wav', 'audio/x-wav'],
};

/** Ogg is rare on renderers, so it needs to be claimed; the rest is assumed to play. */
const NEEDS_CLAIM = new Set(['ogg', 'opus']);

export interface StreamChoice {
  query: Record<string, string>;
  mime: string;
}

/**
 * The original file when the renderer can play it, an MP3 transcode otherwise.
 * `forced`: the server transcodes everything, into a format of its own choosing
 * unless the URL names one, so the original cannot be promised.
 */
export function chooseStream(suffix: string, sinks: string[] | null, forced = false): StreamChoice {
  const mimes = MIME_BY_SUFFIX[suffix] ?? [];
  const claimed = sinks && mimes.find((mime) => sinks.includes(mime));
  if (claimed && !forced) return { query: {}, mime: claimed };
  if (mimes[0] && !sinks && !forced && !NEEDS_CLAIM.has(suffix))
    return { query: {}, mime: mimes[0] };
  // `noOgg` forces the transcode of an Ogg source even with transcoding switched off.
  return { query: { format: 'mp3', noOgg: '1' }, mime: 'audio/mpeg' };
}

export interface CastMediaContext {
  db: Database;
  secret: string;
  userId: string;
  /** Origin (and path prefix) the renderer reaches this server on, no trailing slash. */
  baseUrl: string;
  sinks: string[] | null;
}

export function buildCastMedia(
  context: CastMediaContext,
  track: CastTrack,
): { url: string; didl: string } | null {
  const { db, secret, userId, baseUrl } = context;
  const link = (path: string, query: Record<string, string>) => {
    const token = mintCastToken(db, secret, userId, path);
    return token && `${baseUrl}${path}?${new URLSearchParams({ ...query, token })}`;
  };
  const { transcodeEnabled, forceTranscode } = getStreamingSettings(db);
  const choice = chooseStream(track.suffix, context.sinks, transcodeEnabled && forceTranscode);
  const url = link(`/api/stream/${encodeURIComponent(track.id)}`, choice.query);
  if (!url) return null;
  const cover = track.coverArt && link(`/api/cover/${encodeURIComponent(track.coverArt)}`, {});
  const didl = wrapDidl([
    buildItemElement({
      id: track.id,
      parentId: '0',
      title: track.title,
      artist: track.artist,
      album: track.album,
      albumArtUri: cover || undefined,
      resources: [
        {
          url,
          protocolInfo: `http-get:*:${choice.mime}:*`,
          duration: track.duration ? formatUpnpTime(track.duration) : undefined,
        },
      ],
    }),
  ]);
  return { url, didl };
}

export interface LocalAddress {
  address: string;
  netmask: string;
}

function toInt(ip: string): number {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

/** The address of ours on the renderer's subnet, else the first external one. */
export function pickLocalAddress(rendererHost: string, addresses: LocalAddress[]): string | null {
  const target = toInt(rendererHost);
  const sameSubnet = addresses.find(({ address, netmask }) => {
    const mask = toInt(netmask);
    return (toInt(address) & mask) === (target & mask);
  });
  return (sameSubnet ?? addresses[0])?.address ?? null;
}

export function localAddresses(): LocalAddress[] {
  return Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((entry) => entry.family === 'IPv4' && !entry.internal);
}
