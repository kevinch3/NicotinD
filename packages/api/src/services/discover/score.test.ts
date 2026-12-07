import { describe, expect, it } from 'bun:test';
import { artistGenres, combineVotes, genreVerdict, tagMatchesGenre } from './score.js';

describe('tagMatchesGenre', () => {
  it('matches a narrower tag to a broader chosen genre', () => {
    expect(tagMatchesGenre('pop rock', 'Rock')).toBe(true);
    expect(tagMatchesGenre('rock', 'Rock')).toBe(true);
  });

  it('does not match a broader tag to a narrower chosen genre', () => {
    // The direction matters: avoiding Punk Rock must not remove everything tagged rock.
    expect(tagMatchesGenre('rock', 'Punk Rock')).toBe(false);
    expect(tagMatchesGenre('punk', 'Punk Rock')).toBe(false);
    expect(tagMatchesGenre('pop punk rock', 'Punk Rock')).toBe(true);
  });

  it('compares whole words, not letters', () => {
    expect(tagMatchesGenre('rockabilly', 'Rock')).toBe(false);
    expect(tagMatchesGenre('metalcore', 'Metal')).toBe(false);
  });

  it('folds case, punctuation, spacing and accents', () => {
    expect(tagMatchesGenre('hip hop', 'Hip-Hop')).toBe(true);
    expect(tagMatchesGenre('Hip-Hop', 'hip  hop')).toBe(true);
    expect(tagMatchesGenre('canción de autor', 'Cancion')).toBe(true);
    expect(tagMatchesGenre('r&b', 'R&B')).toBe(true);
  });

  it('never matches an empty genre', () => {
    expect(tagMatchesGenre('rock', '')).toBe(false);
    expect(tagMatchesGenre('rock', ' - ')).toBe(false);
  });
});

describe('artistGenres', () => {
  it('adds the votes for one tag across releases and gives the most voted first', () => {
    expect(
      artistGenres([
        {
          tags: [
            { name: 'rock', count: 3 },
            { name: 'new wave', count: 2 },
          ],
        },
        {
          tags: [
            { name: 'Rock', count: 4 },
            { name: 'pop rock', count: 5 },
          ],
        },
      ]),
    ).toEqual(['rock', 'pop rock', 'new wave']);
  });

  it('keeps the top four, so one stray vote cannot speak for the artist', () => {
    const genres = artistGenres([
      {
        tags: [
          { name: 'rock', count: 20 },
          { name: 'pop rock', count: 12 },
          { name: 'new wave', count: 8 },
          { name: 'alternative rock', count: 7 },
          { name: 'metal', count: 1 },
        ],
      },
    ]);
    expect(genres).toEqual(['rock', 'pop rock', 'new wave', 'alternative rock']);
  });

  it('has none for an artist nobody tagged', () => {
    expect(artistGenres([])).toEqual([]);
    expect(artistGenres([{ tags: [] }, { tags: [{ name: 'rock', count: 0 }] }])).toEqual([]);
  });
});

describe('genreVerdict', () => {
  const none = { genresFavoured: [], genresAvoided: [] };

  it('is neutral with no preference or no tags', () => {
    expect(genreVerdict(['rock'], none)).toBe('neutral');
    expect(genreVerdict([], { genresFavoured: ['Rock'], genresAvoided: ['Metal'] })).toBe(
      'neutral',
    );
  });

  it('favours an artist with a tag inside a favoured genre', () => {
    expect(genreVerdict(['pop rock'], { ...none, genresFavoured: ['Rock'] })).toBe('favoured');
  });

  it('avoids an artist with a tag inside an avoided genre', () => {
    expect(genreVerdict(['death metal', 'rock'], { ...none, genresAvoided: ['Metal'] })).toBe(
      'avoided',
    );
  });

  it('lets avoid win when both match', () => {
    expect(
      genreVerdict(['pop rock', 'metal'], { genresFavoured: ['Rock'], genresAvoided: ['Metal'] }),
    ).toBe('avoided');
  });
});

/**
 * Invariants only. Any body that respects them is a legitimate answer to "what
 * does agreement between seeds mean"; which one is the owner's call.
 */
describe('combineVotes — invariants', () => {
  const sets = [[0.9], [0.4, 0.3], [0.8, 0.1, 0.05], [0.25, 0.25, 0.25, 0.25], [1, 1, 1]];

  it('scores no votes as nothing', () => {
    expect(combineVotes([])).toBe(0);
  });

  it('is finite and never negative', () => {
    for (const votes of [...sets, [0], [0, 0], [1]]) {
      const score = combineVotes(votes);
      expect(Number.isFinite(score)).toBe(true);
      expect(score).toBeGreaterThanOrEqual(0);
    }
  });

  it('does not depend on the order the seeds are read in', () => {
    for (const votes of sets) {
      expect(combineVotes([...votes].reverse())).toBeCloseTo(combineVotes(votes), 10);
    }
  });

  it('never scores lower when one more seed agrees', () => {
    for (const votes of sets) {
      for (const extra of [0.01, 0.3, 1]) {
        expect(combineVotes([...votes, extra])).toBeGreaterThanOrEqual(combineVotes(votes) - 1e-12);
      }
    }
  });

  it('never scores lower when a vote gets stronger', () => {
    for (const votes of sets) {
      const stronger = votes.map((v, i) => (i === 0 ? Math.min(1, v + 0.1) : v));
      expect(combineVotes(stronger)).toBeGreaterThanOrEqual(combineVotes(votes) - 1e-12);
    }
  });

  it('scores a stronger single vote strictly higher than a weaker one', () => {
    expect(combineVotes([0.6])).toBeGreaterThan(combineVotes([0.5]));
    expect(combineVotes([0.05])).toBeGreaterThan(combineVotes([0]));
  });
});

describe('combineVotes — the default the owner asked for', () => {
  it('ranks a strong pair of seeds above many weak ones (the hub problem)', () => {
    expect(combineVotes([0.9, 0.8])).toBeGreaterThan(combineVotes([0.3, 0.3, 0.3, 0.3, 0.3, 0.3]));
  });

  it('ranks two seeds agreeing above one a little stronger alone', () => {
    expect(combineVotes([0.6, 0.6])).toBeGreaterThan(combineVotes([0.8]));
  });

  it('never more than doubles the best vote', () => {
    expect(combineVotes(Array.from({ length: 50 }, () => 1))).toBeLessThan(2);
  });
});
