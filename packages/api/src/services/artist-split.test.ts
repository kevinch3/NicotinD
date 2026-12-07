import { describe, expect, it } from 'bun:test';
import { normalizeArtistForGrouping } from './album-grouping.js';
import {
  confirmAtomicNames,
  creditMembers,
  memberOfCredit,
  splitArtists,
  formatArtistDisplay,
  isAtomicArtist,
  segmentConcatenatedArtist,
  unmashDisplay,
} from './artist-split.js';
import type { ArtistCredit } from './artist-split.js';

function primaries(credits: ArtistCredit[]): string[] {
  return credits.filter((c) => c.role === 'primary').map((c) => c.name);
}

function featuring(credits: ArtistCredit[]): string[] {
  return credits.filter((c) => c.role === 'featuring').map((c) => c.name);
}

// Helper: build a confirmed-artist set from raw names (normalized like the scanner does).
function confirmed(...names: string[]) {
  return { confirmedArtists: new Set(names.map((n) => n.toLowerCase())) };
}

describe('splitArtists', () => {
  describe('single artist (no splitting)', () => {
    it('returns a single primary for a plain artist', () => {
      const result = splitArtists('Daft Punk');
      expect(primaries(result)).toEqual(['Daft Punk']);
      expect(featuring(result)).toEqual([]);
    });

    it('returns Unknown Artist for empty string', () => {
      expect(primaries(splitArtists(''))).toEqual(['Unknown Artist']);
    });

    it('returns Unknown Artist as-is', () => {
      expect(primaries(splitArtists('Unknown Artist'))).toEqual(['Unknown Artist']);
    });
  });

  describe('conservative splitting — only when every part is confirmed', () => {
    it('splits on " & " when both parts are confirmed artists', () => {
      const result = splitArtists(
        'Charly Garcia & Spinetta',
        confirmed('charly garcia', 'spinetta'),
      );
      expect(primaries(result)).toEqual(['Charly Garcia', 'Spinetta']);
    });

    it('splits on ";" (a known acquisition divider) when both parts confirmed', () => {
      // confirmed() names are de-accented, matching normalizeArtistForGrouping.
      const result = splitArtists(
        'C. Tangana; Andrés Calamaro',
        confirmed('c. tangana', 'andres calamaro'),
      );
      expect(primaries(result)).toEqual(['C. Tangana', 'Andrés Calamaro']);
    });

    it('splits on ";" with no surrounding spaces', () => {
      const result = splitArtists('Artist A;Artist B', confirmed('artist a', 'artist b'));
      expect(primaries(result)).toEqual(['Artist A', 'Artist B']);
    });

    it('splits a ";"-joined list on one confirmed name, unlike the delimiters band names use (#1526)', () => {
      const result = splitArtists('C. Tangana; Andrés Calamaro', confirmed('c. tangana'));
      expect(primaries(result)).toEqual(['C. Tangana', 'Andrés Calamaro']);
      expect(
        primaries(splitArtists('C. Tangana, Andrés Calamaro', confirmed('c. tangana'))),
      ).toEqual(['C. Tangana, Andrés Calamaro']);
    });

    it('splits on " y " (Spanish and) when both parts confirmed', () => {
      const result = splitArtists(
        'Charly García y Luis Alberto Spinetta',
        confirmed('charly garcia', 'luis alberto spinetta'),
      );
      expect(primaries(result)).toEqual(['Charly García', 'Luis Alberto Spinetta']);
    });

    it('splits on ", "', () => {
      const result = splitArtists('Artist A, Artist B', confirmed('artist a', 'artist b'));
      expect(primaries(result)).toEqual(['Artist A', 'Artist B']);
    });

    it('splits on " / "', () => {
      const result = splitArtists('Artist A / Artist B', confirmed('artist a', 'artist b'));
      expect(primaries(result)).toEqual(['Artist A', 'Artist B']);
    });

    it('splits on " + "', () => {
      const result = splitArtists('Axwell + Ingrosso', confirmed('axwell', 'ingrosso'));
      expect(primaries(result)).toEqual(['Axwell', 'Ingrosso']);
    });

    it('splits on " and "', () => {
      const result = splitArtists('Hall and Oates', confirmed('hall', 'oates'));
      expect(primaries(result)).toEqual(['Hall', 'Oates']);
    });

    it('splits on " x " (word boundary)', () => {
      const result = splitArtists('Skrillex x Diplo', confirmed('skrillex', 'diplo'));
      expect(primaries(result)).toEqual(['Skrillex', 'Diplo']);
    });

    it('splits on " con "', () => {
      const result = splitArtists(
        'Daddy Yankee con Luis Fonsi',
        confirmed('daddy yankee', 'luis fonsi'),
      );
      expect(primaries(result)).toEqual(['Daddy Yankee', 'Luis Fonsi']);
    });

    it('splits on " vs "', () => {
      const result = splitArtists(
        'DJ Shadow vs Cut Chemist',
        confirmed('dj shadow', 'cut chemist'),
      );
      expect(primaries(result)).toEqual(['DJ Shadow', 'Cut Chemist']);
    });

    it('handles three-way split when all confirmed', () => {
      const result = splitArtists('A, B & C', confirmed('a', 'b', 'c'));
      expect(primaries(result)).toEqual(['A', 'B', 'C']);
    });

    it('does not split AC/DC (no spaces around /)', () => {
      const result = splitArtists('AC/DC', confirmed('ac', 'dc'));
      expect(primaries(result)).toEqual(['AC/DC']);
    });
  });

  describe('explicit split decisions (issue #1520)', () => {
    const explicit = (raw: string, members: string[]) => ({
      explicitSplits: new Map([[raw.toLowerCase(), members]]),
    });

    it('splits a compound no delimiter can see, into exactly the decided members', () => {
      const result = splitArtists('Gordo/Feid', explicit('Gordo/Feid', ['Gordo', 'Feid']));
      expect(primaries(result)).toEqual(['Gordo', 'Feid']);
    });

    it('needs no confirmation of the members — the decision is the authority', () => {
      const result = splitArtists('Gordo/Feid', {
        ...explicit('Gordo/Feid', ['Gordo', 'Feid']),
        confirmedArtists: new Set(),
      });
      expect(primaries(result)).toEqual(['Gordo', 'Feid']);
    });

    it('still extracts a featuring credit around the decided primary', () => {
      const result = splitArtists(
        'Gordo/Feid feat. Ozuna',
        explicit('Gordo/Feid', ['Gordo', 'Feid']),
      );
      expect(primaries(result)).toEqual(['Gordo', 'Feid']);
      expect(featuring(result)).toEqual(['Ozuna']);
    });

    it('leaves every other compound to the lexical gate', () => {
      const result = splitArtists('AC/DC', explicit('Gordo/Feid', ['Gordo', 'Feid']));
      expect(primaries(result)).toEqual(['AC/DC']);
    });
  });

  describe('keep-whole guard — the conservative default', () => {
    it('keeps a compound whole when NO parts are confirmed', () => {
      const result = splitArtists('Bob Marley & The Wailers');
      expect(primaries(result)).toEqual(['Bob Marley & The Wailers']);
    });

    it('keeps a compound whole when only SOME parts are confirmed', () => {
      // Peter Tosh not in the library / not confirmed -> do not split.
      const result = splitArtists('Bob Marley, Peter Tosh', confirmed('bob marley'));
      expect(primaries(result)).toEqual(['Bob Marley, Peter Tosh']);
    });

    it('keeps a band whole even though a part is confirmed (Patricio Rey)', () => {
      const result = splitArtists(
        'Patricio Rey y sus Redonditos de Ricota',
        confirmed('patricio rey'),
      );
      expect(primaries(result)).toEqual(['Patricio Rey y sus Redonditos de Ricota']);
    });

    it('does NOT split an unknown combo (no confirmations)', () => {
      const result = splitArtists('New Artist A & New Artist B');
      expect(primaries(result)).toEqual(['New Artist A & New Artist B']);
    });
  });

  describe('delimiter-less mash segmentation (issue #212) — only when every segment confirmed', () => {
    it('splits a no-delimiter mash when every segment is a confirmed artist', () => {
      // The real prod case: three acts run together with no separator.
      const result = splitArtists(
        '2 MinutosTruenoDie Toten Hosen',
        confirmed('2 minutos', 'trueno', 'die toten hosen'),
      );
      expect(primaries(result)).toEqual(['2 Minutos', 'Trueno', 'Die Toten Hosen']);
    });

    it('keeps the mash whole when even one segment is unconfirmed', () => {
      const result = splitArtists(
        '2 MinutosTruenoDie Toten Hosen',
        confirmed('2 minutos', 'trueno'), // "Die Toten Hosen" not confirmed
      );
      expect(primaries(result)).toEqual(['2 MinutosTruenoDie Toten Hosen']);
    });

    it('does not carve a real single artist that has no confirmed sub-parts', () => {
      // "DaBaby" has a legal internal cut but neither "Da" nor "Baby" is confirmed.
      const result = splitArtists('DaBaby', confirmed('dababy'));
      expect(primaries(result)).toEqual(['DaBaby']);
    });

    it('never splits a spaced compound (no legal cut) even if members are confirmed', () => {
      const result = splitArtists('Die Toten Hosen', confirmed('die', 'toten', 'hosen'));
      expect(primaries(result)).toEqual(['Die Toten Hosen']);
    });

    it('segments a mash that a real delimiter joins to a third artist (issue #860)', () => {
      // The prod case: the " & " split leaves "J. BalvinDua LipaBad Bunny" as one
      // candidate, so segmenting only the whole string finds no legal cut set.
      const result = splitArtists(
        'J. BalvinDua LipaBad Bunny & Tainy',
        confirmed('j. balvin', 'dua lipa', 'bad bunny', 'tainy'),
      );
      expect(primaries(result)).toEqual(['J. Balvin', 'Dua Lipa', 'Bad Bunny', 'Tainy']);
    });

    it('keeps the whole string when one delimiter candidate neither segments nor is confirmed', () => {
      const result = splitArtists(
        'J. BalvinDua LipaBad Bunny & Tainy',
        confirmed('j. balvin', 'dua lipa', 'bad bunny'), // "Tainy" not confirmed
      );
      expect(primaries(result)).toEqual(['J. BalvinDua LipaBad Bunny & Tainy']);
    });

    it('a candidate marked canonical survives per-candidate segmentation (issue #860)', () => {
      // The curator escape hatch has to reach the new path too: "ME" and "DUZA"
      // being confirmed artists must not shred a MEDUZA credit joined by a comma.
      const result = splitArtists('Bad Bunny, MEDUZA', {
        confirmedArtists: new Set(['bad bunny', 'me', 'duza']),
        canonicalWhole: new Set(['meduza']),
      });
      expect(primaries(result)).toEqual(['Bad Bunny', 'MEDUZA']);
    });

    it('keeps the whole string when the mash candidate cannot be covered', () => {
      const result = splitArtists(
        'MetallicaMysteryBand, Trueno',
        confirmed('metallica', 'trueno'), // "MysteryBand" not confirmed
      );
      expect(primaries(result)).toEqual(['MetallicaMysteryBand, Trueno']);
    });
  });

  describe('canonicalWhole protection — duos/bands kept whole even if all parts confirmed', () => {
    it('keeps a duo whole when marked canonical even though both members are confirmed', () => {
      const result = splitArtists('Wisin & Yandel', {
        confirmedArtists: new Set(['wisin', 'yandel']),
        canonicalWhole: new Set(['wisin & yandel']),
      });
      expect(primaries(result)).toEqual(['Wisin & Yandel']);
    });

    it('still splits a genuine collab when both members confirmed and NOT canonical', () => {
      const result = splitArtists('Wisin & Yandel', {
        confirmedArtists: new Set(['wisin', 'yandel']),
      });
      expect(primaries(result)).toEqual(['Wisin', 'Yandel']);
    });
  });

  describe('featuring extraction (unconditional)', () => {
    it('extracts bare "feat." credit', () => {
      const result = splitArtists('Daft Punk feat. Pharrell');
      expect(primaries(result)).toEqual(['Daft Punk']);
      expect(featuring(result)).toEqual(['Pharrell']);
    });

    it('extracts bare "ft." credit', () => {
      const result = splitArtists('Drake ft. Rihanna');
      expect(primaries(result)).toEqual(['Drake']);
      expect(featuring(result)).toEqual(['Rihanna']);
    });

    it('extracts bare "featuring" credit', () => {
      const result = splitArtists('Kanye West featuring Kid Cudi');
      expect(primaries(result)).toEqual(['Kanye West']);
      expect(featuring(result)).toEqual(['Kid Cudi']);
    });

    it('extracts bracketed "(feat. X)" credit', () => {
      const result = splitArtists('Eminem (feat. Rihanna)');
      expect(primaries(result)).toEqual(['Eminem']);
      expect(featuring(result)).toEqual(['Rihanna']);
    });

    it('extracts square-bracketed "[ft. X]" credit', () => {
      const result = splitArtists('Jay-Z [ft. Beyoncé]');
      expect(primaries(result)).toEqual(['Jay-Z']);
      expect(featuring(result)).toEqual(['Beyoncé']);
    });

    it('extracts "with" as featuring', () => {
      const result = splitArtists('David Bowie with Mick Jagger');
      expect(primaries(result)).toEqual(['David Bowie']);
      expect(featuring(result)).toEqual(['Mick Jagger']);
    });

    it('splits multiple featured artists', () => {
      const result = splitArtists('Daft Punk feat. Pharrell & Nile Rodgers');
      expect(primaries(result)).toEqual(['Daft Punk']);
      expect(featuring(result)).toEqual(['Pharrell', 'Nile Rodgers']);
    });

    it('handles confirmed primary split + featuring', () => {
      const result = splitArtists('A & B feat. C & D', confirmed('a', 'b'));
      expect(primaries(result)).toEqual(['A', 'B']);
      expect(featuring(result)).toEqual(['C', 'D']);
    });

    it('keeps unconfirmed primary whole but still extracts featuring', () => {
      const result = splitArtists('A & B feat. C');
      expect(primaries(result)).toEqual(['A & B']);
      expect(featuring(result)).toEqual(['C']);
    });

    it('does not split a canonical primary even with featuring', () => {
      const result = splitArtists('Earth, Wind & Fire feat. Pharrell', {
        canonicalWhole: new Set(['earth, wind & fire']),
      });
      expect(primaries(result)).toEqual(['Earth, Wind & Fire']);
      expect(featuring(result)).toEqual(['Pharrell']);
    });

    it('handles parenthesized featuring with multiple artists', () => {
      const result = splitArtists('Major Lazer (feat. MØ & DJ Snake)');
      expect(primaries(result)).toEqual(['Major Lazer']);
      expect(featuring(result)).toEqual(['MØ', 'DJ Snake']);
    });
  });
});

