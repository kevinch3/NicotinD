/**
 * One UPnP AV MediaRenderer, as the cast controller sees it. Discovery, DIDL,
 * play/pause/stop and volume come from `@sonn-audio/node-upnp`; only what its
 * control point lacks (Seek, GetPositionInfo, GetTransportInfo) is sent here,
 * through the same library's SOAP helpers.
 */
import { createHash } from 'node:crypto';
import {
  DlnaControlPoint,
  buildSoapRequest,
  discoverDlnaDevices,
  extractTag,
  parseSinkContentTypes,
} from '@sonn-audio/node-upnp';

const AV_TRANSPORT = 'urn:schemas-upnp-org:service:AVTransport:1';
const REQUEST_TIMEOUT_MS = 2500;
const DISCOVERY_TIMEOUT_MS = 3000;

export type TransportState = 'playing' | 'paused' | 'stopped' | 'transitioning';

export interface RendererStatus {
  state: TransportState;
  /** Seconds; absent when the renderer did not answer the position request. */
  position?: number;
  /** Seconds; 0 when the renderer does not say. */
  duration: number;
}

export interface Renderer {
  readonly id: string;
  readonly name: string;
  /** The renderer's address, for choosing the URL it can reach us on. */
  readonly host: string;
  /** Load a stream and start it. */
  play(url: string, didl: string): Promise<boolean>;
  resume(): Promise<boolean>;
  pause(): Promise<boolean>;
  stop(): Promise<boolean>;
  seek(seconds: number): Promise<boolean>;
  setVolume(percent: number): Promise<boolean>;
  /** 0 to 100; `null` when the renderer does not say. */
  volume(): Promise<number | null>;
  /** `null` when the renderer does not answer. */
  status(): Promise<RendererStatus | null>;
  /** MIME types the renderer says it plays, `null` when it says nothing. */
  sinkTypes(): Promise<string[] | null>;
  dispose(): void;
}

export interface RendererEndpoint {
  id: string;
  name: string;
  controlUrl: string;
  renderingControlUrl?: string;
  connectionManagerUrl?: string;
}

export function rendererId(unique: string): string {
  return `upnp-${createHash('sha1').update(unique).digest('hex').slice(0, 16)}`;
}

export function formatUpnpTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(total / 3600)}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}

/** `H:MM:SS(.fraction)` to seconds; 0 for `NOT_IMPLEMENTED` and the like. */
export function parseUpnpTime(value: string | null): number {
  const match = /^(\d+):(\d{2}):(\d{2})(\.\d+)?$/.exec(value ?? '');
  if (!match) return 0;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4] ?? 0);
}

const TRANSPORT_STATES: Record<string, TransportState> = {
  PLAYING: 'playing',
  PAUSED_PLAYBACK: 'paused',
  STOPPED: 'stopped',
  NO_MEDIA_PRESENT: 'stopped',
  TRANSITIONING: 'transitioning',
};

export class UpnpRenderer implements Renderer {
  readonly id: string;
  readonly name: string;
  readonly host: string;
  private readonly control: DlnaControlPoint;
  private sinks: string[] | null | undefined;

  constructor(private readonly endpoint: RendererEndpoint) {
    this.id = endpoint.id;
    this.name = endpoint.name;
    this.host = new URL(endpoint.controlUrl).hostname;
    this.control = new DlnaControlPoint({
      controlUrl: endpoint.controlUrl,
      renderingControlUrl: endpoint.renderingControlUrl,
    });
  }

  get controlUrl(): string {
    return this.endpoint.controlUrl;
  }

  play(url: string, didl: string) {
    return this.control.setUri(url, didl);
  }

  resume() {
    return this.control.play();
  }

  pause() {
    return this.control.pause();
  }

  stop() {
    return this.control.stop();
  }

  setVolume(percent: number) {
    return this.control.setVolume(percent);
  }

  async volume() {
    const url = this.endpoint.renderingControlUrl;
    if (!url) return null;
    const reply = await this.soap(
      url,
      'urn:schemas-upnp-org:service:RenderingControl:1',
      'GetVolume',
      { Channel: 'Master' },
    );
    const value = reply && extractTag(reply, 'CurrentVolume');
    return value ? Number(value) : null;
  }

