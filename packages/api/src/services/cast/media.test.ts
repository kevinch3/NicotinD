import { describe, expect, it } from 'bun:test';
import { chooseStream, pickLocalAddress } from './media.js';
import { readCastSettings } from './start.js';

describe('chooseStream', () => {
  it('sends the original when the renderer claims the format', () => {
    expect(chooseStream('flac', ['audio/x-flac'])).toEqual({ query: {}, mime: 'audio/x-flac' });
  });

  it('transcodes what the renderer does not claim', () => {
    expect(chooseStream('flac', ['audio/mpeg']).mime).toBe('audio/mpeg');
    expect(chooseStream('opus', ['audio/ogg']).query).toEqual({ format: 'mp3', noOgg: '1' });
  });

  it('trusts a silent renderer with everything but Ogg', () => {
    expect(chooseStream('mp3', null).query).toEqual({});
    expect(chooseStream('ogg', null).query).toEqual({ format: 'mp3', noOgg: '1' });
  });
});

describe('pickLocalAddress', () => {
  const addresses = [
    { address: '198.51.100.2', netmask: '255.255.255.0' },
    { address: '192.0.2.10', netmask: '255.255.255.0' },
  ];

  it('prefers the renderer subnet, else the first address', () => {
    expect(pickLocalAddress('192.0.2.50', addresses)).toBe('192.0.2.10');
    expect(pickLocalAddress('203.0.113.5', addresses)).toBe('198.51.100.2');
    expect(pickLocalAddress('203.0.113.5', [])).toBeNull();
  });
});

describe('readCastSettings', () => {
  it('is off unless enabled', () => {
    expect(readCastSettings({})).toBeNull();
  });

  it('reads devices and the base URL', () => {
    expect(
      readCastSettings({
        NICOTIND_CAST_ENABLED: 'true',
        NICOTIND_CAST_DEVICES: ' 192.0.2.5 , http://192.0.2.6/d.xml,',
        NICOTIND_CAST_BASE_URL: 'http://nas:8484/',
      }),
    ).toEqual({
      discovery: true,
      manual: ['192.0.2.5', 'http://192.0.2.6/d.xml'],
      baseUrl: 'http://nas:8484',
    });
  });
});

describe('chooseStream with forced transcoding', () => {
  it('asks for MP3 by name, so the server cannot answer with another format', () => {
    expect(chooseStream('mp3', ['audio/mpeg'], true)).toEqual({
      query: { format: 'mp3', noOgg: '1' },
      mime: 'audio/mpeg',
    });
  });
});