describe('isAtomicArtist', () => {
  it('treats a plain name as atomic', () => {
    expect(isAtomicArtist('Charly García')).toBe(true);
  });

  it('treats Unknown Artist / empty as atomic', () => {
    expect(isAtomicArtist('Unknown Artist')).toBe(true);
    expect(isAtomicArtist('')).toBe(true);
  });

  it('treats a delimited compound as NOT atomic', () => {
    expect(isAtomicArtist('Bob Marley, Peter Tosh')).toBe(false);
    expect(isAtomicArtist('Wisin & Yandel')).toBe(false);
    expect(isAtomicArtist('Charly García y Luis Alberto Spinetta')).toBe(false);
    expect(isAtomicArtist('C. Tangana; Andrés Calamaro')).toBe(false);
  });

  it('treats a name with a featuring credit as NOT atomic', () => {
    expect(isAtomicArtist('Daft Punk feat. Pharrell')).toBe(false);
  });

  it('keeps AC/DC atomic (no spaced slash)', () => {
    expect(isAtomicArtist('AC/DC')).toBe(true);
  });
});

describe('segmentConcatenatedArtist', () => {
  // Resolver mirrors the scanner: a normalized-membership check returning the piece.
  const resolver = (...confirmed: string[]) => {
    const set = new Set(confirmed.map((c) => c.toLowerCase()));
    return (s: string): string | null => (set.has(s.toLowerCase()) ? s : null);
  };

  it('segments a three-act mash into its members (longest-segment-first)', () => {
    expect(
      segmentConcatenatedArtist(
        '2 MinutosTruenoDie Toten Hosen',
        resolver('2 Minutos', 'Trueno', 'Die Toten Hosen'),
      ),
    ).toEqual(['2 Minutos', 'Trueno', 'Die Toten Hosen']);
  });

  it('returns null when a segment cannot be resolved', () => {
    expect(segmentConcatenatedArtist('MetallicaMysteryBand', resolver('Metallica'))).toBeNull();
  });

  it('returns null when there is no legal cut (spaced/hyphenated name)', () => {
    expect(segmentConcatenatedArtist('Wu-Tang Clan', resolver('Wu', 'Tang', 'Clan'))).toBeNull();
    expect(segmentConcatenatedArtist('Sam Cooke', resolver('Sam', 'Cooke'))).toBeNull();
  });

  it('does not treat a fully-confirmed whole value as a split', () => {
    // The whole string is "confirmed" (atomic mashes confirm themselves) — still no split
    // unless it decomposes into >=2 distinct confirmed segments.
    expect(segmentConcatenatedArtist('DaBaby', resolver('DaBaby'))).toBeNull();
  });

  it('splits two short real artists run together', () => {
    expect(segmentConcatenatedArtist('MetallicaU2', resolver('Metallica', 'U2'))).toEqual([
      'Metallica',
      'U2',
    ]);
  });

  it('returns null for a too-short value', () => {
    expect(segmentConcatenatedArtist('AB', resolver('A', 'B'))).toBeNull();
  });

  // #1427: prod's only two segmentations were both false covers, and both leaned on a
  // letters-only 2-char piece — `ID` is the DJ-mix "unidentified track" placeholder.
  it.each([
    ['IDEMI', ['ID', 'EMI']],
    ['AMEME', ['AME', 'ME']],
  ])('does not cover the real name %s with a letters-only 2-char piece', (name, pieces) => {
    expect(segmentConcatenatedArtist(name, resolver(...pieces))).toBeNull();
  });
});