  async seek(seconds: number) {
    const reply = await this.soap(this.endpoint.controlUrl, AV_TRANSPORT, 'Seek', {
      Unit: 'REL_TIME',
      Target: formatUpnpTime(seconds),
    });
    return reply !== null;
  }

  async status(): Promise<RendererStatus | null> {
    const url = this.endpoint.controlUrl;
    const transport = await this.soap(url, AV_TRANSPORT, 'GetTransportInfo');
    if (transport === null) return null;
    const state = TRANSPORT_STATES[extractTag(transport, 'CurrentTransportState') ?? ''];
    if (!state) return null;
    const position = await this.soap(url, AV_TRANSPORT, 'GetPositionInfo');
    if (position === null) return { state, duration: 0 };
    return {
      state,
      position: parseUpnpTime(extractTag(position, 'RelTime')),
      duration: parseUpnpTime(extractTag(position, 'TrackDuration')),
    };
  }

  async sinkTypes(): Promise<string[] | null> {
    if (this.sinks !== undefined) return this.sinks;
    const url = this.endpoint.connectionManagerUrl;
    if (!url) return (this.sinks = null);
    const reply = await this.soap(
      url,
      'urn:schemas-upnp-org:service:ConnectionManager:1',
      'GetProtocolInfo',
      {},
      null,
    );
    if (reply === null) return null;
    return (this.sinks = parseSinkContentTypes(reply));
  }

  dispose() {
    this.control.dispose();
  }

  private async soap(
    url: string,
    service: string,
    action: string,
    args: Record<string, string> = {},
    instanceId: number | null = 0,
  ): Promise<string | null> {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/xml; charset="utf-8"',
          SOAPAction: `"${service}#${action}"`,
        },
        body: buildSoapRequest(service, action, args, { instanceId }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const text = await response.text();
      return response.ok ? text : null;
    } catch {
      return null;
    }
  }
}

/** The endpoints a device description names, or `null` when it is not a renderer. */
export function parseDescription(xml: string, location: string): RendererEndpoint | null {
  const base = new URL(extractTag(xml, 'URLBase') || location, location);
  const controls = new Map<string, string>();
  for (const [, block = ''] of xml.matchAll(/<service>([\s\S]*?)<\/service>/gi)) {
    const type = /:service:(\w+):/.exec(extractTag(block, 'serviceType') ?? '')?.[1];
    const control = extractTag(block, 'controlURL');
    if (type && control) controls.set(type, new URL(control, base).toString());
  }
  const controlUrl = controls.get('AVTransport');
  if (!controlUrl) return null;
  return {
    id: rendererId(extractTag(xml, 'UDN') || location),
    name: extractTag(xml, 'friendlyName') || new URL(location).hostname,
    controlUrl,
    renderingControlUrl: controls.get('RenderingControl'),
    connectionManagerUrl: controls.get('ConnectionManager'),
  };
}

async function describe(location: string): Promise<RendererEndpoint | null> {
  try {
    const response = await fetch(location, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) return null;
    return parseDescription(await response.text(), location);
  } catch {
    return null;
  }
}

export interface FindOptions {
  /** SSDP multicast search of the local network. */
  discovery: boolean;
  /** Hand-configured renderers: a description URL, or a host to ask by unicast. */
  manual: string[];
}

export async function findRenderers(options: FindOptions): Promise<RendererEndpoint[]> {
  const hosts = options.manual.filter((entry) => !/^https?:\/\//i.test(entry));
  const locations = options.manual.filter((entry) => /^https?:\/\//i.test(entry));
  const scans = [
    ...(options.discovery ? [discoverDlnaDevices({ timeoutMs: DISCOVERY_TIMEOUT_MS })] : []),
    ...hosts.map((host) => discoverDlnaDevices({ host, timeoutMs: DISCOVERY_TIMEOUT_MS })),
  ];
  for (const result of await Promise.allSettled(scans)) {
    if (result.status !== 'fulfilled') continue;
    for (const device of result.value) if (device.location) locations.push(device.location);
  }
  const described = await Promise.all([...new Set(locations)].map(describe));
  const byId = new Map<string, RendererEndpoint>();
  for (const endpoint of described) if (endpoint) byId.set(endpoint.id, endpoint);
  return [...byId.values()];
}
