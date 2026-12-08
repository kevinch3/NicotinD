/**
 * Integration tests for LibraryOrganizer against real fs + real ID3 reads/writes.
 *
 * Each test seeds a synthetic MP3 (copy of the silence.mp3 fixture, retagged
 * via node-id3) into a temp staging dir, then runs the organizer and asserts
 * the resulting destination path.
 *
 * Regenerate the silence fixture with:
 *   ffmpeg -f lavfi -i 'anullsrc=channel_layout=mono:sample_rate=22050' \
 *     -t 0.1 -b:a 32k -id3v2_version 3 packages/api/test-fixtures/silence.mp3
 */
import { describe, expect, it, afterEach, mock } from 'bun:test';
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  rmSync,
  existsSync,
  writeFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import nodeId3 from 'node-id3';
import { readAudioTags } from './audio-tags.js';
import {
  fingerprintMarkerIsCurrent,
  LibraryOrganizer,
  UNLINKED_FINGERPRINT_RECHECK_MS,
} from './library-organizer.js';
import type { AcoustIdLookup, AcoustIdResult } from './acoustid-lookup.js';
import { ffmpegAvailable } from './transcode.js';

/** Generate a tagged FLAC via ffmpeg (lossless source for the transcode hook). */
function seedFlac(dir: string, relPath: string, tags: SeedTags): string {
  return seedAudio(dir, relPath, tags, 'flac');
}

/** Generate a tagged audio file via ffmpeg with the given codec. */
function seedAudio(
  dir: string,
  relPath: string,
  tags: SeedTags,
  codec: 'flac' | 'alac' | 'aac',
): string {
  const dest = join(dir, relPath);
  mkdirSync(dirname(dest), { recursive: true });
  const meta: string[] = [];
  if (tags.artist) meta.push('-metadata', `ARTIST=${tags.artist}`);
  if (tags.album) meta.push('-metadata', `ALBUM=${tags.album}`);
  if (tags.title) meta.push('-metadata', `TITLE=${tags.title}`);
  if (tags.trackNumber !== undefined) meta.push('-metadata', `track=${tags.trackNumber}`);
  if (tags.disc) meta.push('-metadata', `disc=${tags.disc}`);
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'anullsrc=channel_layout=mono:sample_rate=22050',
      '-t',
      '0.3',
      '-c:a',
      codec,
      ...meta,
      dest,
    ],
    { stdio: 'ignore' },
  );
  return dest;
}

const FIXTURE = fileURLToPath(new URL('../../test-fixtures/silence.mp3', import.meta.url));

interface SeedTags {
  artist?: string;
  album?: string;
  title?: string;
  albumArtist?: string;
  trackNumber?: number;
  compilation?: boolean;
  /** ID3 TPOS, e.g. `2/2` or a bare `2`. */
  disc?: string;
}

function seed(dir: string, relPath: string, tags: SeedTags): string {
  const dest = join(dir, relPath);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(FIXTURE, dest);
  const id3: Record<string, string> = {};
  if (tags.artist) id3.artist = tags.artist;
  if (tags.album) id3.album = tags.album;
  if (tags.title) id3.title = tags.title;
  if (tags.albumArtist) id3.performerInfo = tags.albumArtist;
  if (tags.trackNumber !== undefined) id3.trackNumber = String(tags.trackNumber);
  if (tags.compilation) id3.partOfCompilation = '1';
  if (tags.disc) id3.partOfSet = tags.disc;
  nodeId3.update(id3, dest);
  return dest;
}

/** Every file under `root` as `relpath -> size:mtimeMs`, so a dry run's no-op is provable. */
function snapshotTree(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string, prefix: string) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full, `${prefix}${name}/`);
      else out[`${prefix}${name}`] = `${st.size}:${st.mtimeMs}`;
    }
  };
  walk(root, '');
  return out;
}

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