describe('formatArtistDisplay', () => {
  it('formats a single primary', () => {
    expect(formatArtistDisplay([{ name: 'Daft Punk', role: 'primary' }])).toBe('Daft Punk');
  });

  it('formats multiple primaries', () => {
    expect(
      formatArtistDisplay([
        { name: 'A', role: 'primary' },
        { name: 'B', role: 'primary' },
      ]),
    ).toBe('A & B');
  });

  it('formats primary + featuring', () => {
    expect(
      formatArtistDisplay([
        { name: 'Daft Punk', role: 'primary' },
        { name: 'Pharrell', role: 'featuring' },
      ]),
    ).toBe('Daft Punk feat. Pharrell');
  });

  it('formats multiple primaries + multiple featuring', () => {
    expect(
      formatArtistDisplay([
        { name: 'A', role: 'primary' },
        { name: 'B', role: 'primary' },
        { name: 'C', role: 'featuring' },
        { name: 'D', role: 'featuring' },
      ]),
    ).toBe('A & B feat. C & D');
  });
});

describe('splitArtists — list credits (#1526)', () => {
  const known = (...names: string[]) => ({
    confirmedArtists: new Set(names.map(normalizeArtistForGrouping)),
  });
  const names = (raw: string, sets: Parameters<typeof splitArtists>[1]) =>
    splitArtists(raw, sets).map((c) => c.name);

  it('splits a bare slash once one side is a known artist, even when the other never appears solo', () => {
    expect(names('Gramatik/Luxas', known('Gramatik'))).toEqual(['Gramatik', 'Luxas']);
    expect(names('Maroon 5/Rihanna', known('Rihanna'))).toEqual(['Maroon 5', 'Rihanna']);
    expect(names('Hugo Lobo/Mimi Maura/Sergio Rotman', known('Hugo Lobo'))).toEqual([
      'Hugo Lobo',
      'Mimi Maura',
      'Sergio Rotman',
    ]);
  });

  it('keeps a real slash name whole', () => {
    expect(names('AC/DC', known('Rihanna'))).toEqual(['AC/DC']);
    expect(names('Au/Ra', known('Rihanna'))).toEqual(['Au/Ra']);
    expect(names('Duo Rey Silva/Mario Catalán', known('Rihanna'))).toEqual([
      'Duo Rey Silva/Mario Catalán',
    ]);
  });

  it('lets a one-act decision win, even when a side is known', () => {
    expect(
      names('AC/DC', {
        confirmedArtists: new Set(['ac']),
        canonicalWhole: new Set([normalizeArtistForGrouping('AC/DC')]),
      }),
    ).toEqual(['AC/DC']);
  });

  it('never shreds a member that carries its own delimiter', () => {
    expect(names('Wisin & Yandel/ROSALÍA', known('Wisin & Yandel'))).toEqual([
      'Wisin & Yandel',
      'ROSALÍA',
    ]);
    expect(names('Tyler, The Creator/Kali Uchis', known('Tyler, The Creator'))).toEqual([
      'Tyler, The Creator',
      'Kali Uchis',
    ]);
  });

  it('splits such a member only when each of its own parts is confirmed', () => {
    expect(names('Oden & Fatzo/Poppy', known('Oden', 'Fatzo'))).toEqual(['Oden', 'Fatzo', 'Poppy']);
    expect(names('Oden & Fatzo/Poppy', known('Poppy'))).toEqual(['Oden & Fatzo', 'Poppy']);
  });

  it('splits a semicolon list on one known name, keeping a slash name inside it', () => {
    expect(names('Portavoz;Cidtronyck', known('Portavoz'))).toEqual(['Portavoz', 'Cidtronyck']);
    expect(names('CamelPhat;Au/Ra', known('CamelPhat'))).toEqual(['CamelPhat', 'Au/Ra']);
  });

  it('keeps a list with no known name whole', () => {
    expect(names('Foo; Bar', known('Rihanna'))).toEqual(['Foo; Bar']);
  });

  it('treats a run of spaces as a stripped separator', () => {
    expect(names('Charly García  Pedro Aznar', known('Charly García'))).toEqual([
      'Charly García',
      'Pedro Aznar',
    ]);
  });

  it('credits a repeated name once', () => {
    expect(names('Gramatik/Luxas/gramatik', known('Gramatik'))).toEqual(['Gramatik', 'Luxas']);
  });

  it('still separates a featured guest', () => {
    expect(splitArtists('Gramatik/Luxas feat. Foo', known('Gramatik'))).toEqual([
      { name: 'Gramatik', role: 'primary' },
      { name: 'Luxas', role: 'primary' },
      { name: 'Foo', role: 'featuring' },
    ]);
  });

  it('leaves the stricter gate on the delimiters that real band names use', () => {
    expect(names('Medeski, Martin & Wood', known('Medeski'))).toEqual(['Medeski, Martin & Wood']);
    expect(names('Bob Marley & The Wailers', known('Bob Marley'))).toEqual([
      'Bob Marley & The Wailers',
    ]);
  });
});

