import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, beforeEach, spyOn } from 'bun:test';
import { Database } from 'bun:sqlite';
import { applySchema } from '../db.js';
import {
  artistFieldsFromParse,
  buildLibrary,
  songId,
  albumIdFor,
  artistIdFor,
  isLooseSinglesBucket,
  mostCommonGenre,
  nfc,
  LibraryScanner,
  type ScannedTrack,
} from './library-scanner.js';
import { normalizeArtistForGrouping } from './album-grouping.js';
import { loadSplitAuthority } from './artist-identity-store.js';
import { mutateArtistIdentity } from './artist-identity-mutate.js';
import { loadGenreOverrides, upsertGenreOverride } from './genre-overrides.js';
import { loadGenreContext } from './genre-split.js';

function track(p: Partial<ScannedTrack> & { relPath: string }): ScannedTrack {
  return {
    size: 1000,
    mtimeMs: Date.parse('2026-01-01T00:00:00Z'),
    suffix: 'mp3',
    contentType: 'audio/mpeg',
    duration: 200,
    bitRate: 320,
    ...p,
  };
}

describe('artistFieldsFromParse (#1601)', () => {
  const parse = (artist: string, artists: string[], tagTypes: string[] = ['vorbis']) =>
    artistFieldsFromParse({ artist, artists }, { tagTypes });

  it('trusts a list the file stores as a list', () => {
    expect(parse('KAROL G', ['KAROL G;Marco Antonio Solís'])).toEqual({
      artist: 'KAROL G',
      artistList: ['KAROL G', 'Marco Antonio Solís'],
    });
    expect(parse('A', ['A', 'B'], ['ID3v2.4'])).toEqual({ artist: 'A', artistList: ['A', 'B'] });
  });

  it('restores an ID3v2.3 credit the parser cut at its slash, and never trusts the cut', () => {
    expect(parse('Hugo Fattoruso', ['Hugo Fattoruso', 'Ruben Rada'], ['ID3v2.3', 'ID3v1'])).toEqual(
      {
        artist: 'Hugo Fattoruso/Ruben Rada',
      },
    );
    expect(parse('AC', ['AC', 'DC'], ['ID3v2.3'])).toEqual({ artist: 'AC/DC' });
  });

  it('does not mistake a plain ARTIST with a semicolon for a list the file stores', () => {
    expect(parse('Foo; Bar', ['Foo; Bar'])).toEqual({ artist: 'Foo; Bar' });
  });

  it('adds nothing for a single artist', () => {
    expect(parse('Daft Punk', ['Daft Punk'])).toEqual({ artist: 'Daft Punk' });
    expect(parse('Gramatik/Luxas', ['Gramatik/Luxas'])).toEqual({ artist: 'Gramatik/Luxas' });
    expect(artistFieldsFromParse(undefined, undefined)).toEqual({ artist: undefined });
  });
});

describe('buildLibrary — the file own artist list (#1601)', () => {
  const file = track({
    relPath: 'KAROL G/Album/01.opus',
    artist: 'KAROL G',
    albumArtist: 'KAROL G',
    album: 'Album',
    title: 'Song',
    artistList: ['KAROL G', 'Marco Antonio Solís'],
  });
  const links = (built: ReturnType<typeof buildLibrary>) =>
    built.songArtists.map((l) => l.artistId);

  it('links every name, even with no name known, and leaves the displayed credit alone', () => {
    const built = buildLibrary([file]);
    expect(links(built)).toEqual([artistIdFor('KAROL G'), artistIdFor('Marco Antonio Solís')]);
    expect(built.songs[0]!.artist).toBe('KAROL G');
    expect(built.songs[0]!.artistId).toBe(artistIdFor('KAROL G'));
    expect(built.artists.map((a) => a.name)).toContain('Marco Antonio Solís');
  });

  it('settles a stripped separator the name rule could not', () => {
    const built = buildLibrary([
      track({
        relPath: 'Duo/Tango/01.opus',
        artist: 'Duo Uno  Duo Dos',
        albumArtist: 'Duo Uno  Duo Dos',
        album: 'Tango',
        artistList: ['Duo Uno', 'Duo Dos'],
      }),
    ]);
    expect(links(built)).toEqual([artistIdFor('Duo Uno'), artistIdFor('Duo Dos')]);
    expect(built.artists.find((a) => a.name === 'Duo Uno  Duo Dos')!.splitCompound).toBe(true);
  });

  it('yields to a person who said it is one act', () => {
    const built = buildLibrary([file], undefined, undefined, {
      confirmedArtists: new Set<string>(),
      canonicalWhole: new Set(['karol g']),
      aliases: new Map<string, string>(),
    });
    expect(links(built)).toEqual([artistIdFor('KAROL G')]);
  });

  it('yields to a person who named the members', () => {
    const built = buildLibrary([file], undefined, undefined, {
      confirmedArtists: new Set<string>(),
      canonicalWhole: new Set<string>(),
      aliases: new Map<string, string>(),
      explicitSplits: new Map([['karol g', ['KAROL G', 'Someone Else']]]),
    });
    expect(links(built)).toEqual([artistIdFor('KAROL G'), artistIdFor('Someone Else')]);
  });

  it('applies an alias to a listed name', () => {
    const built = buildLibrary([file], undefined, undefined, {
      confirmedArtists: new Set<string>(),
      canonicalWhole: new Set<string>(),
      aliases: new Map([['marco antonio solis', 'Marco A. Solís']]),
    });
    expect(links(built)).toContain(artistIdFor('Marco A. Solís'));
  });

  it('keeps a guest the credit bills as featuring', () => {
    const built = buildLibrary([{ ...file, artist: 'KAROL G feat. Marco Antonio Solís' }]);
    expect(built.songArtists.map((l) => [l.artistId, l.role])).toEqual([
      [artistIdFor('KAROL G'), 'primary'],
      [artistIdFor('Marco Antonio Solís'), 'featuring'],
    ]);
  });
});

describe('buildLibrary (pure aggregation)', () => {
  it('groups tracks into albums + artists and mints stable ids', () => {
    const built = buildLibrary([
      track({
        relPath: 'Daft Punk/Discovery/01.mp3',
        artist: 'Daft Punk',
        album: 'Discovery',
        title: 'One More Time',
        track: 1,
      }),
      track({
        relPath: 'Daft Punk/Discovery/02.mp3',
        artist: 'Daft Punk',
        album: 'Discovery',
        title: 'Aerodynamic',
        track: 2,
      }),
    ]);

    expect(built.songs).toHaveLength(2);
    expect(built.albums).toHaveLength(1);
    expect(built.artists).toHaveLength(1);
    expect(built.albums[0]!.songCount).toBe(2);
    expect(built.albums[0]!.duration).toBe(400);
    expect(built.albums[0]!.id).toBe(albumIdFor('Daft Punk', 'Discovery'));
    expect(built.songs[0]!.id).toBe(songId('Daft Punk/Discovery/01.mp3'));
    expect(built.songs[0]!.albumId).toBe(built.albums[0]!.id);
    expect(built.artists[0]!.albumCount).toBe(1);
  });

  it('mostCommonGenre: the album label is the modal primary genre, not scan order (#222)', () => {
    expect(mostCommonGenre([])).toBeNull();
    expect(mostCommonGenre([null, undefined])).toBeNull();
    // The bug this fixes: 3 Rock tracks + 1 leading Jazz must read as Rock, not
    // Jazz just because the Jazz track was processed first.
    expect(mostCommonGenre(['Jazz', 'Rock', 'Rock', 'Rock'])).toBe('Rock');
    // A genuine tie breaks toward the first-seen genre (deterministic).
    expect(mostCommonGenre(['Pop', 'Rock', 'Pop', 'Rock'])).toBe('Pop');
    // Nulls are ignored, not counted.
    expect(mostCommonGenre([null, 'Folk', null, 'Folk', 'Rock'])).toBe('Folk');
  });

  it('keys album/artist cover ids on the group id so canonical artwork resolves', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Alb/01.mp3', artist: 'A', album: 'Alb', title: 'T', track: 1 }),
    ]);
    // Album cover id == album id; artist cover id == artist id (so the cover
    // route can look canonical artwork up by these ids); songs keep their own id.
    expect(built.albums[0]!.coverArt).toBe(built.albums[0]!.id);
    expect(built.artists[0]!.coverArt).toBe(built.artists[0]!.id);
    expect(built.songs[0]!.coverArt).toBe(built.songs[0]!.id);
  });

  it('applies a metadata override: re-buckets under the corrected artist/year', () => {
    const rawAlbumId = albumIdFor('<Desconocido>', 'Selva');
    const overrides = new Map([
      [rawAlbumId, { artist: 'La Portuaria', album: 'Selva', year: 1996 }],
    ]);
    const built = buildLibrary(
      [
        track({
          relPath: '<Desconocido>/Selva/01.mp3',
          artist: '<Desconocido>',
          album: 'Selva',
          title: 'T',
          year: 2009,
        }),
      ],
      undefined,
      overrides,
    );
    expect(built.artists[0]!.name).toBe('La Portuaria');
    expect(built.albums[0]!.artist).toBe('La Portuaria');
    expect(built.albums[0]!.id).toBe(albumIdFor('La Portuaria', 'Selva'));
    expect(built.albums[0]!.year).toBe(1996);
    // songId is path-derived → unchanged, so curation/playlist refs survive.
    expect(built.songs[0]!.id).toBe(songId('<Desconocido>/Selva/01.mp3'));
    expect(built.songs[0]!.artistId).toBe(built.artists[0]!.id);
  });

  it('reproduces the same corrected grouping on a simulated rescan', () => {
    const overrides = new Map([
      [albumIdFor('<Desconocido>', 'Selva'), { artist: 'La Portuaria', album: 'Selva' }],
    ]);
    const tracks = [
      track({
        relPath: '<Desconocido>/Selva/01.mp3',
        artist: '<Desconocido>',
        album: 'Selva',
        title: 'T',
      }),
    ];
    const a = buildLibrary(tracks, undefined, overrides);
    const b = buildLibrary(tracks, undefined, overrides);
    expect(b.albums[0]!.id).toBe(a.albums[0]!.id);
    expect(b.artists[0]!.id).toBe(a.artists[0]!.id);
  });

  it('collapses edition variants into one album via the group key', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Album/01.mp3', artist: 'A', album: 'Circus', title: 'T1' }),
      track({
        relPath: 'A/Album (Deluxe Edition)/01.mp3',
        artist: 'A',
        album: 'Circus (Deluxe Edition)',
        title: 'T2',
      }),
    ]);
    // Both editions share a group key → one album id; display name is the shortest.
    expect(built.albums).toHaveLength(1);
    expect(built.albums[0]!.name).toBe('Circus');
    expect(built.albums[0]!.songCount).toBe(2);
  });

  it('infers album from the folder leaf when the album tag is missing', () => {
    const built = buildLibrary([
      track({
        relPath: 'Some Artist/Greatest Hits/01.mp3',
        artist: 'Some Artist',
        title: 'Hit',
        album: undefined,
      }),
    ]);
    expect(built.albums[0]!.name).toBe('Greatest Hits');
  });

  it('falls back to Unknown Artist/Album and a filename-derived title with no tags', () => {
    const built = buildLibrary([track({ relPath: 'loose-file.mp3' })]);
    expect(built.songs[0]!.artist).toBe('Unknown Artist');
    expect(built.songs[0]!.title).toBe('loose-file');
  });
});

