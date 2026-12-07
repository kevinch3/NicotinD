/**
 * How Discover orders what it found (docs/discover.md): how the votes of
 * several seeds become one score, and the genre rules behind favour and avoid.
 */
import { pickGenres, type MbGenre } from '../genre-resolve.js';

/** A favoured genre multiplies a candidate's standing inside its row by this. */
export const FAVOURED_BOOST = 1.5;

/**
 * One score for a candidate that several of a person's seeds point at. It
 * orders the "Across your taste" row and nothing else: every other row ranks
 * by one seed's own relation score.
 *
 * Each vote is `seed weight × relation`, both 0–1, so a vote is 0–1 too. There
 * are always at least two votes when Discover calls this.
 *
 * Measured on ten real seeds (weights 1.0 → 0.15): 503 candidates, 151 of them
 * backed by two or more seeds.
 *   - sum: the top 15 was the rock canon (Radiohead, The Beatles, Nirvana…),
 *     13 of them led by one seed, and the heaviest seed gave the row nothing.
 *     It rewards what everyone near you plays.
 *   - max: the same as ranking by the single best vote. It ignores agreement,
 *     which is the one thing this row exists to show.
 *   - noisy-or, 1 − ∏(1 − v): saturates, and gave the same list as sum.
 *
 * The tests pin only what any sensible answer shares: no votes score 0; the
 * order of the votes does not matter; one more agreeing seed, or a stronger
 * vote, never lowers the score; a stronger single vote scores strictly higher;
 * the result is finite and never negative.
 */
export function combineVotes(votes: readonly number[]): number {
  // TODO(owner): 5–10 lines. What should agreement between seeds be worth?
  void votes;
  throw new Error('combineVotes is not written yet: see the TODO in discover/score.ts');
}

/** Lower-cased words of a genre or tag, accents and punctuation folded away. */
function genreWords(value: string): string[] {
  return value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * True when `tag` falls inside the chosen `genre`: it carries every word of it.
 * Directional on purpose. `pop rock` is inside Rock, but `rock` is not inside
 * Punk Rock, so avoiding a narrow genre never removes its whole family.
 */
export function tagMatchesGenre(tag: string, genre: string): boolean {
  const wanted = genreWords(genre);
  if (wanted.length === 0) return false;
  const have = new Set(genreWords(tag));
  return wanted.every((w) => have.has(w));
}

/**
 * An artist's genres from the tags of its stored releases: votes for one tag
 * are added up across releases and the most voted few are kept, so a single
 * stray vote on one release cannot speak for the artist.
 */
export function artistGenres(releases: ReadonlyArray<{ tags: readonly MbGenre[] }>): string[] {
  const votes = new Map<string, MbGenre>();
  for (const release of releases) {
    for (const tag of release.tags) {
      const key = genreWords(tag.name).join(' ');
      if (!key) continue;
      const seen = votes.get(key);
      if (seen) seen.count += tag.count;
      else votes.set(key, { name: tag.name.trim().toLowerCase(), count: tag.count });
    }
  }
  return pickGenres([...votes.values()]);
}

export type GenreVerdict = 'avoided' | 'favoured' | 'neutral';

/**
 * Where an artist's genres put it against a person's preferences. Avoid wins
 * over favour. An artist with no genres is neutral: it cannot be judged, so it
 * is never removed.
 */
export function genreVerdict(
  genres: readonly string[],
  preferences: { genresFavoured: readonly string[]; genresAvoided: readonly string[] },
): GenreVerdict {
  const inside = (chosen: readonly string[]): boolean =>
    chosen.some((genre) => genres.some((tag) => tagMatchesGenre(tag, genre)));
  if (inside(preferences.genresAvoided)) return 'avoided';
  if (inside(preferences.genresFavoured)) return 'favoured';
  return 'neutral';
}