function tmpRoot() {
  // Some sandboxes export a TMPDIR that doesn't exist yet; mkdtempSync would ENOENT.
  mkdirSync(tmpdir(), { recursive: true });
  const root = mkdtempSync(join(tmpdir(), 'nicotind-org-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function makeOrg(musicDir: string, stagingDir?: string) {
  return new LibraryOrganizer({
    transcodeLossless: { enabled: false, bitRate: 192 },
    musicDir,
    stagingDir,
  });
}

describe('LibraryOrganizer (real fs)', () => {
  /**
   * Issue #1583. yt-dlp always fills artist and title, so the organizer never
   * fingerprinted a rip, and "Low" landed as a single while the album was owned.
   */
  describe('fingerprinting a URL-acquired file at landing', () => {
    const urlJob = {
      jobId: 'j1583',
      kind: 'url' as const,
      artistName: null,
      albumTitle: null,
      lidarrAlbumId: null,
      genres: null,
      year: null,
      canonicalTracks: null,
    };
    const hitFor = (over: Partial<AcoustIdResult> = {}): AcoustIdResult => ({
      acoustId: 'ac-1',
      score: 0.95,
      artist: 'Lenny Kravitz',
      title: 'Low',
      recordingId: 'rec-1',
      releases: [
        { id: 'r-other', title: 'Some Compilation', year: 2020 },
        { id: 'r-owned', title: 'Raise Vibration', year: 2018, trackNumber: 2 },
      ],
      ...over,
    });

    /** Where the rip landed, whichever folder it was given. */
    const landedAt = (root: string): string | undefined => {
      const artistDir = join(root, 'Lenny Kravitz');
      const found = readdirSync(artistDir, { recursive: true }) as string[];
      const rel = found.find((f) => f.endsWith('Low.mp3'));
      return rel ? join(artistDir, rel) : undefined;
    };

    async function land(
      hit: AcoustIdResult | null,
      opts: { job?: typeof urlJob | null; ownedAlbum?: boolean; tags?: Partial<SeedTags> } = {},
    ) {
      const root = tmpRoot();
      const staging = join(root, '_staging');
      if (opts.ownedAlbum) {
        mkdirSync(join(root, 'Lenny Kravitz', 'Raise Vibration'), { recursive: true });
        writeFileSync(join(root, 'Lenny Kravitz', 'Raise Vibration', 'x.mp3'), '');
      }
      seed(staging, 'rip/Low.mp3', { artist: 'Lenny Kravitz', title: 'Low', ...opts.tags });
      const lookup = mock(async () => hit);
      const org = new LibraryOrganizer({
        transcodeLossless: { enabled: false, bitRate: 192 },
        musicDir: root,
        stagingDir: staging,
        jobLookup: () => null,
        acoustid: { lookup } as unknown as AcoustIdLookup,
      });
      await org.organizeBatch([
        {
          username: 'ytdlp',
          directory: 'rip',
          filename: 'Low.mp3',
          directoryFileCount: 1,
          jobMeta: opts.job === undefined ? urlJob : (opts.job ?? undefined),
        },
      ]);
      return { root, lookup };
    }

    it('files the rip under the release already owned, not the first one', async () => {
      const { root } = await land(hitFor(), { ownedAlbum: true });
      expect(landedAt(root)).toContain(join('Raise Vibration', '02 - Low.mp3'));
    });

    it('takes the first release when none is owned', async () => {
      const { root } = await land(hitFor());
      expect(existsSync(join(root, 'Lenny Kravitz', 'Some Compilation'))).toBe(true);
    });

    it('ignores a hit that names another artist or another title', async () => {
      // The name on a recording is community-submitted: #951 sampled a Lenny Kravitz
      // track whose fingerprint read "Metro Station — Now That We're Done".
      for (const over of [{ artist: 'Metro Station' }, { title: "Now That We're Done" }]) {
        const { root } = await land(hitFor(over), { ownedAlbum: true });
        expect(landedAt(root)).toBeDefined();
        expect(landedAt(root)).not.toContain('Raise Vibration');
      }
    });

    it('keeps its own tags on an unlinked cluster, and writes the marker', async () => {
      const { root } = await land({ acoustId: 'ac-unlinked', score: 0.98 }, { ownedAlbum: true });
      expect(landedAt(root)).not.toContain('Raise Vibration');
      expect((await readAudioTags(landedAt(root)!)).acoustIdId).toBe('ac-unlinked');
    });

    it('leaves an album the file already names alone', async () => {
      const { root } = await land(hitFor(), { tags: { album: 'Own Album' } });
      expect(existsSync(join(root, 'Lenny Kravitz', 'Own Album'))).toBe(true);
    });

    it('does not fingerprint a tagged file from any other lane', async () => {
      const { lookup } = await land(hitFor(), { job: null });
      expect(lookup).not.toHaveBeenCalled();
    });

    it('lands the file even when the lookup finds nothing', async () => {
      const { root } = await land(null);
      expect(landedAt(root)).toBeDefined();
    });
  });

  describe('fingerprintMarkerIsCurrent (#1583)', () => {
    const NOW = 1_800_000_000_000;
    it('is final once a recording is linked, and absent with no marker', () => {
      expect(fingerprintMarkerIsCurrent({}, '/nope', NOW)).toBe(false);
      expect(
        fingerprintMarkerIsCurrent({ acoustIdId: 'a', mbRecordingId: 'r' }, '/nope', NOW),
      ).toBe(true);
    });

    it('expires for an unlinked cluster, which can be linked later', () => {
      const root = tmpRoot();
      const file = join(root, 'f');
      writeFileSync(file, '');
      const mtime = statSync(file).mtimeMs;
      const tags = { acoustIdId: 'a' };
      expect(fingerprintMarkerIsCurrent(tags, file, mtime + 1000)).toBe(true);
      expect(
        fingerprintMarkerIsCurrent(tags, file, mtime + UNLINKED_FINGERPRINT_RECHECK_MS + 1),
      ).toBe(false);
    });
  });

  it('strips a featured-artist suffix from the artist folder name', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'Daft Punk - Discovery/01 - Get Lucky.mp3', {
      artist: 'Daft Punk feat. Pharrell',
      album: 'Discovery',
      title: 'Get Lucky',
      trackNumber: 1,
    });
    const org = makeOrg(root, staging);
    const result = await org.organizeBatch([
      {
        username: 'u',
        directory: 'Daft Punk - Discovery',
        filename: '01 - Get Lucky.mp3',
        directoryFileCount: 1,
      },
    ]);
    expect(result.moved).toBe(1);
    expect(existsSync(join(root, 'Daft Punk', 'Discovery', '01 - Get Lucky.mp3'))).toBe(true);
    expect(existsSync(join(root, 'Daft Punk feat. Pharrell'))).toBe(false);
  });

  // Issue #679: a DJ-set line in the artist tag used to mint a junk artist row
  // that a curator then had to merge away by hand.
  it('recovers the real artist from a DJ-set line in the artist tag', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'set rip/01 - Biomorph.mp3', {
      artist: 'Enrico Sangiuliano @ Awakenings',
      album: 'Biomorph',
      title: 'Biomorph',
      trackNumber: 1,
    });
    const org = makeOrg(root, staging);
    const result = await org.organizeBatch([
      { username: 'u', directory: 'set rip', filename: '01 - Biomorph.mp3', directoryFileCount: 1 },
    ]);
    expect(result.moved).toBe(1);
    expect(existsSync(join(root, 'Enrico Sangiuliano'))).toBe(true);
    expect(existsSync(join(root, 'Enrico Sangiuliano @ Awakenings'))).toBe(false);
  });

  it('does not mint an artist folder from an ambiguous b2b credit', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'b2b rip/01 - Untitled.mp3', {
      artist: 'Secret Cinema B2B Egbert',
      album: 'Some Set',
      title: 'Untitled',
      trackNumber: 1,
    });
    const org = makeOrg(root, staging);
    await org.organizeBatch([
      { username: 'u', directory: 'b2b rip', filename: '01 - Untitled.mp3', directoryFileCount: 1 },
    ]);
    // Two acts, no basis for picking one — the tag is dropped rather than guessed.
    expect(existsSync(join(root, 'Secret Cinema B2B Egbert'))).toBe(false);
  });

  it('names a hunted album folder after the job canonical title, not the peer edition tag', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    // Peer tagged this as a deluxe edition; the job knows the canonical album.
    seed(staging, 'Queen - Hot Space (Deluxe)/01 - Staying Power.mp3', {
      artist: 'Queen',
      album: 'Hot Space (Deluxe Remastered Version)',
      title: 'Staying Power',
      trackNumber: 1,
    });
    const org = new LibraryOrganizer({
      transcodeLossless: { enabled: false, bitRate: 192 },
      musicDir: root,
      stagingDir: staging,
      jobLookup: (dir) =>
        dir === 'Queen - Hot Space (Deluxe)' ? { artist: 'Queen', album: 'Hot Space' } : null,
    });
    const result = await org.organizeBatch([
      {
        username: 'u',
        directory: 'Queen - Hot Space (Deluxe)',
        filename: '01 - Staying Power.mp3',
        directoryFileCount: 1,
      },
    ]);
    expect(result.moved).toBe(1);
    expect(existsSync(join(root, 'Queen', 'Hot Space', '01 - Staying Power.mp3'))).toBe(true);
    expect(existsSync(join(root, 'Queen', 'Hot Space (Deluxe Remastered Version)'))).toBe(false);
  });

  it('prefers the per-file acquisition-job metadata over the folder-string jobLookup', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    // Alternate-peer fallback: the folder name matches nothing the jobLookup
    // knows, but the file carries its job identity directly.
    seed(staging, 'weird peer folder xyz/01 - Staying Power.mp3', {
      artist: 'Queen',
      album: 'Hot Space (Deluxe Remastered Version)',
      title: 'Staying Power',
      trackNumber: 1,
    });
    const org = new LibraryOrganizer({
      transcodeLossless: { enabled: false, bitRate: 192 },
      musicDir: root,
      stagingDir: staging,
      jobLookup: () => null, // folder matching finds nothing
    });
    const result = await org.organizeBatch([
      {
        username: 'alt-peer',
        directory: 'weird peer folder xyz',
        filename: '01 - Staying Power.mp3',
        directoryFileCount: 1,
        jobMeta: {
          jobId: 'j1',
          kind: 'album-hunt',
          artistName: 'Queen',
          albumTitle: 'Hot Space',
          lidarrAlbumId: null,
          genres: null,
          year: null,
          canonicalTracks: null,
        },
      },
    ]);
    expect(result.moved).toBe(1);
    expect(existsSync(join(root, 'Queen', 'Hot Space', '01 - Staying Power.mp3'))).toBe(true);
    expect(existsSync(join(root, 'Queen', 'Hot Space (Deluxe Remastered Version)'))).toBe(false);
  });

  /**
   * Issue #1540. A grab with no album intent guesses its name from the peer's
   * folder. That is good enough for the card, and not for the file: it filed the
   * album under the peer's spelling, so it never merged with another lane's copy.
   */
  describe('an album name guessed from a folder', () => {
    const guess = {
      jobId: 'j1540',
      kind: 'direct' as const,
      artistName: 'Elektronika',
      albumTitle: 'Peers Own Spelling',
      albumFromFolder: true,
      lidarrAlbumId: null,
      genres: null,
      year: null,
      canonicalTracks: null,
    };

    async function grab(album: string | undefined) {
      const root = tmpRoot();
      const staging = join(root, '_staging');
      seed(staging, 'peer folder/01 - Vermillion.mp3', {
        artist: 'Damian Lazarus',
        album,
        title: 'Vermillion',
        trackNumber: 1,
      });
      const org = new LibraryOrganizer({
        transcodeLossless: { enabled: false, bitRate: 192 },
        musicDir: root,
        stagingDir: staging,
        jobLookup: () => null,
      });
      await org.organizeBatch([
        {
          username: 'peer',
          directory: 'peer folder',
          filename: '01 - Vermillion.mp3',
          directoryFileCount: 1,
          jobMeta: guess,
        },
      ]);
      return root;
    }

    it("never overrides the file's own album tag", async () => {
      const root = await grab('Message From The Other Side');
      const landed = join(root, 'Damian Lazarus', 'Message From The Other Side');
      expect(existsSync(join(landed, '01 - Vermillion.mp3'))).toBe(true);
      expect(existsSync(join(root, 'Damian Lazarus', guess.albumTitle))).toBe(false);
    });

    it('fills in for a file whose album tag is a placeholder', async () => {
      const root = await grab('Unknown');
      expect(existsSync(join(root, 'Damian Lazarus', guess.albumTitle))).toBe(true);
    });
  });

  /**
   * One track of a `Vicentico` album is credited `Vicentico & Valeria Bertuccelli`.
   * Files arrive a poll tick at a time, so that track is often a batch of its own,
   * and its credit became its album artist: a second artist folder, then a second
   * album and a second artist in the library.
   */
  describe('a track credit that adds a collaborator', () => {
    const COLLAB = 'Vicentico & Valeria Bertuccelli';
    const job = {
      jobId: 'jv5',
      kind: 'album-hunt' as const,
      artistName: 'Vicentico',
      albumTitle: '5',
      // The files carry their own album tag, so the job's title does not replace it.
      albumFromFolder: true,
      lidarrAlbumId: null,
      genres: null,
      year: null,
      canonicalTracks: null,
    };
    const SOLO_TITLES = ['Creo que me enamoré', 'Fuego', 'La tormenta'];

    function setup(opts: { oneActLookup?: (name: string) => boolean } = {}) {
      const root = tmpRoot();
      const staging = join(root, '_staging');
      const org = new LibraryOrganizer({
        transcodeLossless: { enabled: false, bitRate: 192 },
        musicDir: root,
        stagingDir: staging,
        jobLookup: () => null,
        ...opts,
      });
      return { root, staging, org };
    }

    function seedAlbum(staging: string, dir: string, artists: string[], album = 'Vicentico 5') {
      return artists.map((artist, i) => {
        const filename = `${String(i + 1).padStart(2, '0')} - Track ${i + 1}.mp3`;
        seed(staging, `${dir}/${filename}`, {
          artist,
          album,
          title: SOLO_TITLES[i] ?? `Track ${i + 1}`,
          trackNumber: i + 1,
        });
        return { username: 'peer', directory: dir, filename, directoryFileCount: artists.length };
      });
    }

    /** The library's top-level folders: one per artist the files were filed under. */
    const artistFolders = (root: string) => readdirSync(root).filter((n) => n !== '_staging');

    for (const order of ['album first', 'collaboration first'] as const) {
      it(`lands in the album's one folder when it arrives alone (${order})`, async () => {
        const { root, staging, org } = setup();
        const files = seedAlbum(staging, 'peer dir', ['Vicentico', COLLAB, 'Vicentico']).map(
          (f) => ({ ...f, jobMeta: job }),
        );
        const solo = [files[0]!, files[2]!];
        const collab = [files[1]!];
        for (const batch of order === 'album first' ? [solo, collab] : [collab, solo]) {
          await org.organizeBatch(batch);
        }

        expect(artistFolders(root)).toEqual(['Vicentico']);
        const album = join(root, 'Vicentico', 'Vicentico 5');
        expect(readdirSync(album)).toHaveLength(3);
        const landed = readdirSync(album).find((n) => n.startsWith('02'))!;
        const tags = await readAudioTags(join(album, landed));
        expect(tags.albumArtist).toBe('Vicentico');
        // The credit is the track's own fact and stays on the track.
        expect(tags.artist).toBe(COLLAB);
      });
    }

    it('lands in one folder when the whole album is one batch', async () => {
      const { root, staging, org } = setup();
      const files = seedAlbum(staging, 'peer dir', ['Vicentico', COLLAB, 'Vicentico']);
      await org.organizeBatch(files.map((f) => ({ ...f, jobMeta: job })));
      expect(artistFolders(root)).toEqual(['Vicentico']);
      expect(readdirSync(join(root, 'Vicentico', 'Vicentico 5'))).toHaveLength(3);
    });

    it('needs no job when most of the folder names the artist alone', async () => {
      const { root, staging, org } = setup();
      await org.organizeBatch(seedAlbum(staging, 'peer dir', ['Vicentico', COLLAB, 'Vicentico']));
      expect(artistFolders(root)).toEqual(['Vicentico']);
      const album = join(root, 'Vicentico', 'Vicentico 5');
      const landed = readdirSync(album).find((n) => n.startsWith('02'))!;
      expect((await readAudioTags(join(album, landed))).albumArtist).toBe('Vicentico');
    });

    it('keeps the album tag when the collaboration track carries none', async () => {
      const { root, staging, org } = setup();
      const files = seedAlbum(staging, 'peer dir', ['Vicentico', 'Vicentico']);
      seed(staging, 'peer dir/03 - Track 3.mp3', {
        artist: COLLAB,
        title: 'No te apartes',
        trackNumber: 3,
      });
      await org.organizeBatch(
        [
          ...files,
          {
            username: 'peer',
            directory: 'peer dir',
            filename: '03 - Track 3.mp3',
            directoryFileCount: 3,
          },
        ].map((f) => ({ ...f, jobMeta: job })),
      );
      expect(artistFolders(root)).toEqual(['Vicentico']);
      expect(readdirSync(join(root, 'Vicentico'))).toEqual(['Vicentico 5']);
      expect(readdirSync(join(root, 'Vicentico', 'Vicentico 5'))).toHaveLength(3);
    });

    it('does not file an album with several collaborations as a compilation', async () => {
      const { root, staging, org } = setup();
      await org.organizeBatch(
        seedAlbum(staging, 'peer dir', [
          'Vicentico',
          COLLAB,
          'Vicentico',
          'Vicentico, Someone Else',
          'Vicentico',
        ]),
      );
      expect(artistFolders(root)).toEqual(['Vicentico']);
    });

    it('still files unrelated artists apart', async () => {
      const { root, staging, org } = setup();
      await org.organizeBatch(
        seedAlbum(staging, 'peer dir', ['Vicentico', 'Los Fabulosos Cadillacs', 'Vicentico']),
      );
      expect(artistFolders(root).sort()).toEqual(['Los Fabulosos Cadillacs', 'Vicentico']);
    });

    it('leaves an album with a compound the library knows is one act', async () => {
      const duo = 'Ike & Tina Turner';
      const { root, staging, org } = setup({ oneActLookup: (name) => name === duo });
      const files = seedAlbum(staging, 'peer dir', [duo, duo], 'River Deep');
      await org.organizeBatch(
        files.map((f) => ({ ...f, jobMeta: { ...job, artistName: 'Tina Turner' } })),
      );
      expect(artistFolders(root)).toHaveLength(1);
      expect(artistFolders(root)[0]).not.toBe('Tina Turner');
    });
  });

  /**
   * Issue #997. spotdl wrote `ALBUM=Unknown` on all 13 files of a self-titled
   * release, so the tag is a placeholder and the folder name (`Gondwana`) is
   * one `inferFolderAlbum` refuses to use — it equals the artist. The job's
   * album title is therefore the only thing that can save it, and it has to
   * reach the *tag*, not just the destination path: a file that moves into the
   * right folder while still carrying `ALBUM=Unknown` is read back by the
   * scanner as a loose single and becomes its own album.
   */
  it('stamps the job album over an Unknown placeholder, self-titled included', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    for (const [n, title] of [
      [1, 'Reggae Is Coming'],
      [2, 'Chainga Langa'],
    ] as const) {
      seed(staging, `Gondwana/0${n} - ${title}.mp3`, {
        artist: 'Gondwana',
        album: 'Unknown',
        title,
        trackNumber: n,
      });
    }
    const org = new LibraryOrganizer({
      transcodeLossless: { enabled: false, bitRate: 192 },
      musicDir: root,
      stagingDir: staging,
      jobLookup: () => null,
    });
    const jobMeta = {
      jobId: 'j997',
      kind: 'url' as const,
      artistName: null,
      albumTitle: 'Gondwana',
      lidarrAlbumId: null,
      genres: null,
      year: null,
      canonicalTracks: null,
    };
    const result = await org.organizeBatch([
      {
        username: 'spotdl-addon',
        directory: 'Gondwana',
        filename: '01 - Reggae Is Coming.mp3',
        directoryFileCount: 2,
        jobMeta,
      },
      {
        username: 'spotdl-addon',
        directory: 'Gondwana',
        filename: '02 - Chainga Langa.mp3',
        directoryFileCount: 2,
        jobMeta,
      },
    ]);

    expect(result.moved).toBe(2);
    const landed = join(root, 'Gondwana', 'Gondwana');
    expect(existsSync(landed)).toBe(true);
    expect(existsSync(join(root, 'Gondwana', 'Unknown'))).toBe(false);
    // The load-bearing half: the placeholder is gone from the tag itself, so a
    // rescan reads one album instead of two singles.
    for (const f of readdirSync(landed)) {
      expect((await readAudioTags(join(landed, f))).album).toBe('Gondwana');
    }
  });

  it('consolidates two editions of one album (in a single batch) into one folder + dedupes', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    // Base edition + a deluxe edition of the SAME album, different peer folders.
    // They share track 01 (a true duplicate) and the deluxe adds a bonus track.
    seed(staging, 'Lana Del Rey - Ultraviolence/01 - Cruel World.mp3', {
      artist: 'Lana Del Rey',
      album: 'Ultraviolence',
      title: 'Cruel World',
      trackNumber: 1,
    });
    seed(staging, 'Lana Del Rey - Ultraviolence (Deluxe)/01 - Cruel World.mp3', {
      artist: 'Lana Del Rey',
      album: 'Ultraviolence (Deluxe Edition)',
      title: 'Cruel World',
      trackNumber: 1,
    });
    seed(staging, 'Lana Del Rey - Ultraviolence (Deluxe)/02 - Florida Kilos.mp3', {
      artist: 'Lana Del Rey',
      album: 'Ultraviolence (Deluxe Edition)',
      title: 'Florida Kilos',
      trackNumber: 2,
    });
    const org = makeOrg(root, staging);
    const result = await org.organizeBatch([
      // Base edition first so it wins the canonical folder name.
      {
        username: 'u',
        directory: 'Lana Del Rey - Ultraviolence',
        filename: '01 - Cruel World.mp3',
        directoryFileCount: 1,
      },
      {
        username: 'u',
        directory: 'Lana Del Rey - Ultraviolence (Deluxe)',
        filename: '01 - Cruel World.mp3',
        directoryFileCount: 2,
      },
      {
        username: 'u',
        directory: 'Lana Del Rey - Ultraviolence (Deluxe)',
        filename: '02 - Florida Kilos.mp3',
        directoryFileCount: 2,
      },
    ]);
    const albumDir = join(root, 'Lana Del Rey', 'Ultraviolence');
    // Everything landed in ONE folder; the deluxe-named sibling was never created.
    expect(existsSync(join(root, 'Lana Del Rey', 'Ultraviolence (Deluxe Edition)'))).toBe(false);
    expect(existsSync(join(albumDir, '02 - Florida Kilos.mp3'))).toBe(true);
    // The duplicate track 01 was collapsed by the auto-dedupe pass — exactly one
    // copy survives (whichever pickKeeper chose), not both.
    const cruelWorldCopies = readdirSync(albumDir).filter((f) => /cruel world/i.test(f));
    expect(cruelWorldCopies.length).toBe(1);
    expect(result.dedupedBasenames.some((b) => /cruel world/i.test(b))).toBe(true);
  });

  it('folds a later-batch edition into a pre-existing album folder on disk', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    // First batch: the base album lands normally.
    seed(staging, 'Lana Del Rey - Ultraviolence/01 - Cruel World.mp3', {
      artist: 'Lana Del Rey',
      album: 'Ultraviolence',
      title: 'Cruel World',
      trackNumber: 1,
    });
    const org = makeOrg(root, staging);
    await org.organizeBatch([
      {
        username: 'u',
        directory: 'Lana Del Rey - Ultraviolence',
        filename: '01 - Cruel World.mp3',
        directoryFileCount: 1,
      },
    ]);
    // Second batch (separate call → cache cleared): a JP deluxe edition arrives.
    seed(staging, 'Lana Del Rey - Ultraviolence (JP Deluxe Edition)/02 - Florida Kilos.mp3', {
      artist: 'Lana Del Rey',
      album: 'Ultraviolence (JP Deluxe Edition)',
      title: 'Florida Kilos',
      trackNumber: 2,
    });
    await org.organizeBatch([
      {
        username: 'u',
        directory: 'Lana Del Rey - Ultraviolence (JP Deluxe Edition)',
        filename: '02 - Florida Kilos.mp3',
        directoryFileCount: 1,
      },
    ]);
    const albumDir = join(root, 'Lana Del Rey', 'Ultraviolence');
    expect(existsSync(join(root, 'Lana Del Rey', 'Ultraviolence (JP Deluxe Edition)'))).toBe(false);
    expect(existsSync(join(albumDir, '01 - Cruel World.mp3'))).toBe(true);
    expect(existsSync(join(albumDir, '02 - Florida Kilos.mp3'))).toBe(true);
  });

  it('does NOT merge distinct titles like "Greatest Hits" vs "Greatest Hits II"', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'Band - Greatest Hits/01 - A.mp3', {
      artist: 'Band',
      album: 'Greatest Hits',
      title: 'A',
      trackNumber: 1,
    });
    seed(staging, 'Band - Greatest Hits II/01 - B.mp3', {
      artist: 'Band',
      album: 'Greatest Hits II',
      title: 'B',
      trackNumber: 1,
    });
    const org = makeOrg(root, staging);
    await org.organizeBatch([
      {
        username: 'u',
        directory: 'Band - Greatest Hits',
        filename: '01 - A.mp3',
        directoryFileCount: 1,
      },
      {
        username: 'u',
        directory: 'Band - Greatest Hits II',
        filename: '01 - B.mp3',
        directoryFileCount: 1,
      },
    ]);
    expect(existsSync(join(root, 'Band', 'Greatest Hits', '01 - A.mp3'))).toBe(true);
    expect(existsSync(join(root, 'Band', 'Greatest Hits II', '01 - B.mp3'))).toBe(true);
  });

  it('preserves unicode characters in artist and album folders', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'Sigur Ros/song.mp3', {
      artist: 'Sigur Rós',
      album: '( )',
      title: 'Untitled',
      trackNumber: 1,
    });
    const org = makeOrg(root, staging);
    await org.organizeBatch([
      { username: 'u', directory: 'Sigur Ros', filename: 'song.mp3', directoryFileCount: 1 },
    ]);
    expect(existsSync(join(root, 'Sigur Rós', '( )', '01 - Untitled.mp3'))).toBe(true);
  });

  it('replaces illegal filesystem chars in tags (AC/DC → "AC DC")', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'AC-DC/bells.mp3', {
      artist: 'AC/DC',
      album: 'Back in Black',
      title: 'Hells Bells',
      trackNumber: 1,
    });
    const org = makeOrg(root, staging);
    await org.organizeBatch([
      { username: 'u', directory: 'AC-DC', filename: 'bells.mp3', directoryFileCount: 1 },
    ]);
    expect(existsSync(join(root, 'AC DC', 'Back in Black', '01 - Hells Bells.mp3'))).toBe(true);
  });

  it('strips trailing dots from path segments', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'src/track.mp3', {
      artist: 'Artist.',
      album: 'Album.',
      title: 'Title.',
      trackNumber: 1,
    });
    const org = makeOrg(root, staging);
    await org.organizeBatch([
      { username: 'u', directory: 'src', filename: 'track.mp3', directoryFileCount: 1 },
    ]);
    expect(existsSync(join(root, 'Artist', 'Album', '01 - Title.mp3'))).toBe(true);
    expect(existsSync(join(root, 'Artist.'))).toBe(false);
  });

  it('routes missing-artist tracks to the reserved .unsorted/<sourceFolder>/', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'Mystery Folder/orphan.mp3', { title: 'Orphan Track' });
    const org = makeOrg(root, staging);
    const result = await org.organizeBatch([
      { username: 'u', directory: 'Mystery Folder', filename: 'orphan.mp3', directoryFileCount: 1 },
    ]);
    expect(result.unsorted).toBe(1);
    // The relative default is a *reserved* name (#827): the old plain 'Unsorted'
    // sat inside musicDir and the scanner walked it straight back in.
    expect(existsSync(join(root, '.unsorted', 'Mystery Folder', 'Orphan Track.mp3'))).toBe(true);
  });

  it('routes artist+title without album into <Artist>/Singles/ when folder is generic', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'src/single.mp3', { artist: 'Solo', title: 'Standalone' });
    const org = makeOrg(root, staging);
    await org.organizeBatch([
      { username: 'u', directory: 'src', filename: 'single.mp3', directoryFileCount: 1 },
    ]);
    expect(existsSync(join(root, 'Solo', 'Singles', 'Standalone.mp3'))).toBe(true);
  });

  it('uses the peer folder as album when artist+title are tagged but album tag is missing', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    // Peer has the file in a well-named album subfolder but forgot to write the album tag.
    seed(staging, 'Pink Floyd - The Dark Side of the Moon/02 - Breathe.mp3', {
      artist: 'Pink Floyd',
      title: 'Breathe',
      trackNumber: 2,
    });
    const org = makeOrg(root, staging);
    await org.organizeBatch([
      {
        username: 'u',
        directory: 'Pink Floyd - The Dark Side of the Moon',
        filename: '02 - Breathe.mp3',
        directoryFileCount: 1,
      },
    ]);
    expect(
      existsSync(join(root, 'Pink Floyd', 'The Dark Side of the Moon', '02 - Breathe.mp3')),
    ).toBe(true);
    expect(existsSync(join(root, 'Pink Floyd', 'Singles'))).toBe(false);
  });

  it('routes a compilation (folder name + distinct artists, no album tags) to Various Artists/', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    const peer = 'VA - Best of 2026';
    const artists = ['Artist A', 'Artist B', 'Artist C', 'Artist D', 'Artist E'];
    const files = artists.map((artist, i) => {
      const filename = `0${i + 1} - ${artist}.mp3`;
      // album omitted so CompilationTagger falls through "leave-alone" and matches the folder-name rule
      seed(staging, `${peer}/${filename}`, {
        artist,
        title: artist,
        trackNumber: i + 1,
      });
      return { username: 'u', directory: peer, filename, directoryFileCount: artists.length };
    });
    await makeOrg(root, staging).organizeBatch(files);
    for (let i = 0; i < artists.length; i++) {
      expect(existsSync(join(root, 'Various Artists', peer, `0${i + 1} - ${artists[i]}.mp3`))).toBe(
        true,
      );
    }
    for (const a of artists) {
      expect(existsSync(join(root, a))).toBe(false);
    }
  });

  it('appends "(2)" counter when two files collide at the same destination', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'src/a.mp3', { artist: 'Dupe', album: 'Album', title: 'Same' });
    seed(staging, 'src/b.mp3', { artist: 'Dupe', album: 'Album', title: 'Same' });
    // autoDedupe off so we observe the raw uniquePath collision suffix; with it on
    // (the default) the "(2)" copy is intentionally reaped (see auto-dedupe tests).
    const org = new LibraryOrganizer({
      transcodeLossless: { enabled: false, bitRate: 192 },
      musicDir: root,
      stagingDir: staging,
      autoDedupe: false,
    });
    await org.organizeBatch([
      { username: 'u', directory: 'src', filename: 'a.mp3', directoryFileCount: 2 },
      { username: 'u', directory: 'src', filename: 'b.mp3', directoryFileCount: 2 },
    ]);
    expect(existsSync(join(root, 'Dupe', 'Album', 'Same.mp3'))).toBe(true);
    expect(existsSync(join(root, 'Dupe', 'Album', 'Same (2).mp3'))).toBe(true);
  });

  it('cleans a filename-shaped title even when the title tag is already set', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    // Title tag is filename leak; artist + album already set.
    seed(staging, 'Babasonicos/01-Demasiado.mp3', {
      artist: 'Babasónicos',
      title: '01-Demasiado',
    });
    await makeOrg(root, staging).organizeBatch([
      {
        username: 'u',
        directory: 'Babasonicos',
        filename: '01-Demasiado.mp3',
        directoryFileCount: 1,
      },
    ]);
    const dest = join(root, 'Babasónicos', 'Singles', '01 - Demasiado.mp3');
    expect(existsSync(dest)).toBe(true);
    const tags = nodeId3.read(dest) as { title?: string; trackNumber?: string } | false;
    expect(tags && typeof tags === 'object' ? tags.title : undefined).toBe('Demasiado');
    expect(tags && typeof tags === 'object' ? tags.trackNumber : undefined).toBe('1');
  });

  it('keeps a title whose leading number is not the tagged track: "19-2000" on 11 (#1876)', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'Gorillaz/Gorillaz/11 - 19-2000.mp3', {
      artist: 'Gorillaz',
      album: 'Gorillaz',
      title: '19-2000',
      trackNumber: 11,
    });
    await makeOrg(root, staging).organizeBatch([
      {
        username: 'u',
        directory: 'Gorillaz/Gorillaz',
        filename: '11 - 19-2000.mp3',
        directoryFileCount: 1,
      },
    ]);
    // One file in the batch, so it files as a single; the title is what matters.
    const dest = join(root, 'Gorillaz', 'Singles', '11 - 19-2000.mp3');
    expect(existsSync(dest)).toBe(true);
    const tags = nodeId3.read(dest) as { title?: string; trackNumber?: string } | false;
    expect(tags && typeof tags === 'object' ? tags.title : undefined).toBe('19-2000');
    expect(tags && typeof tags === 'object' ? tags.trackNumber : undefined).toBe('11');
  });

  it('writes an inferred title back to a file whose title tag is missing', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    // No title tag in the seed; filename carries a track-prefix pattern (no space around dash).
    seed(staging, 'Babasonicos/01-Demasiado.mp3', { artist: 'Babasónicos' });
    await makeOrg(root, staging).organizeBatch([
      {
        username: 'u',
        directory: 'Babasonicos',
        filename: '01-Demasiado.mp3',
        directoryFileCount: 1,
      },
    ]);
    // Singles fallback: no album tag → file lands in <Artist>/Singles/, but the
    // album tag is left empty (no longer force-written to "Singles") so the
    // scanner turns it into its own single release named after the title.
    const dest = join(root, 'Babasónicos', 'Singles', '01 - Demasiado.mp3');
    expect(existsSync(dest)).toBe(true);
    const tags = nodeId3.read(dest) as { title?: string; album?: string } | false;
    expect(tags && typeof tags === 'object' ? tags.title : undefined).toBe('Demasiado');
    expect(tags && typeof tags === 'object' ? tags.album : undefined).toBeFalsy();
  });

  it('strips YouTube junk from title and album tags before landing (issue #722)', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'yt/Pegao (Official Video).mp3', {
      artist: 'Wisin & Yandel',
      title: 'Pegao (Official Video)',
      album: 'Pegao (Official Video)',
    });
    await makeOrg(root, staging).organizeBatch([
      {
        username: 'u',
        directory: 'yt',
        filename: 'Pegao (Official Video).mp3',
        directoryFileCount: 1,
      },
    ]);
    const dest = join(root, 'Wisin & Yandel', 'Pegao', 'Pegao.mp3');
    expect(existsSync(dest)).toBe(true);
    const tags = nodeId3.read(dest) as { title?: string; album?: string } | false;
    expect(tags && typeof tags === 'object' ? tags.title : undefined).toBe('Pegao');
    expect(tags && typeof tags === 'object' ? tags.album : undefined).toBe('Pegao');
  });

  it('preserves real qualifiers like (Remix) at organize time', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'yt/Domino (Space 92 Remix).mp3', {
      artist: 'Oxia',
      title: 'Domino (Space 92 Remix)',
    });
    await makeOrg(root, staging).organizeBatch([
      {
        username: 'u',
        directory: 'yt',
        filename: 'Domino (Space 92 Remix).mp3',
        directoryFileCount: 1,
      },
    ]);
    const dest = join(root, 'Oxia', 'Singles', 'Domino (Space 92 Remix).mp3');
    expect(existsSync(dest)).toBe(true);
    const tags = nodeId3.read(dest) as { title?: string } | false;
    expect(tags && typeof tags === 'object' ? tags.title : undefined).toBe(
      'Domino (Space 92 Remix)',
    );
  });

  it('removes the source file from staging after a successful move', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    const src = seed(staging, 'src/song.mp3', {
      artist: 'A',
      album: 'B',
      title: 'C',
      trackNumber: 1,
    });
    await makeOrg(root, staging).organizeBatch([
      { username: 'u', directory: 'src', filename: 'song.mp3', directoryFileCount: 1 },
    ]);
    expect(existsSync(src)).toBe(false);
    expect(existsSync(join(root, 'A', 'B', '01 - C.mp3'))).toBe(true);
  });

  describe('format-preference dedup (preferFlacSkipMp3)', () => {
    it('skips an incoming MP3 when a FLAC of the same track is already present', async () => {
      const root = tmpRoot();
      const staging = join(root, '_staging');
      // Existing FLAC (diacritics differ from the incoming MP3's accented title).
      mkdirSync(join(root, 'Soda Stereo', 'Canción Animal'), { recursive: true });
      writeFileSync(join(root, 'Soda Stereo', 'Canción Animal', '01 - Cancion Animal.flac'), 'x');

      const src = seed(staging, 'Soda Stereo - Cancion Animal/01 - Canción Animal.mp3', {
        artist: 'Soda Stereo',
        album: 'Canción Animal',
        title: 'Canción Animal',
        trackNumber: 1,
      });

      const org = new LibraryOrganizer({
        transcodeLossless: { enabled: false, bitRate: 192 },
        musicDir: root,
        stagingDir: staging,
        preferFlacSkipMp3: true,
      });
      const result = await org.organizeBatch([
        {
          username: 'u',
          directory: 'Soda Stereo - Cancion Animal',
          filename: '01 - Canción Animal.mp3',
          directoryFileCount: 1,
        },
      ]);

      expect(result.skipped).toBe(1);
      expect(result.moved).toBe(0);
      // Source MP3 removed; no MP3 landed next to the FLAC.
      expect(existsSync(src)).toBe(false);
      expect(
        existsSync(join(root, 'Soda Stereo', 'Canción Animal', '01 - Canción Animal.mp3')),
      ).toBe(false);
    });

    // Needs a REAL, tag-readable FLAC (not the `writeFileSync('x')` stand-in the
    // other tests in this block use): the auto-dedupe path this exercises reads
    // the file's own track number to decide whether a title's leading digit is
    // a track prefix or part of the name (#1089), and an unparseable file gives
    // it none — which is a real, deliberately-conservative "don't collapse"
    // outcome for THAT case, just not the one this test is about.
    it.skipIf(!ffmpegAvailable())(
      'auto-dedupe drops a freshly-placed MP3 that collides with an existing FLAC',
      async () => {
        const root = tmpRoot();
        const staging = join(root, '_staging');
        // Existing FLAC of the track already in the album folder.
        seedFlac(root, 'Lenny Kravitz/Circus/01 - Believe.flac', {
          artist: 'Lenny Kravitz',
          album: 'Circus',
          title: 'Believe',
          trackNumber: 1,
        });

        seed(staging, 'Lenny Kravitz - Circus/01 - Believe.mp3', {
          artist: 'Lenny Kravitz',
          album: 'Circus',
          title: 'Believe',
          trackNumber: 1,
        });

        // preferFlacSkipMp3 off, but autoDedupe (default on) cleans up the
        // collision after placement.
        const org = new LibraryOrganizer({
          transcodeLossless: { enabled: false, bitRate: 192 },
          musicDir: root,
          stagingDir: staging,
        });
        const result = await org.organizeBatch([
          {
            username: 'u',
            directory: 'Lenny Kravitz - Circus',
            filename: '01 - Believe.mp3',
            directoryFileCount: 1,
          },
        ]);

        expect(result.dedupedBasenames).toContain('01 - believe.mp3');
        expect(existsSync(join(root, 'Lenny Kravitz', 'Circus', '01 - Believe.flac'))).toBe(true);
        expect(existsSync(join(root, 'Lenny Kravitz', 'Circus', '01 - Believe.mp3'))).toBe(false);
      },
    );

    it('keeps the MP3 when the preference is off (default)', async () => {
      const root = tmpRoot();
      const staging = join(root, '_staging');
      mkdirSync(join(root, 'Soda Stereo', 'Canción Animal'), { recursive: true });
      writeFileSync(join(root, 'Soda Stereo', 'Canción Animal', '01 - Cancion Animal.flac'), 'x');

      seed(staging, 'Soda Stereo - Cancion Animal/01 - Cancion Animal.mp3', {
        artist: 'Soda Stereo',
        album: 'Canción Animal',
        title: 'Canción Animal',
        trackNumber: 1,
      });

      // Both dedupe paths off → the MP3 is placed and kept alongside the FLAC.
      const org = new LibraryOrganizer({
        transcodeLossless: { enabled: false, bitRate: 192 },
        musicDir: root,
        stagingDir: staging,
        autoDedupe: false,
      });
      const result = await org.organizeBatch([
        {
          username: 'u',
          directory: 'Soda Stereo - Cancion Animal',
          filename: '01 - Cancion Animal.mp3',
          directoryFileCount: 1,
        },
      ]);

      expect(result.moved).toBe(1);
      expect(
        existsSync(join(root, 'Soda Stereo', 'Canción Animal', '01 - Canción Animal.mp3')),
      ).toBe(true);
    });
  });

  describe('reconcileTouched', () => {
    it('deletes a cross-name duplicate and reports rel path + album dir', async () => {
      const music = tmpRoot();
      const albumDir = join(music, 'Britney Spears', 'Circus');
      mkdirSync(albumDir, { recursive: true });
      // Two MP3s with the same ID3 title but different filenames — dedupeFolder (filename-only)
      // would MISS this; reconcileTouched uses tag-aware reconcileAlbumFolder.
      seed(albumDir, '02 - Circus.mp3', {
        title: 'Circus',
        artist: 'Britney Spears',
        album: 'Circus',
        trackNumber: 2,
      });
      seed(albumDir, 'circus_radio.mp3', {
        title: 'Circus',
        artist: 'Britney Spears',
        album: 'Circus',
      });
      const org = new LibraryOrganizer({
        transcodeLossless: { enabled: false, bitRate: 192 },
        musicDir: music,
        autoDedupe: true,
      });
      const res = await org.reconcileTouched([albumDir], () => null);
      // One copy removed (lexicographic tiebreak keeps '02 - Circus.mp3')
      expect(res.deletedRelPaths.length).toBe(1);
      expect(res.affectedAlbumDirs).toContain(albumDir);
    });
  });

  /**
   * The tag-rewrite step documents itself as running "idempotently" so a
   * repeated pass cleans junk without churn. On the Vorbis family it did the
   * opposite: `readAudioTags` never returned `compilation`, so
   * `!currentRaw.compilation` was permanently true and every pass re-wrote
   * COMPILATION=1 — and a Vorbis tag write is a full ffmpeg remux of the
   * user's audio file. `reorganize-library.ts --apply` walks the whole library
   * this way.
   */
  /**
   * A CHARACTERIZATION guard, not a regression test — it passed before #917's
   * cleanup and passes after, deliberately.
   *
   * mp3 never had the per-pass rewrite the Vorbis family had, and the reason is
   * worth pinning: `deriveFolderTags` short-circuits for a single file and
   * reads `compilation` straight off the tag rather than calling
   * `classifyFolder`. On ID3 that read could never be true, so
   * `folderTags.compilation` was false and the organizer never asked for the
   * write. The two dead halves cancelled out.
   *
   * That makes this fragile in a specific way: anyone who later gives ID3 a
   * working compilation read — by upgrading node-id3 or moving mp3 onto ffmpeg
   * — re-enables the write side too, and the loop #916 fixed for Vorbis
   * appears here. This test is what would catch that.
   */
  describe('an organized mp3 compilation is not rewritten on a second pass', () => {
    it('leaves an already-organized mp3 compilation untouched on a second pass', async () => {
      const root = tmpRoot();
      const staging = join(root, '_staging');
      const album = 'Mp3 Compilation';
      const artists = ['Sade', 'Massive Attack', 'Portishead'];
      artists.forEach((artist, i) => {
        seed(staging, `VA - ${album}/0${i + 1} - ${artist} Song.mp3`, {
          artist,
          album,
          title: `${artist} Song`,
          trackNumber: i + 1,
        });
      });

      const result = await makeOrg(root, staging).organizeBatch(
        artists.map((artist, i) => ({
          username: 'u',
          directory: `VA - ${album}`,
          filename: `0${i + 1} - ${artist} Song.mp3`,
          directoryFileCount: artists.length,
        })),
      );
      expect(result.moved).toBe(artists.length);
      const placedDir = result.affectedAlbumDirs[0]!;
      expect(placedDir).toContain('Various Artists');
      const placed = readdirSync(placedDir).map((f) => join(placedDir, f));

      const before = snapshotTree(placedDir);
      for (const f of placed) await makeOrg(root).organizeFile(f);

      expect(snapshotTree(placedDir)).toEqual(before);
    });
  });

  describe('compilation tag rewrite is idempotent', () => {
    it.skipIf(!ffmpegAvailable())(
      'leaves an already-flagged compilation untouched on a second pass',
      async () => {
        const root = tmpRoot();
        const staging = join(root, '_staging');
        const album = 'Now Thats What I Call Music';
        // Three distinct artists under one album is what makes the folder a
        // compilation, so the organizer writes ALBUMARTIST + COMPILATION.
        const artists = ['Sade', 'Massive Attack', 'Portishead'];
        artists.forEach((artist, i) => {
          seedFlac(staging, `VA - ${album}/0${i + 1} - ${artist} Song.flac`, {
            artist,
            album,
            title: `${artist} Song`,
            trackNumber: i + 1,
          });
        });

        const org = makeOrg(root, staging);
        const result = await org.organizeBatch(
          artists.map((artist, i) => ({
            username: 'u',
            directory: `VA - ${album}`,
            filename: `0${i + 1} - ${artist} Song.flac`,
            directoryFileCount: artists.length,
          })),
        );

        // Ask the organizer where it put them rather than restating its
        // folder-naming rules here.
        expect(result.moved).toBe(artists.length);
        const placedDir = result.affectedAlbumDirs[0]!;
        expect(placedDir).toContain('Various Artists');
        const placed = readdirSync(placedDir).map((f) => join(placedDir, f));
        expect(placed).toHaveLength(artists.length);
        // Precondition: the first pass really did flag them, otherwise a
        // second pass would be a no-op for an uninteresting reason.
        expect((await readAudioTags(placed[0]!)).compilation).toBe(true);

        const before = snapshotTree(placedDir);
        for (const f of placed) await makeOrg(root).organizeFile(f);

        expect(snapshotTree(placedDir)).toEqual(before);
      },
    );
  });

  describe('lossless → opus transcode hook', () => {
    it.skipIf(!ffmpegAvailable())(
      'transcodes a lossless download to opus in place when enabled',
      async () => {
        const root = tmpRoot();
        const staging = join(root, '_staging');
        seedFlac(staging, 'Boards of Canada - Geogaddi/01 - Music Is Math.flac', {
          artist: 'Boards of Canada',
          album: 'Geogaddi',
          title: 'Music Is Math',
          trackNumber: 1,
        });
        const org = new LibraryOrganizer({
          musicDir: root,
          stagingDir: staging,
          transcodeLossless: { enabled: true, bitRate: 96 },
        });
        const result = await org.organizeBatch([
          {
            username: 'u',
            directory: 'Boards of Canada - Geogaddi',
            filename: '01 - Music Is Math.flac',
            directoryFileCount: 1,
          },
        ]);

        expect(result.moved).toBe(1);
        const opus = join(root, 'Boards of Canada', 'Geogaddi', '01 - Music Is Math.opus');
        expect(existsSync(opus)).toBe(true);
        // The lossless original is gone (replaced in place).
        expect(
          existsSync(join(root, 'Boards of Canada', 'Geogaddi', '01 - Music Is Math.flac')),
        ).toBe(false);
      },
    );

    it.skipIf(!ffmpegAvailable())(
      'encodes a multi-file batch concurrently, and every file still lands',
      async () => {
        // The encode is ~94% of an organize batch on prod and is pure CPU work
        // that shares nothing between files, so it runs pooled. This asserts the
        // overlap actually happens — a serial regression would still produce the
        // right files, so file existence alone cannot catch it.
        const root = tmpRoot();
        const staging = join(root, '_staging');
        const titles = ['One', 'Two', 'Three', 'Four'];
        for (const [i, t] of titles.entries()) {
          seedFlac(staging, `Artist - Album/0${i + 1} - ${t}.flac`, {
            artist: 'Artist',
            album: 'Album',
            title: t,
            trackNumber: i + 1,
          });
        }
        const org = new LibraryOrganizer({
          musicDir: root,
          stagingDir: staging,
          transcodeLossless: { enabled: true, bitRate: 96 },
        });

        let inFlight = 0;
        let maxInFlight = 0;
        type Placement = (...args: unknown[]) => Promise<void>;
        const real = (org as unknown as { transcodePlacement: Placement }).transcodePlacement;
        (org as unknown as { transcodePlacement: Placement }).transcodePlacement = async function (
          this: unknown,
          ...args: unknown[]
        ) {
          inFlight++;
          maxInFlight = Math.max(maxInFlight, inFlight);
          try {
            return await real.apply(this, args);
          } finally {
            inFlight--;
          }
        };

        const result = await org.organizeBatch(
          titles.map((t, i) => ({
            username: 'u',
            directory: 'Artist - Album',
            filename: `0${i + 1} - ${t}.flac`,
            directoryFileCount: titles.length,
          })),
        );

        expect(result.moved).toBe(4);
        expect(maxInFlight).toBeGreaterThan(1);
        expect(maxInFlight).toBeLessThanOrEqual(4);
        for (const [i, t] of titles.entries()) {
          expect(existsSync(join(root, 'Artist', 'Album', `0${i + 1} - ${t}.opus`))).toBe(true);
          expect(existsSync(join(root, 'Artist', 'Album', `0${i + 1} - ${t}.flac`))).toBe(false);
        }
      },
    );

    it.skipIf(!ffmpegAvailable())(
      "lands a download in the operator's library format, read per batch (#1290)",
      async () => {
        const root = tmpRoot();
        const staging = join(root, '_staging');
        seedFlac(staging, 'Artist - Album/01 - One.flac', {
          artist: 'Artist',
          album: 'Album',
          title: 'One',
          trackNumber: 1,
        });
        seedFlac(staging, 'Artist - Album/02 - Two.flac', {
          artist: 'Artist',
          album: 'Album',
          title: 'Two',
          trackNumber: 2,
        });
        let format: 'mp3' | 'opus' = 'mp3';
        const org = new LibraryOrganizer({
          musicDir: root,
          stagingDir: staging,
          transcodeLossless: { enabled: true, bitRate: 128 },
          libraryFormat: () => format,
        });
        const file = (n: string) => ({
          username: 'u',
          directory: 'Artist - Album',
          filename: n,
          directoryFileCount: 2,
        });

        await org.organizeBatch([file('01 - One.flac')]);
        format = 'opus';
        await org.organizeBatch([file('02 - Two.flac')]);

        const dir = join(root, 'Artist', 'Album');
        expect(existsSync(join(dir, '01 - One.mp3'))).toBe(true);
        expect(existsSync(join(dir, '01 - One.opus'))).toBe(false);
        expect(existsSync(join(dir, '02 - Two.opus'))).toBe(true);
      },
    );

    it.skipIf(!ffmpegAvailable())(
      'writes the settled tags in the encode, leaving no tag pass to run (#1305)',
      async () => {
        const root = tmpRoot();
        const staging = join(root, '_staging');
        // The folder names an album artist the file's own tags lack, so the
        // settled tags differ from the source's: before, a remux added it.
        seedFlac(staging, 'Various - Encoded Album/02 - Second.flac', {
          artist: 'Track Artist',
          album: 'Encoded Album',
          title: 'Second',
          trackNumber: 2,
        });
        const org = new LibraryOrganizer({
          musicDir: root,
          stagingDir: staging,
          transcodeLossless: { enabled: true, bitRate: 96 },
        });
        const result = await org.organizeBatch([
          {
            username: 'u',
            directory: 'Various - Encoded Album',
            filename: '02 - Second.flac',
            directoryFileCount: 1,
          },
        ]);

        expect(result.moved).toBe(1);
        const opusRel = Object.keys(snapshotTree(root)).find(
          (f) => f.endsWith('.opus') && !f.startsWith('_staging/'),
        );
        const opus = join(root, opusRel!);
        const tags = await readAudioTags(opus);
        expect(tags).toMatchObject({ artist: 'Track Artist', title: 'Second', trackNumber: 2 });
        expect(tags.album).toBeTruthy();
        expect(tags.albumArtist).toBeTruthy();
        expect((org as unknown as { batchTagWrites: number }).batchTagWrites).toBe(0);
      },
    );

    it.skipIf(!ffmpegAvailable())(
      'leaves lossless untouched when the hook is disabled',
      async () => {
        const root = tmpRoot();
        const staging = join(root, '_staging');
        seedFlac(staging, 'Boards of Canada - Geogaddi/01 - Music Is Math.flac', {
          artist: 'Boards of Canada',
          album: 'Geogaddi',
          title: 'Music Is Math',
          trackNumber: 1,
        });
        const org = new LibraryOrganizer({
          transcodeLossless: { enabled: false, bitRate: 192 },
          musicDir: root,
          stagingDir: staging,
        });
        const result = await org.organizeBatch([
          {
            username: 'u',
            directory: 'Boards of Canada - Geogaddi',
            filename: '01 - Music Is Math.flac',
            directoryFileCount: 1,
          },
        ]);

        expect(result.moved).toBe(1);
        expect(
          existsSync(join(root, 'Boards of Canada', 'Geogaddi', '01 - Music Is Math.flac')),
        ).toBe(true);
        expect(
          existsSync(join(root, 'Boards of Canada', 'Geogaddi', '01 - Music Is Math.opus')),
        ).toBe(false);
      },
    );

    it.skipIf(!ffmpegAvailable())(
      'transcodes ALAC hiding in an .m4a — extension checks miss it',
      async () => {
        // ALAC (Apple Lossless) uses the same .m4a container as lossy AAC.
        // Browsers cannot decode ALAC (Firefox: NS_ERROR_DOM_MEDIA_METADATA_ERR),
        // so it must be standardized to Opus at ingest like every other lossless.
        const root = tmpRoot();
        const staging = join(root, '_staging');
        seedAudio(
          staging,
          'Matias Aguayo - Support Alien Invasion/09 - Spread This Number.m4a',
          {
            artist: 'Matias Aguayo',
            album: 'Support Alien Invasion',
            title: 'Spread This Number',
            trackNumber: 9,
          },
          'alac',
        );
        const org = new LibraryOrganizer({
          musicDir: root,
          stagingDir: staging,
          transcodeLossless: { enabled: true, bitRate: 96 },
        });
        const result = await org.organizeBatch([
          {
            username: 'u',
            directory: 'Matias Aguayo - Support Alien Invasion',
            filename: '09 - Spread This Number.m4a',
            directoryFileCount: 1,
          },
        ]);

        expect(result.moved).toBe(1);
        const dir = join(root, 'Matias Aguayo', 'Support Alien Invasion');
        expect(existsSync(join(dir, '09 - Spread This Number.opus'))).toBe(true);
        expect(existsSync(join(dir, '09 - Spread This Number.m4a'))).toBe(false);
      },
    );

    it.skipIf(!ffmpegAvailable())('leaves lossy AAC .m4a downloads untouched', async () => {
      const root = tmpRoot();
      const staging = join(root, '_staging');
      seedAudio(
        staging,
        'Matias Aguayo - Support Alien Invasion/01 - Rollerskate.m4a',
        {
          artist: 'Matias Aguayo',
          album: 'Support Alien Invasion',
          title: 'Rollerskate',
          trackNumber: 1,
        },
        'aac',
      );
      const org = new LibraryOrganizer({
        musicDir: root,
        stagingDir: staging,
        transcodeLossless: { enabled: true, bitRate: 96 },
      });
      const result = await org.organizeBatch([
        {
          username: 'u',
          directory: 'Matias Aguayo - Support Alien Invasion',
          filename: '01 - Rollerskate.m4a',
          directoryFileCount: 1,
        },
      ]);

      expect(result.moved).toBe(1);
      const dir = join(root, 'Matias Aguayo', 'Support Alien Invasion');
      expect(existsSync(join(dir, '01 - Rollerskate.m4a'))).toBe(true);
      expect(existsSync(join(dir, '01 - Rollerskate.opus'))).toBe(false);
    });
  });
});