describe('confirmAtomicNames', () => {
  const confirmed = (...names: string[]) => {
    const set = new Set<string>();
    confirmAtomicNames(names, set);
    return set;
  };

  it('confirms a plain name and never a delimited one', () => {
    expect(confirmed('Gramatik', 'A & B')).toEqual(new Set(['gramatik']));
  });

  it('lets a real slash name confirm itself, whatever order it arrives in', () => {
    expect(confirmed('AC/DC', 'Rihanna').has(normalizeArtistForGrouping('AC/DC'))).toBe(true);
  });

  it('never lets a list credit confirm itself', () => {
    for (const set of [
      confirmed('Gramatik/Luxas', 'Gramatik'),
      confirmed('Gramatik', 'Gramatik/Luxas'),
    ]) {
      expect(set.has(normalizeArtistForGrouping('Gramatik/Luxas'))).toBe(false);
    }
  });
});

describe('unmashDisplay (#860)', () => {
  it('puts ", " back at each glue point between credited names', () => {
    expect(unmashDisplay('Los NocherosLos Tekis', ['Los Nocheros', 'Los Tekis'])).toBe(
      'Los Nocheros, Los Tekis',
    );
    expect(
      unmashDisplay('2 MinutosTruenoDie Toten Hosen', ['2 Minutos', 'Trueno', 'Die Toten Hosen']),
    ).toBe('2 Minutos, Trueno, Die Toten Hosen');
  });

  it('keeps a real delimiter and opens only the glued part', () => {
    expect(
      unmashDisplay('J. BalvinDua LipaBad Bunny & Tainy', [
        'J. Balvin',
        'Dua Lipa',
        'Bad Bunny',
        'Tainy',
      ]),
    ).toBe('J. Balvin, Dua Lipa, Bad Bunny & Tainy');
  });

  it('leaves a credit alone when the cut is not between two credited names', () => {
    expect(unmashDisplay('Bad Bunny & Tainy', ['Bad Bunny', 'Tainy'])).toBe('Bad Bunny & Tainy');
    expect(unmashDisplay('McCartney', ['McCartney', 'Wings'])).toBe('McCartney');
    expect(unmashDisplay('Los NocherosLos Tekis', ['Los Nocheros'])).toBe('Los NocherosLos Tekis');
    expect(unmashDisplay('Los NocherosLos Tekis', ['Los Nocheros', 'Soledad'])).toBe(
      'Los NocherosLos Tekis',
    );
  });
});