/**
 * Issue #747, end to end. Album identity deliberately collapses discs into one
 * row, so `(disc, title)` is the only thing separating a title that legitimately
 * repeats across discs. Before the fix the second file was dropped during
 * selection and never became a `library_songs` row — no error, no report, and
 * `library_albums.song_count` simply read low.
 */
describe('a title repeated across discs (issue #747)', () => {
  const disc = (n: number, t: string, i: number) =>
    track({
      relPath: `El Salmon/CD${n}/${String(i).padStart(2, '0')} - ${t}.flac`,
      suffix: 'flac',
      artist: 'Andres Calamaro',
      album: 'El Salmon',
      title: t,
      track: i,
      disc: n,
    });

  it('keeps every file, so song_count matches what is on disk', () => {
    const built = buildLibrary([
      disc(1, 'Revolucion Turra', 1),
      disc(1, 'Output', 2),
      disc(2, 'Revolucion Turra', 1),
      disc(2, 'All You Need Is Pop', 2),
    ]);
    expect(built.songs).toHaveLength(4);
    expect(built.albums).toHaveLength(1);
    expect(built.albums[0]!.songCount).toBe(4);
  });

  it('mints a distinct song id per disc, since the id is sha1(path)', () => {
    const built = buildLibrary([disc(1, 'Revolucion Turra', 1), disc(2, 'Revolucion Turra', 1)]);
    const ids = built.songs.map((s) => s.id);
    expect(new Set(ids).size).toBe(2);
    expect(built.songs.map((s) => s.disc).sort()).toEqual([1, 2]);
  });

  it('still collapses a format-duplicate inside one disc', () => {
    // Disc must add a dimension to selection, never switch it off.
    const built = buildLibrary([
      disc(1, 'Revolucion Turra', 1),
      track({
        relPath: 'El Salmon/CD1/01 - Revolucion Turra.mp3',
        artist: 'Andres Calamaro',
        album: 'El Salmon',
        title: 'Revolucion Turra',
        track: 1,
        disc: 1,
      }),
    ]);
    expect(built.songs).toHaveLength(1);
    expect(built.songs[0]!.suffix).toBe('flac');
  });
});

/**
 * Issue #1089, end to end. A tag title's leading digit is not always a
 * track-number prefix — the selection key used to strip it unconditionally,
 * so two distinct songs whose own titles start with a digit collided into
 * one key and one was dropped, never becoming a `library_songs` row. Real
 * prod case: Guy J — Esperanza, track 11 "7 Steps" vs track 5 "2 Steps".
 */
describe('a title starting with its own digit (issue #1089)', () => {
  it('keeps two titles that would collide if their leading digits were blindly stripped', () => {
    const built = buildLibrary([
      track({
        relPath: 'Guy J/Esperanza/11 - 7 Steps.opus',
        suffix: 'opus',
        artist: 'Guy J',
        album: 'Esperanza',
        title: '7 Steps',
        track: 11,
      }),
      track({
        relPath: 'Guy J/Esperanza/05 - 2 Steps.opus',
        suffix: 'opus',
        artist: 'Guy J',
        album: 'Esperanza',
        title: '2 Steps',
        track: 5,
      }),
    ]);
    expect(built.songs).toHaveLength(2);
    expect(built.songs.map((s) => s.title).sort()).toEqual(['2 Steps', '7 Steps']);
  });

  it('still collapses a genuine track-number-prefixed duplicate (the benign, common shape)', () => {
    const built = buildLibrary([
      track({
        relPath: 'Artist/Album/04 - Quieto.mp3',
        artist: 'Artist',
        album: 'Album',
        title: '04 Quieto',
        track: 4,
      }),
      track({
        relPath: 'Artist/Album/Quieto.flac',
        suffix: 'flac',
        artist: 'Artist',
        album: 'Album',
        title: 'Quieto',
        track: 4,
      }),
    ]);
    expect(built.songs).toHaveLength(1);
    expect(built.songs[0]!.suffix).toBe('flac');
  });
});