describe('planOrganizeFile (dry run)', () => {
  it('plans the same destination organizeFile actually writes', async () => {
    const root = tmpRoot();
    const src = seed(root, 'Loose/track.mp3', {
      artist: 'Soda Stereo',
      album: 'Canción Animal',
      title: 'De Música Ligera',
      trackNumber: 3,
    });

    const planned = await makeOrg(root).planOrganizeFile(src, 'Loose');
    const outcome = await makeOrg(root).organizeFile(src, 'Loose');

    expect(outcome).toBe(planned.outcome);
    expect(existsSync(planned.destPath)).toBe(true);
  });

  it('leaves every file untouched — no move, no tag rewrite', async () => {
    const root = tmpRoot();
    const src = seed(root, 'Loose/track.mp3', {
      artist: 'Soda Stereo',
      album: 'Canción Animal',
      title: 'De Música Ligera',
    });
    const before = snapshotTree(root);

    const plan = await makeOrg(root).planOrganizeFile(src, 'Loose');

    expect(plan.outcome).toBe('moved');
    expect(snapshotTree(root)).toEqual(before);
  });

  it('accounts for an earlier planned file when two collide on one destination', async () => {
    const root = tmpRoot();
    const tags = { artist: 'Zoé', album: 'Memo Rex Commander', title: 'Love' };
    const a = seed(root, 'A/one.mp3', tags);
    const b = seed(root, 'B/two.mp3', tags);

    const org = makeOrg(root);
    const first = await org.planOrganizeFile(a, 'A');
    const second = await org.planOrganizeFile(b, 'B');

    expect(first.destPath).not.toBe(second.destPath);
    expect(second.destPath).toContain('(2)');
  });

  it('does not flatten a phantom dir while planning', async () => {
    const root = tmpRoot();
    const src = seed(root, 'Loose/track.mp3/track.mp3', {
      artist: 'Caifanes',
      album: 'El Silencio',
      title: 'Nubes',
    });

    await makeOrg(root).planOrganizeFile(src, 'track.mp3');

    expect(existsSync(src)).toBe(true);
  });

  it.skipIf(!ffmpegAvailable())(
    'reports a lossless file as one that would be transcoded when the hook is on',
    async () => {
      const root = tmpRoot();
      const src = seedFlac(root, 'Loose/track.flac', {
        artist: 'Café Tacvba',
        album: 'Re',
        title: 'La Ingrata',
      });

      const org = new LibraryOrganizer({
        musicDir: root,
        transcodeLossless: { enabled: true, bitRate: 96 },
      });
      const plan = await org.planOrganizeFile(src, 'Loose');

      expect(plan.wouldTranscode).toBe(true);
      expect(existsSync(src)).toBe(true);
    },
  );
});

