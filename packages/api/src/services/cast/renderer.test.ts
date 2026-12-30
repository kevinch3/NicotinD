import { afterAll, beforeEach, describe, expect, it } from 'bun:test';
import {
  findRenderers,
  formatUpnpTime,
  parseDescription,
  parseUpnpTime,
  UpnpRenderer,
} from './renderer.js';

const DESCRIPTION = `<?xml version="1.0"?>
<root xmlns="urn:schemas-upnp-org:device-1-0"><device>
<friendlyName>Test Speaker</friendlyName><UDN>uuid:test-1</UDN><serviceList>
<service><serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType><controlURL>/avt</controlURL></service>
<service><serviceType>urn:schemas-upnp-org:service:RenderingControl:1</serviceType><controlURL>/rc</controlURL></service>
<service><serviceType>urn:schemas-upnp-org:service:ConnectionManager:1</serviceType><controlURL>/cm</controlURL></service>
</serviceList></device></root>`;

const calls: { action: string; body: string }[] = [];

/** A MediaRenderer as far as SOAP goes: records each action and answers it. */
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    if (request.method === 'GET') return new Response(DESCRIPTION);
    const action = request.headers.get('soapaction')!.split('#')[1]!.replace('"', '');
    calls.push({ action, body: await request.text() });
    const replies: Record<string, string> = {
      GetTransportInfo: '<CurrentTransportState>PAUSED_PLAYBACK</CurrentTransportState>',
      GetPositionInfo: '<TrackDuration>0:03:20</TrackDuration><RelTime>0:01:05</RelTime>',
      GetVolume: '<CurrentVolume>35</CurrentVolume>',
      GetProtocolInfo: '<Sink>http-get:*:audio/mpeg:*,http-get:*:audio/flac:*</Sink>',
    };
    return new Response(`<s:Envelope><s:Body>${replies[action] ?? ''}</s:Body></s:Envelope>`);
  },
});
const location = `http://127.0.0.1:${server.port}/desc.xml`;

afterAll(() => void server.stop(true));
beforeEach(() => (calls.length = 0));

describe('UPnP times', () => {
  it('formats and parses H:MM:SS', () => {
    expect(formatUpnpTime(3725.9)).toBe('1:02:05');
    expect(parseUpnpTime('1:02:05.500')).toBe(3725.5);
    expect(parseUpnpTime('NOT_IMPLEMENTED')).toBe(0);
  });
});

describe('device description', () => {
  it('ignores a device without AVTransport', () => {
    expect(parseDescription('<root><device/></root>', location)).toBeNull();
  });

  it('is read from a hand-configured URL', async () => {
    const [found] = await findRenderers({ discovery: false, manual: [location] });
    expect(found).toMatchObject({
      name: 'Test Speaker',
      controlUrl: `http://127.0.0.1:${server.port}/avt`,
      renderingControlUrl: `http://127.0.0.1:${server.port}/rc`,
    });
  });
});

describe('UpnpRenderer', () => {
  const renderer = async () => {
    const [endpoint] = await findRenderers({ discovery: false, manual: [location] });
    return new UpnpRenderer(endpoint!);
  };

  it('sends the URI before playing', async () => {
    const r = await renderer();
    expect(await r.play('http://nas/api/stream/1?token=t&x=1', '<DIDL-Lite/>')).toBe(true);
    expect(calls.map((c) => c.action)).toEqual(['Stop', 'SetAVTransportURI', 'Play']);
    expect(calls[1]!.body).toContain('token=t&amp;x=1');
  });

  it('seeks, pauses and sets the volume', async () => {
    const r = await renderer();
    await r.seek(65);
    await r.pause();
    await r.setVolume(40);
    expect(calls.map((c) => c.action)).toEqual(['Seek', 'Pause', 'SetVolume']);
    expect(calls[0]!.body).toContain('<Target>0:01:05</Target>');
    expect(calls[2]!.body).toContain('<DesiredVolume>40</DesiredVolume>');
  });

  it('reads the transport state and the accepted formats', async () => {
    const r = await renderer();
    expect(await r.status()).toEqual({ state: 'paused', position: 65, duration: 200 });
    expect(await r.sinkTypes()).toEqual(['audio/mpeg', 'audio/flac']);
    expect(await r.volume()).toBe(35);
  });
});

describe('UpnpRenderer without a position', () => {
  it('does not report zero when the position request fails', async () => {
    const failing = Bun.serve({
      port: 0,
      async fetch(request) {
        if (request.headers.get('soapaction')!.includes('GetPositionInfo'))
          return new Response('', { status: 500 });
        return new Response('<CurrentTransportState>PLAYING</CurrentTransportState>');
      },
    });
    const r = new UpnpRenderer({
      id: 'x',
      name: 'x',
      controlUrl: `http://127.0.0.1:${failing.port}/avt`,
    });
    const status = await r.status();
    void failing.stop(true);
    expect(status).toEqual({ state: 'playing', duration: 0 });
  });
});