describe('loose singles (un-bucketing)', () => {
  it('flags the synthetic Singles bucket and album-less tracks', () => {
    expect(isLooseSinglesBucket('Alfredo Casero/Singles', 'Singles')).toBe(true);
    expect(isLooseSinglesBucket('Alfredo Casero/Singles', 'Mi Canción')).toBe(true); // leaf == Singles
    expect(isLooseSinglesBucket('A/B', 'Unknown Album')).toBe(true);
    expect(isLooseSinglesBucket('Daft Punk/Discovery', 'Discovery')).toBe(false);
  });

  it('turns a force-tagged <Artist>/Singles/ track into its own single named after the title', () => {
    // Mirrors a legacy file the organizer wrote with album="Singles".
    const built = buildLibrary([
      track({
        relPath: 'Alfredo Casero/Singles/Mi Cancion.mp3',
        artist: 'Alfredo Casero',
        album: 'Singles',
        title: 'Mi Cancion',
      }),
    ]);
    expect(built.albums).toHaveLength(1);
    expect(built.albums[0]!.name).toBe('Mi Cancion');
    expect(built.albums[0]!.id).toBe(albumIdFor('Alfredo Casero', 'Mi Cancion'));
  });

  it('gives each loose single its own album card', () => {
    const built = buildLibrary([
      track({
        relPath: 'Alfredo Casero/Singles/Song A.mp3',
        artist: 'Alfredo Casero',
        album: 'Singles',
        title: 'Song A',
      }),
      track({
        relPath: 'Alfredo Casero/Singles/Song B.mp3',
        artist: 'Alfredo Casero',
        album: 'Singles',
        title: 'Song B',
      }),
    ]);
    expect(built.albums).toHaveLength(2);
    expect(built.albums.map((a) => a.name).sort()).toEqual(['Song A', 'Song B']);
    // One artist, two single "releases".
    expect(built.artists).toHaveLength(1);
    expect(built.artists[0]!.albumCount).toBe(2);
  });

  it('collapses format-duplicates of the same single into one card', () => {
    const built = buildLibrary([
      track({
        relPath: 'Alfredo Casero/Singles/Hit.mp3',
        artist: 'Alfredo Casero',
        album: 'Singles',
        title: 'Hit',
        suffix: 'mp3',
      }),
      track({
        relPath: 'Alfredo Casero/Singles/Hit.flac',
        artist: 'Alfredo Casero',
        album: 'Singles',
        title: 'Hit',
        suffix: 'flac',
      }),
    ]);
    expect(built.songs).toHaveLength(1);
    expect(built.albums).toHaveLength(1);
    expect(built.songs[0]!.suffix).toBe('flac'); // lossless wins
  });

  // Issue #593 — measured on prod: 34 of 34 review-queue albums had this exact
  // shape. spotdl writes ALBUMARTIST="Various Artists" + ALBUM="Unknown" on every
  // track of a Spotify *playlist* download, so each track collapsed into its own
  // one-track "Various Artists" release with the real performer stranded in the
  // track artist. VA is only meaningful for a real multi-track compilation.
  it('adopts the track artist when a Various Artists track collapses to a single', () => {
    const built = buildLibrary([
      track({
        relPath: 'Various Artists/Unknown/04 - Luces.mp3',
        artist: 'Paulo Londra',
        albumArtist: 'Various Artists',
        album: 'Unknown',
        title: 'Luces',
        track: 4,
      }),
    ]);
    expect(built.albums).toHaveLength(1);
    expect(built.albums[0]!.name).toBe('Luces');
    expect(built.albums[0]!.artist).toBe('Paulo Londra');
    expect(built.albums[0]!.id).toBe(albumIdFor('Paulo Londra', 'Luces'));
    expect(built.artists.map((a) => a.name)).toEqual(['Paulo Londra']);
  });

  describe('list credits (#1526)', () => {
    const solo = track({
      relPath: 'Gramatik/Epigram/01 - Solo.opus',
      artist: 'Gramatik',
      albumArtist: 'Gramatik',
      album: 'Epigram',
      title: 'Solo',
    });
    const creditsOf = (built: ReturnType<typeof buildLibrary>, path: string) => {
      const id = built.songs.find((s) => s.path === path)!.id;
      return built.songArtists.filter((l) => l.parentId === id).map((l) => l.artistId);
    };

    it('links both artists on a normal album, however the file bills them', () => {
      const path = 'Gramatik/Epigram/02 - Duet.opus';
      const built = buildLibrary([
        solo,
        track({
          relPath: path,
          artist: 'Luxas/Gramatik',
          albumArtist: 'Gramatik',
          album: 'Epigram',
          title: 'Duet',
        }),
      ]);
      expect(creditsOf(built, path)).toEqual([artistIdFor('Luxas'), artistIdFor('Gramatik')]);
      expect(built.artists.map((a) => a.name)).toContain('Luxas');
    });

    it('turns a playlist file from a fake artist into its members', () => {
      const path = 'Various Artists/Unknown/1-13 - Lachesis.opus';
      const built = buildLibrary([
        solo,
        track({
          relPath: path,
          artist: 'Gramatik/Luxas',
          albumArtist: 'Various Artists',
          album: 'Unknown',
          title: 'Lachesis',
        }),
      ]);
      expect(creditsOf(built, path)).toEqual([artistIdFor('Gramatik'), artistIdFor('Luxas')]);

      const fake = built.artists.find((a) => a.name === 'Gramatik/Luxas')!;
      expect(fake.splitCompound).toBe(true);
      const album = built.albums.find((a) => a.name === 'Lachesis')!;
      expect(
        built.albumArtists.filter((l) => l.parentId === album.id).map((l) => l.artistId),
      ).toEqual([artistIdFor('Gramatik'), artistIdFor('Luxas')]);
    });

    it('keeps the song id and album id, so nothing keyed on them moves', () => {
      const file = track({
        relPath: 'Various Artists/Unknown/1-13 - Lachesis.opus',
        artist: 'Gramatik/Luxas',
        albumArtist: 'Various Artists',
        album: 'Unknown',
        title: 'Lachesis',
      });
      const whole = buildLibrary([file]);
      const split = buildLibrary([solo, file]);
      const song = (b: typeof whole) => b.songs.find((s) => s.path === file.relPath)!;
      expect(song(split).id).toBe(song(whole).id);
      expect(song(split).albumId).toBe(song(whole).albumId);
    });

    it('files a split playlist song under its first credited artist, keeping its album', () => {
      const file = track({
        relPath: 'Various Artists/Unknown/1-13 - Lachesis.opus',
        artist: 'Gramatik/Luxas',
        albumArtist: 'Various Artists',
        album: 'Unknown',
        title: 'Lachesis',
      });
      const song = buildLibrary([solo, file]).songs.find((s) => s.path === file.relPath)!;
      expect(song.artistId).toBe(artistIdFor('Gramatik'));
      expect(song.albumArtistId).toBe(artistIdFor('Gramatik/Luxas'));
    });

    describe('an album whose album artist is a list credit (#1804)', () => {
      const anitta = track({
        relPath: 'Anitta/Bang/01 - Bang.opus',
        artist: 'Anitta',
        albumArtist: 'Anitta',
        album: 'Bang',
        title: 'Bang',
      });
      const single = (credit: string, title: string) =>
        track({
          relPath: `${credit.replace(/\//g, ', ')}/${title}/01 - ${title}.opus`,
          artist: credit,
          albumArtist: credit,
          album: title,
          title,
        });
      const ownersOf = (built: ReturnType<typeof buildLibrary>, name: string) => {
        const album = built.albums.find((a) => a.name === name)!;
        return {
          owner: album.artistId,
          credited: built.albumArtists
            .filter((l) => l.parentId === album.id)
            .map((l) => l.artistId),
        };
      };

      it('is owned by its first known member and credited to every member', () => {
        const built = buildLibrary([anitta, single('Anitta/Maluma', 'El Que Espera')]);
        expect(ownersOf(built, 'El Que Espera')).toEqual({
          owner: artistIdFor('Anitta'),
          credited: [artistIdFor('Anitta'), artistIdFor('Maluma')],
        });
        const album = built.albums.find((a) => a.name === 'El Que Espera')!;
        expect(album.id).toBe(albumIdFor('Anitta/Maluma', 'El Que Espera'));
      });

      it('skips an unknown first member for a known one', () => {
        const built = buildLibrary([anitta, single('Peso Pluma/Anitta', 'BELLAKEO')]);
        expect(ownersOf(built, 'BELLAKEO').owner).toBe(artistIdFor('Anitta'));
      });

      it('leaves the compound row owning nothing, and the member keeps its own name', () => {
        const built = buildLibrary([anitta, single('Anitta/Maluma', 'El Que Espera')]);
        const compound = built.artists.find((a) => a.id === artistIdFor('Anitta/Maluma'));
        expect(compound?.albumCount ?? 0).toBe(0);
        const member = built.artists.find((a) => a.id === artistIdFor('Anitta'))!;
        expect(member).toMatchObject({ name: 'Anitta', albumCount: 2 });
        expect(built.artists.find((a) => a.id === artistIdFor('Maluma'))!.albumCount).toBe(1);
      });

      it('keeps the credit as the owner when it does not split', () => {
        const built = buildLibrary([single('Hugo Fattoruso/Ruben Rada', 'Dúo')]);
        expect(ownersOf(built, 'Dúo').owner).toBe(artistIdFor('Hugo Fattoruso/Ruben Rada'));
      });
    });

    it('leaves a split song on a normal album with the owner it credits', () => {
      const path = 'Rihanna/Reloaded/15 - Duet.opus';
      const built = buildLibrary([
        track({
          relPath: 'Rihanna/Solo/01.opus',
          artist: 'Rihanna',
          albumArtist: 'Rihanna',
          album: 'Solo',
        }),
        track({
          relPath: path,
          artist: 'Maroon 5/Rihanna',
          albumArtist: 'Rihanna',
          album: 'Reloaded',
          title: 'Duet',
        }),
      ]);
      expect(built.songs.find((s) => s.path === path)!.artistId).toBe(artistIdFor('Rihanna'));
    });

    it('keeps a song with its album artist when the credit does not name them', () => {
      const path = 'JACKBOYS/JACKBOYS 2/05 - Duet.opus';
      const built = buildLibrary([
        track({
          relPath: 'Travis Scott/Solo/01.opus',
          artist: 'Travis Scott',
          albumArtist: 'Travis Scott',
          album: 'Solo',
        }),
        track({
          relPath: path,
          artist: 'Travis Scott/GloRilla',
          albumArtist: 'JACKBOYS',
          album: 'JACKBOYS 2',
          title: 'Duet',
        }),
      ]);
      expect(built.songs.find((s) => s.path === path)!.artistId).toBe(artistIdFor('JACKBOYS'));
      expect(creditsOf(built, path)).toEqual([
        artistIdFor('Travis Scott'),
        artistIdFor('GloRilla'),
      ]);
    });

    it('leaves AC/DC as one artist', () => {
      const path = 'AC DC/Back in Black/01 - Hells Bells.opus';
      const built = buildLibrary([
        solo,
        track({
          relPath: path,
          artist: 'AC/DC',
          albumArtist: 'AC/DC',
          album: 'Back in Black',
          title: 'Hells Bells',
        }),
      ]);
      expect(creditsOf(built, path)).toEqual([artistIdFor('AC/DC')]);
      expect(built.artists.find((a) => a.name === 'AC/DC')!.splitCompound).toBe(false);
    });
  });

  it('leaves a real multi-track Various Artists compilation grouped under VA', () => {
    const comp = (n: string, artist: string) =>
      track({
        relPath: `Various Artists/Verano Hits/0${n} - ${n}.mp3`,
        artist,
        albumArtist: 'Various Artists',
        album: 'Verano Hits',
        title: n,
      });
    const built = buildLibrary([comp('T1', 'Mora'), comp('T2', 'Becky G'), comp('T3', 'Fuego')]);
    expect(built.albums).toHaveLength(1);
    expect(built.albums[0]!.name).toBe('Verano Hits');
    expect(built.albums[0]!.artist).toBe('Various Artists');
  });

  // Issue #817: the per-track ARTIST tag used to be honoured only when albumArtist
  // was "Various Artists" and discarded everywhere else, so a collaboration credit
  // was unwritable on a normal album — the tag landed on disk, the rescan read it,
  // and resolveTags overwrote it with the album artist. Green Velvet's *Unshakable*
  // is credited with 13 different collaborators and stored all 13 as bare
  // "Green Velvet".
  it('keeps a per-track collaboration credit on a non-VA album (issue #817)', () => {
    const built = buildLibrary([
      track({
        relPath: 'Green Velvet/Unshakable/01.mp3',
        artist: 'Green Velvet, Riva Starr',
        albumArtist: 'Green Velvet',
        album: 'Unshakable',
        title: 'Leave My Body',
      }),
      track({
        relPath: 'Green Velvet/Unshakable/02.mp3',
        artist: 'Green Velvet',
        albumArtist: 'Green Velvet',
        album: 'Unshakable',
        title: 'Move Your Body',
      }),
    ]);

    const collab = built.songs.find((x) => x.title === 'Leave My Body')!;
    // The credit follows the tag…
    expect(collab.artist).toBe('Green Velvet, Riva Starr');
    // …while ownership stays with the album artist, so the compound cannot mint
    // an artist of its own and fragment the grid.
    expect(collab.artistId).toBe(artistIdFor('Green Velvet'));
    expect(collab.albumArtist).toBe('Green Velvet');

    // One album, still owned by Green Velvet — no album id churn.
    expect(built.albums).toHaveLength(1);
    expect(built.albums[0]!.artist).toBe('Green Velvet');
  });

  it('splits the credit once the collaborator is independently confirmed', () => {
    const built = buildLibrary([
      track({
        relPath: 'Green Velvet/Unshakable/01.mp3',
        artist: 'Green Velvet, Riva Starr',
        albumArtist: 'Green Velvet',
        album: 'Unshakable',
        title: 'Leave My Body',
      }),
      // `splitCredits` is confirmation-gated — it only splits a compound whose
      // every part is a known artist. Riva Starr owning something is what opens
      // the gate.
      track({
        relPath: 'Riva Starr/Serious Danger/01.mp3',
        artist: 'Riva Starr',
        albumArtist: 'Riva Starr',
        album: 'Serious Danger',
        title: 'X',
      }),
    ]);

    const song = built.songs.find((x) => x.title === 'Leave My Body')!;
    const credits = built.songArtists
      .filter((l) => l.parentId === song.id)
      .sort((a, b) => a.position - b.position)
      .map((l) => l.artistId);
    expect(credits).toEqual([artistIdFor('Green Velvet'), artistIdFor('Riva Starr')]);
    // Ownership is still the album artist — the split changes the credit, not who
    // the track belongs to.
    expect(song.artistId).toBe(artistIdFor('Green Velvet'));
    expect(built.artists.map((a) => a.name)).not.toContain('Green Velvet, Riva Starr');
  });

  it('never mints an artist row for a compound it could not confirm', () => {
    // With no independent Riva Starr the gate stays shut and the credit stays
    // whole. Linking that whole string would create an album_count = 0 artist
    // named "Green Velvet, Riva Starr", and the artists query filters on
    // split_compound = 0 with no album-count floor — so it would render as a real
    // tile. *Unshakable* has 13 collaborators, i.e. up to 13 phantom tiles.
    const built = buildLibrary([
      track({
        relPath: 'Green Velvet/Unshakable/01.mp3',
        artist: 'Green Velvet, Riva Starr',
        albumArtist: 'Green Velvet',
        album: 'Unshakable',
        title: 'Leave My Body',
      }),
    ]);

    expect(built.artists.map((a) => a.name)).toEqual(['Green Velvet']);
    // The verbatim credit is not lost — it is still on the song row.
    expect(built.songs[0]!.artist).toBe('Green Velvet, Riva Starr');
    // …and the join row falls back to the owner rather than inventing anyone.
    expect(built.songArtists.map((l) => l.artistId)).toEqual([artistIdFor('Green Velvet')]);
  });

  it('still resolves ownership to the performer on a real compilation', () => {
    // The VA half is load-bearing: pinning artist_id to the album artist
    // unconditionally would hand every compilation track to "Various Artists",
    // which the artist grid deliberately hides.
    const comp = (n: string, artist: string) =>
      track({
        relPath: `Various Artists/Verano Hits/0${n} - ${n}.mp3`,
        artist,
        albumArtist: 'Various Artists',
        album: 'Verano Hits',
        title: n,
      });
    const built = buildLibrary([comp('T1', 'Mora'), comp('T2', 'Becky G'), comp('T3', 'Fuego')]);

    const mora = built.songs.find((x) => x.title === 'T1')!;
    expect(mora.artist).toBe('Mora');
    expect(mora.artistId).toBe(artistIdFor('Mora'));
    expect(mora.artistId).not.toBe(artistIdFor('Various Artists'));
    expect(mora.albumArtist).toBe('Various Artists');
  });

  it('keeps a coherent multi-track loose download as one album (not split)', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Some EP/01.mp3', artist: 'A', album: 'Some EP', title: 'T1' }),
      track({ relPath: 'A/Some EP/02.mp3', artist: 'A', album: 'Some EP', title: 'T2' }),
      track({ relPath: 'A/Some EP/03.mp3', artist: 'A', album: 'Some EP', title: 'T3' }),
    ]);
    expect(built.albums).toHaveLength(1);
    expect(built.albums[0]!.name).toBe('Some EP');
    expect(built.albums[0]!.songCount).toBe(3);
  });
});

