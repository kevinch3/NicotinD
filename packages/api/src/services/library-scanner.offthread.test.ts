import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'bun:test';
import { buildLibrary, buildLibraryOffThread, type ScannedTrack } from './library-scanner.js';

function library(n: number): ScannedTrack[] {
  return Array.from({ length: n }, (_, i) => ({
    relPath: `Artist ${i % 900}/Album ${i % 1800}/${i}.opus`,
    size: 1000 + i,
    mtimeMs: Date.parse('2026-01-01T00:00:00Z'),
    suffix: 'opus',
    contentType: 'audio/ogg',
    duration: 200,
    bitRate: 128,
    artist: `Artist ${i % 900}${i % 5 === 0 ? ` feat. Guest ${i % 50}` : ''}`,
    albumArtist: `Artist ${i % 900}`,
    album: `Album ${i % 1800}`,
    title: `Song ${i}`,
    track: (i % 12) + 1,
    genre: ['Rock', 'Indie'],
  }));
}

/** The longest a 10 ms timer waited while `work` ran. */
async function maxTimerGapDuring(work: () => Promise<void>): Promise<number> {
  let last = performance.now();
  let maxGap = 0;
  const tick = setInterval(() => {
    const now = performance.now();
    maxGap = Math.max(maxGap, now - last);
    last = now;
  }, 10);
  try {
    await work();
    // One more tick, or a synchronous build ends before any tick records its gap.
    await new Promise((r) => setTimeout(r, 30));
  } finally {
    clearInterval(tick);
  }
  return maxGap;
}

describe('a full scan builds the library off the event loop (#1313)', () => {
  it('returns exactly what the inline build returns', async () => {
    const tracks = library(300);
    expect(await buildLibraryOffThread([tracks])).toEqual(buildLibrary(tracks));
  });

  // The authority crosses postMessage; a curator's split (a Map) must survive the
  // clone, or scanFull — the path the identity route runs — drops it (#1520).
  it('carries a user split decision across the worker boundary', async () => {
    const tracks = [{ ...library(1)[0]!, artist: 'Gordo/Feid', albumArtist: 'Gordo/Feid' }];
    const authority = {
      confirmedArtists: new Set<string>(),
      canonicalWhole: new Set<string>(),
      aliases: new Map<string, string>(),
      explicitSplits: new Map([['gordo/feid', ['Gordo', 'Feid']]]),
    };
    const args = [tracks, undefined, undefined, authority] as const;
    const offThread = await buildLibraryOffThread([...args]);
    expect(offThread).toEqual(buildLibrary(...args));
    expect(offThread.artists.find((a) => a.name === 'Gordo/Feid')?.splitCompound).toBe(true);
  });

  // A fold is decided inside the build and applied by it; the record of it has to
  // come back too, because the dry run reads it from the preview build.
  it('carries an album fold across the worker boundary', async () => {
    const [one, two, three] = library(3);
    const album = { albumArtist: undefined, album: 'Vicentico 5' };
    const tracks = [
      { ...one!, ...album, artist: 'Vicentico', track: 1 },
      { ...two!, ...album, artist: 'Vicentico', track: 3 },
      { ...three!, ...album, artist: 'Vicentico & Valeria Bertuccelli', track: 2 },
    ];
    const offThread = await buildLibraryOffThread([tracks]);
    expect(offThread).toEqual(buildLibrary(tracks));
    expect(offThread.albums).toHaveLength(1);
    expect(offThread.albumFolds).toHaveLength(1);
  });

  it('keeps the event loop responsive while a whole library builds', async () => {
    // 10k tracks: ~350 ms inline, without cloning a whole-library heap into a
    // worker inside a shared test process.
    const tracks = library(10_000);

    // The bar is the inline build measured beside it, not a fixed number of ms: a
    // shared runner can delay a 10 ms timer by itself (#1606), and that load slows
    // the inline build as well. A build on the event loop blocks for its own whole
    // length, so it can never come in under half of itself. Noise can, once, which
    // is why a later attempt may pass and a real regression fails all of them.
    const attempts: { inline: number; offThread: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const inline = await maxTimerGapDuring(async () => {
        expect(buildLibrary(tracks).songs).toHaveLength(10_000);
      });
      const offThread = await maxTimerGapDuring(async () => {
        expect((await buildLibraryOffThread([tracks])).songs).toHaveLength(10_000);
      });
      attempts.push({ inline, offThread });
      if (offThread < inline / 2) return;
    }
    throw new Error(`the build blocked the event loop: ${JSON.stringify(attempts)}`);
  }, 60_000);

  it('falls back to the inline build when the worker fails', async () => {
    const tracks = library(50);
    // A worker that loads and then throws, not one terminated mid-boot: an
    // uncloneable input used to throw from postMessage while the worker was
    // still starting, and CI's bun crashed shortly after, twice (#1399).
    const failing = URL.createObjectURL(
      new Blob(["self.onmessage = () => { throw new Error('boom'); };"], {
        type: 'application/typescript',
      }),
    );
    expect(await buildLibraryOffThread([tracks], failing)).toEqual(buildLibrary(tracks));
  });

  it('scanFull uses the worker build', () => {
    const src = readFileSync(join(import.meta.dir, 'library-scanner.ts'), 'utf8');
    const scanFull = src.slice(
      src.indexOf('async scanFull()'),
      src.indexOf('private canonicalByAlbum'),
    );
    expect(scanFull).toContain('await buildLibraryOffThread(');
    expect(scanFull).not.toMatch(/[^.\w]buildLibrary\(/);
  });
});