describe('creditMembers', () => {
  it('reads one member off a plain name', () => {
    expect(creditMembers('Vicentico')).toEqual(['Vicentico']);
    expect(creditMembers('AC/DC')).toEqual(['AC/DC']);
  });

  it('lists the credit and each name its delimiters separate', () => {
    expect(creditMembers('Vicentico & Valeria Bertuccelli')).toEqual([
      'Vicentico & Valeria Bertuccelli',
      'Vicentico',
      'Valeria Bertuccelli',
    ]);
    expect(creditMembers('Green Velvet, Riva Starr')).toContain('Riva Starr');
    expect(creditMembers('Anitta/Maluma')).toEqual(['Anitta/Maluma', 'Anitta', 'Maluma']);
    expect(creditMembers('Charly García y Luis Alberto Spinetta')).toContain('Charly García');
    expect(creditMembers('Bizarrap x Shakira')).toContain('Shakira');
  });

  it('keeps a member with its own delimiter and its parts', () => {
    const members = creditMembers('Wisin & Yandel/ROSALÍA');
    for (const name of ['Wisin & Yandel', 'Wisin', 'Yandel', 'ROSALÍA']) {
      expect(members).toContain(name);
    }
  });

  it('leaves a featured guest out, because a guest never owns the release', () => {
    expect(creditMembers('Daft Punk feat. Pharrell')).toEqual(['Daft Punk']);
  });
});