describe('LibraryScanner.persist', () => {
  let db: Database;
  let scanner: LibraryScanner;

  beforeEach(() => {
    db = new Database(':memory:');
    applySchema(db);
    scanner = new LibraryScanner('/music', db);
  });

  it('writes albums + songs and prunes vanished rows on a full scan', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Album/01.mp3', artist: 'A', album: 'Album', title: 'T1' }),
    ]);
    scanner.persist(built, Date.now(), true);
    expect(db.query('SELECT COUNT(*) AS c FROM library_songs').get()).toEqual({ c: 1 });
    expect(db.query('SELECT COUNT(*) AS c FROM library_albums').get()).toEqual({ c: 1 });

    // A later full scan that no longer reports the file prunes it.
    scanner.persist(
      {
        songs: [],
        albums: [],
        artists: [],
        genres: [],
        songArtists: [],
        albumArtists: [],
        songGenres: [],
        sameTrackDuplicates: [],
        albumFolds: [],
        blockedFolds: [],
      },
      Date.now() + 1,
      true,
    );
    expect(db.query('SELECT COUNT(*) AS c FROM library_songs').get()).toEqual({ c: 0 });
    expect(db.query('SELECT COUNT(*) AS c FROM library_albums').get()).toEqual({ c: 0 });
  });

  // Issue #817 end-to-end at the row level: this is the exact shape
  // `song-metadata-mutate`'s readSnapshot reads back, and it is what used to
  // diverge from the request and trigger "Tag write did not persist".
  it('stores a per-track collaboration credit while ownership stays on the album artist', () => {
    const built = buildLibrary([
      track({
        relPath: 'Green Velvet/Unshakable/01.mp3',
        artist: 'Green Velvet, Riva Starr',
        albumArtist: 'Green Velvet',
        album: 'Unshakable',
        title: 'Leave My Body',
      }),
    ]);
    scanner.persist(built, Date.now(), true);

    const row = db
      .query<{ artist: string; artist_id: string }, []>(
        'SELECT artist, artist_id FROM library_songs',
      )
      .get()!;
    expect(row.artist).toBe('Green Velvet, Riva Starr');
    expect(row.artist_id).toBe(artistIdFor('Green Velvet'));

    // The compound is not an artist anyone can browse to.
    const names = db
      .query<{ name: string }, []>('SELECT name FROM library_artists ORDER BY name')
      .all()
      .map((r) => r.name);
    expect(names).toEqual(['Green Velvet']);
  });

  it('preserves curation columns (hidden/classification) across rescans', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Album/01.mp3', artist: 'A', album: 'Album', title: 'T1' }),
    ]);
    scanner.persist(built, Date.now(), true);
    const albumId = built.albums[0]!.id;
    db.run(
      'UPDATE library_albums SET hidden = 1, classification = ?, manual_override = 1 WHERE id = ?',
      ['single', albumId],
    );

    // Rescan the same file — curation must stick.
    scanner.persist(built, Date.now() + 1, true);
    const row = db
      .query<{ hidden: number; classification: string }, [string]>(
        'SELECT hidden, classification FROM library_albums WHERE id = ?',
      )
      .get(albumId);
    expect(row?.hidden).toBe(1);
    expect(row?.classification).toBe('single');
  });

  it('keeps DB-only perceptual features across a tag-less rescan (COALESCE contract)', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Album/01.mp3', artist: 'A', album: 'Album', title: 'T1' }),
    ]);
    scanner.persist(built, Date.now(), true);
    const id = built.songs[0]!.id;
    // Simulate the enrichment tasks writing DB values before the tag lands.
    db.run(
      `UPDATE library_songs SET energy = 0.7, loudness = -9.5, danceability = 0.6,
       valence = 0.4, acousticness = 0.1, instrumental = 0.9, mood = 'relaxed' WHERE id = ?`,
      [id],
    );

    // A rescan whose tracks carry no feature tags must not revert the enrichment.
    scanner.persist(built, Date.now() + 1, true);
    const row = db
      .query<
        {
          energy: number;
          loudness: number;
          danceability: number;
          valence: number;
          acousticness: number;
          instrumental: number;
          mood: string;
        },
        [string]
      >(
        `SELECT energy, loudness, danceability, valence, acousticness, instrumental, mood
         FROM library_songs WHERE id = ?`,
      )
      .get(id);
    expect(row?.energy).toBeCloseTo(0.7);
    expect(row?.loudness).toBeCloseTo(-9.5);
    expect(row?.danceability).toBeCloseTo(0.6);
    expect(row?.valence).toBeCloseTo(0.4);
    expect(row?.acousticness).toBeCloseTo(0.1);
    expect(row?.instrumental).toBeCloseTo(0.9);
    expect(row?.mood).toBe('relaxed');
  });

  it('lets a rescan that DOES read feature tags override stale DB values', () => {
    const first = buildLibrary([
      track({ relPath: 'A/Album/01.mp3', artist: 'A', album: 'Album', title: 'T1' }),
    ]);
    scanner.persist(first, Date.now(), true);
    db.run('UPDATE library_songs SET energy = 0.2, mood = ? WHERE id = ?', [
      'sad',
      first.songs[0]!.id,
    ]);

    // Same file rescanned, now carrying feature tags (e.g. retagged externally).
    const second = buildLibrary([
      track({
        relPath: 'A/Album/01.mp3',
        artist: 'A',
        album: 'Album',
        title: 'T1',
        energy: 0.85,
        mood: 'party',
      }),
    ]);
    scanner.persist(second, Date.now() + 1, true);
    const row = db
      .query<{ energy: number; mood: string }, [string]>(
        'SELECT energy, mood FROM library_songs WHERE id = ?',
      )
      .get(first.songs[0]!.id);
    expect(row?.energy).toBeCloseTo(0.85);
    expect(row?.mood).toBe('party');
  });

  it('stores container technical details (sample rate / bit depth / channels)', () => {
    const built = buildLibrary([
      track({
        relPath: 'A/Album/01.flac',
        artist: 'A',
        album: 'Album',
        title: 'T1',
        sampleRate: 44100,
        bitDepth: 24,
        channels: 2,
      }),
    ]);
    scanner.persist(built, Date.now(), true);
    const row = db
      .query<{ sample_rate: number; bit_depth: number; channels: number }, [string]>(
        'SELECT sample_rate, bit_depth, channels FROM library_songs WHERE id = ?',
      )
      .get(built.songs[0]!.id);
    expect(row).toEqual({ sample_rate: 44100, bit_depth: 24, channels: 2 });
  });

  it('stores NULL technical details for tracks that report none (lossy/unknown)', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Album/01.mp3', artist: 'A', album: 'Album', title: 'T1' }),
    ]);
    scanner.persist(built, Date.now(), true);
    const row = db
      .query<
        { sample_rate: number | null; bit_depth: number | null; channels: number | null },
        [string]
      >('SELECT sample_rate, bit_depth, channels FROM library_songs WHERE id = ?')
      .get(built.songs[0]!.id);
    expect(row).toEqual({ sample_rate: null, bit_depth: null, channels: null });
  });

  it('overwrites technical details on rescan (no COALESCE preservation)', () => {
    const first = buildLibrary([
      track({
        relPath: 'A/Album/01.flac',
        artist: 'A',
        album: 'Album',
        title: 'T1',
        sampleRate: 44100,
        bitDepth: 16,
        channels: 2,
      }),
    ]);
    scanner.persist(first, Date.now(), true);
    // Same file re-tagged at a higher resolution — the parse value must win.
    const second = buildLibrary([
      track({
        relPath: 'A/Album/01.flac',
        artist: 'A',
        album: 'Album',
        title: 'T1',
        sampleRate: 96000,
        bitDepth: 24,
        channels: 2,
      }),
    ]);
    scanner.persist(second, Date.now() + 1, true);
    const row = db
      .query<{ sample_rate: number; bit_depth: number }, [string]>(
        'SELECT sample_rate, bit_depth FROM library_songs WHERE id = ?',
      )
      .get(first.songs[0]!.id);
    expect(row).toEqual({ sample_rate: 96000, bit_depth: 24 });
  });

  describe('retagged artist credit (#1073)', () => {
    const creditsOf = (id: string) =>
      db
        .query<{ name: string }, [string]>(
          `SELECT a.name FROM library_song_artists sa
           JOIN library_artists a ON a.id = sa.artist_id
           WHERE sa.song_id = ? ORDER BY a.name`,
        )
        .all(id)
        .map((r) => r.name);

    for (const prune of [false, true]) {
      it(`drops the superseded credit on a ${prune ? 'full' : 'incremental'} rescan`, () => {
        const t0 = Date.now();
        // A sibling keeps the `090` artist row alive, so only the edge write
        // can make the retagged song stop pointing at it.
        const sibling = track({ relPath: '090/Other/01.mp3', artist: '090', album: 'Other' });
        const before = track({
          relPath: 'Mix/Pop/01.mp3',
          artist: '090',
          album: 'Pop',
          title: 'T',
        });
        const first = buildLibrary([before, sibling]);
        scanner.persist(first, t0, true);
        const id = first.songs.find((s) => s.path === before.relPath)!.id;
        expect(creditsOf(id)).toEqual(['090']);

        const retagged = { ...before, artist: 'Bad Bunny' };
        scanner.persist(buildLibrary(prune ? [retagged, sibling] : [retagged]), t0 + 1, prune);

        expect(creditsOf(id)).toEqual(['Bad Bunny']);
      });
    }
  });

  describe('a changed album credit set (#1598)', () => {
    const albumCredits = (id: string) =>
      db
        .query<{ name: string }, [string]>(
          `SELECT a.name FROM library_album_artists aa
           JOIN library_artists a ON a.id = aa.artist_id
           WHERE aa.album_id = ? ORDER BY aa.position`,
        )
        .all(id)
        .map((r) => r.name);

    for (const prune of [false, true]) {
      it(`drops the superseded credit on a ${prune ? 'full' : 'incremental'} rescan`, () => {
        const t0 = Date.now();
        const joint = track({ relPath: 'A, B/Pop/01.mp3', artist: 'A, B', album: 'Pop' });
        const first = buildLibrary([joint]);
        scanner.persist(first, t0, true);
        const id = first.albums[0]!.id;
        expect(albumCredits(id)).toEqual(['A, B']);

        const authority = {
          confirmedArtists: new Set(['a', 'b']),
          canonicalWhole: new Set<string>(),
          aliases: new Map<string, string>(),
        };
        const second = buildLibrary([joint], undefined, undefined, authority);
        scanner.persist(second, t0 + 1, prune);

        expect(albumCredits(id)).toEqual(['A', 'B']);
      });
    }
  });

  it('incremental persist does not prune untouched rows', () => {
    scanner.persist(
      buildLibrary([
        track({ relPath: 'A/Album/01.mp3', artist: 'A', album: 'Album', title: 'T1' }),
      ]),
      Date.now(),
      true,
    );
    // A separate incremental batch for a different album must not drop the first.
    scanner.persist(
      buildLibrary([
        track({ relPath: 'B/Other/01.mp3', artist: 'B', album: 'Other', title: 'T2' }),
      ]),
      Date.now() + 1,
      false,
    );
    expect(db.query('SELECT COUNT(*) AS c FROM library_songs').get()).toEqual({ c: 2 });
  });

  // Issue #874: an incremental retag re-mints a song's album_id (the song id
  // itself is path-derived and unchanged), but only the ALBUMS THIS BATCH
  // TOUCHED get their aggregate refreshed — the album the song left behind was
  // never revisited and lingered forever as an empty ghost row.
  describe('an incremental retag orphans the vacated album (#874)', () => {
    it('drops the vacated album once it has no songs left', () => {
      const oldAlbumId = albumIdFor('A', 'Album');
      scanner.persist(
        buildLibrary([
          track({
            relPath: 'A/Album/01.mp3',
            artist: 'A',
            albumArtist: 'A',
            album: 'Album',
            title: 'T1',
          }),
        ]),
        Date.now(),
        true,
      );
      expect(db.query('SELECT id FROM library_albums WHERE id = ?').get(oldAlbumId)).toEqual({
        id: oldAlbumId,
      });

      // Same file (same relPath => same song id), ALBUMARTIST retagged —
      // this incremental batch only carries the destination album.
      scanner.persist(
        buildLibrary([
          track({
            relPath: 'A/Album/01.mp3',
            artist: 'B',
            albumArtist: 'B',
            album: 'Album',
            title: 'T1',
          }),
        ]),
        Date.now() + 1,
        false,
      );

      expect(db.query('SELECT * FROM library_albums WHERE id = ?').get(oldAlbumId)).toBeNull();
      const newAlbumId = albumIdFor('B', 'Album');
      expect(
        db.query('SELECT song_count FROM library_albums WHERE id = ?').get(newAlbumId),
      ).toEqual({ song_count: 1 });
    });

    it('refreshes the vacated album from its survivors instead of dropping it', () => {
      const oldAlbumId = albumIdFor('A', 'Album');
      scanner.persist(
        buildLibrary([
          track({
            relPath: 'A/Album/01.mp3',
            artist: 'A',
            albumArtist: 'A',
            album: 'Album',
            title: 'T1',
          }),
          track({
            relPath: 'A/Album/02.mp3',
            artist: 'A',
            albumArtist: 'A',
            album: 'Album',
            title: 'T2',
          }),
        ]),
        Date.now(),
        true,
      );

      // Only track 01 gets retagged onto a different album artist; track 02
      // stays behind and must keep the old album alive with an honest count.
      scanner.persist(
        buildLibrary([
          track({
            relPath: 'A/Album/01.mp3',
            artist: 'B',
            albumArtist: 'B',
            album: 'Album',
            title: 'T1',
          }),
        ]),
        Date.now() + 1,
        false,
      );

      expect(
        db.query('SELECT song_count FROM library_albums WHERE id = ?').get(oldAlbumId),
      ).toEqual({ song_count: 1 });
    });

    it('does not touch an album this same batch also independently refreshed', () => {
      // The moved-to album and the moved-from album collapse to the same
      // group key here (a no-op "retag"): nothing should be pruned.
      const built = buildLibrary([
        track({
          relPath: 'A/Album/01.mp3',
          artist: 'A',
          albumArtist: 'A',
          album: 'Album',
          title: 'T1',
        }),
      ]);
      scanner.persist(built, Date.now(), true);
      scanner.persist(built, Date.now() + 1, false);

      const albumId = albumIdFor('A', 'Album');
      expect(db.query('SELECT song_count FROM library_albums WHERE id = ?').get(albumId)).toEqual({
        song_count: 1,
      });
    });
  });
});

