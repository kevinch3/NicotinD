import { describe, expect, it } from 'bun:test';
import { planAlbumFolds, type FoldAlbum, type FoldTrack } from './album-fold.js';

const t = (track: number | null, title: string, disc = 1): FoldTrack => ({
  disc,
  track,
  titleKeys: [title.toLowerCase()],
});

function album(artist: string, tracks: FoldTrack[], over: Partial<FoldAlbum> = {}): FoldAlbum {
  return {
    albumId: `${artist}|${over.album ?? 'Vicentico 5'}`,
    artist,
    album: 'Vicentico 5',
    titleKey: (over.album ?? 'Vicentico 5').toLowerCase(),
    years: [],
    overridden: false,
    loose: false,
    tracks,
    ...over,
  };
}

const COLLAB = 'Vicentico & Valeria Bertuccelli';
const base = () => album('Vicentico', [t(1, 'Creo'), t(3, 'Fuego'), t(4, 'La tormenta')]);
const fragment = (over: Partial<FoldAlbum> = {}) => album(COLLAB, [t(2, 'No te apartes')], over);

const reasons = (albums: FoldAlbum[], whole?: Set<string>) =>
  planAlbumFolds(albums, whole).blocked.map((b) => b.reason);

describe('planAlbumFolds', () => {
  it('folds a one-track collaboration into the album it fills a gap in', () => {
    const plan = planAlbumFolds([base(), fragment()]);
    expect(plan.blocked).toEqual([]);
    expect(plan.folds).toEqual([
      {
        fromAlbumId: `${COLLAB}|Vicentico 5`,
        fromArtist: COLLAB,
        fromTracks: 1,
        album: 'Vicentico 5',
        toAlbumId: 'Vicentico|Vicentico 5',
        toArtist: 'Vicentico',
        toTracks: 3,
      },
    ]);
  });

  it('reads the member off any credit shape', () => {
    for (const artist of [
      'Vicentico, Valeria Bertuccelli',
      'Vicentico / Valeria Bertuccelli',
      'Vicentico feat. Valeria Bertuccelli',
      'Valeria Bertuccelli y Vicentico',
    ]) {
      expect(planAlbumFolds([base(), album(artist, [t(2, 'No te apartes')])]).folds).toHaveLength(
        1,
      );
    }
  });

  it('leaves alone an album with no same-title album under a member', () => {
    const other = album('Vicentico', [t(1, 'Creo'), t(3, 'Fuego')], { album: 'Los Rayos' });
    expect(planAlbumFolds([other, fragment()])).toEqual({ folds: [], blocked: [] });
    const stranger = album('Los Fabulosos Cadillacs', [t(1, 'Creo'), t(3, 'Fuego')]);
    expect(planAlbumFolds([stranger, fragment()])).toEqual({ folds: [], blocked: [] });
  });

  it('keeps two real releases that share a title apart', () => {
    const tina = album('Tina Turner', [t(1, 'The Best'), t(2, 'Private Dancer'), t(3, 'Typical')], {
      album: 'Greatest Hits',
    });
    const duo = album('Ike & Tina Turner', [t(1, 'Proud Mary'), t(2, 'River Deep')], {
      album: 'Greatest Hits',
    });
    expect(reasons([tina, duo])).toEqual(['track-collision']);
    expect(planAlbumFolds([tina, duo]).folds).toEqual([]);
  });

  it('never folds a compound the library knows is one act', () => {
    expect(reasons([base(), fragment()], new Set([COLLAB.toLowerCase()]))).toEqual(['one-act']);
  });

  it("never folds an album a curator's correction applies to", () => {
    expect(reasons([base(), fragment({ overridden: true })])).toEqual(['overridden']);
  });

  it('never folds a fragment the caller asks to keep, and says why', () => {
    const plan = planAlbumFolds([base(), fragment()], new Set(), {
      keep: (a) => a.artist === COLLAB,
    });
    expect(plan.folds).toEqual([]);
    expect(plan.blocked.map((b) => b.reason)).toEqual(['curated']);
    // Only the fragment is asked about: keeping the base changes nothing.
    expect(
      planAlbumFolds([base(), fragment()], new Set(), { keep: (a) => a.artist === 'Vicentico' })
        .folds,
    ).toHaveLength(1);
  });

  it('never folds a loose single, or into one', () => {
    expect(planAlbumFolds([base(), fragment({ loose: true })]).folds).toEqual([]);
    const looseBase = { ...base(), loose: true };
    expect(planAlbumFolds([looseBase, fragment()])).toEqual({ folds: [], blocked: [] });
  });

  it('needs exactly one member to own the title', () => {
    const second = album('Valeria Bertuccelli', [t(5, 'Otra'), t(6, 'Mas')]);
    expect(reasons([base(), second, fragment()])).toEqual(['two-owners']);
  });

  it('needs the fragment to be the smaller piece', () => {
    const small = album('Vicentico', [t(1, 'Creo')]);
    expect(reasons([small, fragment()])).toEqual(['not-smaller']);
  });

  it('needs every fragment track numbered', () => {
    expect(reasons([base(), album(COLLAB, [t(null, 'No te apartes')])])).toEqual(['unnumbered']);
  });

  it('needs the fragment to bring no title the base already has', () => {
    expect(reasons([base(), album(COLLAB, [t(2, 'Fuego')])])).toEqual(['title-collision']);
  });

  it('needs the fragment not to number two of its own tracks the same', () => {
    const doubled = album(COLLAB, [t(2, 'No te apartes'), t(2, 'Otra')]);
    expect(reasons([base(), doubled])).toEqual(['track-collision']);
  });

  it('blocks a fragment holding one title under two numbers', () => {
    const ambiguous = album(COLLAB, [t(2, 'No te apartes'), t(5, 'No te apartes')]);
    expect(reasons([base(), ambiguous])).toEqual(['title-collision']);
  });

  it('treats the same number on another disc as a gap', () => {
    expect(planAlbumFolds([base(), album(COLLAB, [t(1, 'Bonus', 2)])]).folds).toHaveLength(1);
  });

  it('keeps albums whose years are more than one apart, and allows a lead single', () => {
    const dated = { ...base(), years: [2012] };
    expect(reasons([dated, fragment({ years: [1998] })])).toEqual(['year']);
    expect(planAlbumFolds([dated, fragment({ years: [2011] })]).folds).toHaveLength(1);
    expect(planAlbumFolds([dated, fragment({ years: [] })]).folds).toHaveLength(1);
  });

  it('keeps two fragments that collide with each other both apart, in any order', () => {
    const first = album('Vicentico, Someone', [t(2, 'No te apartes'), t(5, 'Otra')]);
    const second = album(COLLAB, [t(2, 'Distinta')]);
    const plan = planAlbumFolds([
      album('Vicentico', [t(1, 'Creo'), t(3, 'Fuego'), t(4, 'La tormenta')]),
      second,
      first,
    ]);
    expect(plan.folds).toEqual([]);
    expect(plan.blocked.map((b) => [b.artist, b.reason]).sort()).toEqual([
      [COLLAB, 'track-collision'],
      ['Vicentico, Someone', 'track-collision'],
    ]);
  });

  it('does not chain: a fragment of a fragment has two owners', () => {
    const top = album('Vicentico', [t(1, 'a'), t(2, 'b'), t(3, 'c'), t(4, 'd')]);
    const middle = album('Vicentico & Guest', [t(1, 'x'), t(2, 'y')]);
    const leaf = album('Vicentico & Guest/Third', [t(9, 'z')]);
    const plan = planAlbumFolds([top, middle, leaf]);
    expect(plan.folds).toEqual([]);
    expect(plan.blocked.find((b) => b.artist === 'Vicentico & Guest')?.reason).toBe(
      'track-collision',
    );
    expect(plan.blocked.find((b) => b.artist === 'Vicentico & Guest/Third')?.reason).toBe(
      'two-owners',
    );
  });

  it('shares holdings between bases that resolve to one album', () => {
    const alpha = album('Alpha', [t(1, 'a1'), t(3, 'a3')], { album: 'E' });
    const bravo = album('Bravo', [t(4, 'b4'), t(5, 'b5')], { album: 'E' });
    const guestOne = album('Alpha & GuestOne', [t(2, 'one')], { album: 'E' });
    const guestTwo = album('Bravo & GuestTwo', [t(2, 'two')], { album: 'E' });
    const albums = [alpha, bravo, guestOne, guestTwo];
    // Unaliased, each fits its own base.
    expect(planAlbumFolds(albums).folds).toHaveLength(2);
    // `Alpha → Bravo` stores both bases as one album: the two track 2s collide.
    const converged = planAlbumFolds(albums, new Set(), {
      destinationOf: (a) => (a.artist === 'Alpha' ? 'Bravo|E' : a.albumId),
    });
    expect(converged.folds).toEqual([]);
    expect(converged.blocked.map((b) => b.reason)).toEqual(['track-collision', 'track-collision']);
  });

  it('counts a blocked fragment that stays put against a fold into it', () => {
    // CodeRabbit's case: `Alpha  Beta` (two spaces) is blocked from folding into
    // `Alpha`, and `Alpha Beta & Guest` aims at `Alpha  Beta`, which keeps track 1.
    const alpha = album('Alpha', [t(1, 'a1'), t(3, 'a3'), t(4, 'a4')], { album: 'E' });
    const spaced = album('Alpha  Beta', [t(1, 'b1'), t(3, 'b3')], { album: 'E' });
    const guest = album('Alpha Beta & Guest', [t(1, 'g1')], { album: 'E' });
    const plan = planAlbumFolds([alpha, spaced, guest]);
    expect(plan.folds).toEqual([]);
    expect(plan.blocked.find((b) => b.artist === 'Alpha Beta & Guest')?.reason).toBe('chained');
  });

  it('counts an overridden fragment sharing the destination against a fold', () => {
    const stays = album('Vicentico / Otro', [t(2, 'Corregido')], { overridden: true });
    const plan = planAlbumFolds([base(), stays, fragment()], new Set(), {
      // The correction stores the overridden fragment in the base's album.
      destinationOf: (a) => (a === stays ? base().albumId : a.albumId),
    });
    expect(plan.folds).toEqual([]);
    expect(plan.blocked.map((b) => [b.artist, b.reason]).sort()).toEqual([
      [COLLAB, 'track-collision'],
      ['Vicentico / Otro', 'overridden'],
    ]);
  });

  it('counts a candidate where a correction stores it, not only where it aims', () => {
    // `Alpha & Guest` aims at `Alpha`, but a correction stores it in `Bravo`'s album.
    const alpha = album('Alpha', [t(1, 'a1'), t(3, 'a3'), t(4, 'a4')], { album: 'E' });
    const bravo = album('Bravo', [t(1, 'b1'), t(3, 'b3'), t(4, 'b4')], { album: 'E' });
    const guest = album('Alpha & Guest', [t(2, 'g2')], { album: 'E', overridden: true });
    const friend = album('Bravo & Friend', [t(2, 'f2')], { album: 'E' });
    const plan = planAlbumFolds([alpha, bravo, guest, friend], new Set(), {
      destinationOf: (a) => (a === guest ? bravo.albumId : a.albumId),
    });
    expect(plan.folds).toEqual([]);
    expect(plan.blocked.find((b) => b.artist === 'Bravo & Friend')?.reason).toBe('track-collision');
  });

  it('decides no fold beyond those already in effect when a folder went unread', () => {
    const plan = planAlbumFolds([base(), fragment()], new Set(), { foldsOnly: new Set() });
    expect(plan.folds).toEqual([]);
    expect(plan.blocked.map((b) => b.reason)).toEqual(['incomplete-walk']);
    const kept = planAlbumFolds([base(), fragment()], new Set(), {
      foldsOnly: new Set([fragment().albumId]),
    });
    expect(kept.folds).toHaveLength(1);
  });

  it('protects every alias of a credit the library knows is one act', () => {
    const aliasOf = (n: string) => (n === COLLAB ? 'The Duo' : n);
    expect(reasons([base(), fragment()], new Set(['the duo']))).toEqual([]);
    expect(
      planAlbumFolds([base(), fragment()], new Set(['the duo']), { aliasOf }).blocked.map(
        (b) => b.reason,
      ),
    ).toEqual(['one-act']);
  });

  it('is the same plan whatever order the albums arrive in', () => {
    const a = planAlbumFolds([base(), fragment()]);
    const b = planAlbumFolds([fragment(), base()]);
    expect(b).toEqual(a);
  });
});
