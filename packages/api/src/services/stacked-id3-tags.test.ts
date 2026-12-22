import { describe, expect, it } from 'bun:test';
import { parseBuffer } from 'music-metadata';
import { artistFieldsFromParse } from './library-scanner.js';

type Frames = Record<string, string>;

function id3v24(frames: Frames): Buffer {
  const body = Buffer.concat(
    Object.entries(frames).map(([id, text]) => {
      const value = Buffer.from(`\u0003${text}`, 'utf8');
      return Buffer.concat([Buffer.from(id), Buffer.from([0, 0, 0, value.length, 0, 0]), value]);
    }),
  );
  return Buffer.concat([Buffer.from('ID3'), Buffer.from([4, 0, 0, 0, 0, 0, body.length]), body]);
}

// One silent MPEG-1 Layer III frame header (128 kbps, 44.1 kHz) per 417 bytes.
const audio = Buffer.concat(
  Array.from({ length: 8 }, () => {
    const frame = Buffer.alloc(417);
    frame.set([0xff, 0xfb, 0x90, 0x00]);
    return frame;
  }),
);

async function read(...tags: Frames[]) {
  const file = Buffer.concat([...tags.map(id3v24), audio]);
  const { common, format } = await parseBuffer(file, { mimeType: 'audio/mpeg' });
  return { common, credit: artistFieldsFromParse(common, format) };
}

describe('an MP3 with two stacked ID3v2 tags', () => {
  it('takes the credit from the last tag instead of merging both into a list', async () => {
    const { credit } = await read({ TPE1: 'Old Name' }, { TPE1: 'New Name' });
    expect(credit).toEqual({ artist: 'New Name' });
  });

  it('keeps a field only the earlier tag has', async () => {
    const { common } = await read({ TPE1: 'Old Name', TALB: 'Album' }, { TPE1: 'New Name' });
    expect(common.album).toBe('Album');
  });

  it('still reads a list held in one tag', async () => {
    const { credit } = await read({ TPE1: 'Ann\u0000Bob' });
    expect(credit).toEqual({ artist: 'Ann', artistList: ['Ann', 'Bob'] });
  });
});