describe('buildLibrary — multi-artist splitting (conservative, confirmation-gated)', () => {
  function songCredits(built: ReturnType<typeof buildLibrary>, relPath: string) {
    const id = songId(relPath);
    return built.songArtists
      .filter((l) => l.parentId === id)
      .sort((a, b) => a.position - b.position);
  }

  it('splits a collab when both members appear atomically elsewhere in the batch', () => {
    // Charly García and Luis Alberto Spinetta each have their own solo tracks, so the
    // collab "Charly García y Luis Alberto Spinetta" splits into two linked artists.
    const built = buildLibrary([
      track({ relPath: 'Charly/Solo/01.mp3', artist: 'Charly García', album: 'Solo', title: 'A' }),
      track({
        relPath: 'Spinetta/Solo/01.mp3',
        artist: 'Luis Alberto Spinetta',
        album: 'Solo',
        title: 'B',
      }),
      track({
        relPath: 'Collab/Album/01.mp3',
        artist: 'Charly García y Luis Alberto Spinetta',
        album: 'Collab',
        title: 'C',
      }),
    ]);
    const credits = songCredits(built, 'Collab/Album/01.mp3');
    expect(credits.map((c) => c.artistId)).toEqual([
      artistIdFor('Charly García'),
      artistIdFor('Luis Alberto Spinetta'),
    ]);
    expect(credits.every((c) => c.role === 'primary')).toBe(true);
  });

  it('keeps a band whole when its members are not independently confirmed (no garbage)', () => {
    // "The Wailers" never appears atomically, so the band stays a single credit — and
    // crucially there is NO "part == raw" garbage row (the old bug produced
    // "Bob Marley" + "Bob Marley & The Wailers").
    const built = buildLibrary([
      track({
        relPath: 'BM/Album/01.mp3',
        artist: 'Bob Marley & The Wailers',
        album: 'Legend',
        title: 'A',
      }),
    ]);
    const credits = songCredits(built, 'BM/Album/01.mp3');
    expect(credits).toHaveLength(1);
    expect(credits[0]!.artistId).toBe(artistIdFor('Bob Marley & The Wailers'));
  });

  it('keeps a duo whole when the authority marks it canonical, even if both members confirmed', () => {
    const built = buildLibrary(
      [
        track({ relPath: 'Wisin/Solo/01.mp3', artist: 'Wisin', album: 'Solo', title: 'A' }),
        track({ relPath: 'Yandel/Solo/01.mp3', artist: 'Yandel', album: 'Solo', title: 'B' }),
        track({ relPath: 'Duo/Album/01.mp3', artist: 'Wisin & Yandel', album: 'Duo', title: 'C' }),
      ],
      undefined,
      undefined,
      {
        confirmedArtists: new Set(),
        canonicalWhole: new Set(['wisin & yandel']),
        aliases: new Map(),
      },
    );
    const credits = songCredits(built, 'Duo/Album/01.mp3');
    expect(credits).toHaveLength(1);
    expect(credits[0]!.artistId).toBe(artistIdFor('Wisin & Yandel'));
  });

  it('collapses spelling variants into one entity via the MBID alias map', () => {
    const built = buildLibrary(
      [
        track({ relPath: 'SD1/A/01.mp3', artist: 'Snoop Dog', album: 'A', title: 'X' }),
        track({ relPath: 'SD2/B/01.mp3', artist: 'Snoop Dogg', album: 'B', title: 'Y' }),
      ],
      undefined,
      undefined,
      {
        confirmedArtists: new Set(),
        canonicalWhole: new Set(),
        aliases: new Map([['snoop dog', 'Snoop Dogg']]),
      },
    );
    // One artist entity, both albums keyed under the canonical spelling.
    expect(built.artists.map((a) => a.name)).toEqual(['Snoop Dogg']);
    expect(new Set(built.songs.map((s) => s.artistId))).toEqual(
      new Set([artistIdFor('Snoop Dogg')]),
    );
    expect(new Set(built.albums.map((a) => a.artistId))).toEqual(
      new Set([artistIdFor('Snoop Dogg')]),
    );
    expect(built.songs.every((s) => s.artist === 'Snoop Dogg')).toBe(true);
  });

  it('rewrites split-member credit spelling through the alias map', () => {
    // The collab names a member in a variant spelling; the alias map both confirms
    // the part (it is a known real artist by MBID) and canonicalizes the credit.
    const built = buildLibrary(
      [
        track({ relPath: 'Dre/Solo/01.mp3', artist: 'Dr. Dre', album: 'Solo', title: 'A' }),
        track({
          relPath: 'Collab/Album/01.mp3',
          artist: 'Snoop Dog & Dr. Dre',
          album: 'Collab',
          title: 'B',
        }),
      ],
      undefined,
      undefined,
      {
        confirmedArtists: new Set(),
        canonicalWhole: new Set(),
        aliases: new Map([['snoop dog', 'Snoop Dogg']]),
      },
    );
    const credits = songCredits(built, 'Collab/Album/01.mp3');
    expect(credits.map((c) => c.artistId)).toEqual([
      artistIdFor('Snoop Dogg'),
      artistIdFor('Dr. Dre'),
    ]);
    // The credit-only artist row carries the canonical spelling too.
    expect(built.artists.some((a) => a.name === 'Snoop Dogg')).toBe(true);
    expect(built.artists.some((a) => a.name === 'Snoop Dog')).toBe(false);
  });

  it('flags a split compound entity so the grid can hide it (members stay visible)', () => {
    const built = buildLibrary([
      track({ relPath: 'Charly/Solo/01.mp3', artist: 'Charly García', album: 'Solo', title: 'A' }),
      track({
        relPath: 'Spinetta/Solo/01.mp3',
        artist: 'Luis Alberto Spinetta',
        album: 'Solo',
        title: 'B',
      }),
      track({
        relPath: 'Collab/Album/01.mp3',
        artist: 'Charly García y Luis Alberto Spinetta',
        album: 'Collab',
        title: 'C',
      }),
    ]);
    const byName = new Map(built.artists.map((a) => [a.name, a]));
    expect(byName.get('Charly García y Luis Alberto Spinetta')?.splitCompound).toBe(true);
    expect(byName.get('Charly García')?.splitCompound).toBe(false);
    expect(byName.get('Luis Alberto Spinetta')?.splitCompound).toBe(false);
  });

  it('does not flag a band kept whole', () => {
    const built = buildLibrary([
      track({
        relPath: 'BM/Album/01.mp3',
        artist: 'Bob Marley & The Wailers',
        album: 'Legend',
        title: 'A',
      }),
    ]);
    expect(built.artists.find((a) => a.name === 'Bob Marley & The Wailers')?.splitCompound).toBe(
      false,
    );
  });

  // The whole path a curator takes: the identity write, the authority the next
  // scan loads, the rebuild. "Gordo/Feid" has no delimiter the lexical splitter
  // honours, so before #1520 the decision was stored and then never applied.
  it('applies a user split decision to a compound no delimiter can see (#1520)', () => {
    const db = new Database(':memory:');
    applySchema(db);
    const result = mutateArtistIdentity(
      db,
      {},
      { rawName: 'Gordo/Feid', decision: 'split', members: ['Gordo', 'Feid'] },
    );
    expect(result.ok).toBe(true);

    const relPath = 'Gordo/Hombres y Mujeres/01.mp3';
    const built = buildLibrary(
      [
        track({
          relPath,
          artist: 'Gordo/Feid',
          albumArtist: 'Gordo/Feid',
          album: 'Hombres y Mujeres',
          title: 'Hombres y Mujeres',
        }),
      ],
      undefined,
      undefined,
      loadSplitAuthority(db),
    );
    const credits = built.songArtists
      .filter((l) => l.parentId === songId(relPath))
      .sort((a, b) => a.position - b.position)
      .map((l) => l.artistId);
    expect(credits).toEqual([artistIdFor('Gordo'), artistIdFor('Feid')]);
    expect(built.artists.find((a) => a.name === 'Gordo/Feid')?.splitCompound).toBe(true);
    db.close();
  });
});