/**
 * Issue #1026. `index.ts` hands ONE LibraryOrganizer to three independent lanes
 * (the addon poller, AcquireWatcher, LibraryImportService), and organizeBatch
 * opens by clearing per-batch instance state. Before #809 the poller's organize
 * ran inside a non-reentrant tick so an overlap was impossible; now it runs on a
 * background pump, and two lanes can interleave on the shared instance.
 */
describe('LibraryOrganizer concurrency (#1026)', () => {
  it('serializes overlapping batches so one lane cannot clear the other’s touched dirs', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'A - One/01 - a.mp3', {
      artist: 'Aaa',
      album: 'One',
      title: 'a',
      trackNumber: 1,
    });
    seed(staging, 'B - Two/01 - b.mp3', {
      artist: 'Bbb',
      album: 'Two',
      title: 'b',
      trackNumber: 1,
    });

    // One instance, deliberately — that is the shape index.ts creates.
    const org = makeOrg(root, staging);
    const [ra, rb] = await Promise.all([
      org.organizeBatch([
        { username: 'u', directory: 'A - One', filename: '01 - a.mp3', directoryFileCount: 1 },
      ]),
      org.organizeBatch([
        { username: 'u', directory: 'B - Two', filename: '01 - b.mp3', directoryFileCount: 1 },
      ]),
    ]);

    expect(ra.moved).toBe(1);
    expect(rb.moved).toBe(1);
    // Each batch must report its OWN album dir. Measured before the fix, batch A
    // came back owning BOTH — the two lanes accumulate into one shared
    // touchedAlbumDirs, so a batch reconciles (and reports) an album folder that
    // belongs to a different lane entirely.
    expect(ra.affectedAlbumDirs).toEqual([join(root, 'Aaa', 'One')]);
    expect(rb.affectedAlbumDirs).toEqual([join(root, 'Bbb', 'Two')]);
  });

  it('keeps the queue alive when a batch rejects', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'C - Three/01 - c.mp3', {
      artist: 'Ccc',
      album: 'Three',
      title: 'c',
      trackNumber: 1,
    });
    const org = makeOrg(root, staging);

    // Reach past `private` deliberately: the serialization chain is the unit
    // under test, and the only way one lane's rejection can reach the next lane
    // is through it. The poller already treats a throwing organizeBatch as a
    // real case (`'organize step failed for addon batch'`).
    const inner = 'organizeBatchExclusive' as keyof LibraryOrganizer;
    const real = (org as unknown as Record<string, unknown>)[inner];
    (org as unknown as Record<string, unknown>)[inner] = async () => {
      throw new Error('boom');
    };
    const failed = org.organizeBatch([
      { username: 'u', directory: 'C - Three', filename: '01 - c.mp3', directoryFileCount: 1 },
    ]);
    await expect(failed).rejects.toThrow('boom');

    (org as unknown as Record<string, unknown>)[inner] = real;
    const after = await org.organizeBatch([
      { username: 'u', directory: 'C - Three', filename: '01 - c.mp3', directoryFileCount: 1 },
    ]);
    expect(after.moved).toBe(1);
  });
});