describe('memberOfCredit', () => {
  it('finds a whole member, in the spelling the credit uses', () => {
    expect(memberOfCredit('Vicentico & Valeria Bertuccelli', 'vicentico')).toBe('Vicentico');
    expect(memberOfCredit('Vicentico, Valeria Bertuccelli', 'Vicentico')).toBe('Vicentico');
    expect(memberOfCredit('Vicentico / Valeria Bertuccelli', 'Vicentico')).toBe('Vicentico');
    expect(memberOfCredit('Vicentico feat. Valeria Bertuccelli', 'Vicentico')).toBe('Vicentico');
    expect(memberOfCredit('Valeria Bertuccelli & Vicentico', 'Vicentico')).toBe('Vicentico');
    expect(memberOfCredit('Wisin & Yandel/ROSALÍA', 'Wisin & Yandel')).toBe('Wisin & Yandel');
    // A slash name inside a longer credit is still one member.
    expect(memberOfCredit('AC/DC & Guest', 'AC/DC')).toBe('AC/DC');
    // A piece that spans a list boundary is not.
    expect(memberOfCredit('Wisin & Yandel/ROSALÍA', 'Yandel/ROSALÍA')).toBeNull();
  });

  it('is null for the same credit', () => {
    expect(memberOfCredit('Vicentico', 'Vicentico')).toBeNull();
    expect(memberOfCredit('Wisin & Yandel', 'wisin & yandel')).toBeNull();
  });

  it('never matches part of a name', () => {
    expect(memberOfCredit('Ike & Tina Turner', 'Tina')).toBeNull();
    expect(memberOfCredit('Vicenticos', 'Vicentico')).toBeNull();
    expect(memberOfCredit('AC/DC', 'AC')).toBeNull();
  });

  it('does not make a featured guest the owner', () => {
    expect(memberOfCredit('Daft Punk feat. Pharrell', 'Pharrell')).toBeNull();
  });
});