describe('buildLibrary — multi-genre', () => {
  it('splits a joined tag: primary in song.genre, full set in songGenres, aggregate over set', () => {
    const built = buildLibrary([
      track({
        relPath: 'A/Alb/01.mp3',
        artist: 'A',
        album: 'Alb',
        title: 'T1',
        genre: 'Latin Rock;Latin Music',
      }),
      track({
        relPath: 'A/Alb/02.mp3',
        artist: 'A',
        album: 'Alb',
        title: 'T2',
        genre: 'Latin Rock',
      }),
    ]);
    expect(built.songs[0]!.genre).toBe('Latin Rock');
    const g1 = built.songGenres.filter((g) => g.songId === built.songs[0]!.id);
    expect(g1.map((g) => [g.genre, g.position])).toEqual([
      ['Latin Rock', 0],
      ['Latin Music', 1],
    ]);
    const rock = built.genres.find((g) => g.name === 'Latin Rock');
    const music = built.genres.find((g) => g.name === 'Latin Music');
    expect(rock?.songCount).toBe(2);
    expect(music?.songCount).toBe(1);
    expect(rock?.albumCount).toBe(1);
  });

  it('accepts multi-frame array genres from the tag parser', () => {
    const built = buildLibrary([
      track({
        relPath: 'A/Alb/01.mp3',
        artist: 'A',
        album: 'Alb',
        title: 'T',
        genre: ['Rock', 'Pop'],
      }),
    ]);
    expect(built.songs[0]!.genre).toBe('Rock');
    expect(built.songGenres.map((g) => g.genre)).toEqual(['Rock', 'Pop']);
  });

  it('applies the genre alias context (drop junk, expand concatenations)', () => {
    const ctx = {
      aliases: new Map([
        ['other', ''],
        ['rockpunk', 'Rock;Punk'],
      ]),
      known: new Map<string, string>(),
    };
    const built = buildLibrary(
      [
        track({ relPath: 'A/Alb/01.mp3', artist: 'A', album: 'Alb', title: 'T1', genre: 'Other' }),
        track({
          relPath: 'A/Alb/02.mp3',
          artist: 'A',
          album: 'Alb',
          title: 'T2',
          genre: 'RockPunk',
        }),
      ],
      undefined,
      undefined,
      undefined,
      ctx,
    );
    expect(built.songs[0]!.genre).toBeNull();
    expect(built.songGenres.filter((g) => g.songId === built.songs[0]!.id)).toEqual([]);
    expect(built.songs[1]!.genre).toBe('Rock');
    expect(
      built.songGenres.filter((g) => g.songId === built.songs[1]!.id).map((g) => g.genre),
    ).toEqual(['Rock', 'Punk']);
  });

  it('normalizes casing variants to one genre via the in-batch vocabulary', () => {
    const built = buildLibrary([
      track({
        relPath: 'A/Alb/01.mp3',
        artist: 'A',
        album: 'Alb',
        title: 'T1',
        genre: 'Deep House',
      }),
      track({
        relPath: 'A/Alb/02.mp3',
        artist: 'A',
        album: 'Alb',
        title: 'T2',
        genre: 'Deep House',
      }),
      track({
        relPath: 'A/Alb/03.mp3',
        artist: 'A',
        album: 'Alb',
        title: 'T3',
        genre: 'deep house',
      }),
    ]);
    expect(built.genres).toHaveLength(1);
    expect(built.genres[0]!.name).toBe('Deep House');
    expect(built.songs[2]!.genre).toBe('Deep House');
  });
});

describe('LibraryScanner.persist — multi-genre join table', () => {
  let db: Database;
  let scanner: LibraryScanner;

  beforeEach(() => {
    db = new Database(':memory:');
    applySchema(db);
    scanner = new LibraryScanner('/music', db);
  });

  it('writes library_song_genres rows and replaces them on rescan', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Alb/01.mp3', artist: 'A', album: 'Alb', title: 'T', genre: 'Rock;Pop' }),
    ]);
    scanner.persist(built, Date.now(), true);
    const id = built.songs[0]!.id;
    const rows = db
      .query<{ genre: string; position: number }, [string]>(
        'SELECT genre, position FROM library_song_genres WHERE song_id = ? ORDER BY position',
      )
      .all(id);
    expect(rows).toEqual([
      { genre: 'Rock', position: 0 },
      { genre: 'Pop', position: 1 },
    ]);

    // Rescan with a changed tag replaces the set (no stale leftovers).
    const built2 = buildLibrary([
      track({ relPath: 'A/Alb/01.mp3', artist: 'A', album: 'Alb', title: 'T', genre: 'Techno' }),
    ]);
    scanner.persist(built2, Date.now() + 1, true);
    const rows2 = db
      .query<{ genre: string }, [string]>(
        'SELECT genre FROM library_song_genres WHERE song_id = ? ORDER BY position',
      )
      .all(id);
    expect(rows2).toEqual([{ genre: 'Techno' }]);
  });

  // #770: the mirror column is COALESCE-preserved on a tag-less rescan, so the
  // join table must carry the same durability contract or the two stores drift.
  it('keeps the genre set when a rescan reads no genre tag', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Alb/01.mp3', artist: 'A', album: 'Alb', title: 'T', genre: 'Rock;Pop' }),
    ]);
    scanner.persist(built, Date.now(), true);
    const id = built.songs[0]!.id;

    // Same file, no genre tag at all — the enrichment-written value has not been
    // flushed to the file yet.
    const built2 = buildLibrary([
      track({ relPath: 'A/Alb/01.mp3', artist: 'A', album: 'Alb', title: 'T', genre: undefined }),
    ]);
    expect(built2.songs[0]!.genre).toBeNull();
    scanner.persist(built2, Date.now() + 1, true);

    expect(db.query('SELECT genre FROM library_songs WHERE id = ?').get(id)).toEqual({
      genre: 'Rock',
    });
    expect(
      db.query('SELECT genre FROM library_song_genres WHERE song_id = ? ORDER BY position').all(id),
    ).toEqual([{ genre: 'Rock' }, { genre: 'Pop' }]);
  });

  // A tag the vocabulary *drops* (junk, or a curator-approved drop alias) states
  // no genre, so it must not destroy a curated one either — that was #762's
  // failure mode. Applying a new alias to stored rows is backfillGenresFromAliases.
  it('keeps the genre set when a rescan reads a tag the alias table drops', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Alb/01.mp3', artist: 'A', album: 'Alb', title: 'T', genre: 'Rock' }),
    ]);
    scanner.persist(built, Date.now(), true);
    const id = built.songs[0]!.id;

    // Curator approved dropping 'Other' as a genre.
    db.run(
      `INSERT INTO library_genre_aliases (alias, canonical, source, created_at)
       VALUES ('Other', '', 'user', ?)`,
      [Date.now()],
    );
    const built2 = buildLibrary(
      [track({ relPath: 'A/Alb/01.mp3', artist: 'A', album: 'Alb', title: 'T', genre: 'Other' })],
      undefined,
      undefined,
      undefined,
      loadGenreContext(db),
    );
    expect(built2.songGenres).toEqual([]);
    scanner.persist(built2, Date.now() + 1, true);

    expect(db.query('SELECT genre FROM library_songs WHERE id = ?').get(id)).toEqual({
      genre: 'Rock',
    });
    expect(db.query('SELECT genre FROM library_song_genres WHERE song_id = ?').all(id)).toEqual([
      { genre: 'Rock' },
    ]);
  });

  it('prunes join rows for songs removed by a full scan', () => {
    const built = buildLibrary([
      track({ relPath: 'A/Alb/01.mp3', artist: 'A', album: 'Alb', title: 'T', genre: 'Rock' }),
    ]);
    scanner.persist(built, Date.now(), true);
    scanner.persist(
      {
        songs: [],
        albums: [],
        artists: [],
        genres: [],
        songArtists: [],
        albumArtists: [],
        songGenres: [],
        sameTrackDuplicates: [],
        albumFolds: [],
        blockedFolds: [],
      },
      Date.now() + 1,
      true,
    );
    expect(db.query('SELECT COUNT(*) AS c FROM library_song_genres').get()).toEqual({ c: 0 });
  });
});