// Issue #747 (owner ruling 2026-09-25): a multi-disc release files as
// `D-NN - Title` in ONE album folder; a single-disc album keeps `NN - Title`.
describe('LibraryOrganizer multi-disc filenames (#747)', () => {
  const file = (directory: string, filename: string, count: number) => ({
    username: 'u',
    directory,
    filename,
    directoryFileCount: count,
  });

  it('keeps `NN - Title` for a single-disc album tagged 1/1', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'Solo/01 - One.mp3', {
      artist: 'Solo',
      album: 'Alone',
      title: 'One',
      trackNumber: 1,
      disc: '1/1',
    });
    const org = makeOrg(root, staging);
    await org.organizeBatch([file('Solo', '01 - One.mp3', 1)]);
    expect(readdirSync(join(root, 'Solo', 'Alone'))).toEqual(['01 - One.mp3']);
  });

  it('prefixes the disc on every track of a two-disc release, in one folder', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    seed(staging, 'Twin/01 - Dawn.mp3', {
      artist: 'Twin',
      album: 'Halves',
      title: 'Dawn',
      trackNumber: 1,
      disc: '1/2',
    });
    seed(staging, 'Twin/CD2 01 - Dusk.mp3', {
      artist: 'Twin',
      album: 'Halves',
      title: 'Dusk',
      trackNumber: 1,
      disc: '2/2',
    });
    const org = makeOrg(root, staging);
    await org.organizeBatch([
      file('Twin', '01 - Dawn.mp3', 2),
      file('Twin', 'CD2 01 - Dusk.mp3', 2),
    ]);
    expect(readdirSync(join(root, 'Twin', 'Halves')).sort()).toEqual([
      '1-01 - Dawn.mp3',
      '2-01 - Dusk.mp3',
    ]);
  });

  it('gives disc 2 its own name instead of a ` (2)` collision suffix, and keeps both', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    // The same title at the same position on both discs: before #747 this was
    // `01 - Intro.mp3` + `01 - Intro (2).mp3`, indistinguishable from a dup.
    seed(staging, 'Pair/a/01 - Intro.mp3', {
      artist: 'Pair',
      album: 'Mirror',
      title: 'Intro',
      trackNumber: 1,
      disc: '1',
    });
    seed(staging, 'Pair/b/01 - Intro.mp3', {
      artist: 'Pair',
      album: 'Mirror',
      title: 'Intro',
      trackNumber: 1,
      disc: '2',
    });
    const org = makeOrg(root, staging);
    await org.organizeBatch([
      file('Pair/a', '01 - Intro.mp3', 1),
      file('Pair/b', '01 - Intro.mp3', 1),
    ]);
    const names = readdirSync(join(root, 'Pair', 'Mirror')).sort();
    // Disc 1 alone (bare `1`, no total) cannot be told multi-disc; disc 2 can.
    expect(names).toEqual(['01 - Intro.mp3', '2-01 - Intro.mp3']);
    expect(names.some((n) => n.includes('(2)'))).toBe(false);
  });

  it.if(ffmpegAvailable())(
    'reads a Vorbis disc total: disc 1 of 2 alone still files as 1-NN',
    async () => {
      const root = tmpRoot();
      const staging = join(root, '_staging');
      seedFlac(staging, 'Half/01 - First.flac', {
        artist: 'Half',
        album: 'Whole',
        title: 'First',
        trackNumber: 1,
        disc: '1/2',
      });
      const org = makeOrg(root, staging);
      await org.organizeBatch([file('Half', '01 - First.flac', 1)]);
      expect(readdirSync(join(root, 'Half', 'Whole'))).toEqual(['1-01 - First.flac']);
    },
  );

  it("does not skip a disc-2 MP3 against disc 1's same-titled FLAC", async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    mkdirSync(join(root, 'Pair', 'Mirror'), { recursive: true });
    writeFileSync(join(root, 'Pair', 'Mirror', '1-01 - Intro.flac'), 'x');
    seed(staging, 'Pair CD2/01 - Intro.mp3', {
      artist: 'Pair',
      album: 'Mirror',
      title: 'Intro',
      trackNumber: 1,
      disc: '2/2',
    });
    const org = new LibraryOrganizer({
      transcodeLossless: { enabled: false, bitRate: 192 },
      musicDir: root,
      stagingDir: staging,
      preferFlacSkipMp3: true,
      autoDedupe: false,
    });
    const result = await org.organizeBatch([file('Pair CD2', '01 - Intro.mp3', 1)]);
    expect(result.moved).toBe(1);
    expect(readdirSync(join(root, 'Pair', 'Mirror')).sort()).toEqual([
      '1-01 - Intro.flac',
      '2-01 - Intro.mp3',
    ]);
  });

  it('still skips an MP3 against the FLAC of the same disc', async () => {
    const root = tmpRoot();
    const staging = join(root, '_staging');
    mkdirSync(join(root, 'Pair', 'Mirror'), { recursive: true });
    writeFileSync(join(root, 'Pair', 'Mirror', '2-01 - Intro.flac'), 'x');
    seed(staging, 'Pair CD2/01 - Intro.mp3', {
      artist: 'Pair',
      album: 'Mirror',
      title: 'Intro',
      trackNumber: 1,
      disc: '2/2',
    });
    const org = new LibraryOrganizer({
      transcodeLossless: { enabled: false, bitRate: 192 },
      musicDir: root,
      stagingDir: staging,
      preferFlacSkipMp3: true,
    });
    const result = await org.organizeBatch([file('Pair CD2', '01 - Intro.mp3', 1)]);
    expect(result.skipped).toBe(1);
  });

  it('plans the disc prefix in a dry run too', async () => {
    const root = tmpRoot();
    const src = seed(root, 'Loose/05 - Coda.mp3', {
      artist: 'Loose',
      album: 'Set',
      title: 'Coda',
      trackNumber: 5,
      disc: '2/3',
    });
    const plan = await makeOrg(root).planOrganizeFile(src);
    expect(plan.destPath).toBe(join(root, 'Loose', 'Set', '2-05 - Coda.mp3'));
  });
});
