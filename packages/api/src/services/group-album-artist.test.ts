import { describe, expect, it } from 'bun:test';
import { groupBaseArtist } from './group-album-artist.js';

const solo = { artist: 'Vicentico', album: 'Vicentico 5' };
const collab = { artist: 'Vicentico & Valeria Bertuccelli', album: 'Vicentico 5' };

describe('groupBaseArtist', () => {
  describe('with a job artist', () => {
    it('answers the same for the collaboration alone as for the whole album', () => {
      const job = { jobArtist: 'Vicentico' };
      expect(groupBaseArtist([collab], job)).toBe('Vicentico');
      expect(groupBaseArtist([solo, solo, collab], job)).toBe('Vicentico');
      expect(groupBaseArtist([solo], job)).toBe('Vicentico');
    });

    it("returns the files' spelling, not the job's", () => {
      expect(groupBaseArtist([{ artist: 'VICENTICO' }], { jobArtist: 'vicentico' })).toBe(
        'VICENTICO',
      );
      expect(
        groupBaseArtist([{ artist: 'VICENTICO & Valeria Bertuccelli' }], {
          jobArtist: 'vicentico',
        }),
      ).toBe('VICENTICO');
    });

    it('prefers an album artist tag over the track artist', () => {
      expect(
        groupBaseArtist([{ artist: 'Somebody Else', albumArtist: 'Vicentico & Guest' }], {
          jobArtist: 'Vicentico',
        }),
      ).toBe('Vicentico');
    });

    it('ignores a job artist the files do not name', () => {
      const files = [{ artist: 'Damian Lazarus', album: 'Message From The Other Side' }];
      expect(groupBaseArtist(files, { jobArtist: 'Elektronika' })).toBe('Damian Lazarus');
    });

    it('never takes an album from a compound the library knows is one act', () => {
      const files = [{ artist: 'Ike & Tina Turner' }, { artist: 'Ike & Tina Turner' }];
      const opts = { jobArtist: 'Tina Turner', isOneAct: (n: string) => n === 'Ike & Tina Turner' };
      expect(groupBaseArtist(files, opts)).toBe('Ike & Tina Turner');
      expect(groupBaseArtist(files, { jobArtist: 'Tina Turner' })).toBe('Tina Turner');
    });
  });

  describe('with no job', () => {
    it('returns what the files agree on', () => {
      expect(groupBaseArtist([solo, solo])).toBe('Vicentico');
      expect(groupBaseArtist([collab])).toBe('Vicentico & Valeria Bertuccelli');
      expect(groupBaseArtist([{ artist: 'Vicentico' }, { artist: 'vicentico' }])).toBe('Vicentico');
    });

    it('gives a one-album folder to the artist most tracks name alone', () => {
      expect(groupBaseArtist([solo, solo, collab])).toBe('Vicentico');
      const third = { artist: 'Vicentico, Someone', album: 'Vicentico 5' };
      expect(groupBaseArtist([solo, solo, solo, collab, third])).toBe('Vicentico');
    });

    it('needs a strict majority', () => {
      expect(groupBaseArtist([solo, collab])).toBeUndefined();
      expect(groupBaseArtist([solo, collab, collab])).toBeUndefined();
    });

    it('needs every other credit to name the majority artist', () => {
      const other = { artist: 'Los Fabulosos Cadillacs', album: 'Vicentico 5' };
      expect(groupBaseArtist([solo, solo, solo, other])).toBeUndefined();
    });

    it('needs one album, so a folder of loose tracks is left alone', () => {
      const elsewhere = { artist: 'Vicentico & Valeria Bertuccelli', album: 'Another Record' };
      expect(groupBaseArtist([solo, solo, elsewhere])).toBeUndefined();
      expect(
        groupBaseArtist([
          { artist: 'Vicentico' },
          { artist: 'Vicentico' },
          { artist: collab.artist },
        ]),
      ).toBeUndefined();
    });

    it('has no answer for files with no credit', () => {
      expect(groupBaseArtist([{ album: 'X' }, {}])).toBeUndefined();
    });
  });
});