describe('genre overrides (issue #187 A3)', () => {
  const larralde = (relPath: string): ScannedTrack =>
    track({
      relPath,
      artist: 'José Larralde',
      album: 'Herencia',
      title: relPath,
      genre: 'Latin;World',
    });

  const artistKey = normalizeArtistForGrouping('José Larralde');

  it('replaces the whole genre set for a user override', () => {
    const db = new Database(':memory:');
    applySchema(db);
    upsertGenreOverride(db, {
      scope: 'artist',
      key: artistKey,
      genres: ['Folclore', 'Chacarera'],
      source: 'user',
      mbid: null,
      confidence: null,
      status: 'applied',
      note: null,
    });

    const built = buildLibrary(
      [larralde('L/H/01.mp3')],
      undefined,
      undefined,
      undefined,
      undefined,
      loadGenreOverrides(db),
    );
    expect(built.songs[0]!.genre).toBe('Folclore');
    // User overrides replace outright — see applyGenreOverride on why a merge
    // would be masked by genreSetCloseness's position-blind max.
    expect(built.songGenres.map((g) => g.genre)).toEqual(['Folclore', 'Chacarera']);
  });

  it('survives a full rescan that rebuilds library_song_genres from tags', () => {
    // The exact failure mode this design exists to prevent: persist() deletes
    // and re-inserts every rescanned song's genre rows from the tag-derived set.
    const db = new Database(':memory:');
    applySchema(db);
    upsertGenreOverride(db, {
      scope: 'artist',
      key: artistKey,
      genres: ['Folclore'],
      source: 'user',
      mbid: null,
      confidence: null,
      status: 'applied',
      note: null,
    });

    const scan = () =>
      buildLibrary(
        [larralde('L/H/01.mp3')],
        undefined,
        undefined,
        undefined,
        undefined,
        loadGenreOverrides(db),
      );
    expect(scan().songs[0]!.genre).toBe('Folclore');
    // A second scan reads the same untouched tags — the override must still win.
    expect(scan().songs[0]!.genre).toBe('Folclore');
  });

  it('resolves override genres through the alias table (#1078)', () => {
    // An override carrying a value a later alias folds must not re-insert the
    // raw value on rescan while the alias row still exists.
    const db = new Database(':memory:');
    applySchema(db);
    upsertGenreOverride(db, {
      scope: 'artist',
      key: artistKey,
      genres: ['Hip-Hop'],
      source: 'lidarr',
      mbid: null,
      confidence: null,
      status: 'applied',
      note: null,
    });
    db.run(
      `INSERT INTO library_genre_aliases (alias, canonical, source, created_at) VALUES (?, ?, ?, ?)`,
      ['Hip-Hop', 'Hip Hop', 'user', Date.now()],
    );

    const built = buildLibrary(
      [larralde('L/H/01.mp3')],
      undefined,
      undefined,
      undefined,
      loadGenreContext(db),
      loadGenreOverrides(db),
    );
    const genres = built.songGenres.map((g) => g.genre);
    expect(genres).toContain('Hip Hop');
    expect(genres).not.toContain('Hip-Hop');
    expect(built.songs[0]!.genre).toBe('Hip Hop');
  });

  it('leaves the library untouched for pending rows', () => {
    const db = new Database(':memory:');
    applySchema(db);
    upsertGenreOverride(db, {
      scope: 'artist',
      key: artistKey,
      genres: ['Folclore'],
      source: 'musicbrainz',
      mbid: null,
      confidence: 0.5,
      status: 'pending',
      note: null,
    });
    const built = buildLibrary(
      [larralde('L/H/01.mp3')],
      undefined,
      undefined,
      undefined,
      undefined,
      loadGenreOverrides(db),
    );
    expect(built.songs[0]!.genre).toBe('Latin');
  });
});

// Issue #776 — the canonical Lidarr tracklist pinned at download time must not
// veto a curator's later title correction. Prod repro: Juanes — Un Día Normal
// (20th Anniversary); the retag landed on disk but the file was then dropped
// from every rescan as "foreign", so library_songs kept the pre-edit title.
describe('buildLibrary — a known file survives a canonical tracklist it no longer matches', () => {
  const CANONICAL = new Map([
    [
      albumIdFor('Juanes', 'Un Día Normal'),
      ['A Dios Le Pido (Remastered 2022)', 'Es Por Tí (Remastered 2022)'],
    ],
  ]);
  const retagged = track({
    relPath: 'Juanes/Un Día Normal/02 - Es Por Ti (Remastered 2022).opus',
    artist: 'Juanes',
    album: 'Un Día Normal',
    title: 'Es Por Ti', // curator stripped the "(Remastered 2022)" suffix
    suffix: 'opus',
  });

  it('keeps it even when the library does not already hold it (#968)', () => {
    // Was `toHaveLength(0)`. Dropping on ingest is what made the loss permanent:
    // the file never enters library_songs, so knownRelPaths never covers it and
    // every later scan drops it again.
    const built = buildLibrary([retagged], CANONICAL);
    expect(built.songs.map((s) => s.title)).toEqual(['Es Por Ti']);
  });

  it('keeps it, with the corrected title, when the library already holds the file', () => {
    const built = buildLibrary(
      [retagged],
      CANONICAL,
      undefined,
      undefined,
      undefined,
      undefined,
      new Set([retagged.relPath]),
    );
    expect(built.songs.map((s) => s.title)).toEqual(['Es Por Ti']);
  });
});

describe('LibraryScanner.persist — fragment_of (issue #864)', () => {
  let db: Database;
  let scanner: LibraryScanner;

  beforeEach(() => {
    db = new Database(':memory:');
    applySchema(db);
    scanner = new LibraryScanner('/music', db);
  });

  const BASE = track({
    relPath: 'Luciano Pavarotti/The Best/01.mp3',
    artist: 'Luciano Pavarotti',
    albumArtist: 'Luciano Pavarotti',
    album: 'The Best',
    title: 'Nessun Dorma',
  });
  // "Herbert von Karajan" is in no confirmed-artist set, so the splitter keeps the
  // compound whole — split_compound stays 0 and the row used to render its own tile.
  const FRAGMENT = track({
    relPath: 'Luciano Pavarotti, Herbert von Karajan/The Best/01.mp3',
    artist: 'Luciano Pavarotti, Herbert von Karajan',
    albumArtist: 'Luciano Pavarotti, Herbert von Karajan',
    album: 'The Best',
    title: 'Ave Maria',
  });
  const COMPOUND = 'Luciano Pavarotti, Herbert von Karajan';

  const artistRow = (name: string) =>
    db
      .query<{ split_compound: number; fragment_of: string | null }, [string]>(
        'SELECT split_compound, fragment_of FROM library_artists WHERE id = ?',
      )
      .get(artistIdFor(name));

  it('flags an unresolvable compound whose base owns an album with the same title', () => {
    scanner.persist(buildLibrary([BASE, FRAGMENT]), Date.now(), true);
    expect(artistRow(COMPOUND)?.split_compound).toBe(0);
    expect(artistRow(COMPOUND)?.fragment_of).toBe(artistIdFor('Luciano Pavarotti'));
    expect(artistRow('Luciano Pavarotti')?.fragment_of).toBeNull();
  });

  it('leaves a collaboration on a release of its own visible', () => {
    scanner.persist(
      buildLibrary([
        BASE,
        track({
          relPath: 'Luciano Pavarotti, Herbert von Karajan/Duetti/01.mp3',
          artist: COMPOUND,
          albumArtist: COMPOUND,
          album: 'Duetti',
          title: 'Ave Maria',
        }),
      ]),
      Date.now(),
      true,
    );
    expect(artistRow(COMPOUND)?.fragment_of).toBeNull();
  });

  it('survives an incremental batch the base is not in', () => {
    // The whole point of recomputing over the table in persist: a per-batch value
    // written through artistStmt would clear the flag here, since this batch has
    // no base row to match against.
    scanner.persist(buildLibrary([BASE, FRAGMENT]), Date.now(), true);
    scanner.persist(buildLibrary([FRAGMENT]), Date.now() + 1, false);
    expect(artistRow(COMPOUND)?.fragment_of).toBe(artistIdFor('Luciano Pavarotti'));
  });
});

/**
 * Issue #958: `artist` was seeded from the first-walked track and never
 * revisited, while every sibling field was reconciled. `readdir` imposes no
 * order, so the displayed spelling was arbitrary — and unstable, because the
 * incremental path re-elected it from one batch.
 */
// Prod's four delimiter-less mashes (#860), each once its members are in the library.
// The split itself is right on master; these pin it through the whole build, album
// artist included, so the "mash owns its own album" shape cannot come back.
describe('buildLibrary — delimiter-less artist mashes from prod (issue #860)', () => {
  const cases: Array<[string, string[]]> = [
    ['Los NocherosLos Tekis', ['Los Nocheros', 'Los Tekis']],
    ['2 MinutosTruenoDie Toten Hosen', ['2 Minutos', 'Trueno', 'Die Toten Hosen']],
    ['MalumaCosculluela', ['Maluma', 'Cosculluela']],
    ['J. BalvinDua LipaBad Bunny & Tainy', ['J. Balvin', 'Dua Lipa', 'Bad Bunny', 'Tainy']],
  ];

  it.each(cases)('%s credits its members and owns nothing as an act', (mash, members) => {
    const tracks = [
      ...members.map((m, i) =>
        track({
          relPath: `own/${i}.mp3`,
          title: `Own ${i}`,
          artist: m,
          albumArtist: m,
          album: `Own ${i}`,
        }),
      ),
      track({
        relPath: 'mash/1.mp3',
        title: 'Vuela',
        artist: mash,
        albumArtist: mash,
        album: 'Chamame',
      }),
    ];
    const built = buildLibrary(tracks);
    const nameOf = (id: string) => built.artists.find((a) => a.id === id)?.name;
    const song = built.songs.find((x) => x.title === 'Vuela')!;
    const credited = built.songArtists
      .filter((l) => l.parentId === song.id && l.role === 'primary')
      .map((l) => nameOf(l.artistId));
    expect(credited).toEqual(members);
    expect(built.artists.find((a) => a.name === mash)?.splitCompound).toBe(true);
  });

  it('stays whole while a member is not in the library yet', () => {
    const built = buildLibrary([
      track({
        relPath: 'own/0.mp3',
        title: 'Own',
        artist: 'Los Nocheros',
        albumArtist: 'Los Nocheros',
        album: 'Signos',
      }),
      track({
        relPath: 'mash/1.mp3',
        title: 'Vuela',
        artist: 'Los NocherosLos Tekis',
        album: 'Chamame',
      }),
    ]);
    expect(built.artists.find((a) => a.name === 'Los NocherosLos Tekis')?.splitCompound).toBe(
      false,
    );
  });
});

