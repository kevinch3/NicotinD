/** Reads the cast settings from the environment and runs the controller. Off by default. */
import type { Database } from 'bun:sqlite';
import { createLogger } from '@nicotind/core';
import { playbackRegistry } from '../playback-registry.js';
import { CastController } from './controller.js';
import { localAddresses, pickLocalAddress } from './media.js';
import { findRenderers, UpnpRenderer } from './renderer.js';

const log = createLogger('cast');

const POLL_MS = 2000;
const SCAN_MS = 60_000;
/** Scans a renderer may miss (SSDP is lossy) before it leaves the list. */
const MISSED_SCANS = 3;

export interface CastSettings {
  discovery: boolean;
  manual: string[];
  /** `null`: derive from our own address on the renderer's subnet. */
  baseUrl: string | null;
}

export function readCastSettings(env: Record<string, string | undefined>): CastSettings | null {
  const on = (value: string | undefined) => /^(1|true|yes|on)$/i.test(value ?? '');
  if (!on(env['NICOTIND_CAST_ENABLED'])) return null;
  return {
    discovery: env['NICOTIND_CAST_DISCOVERY'] ? on(env['NICOTIND_CAST_DISCOVERY']) : true,
    manual: (env['NICOTIND_CAST_DEVICES'] ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean),
    baseUrl: env['NICOTIND_CAST_BASE_URL']?.trim().replace(/\/+$/, '') || null,
  };
}

export function startCast(options: {
  db: Database;
  secret: string;
  port: number;
  settings?: CastSettings | null;
}): { stop: () => void } | null {
  const settings = options.settings ?? readCastSettings(process.env);
  if (!settings) return null;

  const controller = new CastController({
    db: options.db,
    secret: options.secret,
    baseUrl: (host) =>
      settings.baseUrl ??
      `http://${pickLocalAddress(host, localAddresses()) ?? '127.0.0.1'}:${options.port}`,
  });
  playbackRegistry.onCreate((userId, manager) => controller.attach(userId, manager));

  const known = new Map<string, { renderer: UpnpRenderer; missed: number }>();
  const scan = async () => {
    const found = await findRenderers(settings);
    for (const entry of known.values()) entry.missed++;
    for (const endpoint of found) {
      const existing = known.get(endpoint.id);
      if (existing?.renderer.controlUrl === endpoint.controlUrl) existing.missed = 0;
      else {
        log.info({ name: endpoint.name, url: endpoint.controlUrl }, 'UPnP renderer found');
        existing?.renderer.dispose();
        known.set(endpoint.id, { renderer: new UpnpRenderer(endpoint), missed: 0 });
      }
    }
    for (const [id, entry] of known) {
      if (entry.missed < MISSED_SCANS) continue;
      entry.renderer.dispose();
      known.delete(id);
    }
    controller.setRenderers([...known.values()].map((entry) => entry.renderer));
  };

  let scanning = false;
  const safeScan = () => {
    if (scanning) return;
    scanning = true;
    void scan()
      .catch((err) => log.warn({ err }, 'renderer scan failed'))
      .finally(() => (scanning = false));
  };
  safeScan();
  const timers = [
    setInterval(safeScan, SCAN_MS),
    setInterval(() => void controller.tick(), POLL_MS),
  ];
  for (const timer of timers) timer.unref?.();
  log.info(
    { discovery: settings.discovery, manual: settings.manual.length, baseUrl: settings.baseUrl },
    'UPnP casting enabled',
  );
  return { stop: () => timers.forEach(clearInterval) };
}