describe('album artist display spelling (issue #958)', () => {
  const spellings = ['Cafe quijano', 'Café Quijano', 'Café Quijano'];

  function albumArtistFor(order: number[]): string {
    const built = buildLibrary(
      order.map((i) =>
        track({
          relPath: `Cafe Quijano/La Taberna del Buda/0${i + 1}.mp3`,
          artist: spellings[i]!,
          album: 'La Taberna del Buda',
          title: `t${i}`,
          track: i + 1,
        }),
      ),
    );
    return built.albums[0]!.artist;
  }

  it('picks one deterministic spelling regardless of walk order', () => {
    const answers = [
      albumArtistFor([0, 1, 2]),
      albumArtistFor([2, 1, 0]),
      albumArtistFor([1, 0, 2]),
      albumArtistFor([2, 0, 1]),
    ];
    expect(new Set(answers).size).toBe(1);
    expect(answers[0]).toBe('Café Quijano');
  });

  it('mints one artist id across the variants — this is display only', () => {
    const built = buildLibrary(
      spellings.map((artist, i) =>
        track({
          relPath: `Cafe Quijano/La Taberna del Buda/0${i + 1}.mp3`,
          artist,
          album: 'La Taberna del Buda',
          title: `t${i}`,
          track: i + 1,
        }),
      ),
    );
    expect(built.albums).toHaveLength(1);
    expect(built.artists).toHaveLength(1);
    expect(built.artists[0]!.id).toBe(artistIdFor('Café Quijano'));
  });

  it('ranks the album-primary credit above a split off a compound string', () => {
    // The prod case: `Cultura Profetica` was named from a split credit off
    // "Flor De Toloache; John Legend; Cultura Profetica" while all 126 of its
    // own song tags are accented.
    const built = buildLibrary([
      track({
        relPath: 'Various Artists/Comp/01.mp3',
        artist: 'Flor De Toloache; John Legend; Cultura Profetica',
        album: 'Comp',
        title: 'x',
        track: 1,
      }),
      track({
        relPath: 'Cultura Profética/Sobrevolando/01.mp3',
        artist: 'Cultura Profética',
        album: 'Sobrevolando',
        title: 'y',
        track: 1,
      }),
    ]);
    const cp = built.artists.find((a) => a.id === artistIdFor('Cultura Profetica'));
    expect(cp?.name).toBe('Cultura Profética');
  });
});

/**
 * Issue #961: tag text was stored exactly as read. macOS decomposes, so one
 * album entered the library as 7 NFD rows and 1 NFC — identical on screen,
 * unequal in SQL, and invisible in every log and query result.
 */
describe('tag text is NFC-normalised at the read boundary (issue #961)', () => {
  const nfd = 'Donny Bene\u0301t';
  const composed = 'Donny Ben\u00e9t';

  it('composes a decomposed name and leaves a composed one alone', () => {
    expect(nfd).not.toBe(composed); // identical on screen, different bytes
    expect(nfc(nfd)).toBe(composed);
    expect(nfc(composed)).toBe(composed);
    expect(nfc(undefined)).toBeUndefined();
  });

  it('makes the two forms compare equal, which is the whole point', () => {
    // The defect is not a split catalogue — `normalizeArtistForGrouping` already
    // folded both forms, which is why it stayed invisible. It is that every
    // EXACT comparison (completeness titleMismatch, any GROUP BY artist) saw two
    // different strings that print the same.
    expect(nfc(nfd) === nfc(composed)).toBe(true);
    expect(normalizeArtistForGrouping(nfd)).toBe(normalizeArtistForGrouping(composed));
  });
});

/**
 * Issue #968: a swallowed `readdir` error was indistinguishable from an empty
 * directory, and the full scan's prune deletes every row whose `synced_at` is
 * stale — so one unreadable directory silently deleted every song beneath it.
 */
describe('an incomplete walk must not prune (issue #968)', () => {
  it('keeps existing rows when the walk could not read a directory', async () => {
    const db = new Database(':memory:');
    applySchema(db);
    const root = mkdtempSync(join(tmpdir(), 'scan-walk-'));
    mkdirSync(join(root, 'Radiohead', 'Pablo Honey'), { recursive: true });
    writeFileSync(join(root, 'Radiohead', 'Pablo Honey', '01.mp3'), 'x');

    const unreadable = join(root, 'Fred again');
    mkdirSync(unreadable, { recursive: true });

    // Inject a failing readdir so the test does not rely on filesystem
    // permission bits (which root bypasses in containers/cloud runners; issue #1532).
    const failingReaddir = (async (
      path: Parameters<typeof readdir>[0],
      options: Parameters<typeof readdir>[1],
    ) => {
      if (String(path) === unreadable) {
        const err = Object.assign(new Error(`EACCES: permission denied, scandir '${unreadable}'`), {
          code: 'EACCES',
        });
        throw err;
      }
      return readdir(path, options as unknown as { withFileTypes: true });
    }) as unknown as typeof readdir;

    // Seed a row for a file in a directory the walk will fail to read.
    const scanner = new LibraryScanner(root, db, undefined, failingReaddir);
    scanner.persist(
      buildLibrary([
        track({
          relPath: 'Fred again/Actual Life/01.mp3',
          artist: 'Fred again..',
          album: 'Actual Life',
          title: 'x',
          track: 1,
        }),
      ]),
      1,
      false,
    );
    expect(countSongs(db)).toBe(1);

    try {
      await scanner.scanFull();
      // Before the fix the prune ran anyway and this row was gone.
      expect(countSongs(db)).toBeGreaterThanOrEqual(1);
      expect(
        db.query("SELECT id FROM library_songs WHERE path LIKE 'Fred again/%'").get(),
      ).not.toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

/**
 * The load-bearing half of #958. `scanPaths` builds from only the touched
 * tracks, so a reduction computed inside `buildLibrary` alone is a reduction
 * over the BATCH, not the album — a one-track incremental would still write a
 * one-sample "mode". This is the prod case: one loose single, scanned four hours
 * after the full scan, renamed a 23-track album to all-caps.
 */
describe('an incremental touch does not re-elect the album artist (issue #958)', () => {
  it('recomputes the spelling from every song, not just the scanned batch', () => {
    const db = new Database(':memory:');
    applySchema(db);
    const scanner = new LibraryScanner('/m', db);

    const full = buildLibrary(
      Array.from({ length: 22 }, (_, i) =>
        track({
          relPath: `Gigi D'Agostino/L'Amour Toujours/${i + 1}.mp3`,
          artist: "Gigi D'Agostino",
          album: "L'Amour Toujours",
          title: `t${i}`,
          track: i + 1,
        }),
      ),
    );
    scanner.persist(full, 1, false);
    const albumId = full.albums[0]!.id;
    expect(albumArtist(db, albumId)).toBe("Gigi D'Agostino");

    // The loose single arrives, tagged in caps, and lands on the same album id.
    const loose = buildLibrary([
      track({
        // A loose single: the Singles bucket makes album = title, which is how
        // this landed on the 23-track album's id in the first place.
        relPath: "Various Artists/Singles/01 - L'Amour Toujours.mp3",
        artist: "GIGI D'AGOSTINO",
        title: "L'Amour Toujours",
        track: 1,
      }),
    ]);
    expect(loose.albums[0]!.id).toBe(albumId);
    scanner.persist(loose, 2, false);

    // 22 rows say one thing and 1 says another; the album keeps the majority.
    expect(albumArtist(db, albumId)).toBe("Gigi D'Agostino");
  });
});

function albumArtist(db: Database, albumId: string): string {
  return db
    .query<{ artist: string }, [string]>('SELECT artist FROM library_albums WHERE id = ?')
    .get(albumId)!.artist;
}

function countSongs(db: Database): number {
  return db.query<{ c: number }, []>('SELECT COUNT(*) c FROM library_songs').get()!.c;
}

/**
 * Issue #964 — the second cause behind "Tag write did not persist".
 *
 * `selectAlbumTracks` keeps ONE file per `${disc}:${title}`, so retagging a
 * file's title onto a title its neighbour already holds makes the pair collide
 * and de-selects the loser. `reconcileAlbums` then persists with `full=false`
 * (no prune) and `pruneAlbumOrphans` only deletes rows whose file is GONE — and
 * the de-selected file is still on disk. Its row therefore survives, frozen at
 * the pre-retag value, which is exactly what the mutate's read-back reports as
 * a failed tag write.
 */
describe('a de-selected duplicate leaves its row behind (issue #964)', () => {
  it('keeps the stale row of the file the tracklist did not pick', async () => {
    const db = new Database(':memory:');
    applySchema(db);
    const root = mkdtempSync(join(tmpdir(), 'scan-dedupe-'));
    const dir = join(root, 'Wisin & Yandel', 'Los Extraterrestres');
    mkdirSync(dir, { recursive: true });
    // Untagged on disk, so both resolve their title through path inference and
    // collide on `1:pegao`. The flac wins on format tier, the mp3 is dropped.
    writeFileSync(join(dir, 'Pegao.flac'), 'x');
    writeFileSync(join(dir, 'Pegao.mp3'), 'x');

    const scanner = new LibraryScanner(root, db);
    const relFlac = 'Wisin & Yandel/Los Extraterrestres/Pegao.flac';
    const relMp3 = 'Wisin & Yandel/Los Extraterrestres/Pegao.mp3';
    // Seed the state before the retag: two distinct titles, so nothing collides
    // and both files have a row.
    scanner.persist(
      buildLibrary([
        track({ relPath: relFlac, suffix: 'flac', title: 'Pegao' }),
        track({ relPath: relMp3, suffix: 'mp3', title: 'Pegao (Official Video)' }),
      ]),
      1,
      false,
    );
    expect(countSongs(db)).toBe(2);

    try {
      await scanner.reconcileAlbums([dir]);

      // The kept file is re-indexed from disk.
      expect(
        db
          .query<{ title: string }, [string]>('SELECT title FROM library_songs WHERE path = ?')
          .get(relFlac)?.title,
      ).toBe('Pegao');

      // The de-selected file's row is NOT pruned — its file is still on disk,
      // which is the only thing `pruneAlbumOrphans` looks at — and nothing
      // rewrote it, so it still reads the pre-retag title. A caller that just
      // retagged this file reads that row back and is told the tag write did
      // not persist, when the tag is on disk and the rescan simply dropped the
      // file from the album's tracklist.
      const stale = db
        .query<{ title: string }, [string]>('SELECT title FROM library_songs WHERE path = ?')
        .get(relMp3);
      expect(stale?.title).toBe('Pegao (Official Video)');
      expect(countSongs(db)).toBe(2);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('scanFull refreshes planner statistics (#1307)', () => {
  it('runs PRAGMA optimize once the scan has persisted', async () => {
    const db = new Database(':memory:');
    applySchema(db);
    const root = mkdtempSync(join(tmpdir(), 'scan-optimize-'));
    try {
      const run = spyOn(db, 'run');
      await new LibraryScanner(root, db).scanFull();
      expect(run).toHaveBeenCalledWith('PRAGMA optimize');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('an album reconcile reads only its own cache rows (#1309)', () => {
  it('never parses the whole scan cache or loads every song path', async () => {
    const db = new Database(':memory:');
    applySchema(db);
    const root = mkdtempSync(join(tmpdir(), 'scan-scoped-'));
    const dir = join(root, 'Artist', 'Album');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '01 - One.mp3'), 'x');
    const scanner = new LibraryScanner(root, db);
    try {
      const sql: string[] = [];
      const realQuery = db.query.bind(db);
      db.query = ((q: string) => {
        sql.push(q);
        return realQuery(q);
      }) as typeof db.query;
      await scanner.reconcileAlbums([dir]);
      const wholeTable = sql.filter(
        (q) =>
          /FROM scan_cache\s*$/.test(q.trim()) ||
          /SELECT path FROM library_songs WHERE path IS NOT NULL/.test(q),
      );
      expect(wholeTable).toEqual([]);
      expect(countSongs(db)).toBe(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
