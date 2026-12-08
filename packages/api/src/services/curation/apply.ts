/**
 * Dispatch a chosen case option's effect to the service that already
 * implements that write (docs/curator-triage.md §4).
 *
 * Two rules are encoded here rather than left to callers:
 *
 * 1. Never a second copy of a mutation. Each effect delegates to the same
 *    tested service the HTTP routes and the MCP tools call.
 * 2. No effect may take an apply path known to revert. A metadata change goes
 *    through `mutateSongMetadata`, which rewrites the FILE tag; there is
 *    deliberately no album-row-override effect, because an album-row artist
 *    write that contradicts the file tag is re-derived away on the next scan.
 *
 * The mutation services are injected via `ApplyEffectDeps`, typed to the
 * minimal *call shape* this dispatcher actually uses (the parameters it
 * passes, and the result fields it reads) rather than to the services'
 * concrete function types. That keeps the dispatch table honest about what it
 * depends on, and keeps it unit-testable with plain mocks that only stub the
 * `ok`/`error` shape below — a mock cannot practically satisfy the full
 * `SongMetadataMutateResult` / `ArtistIdentityMutateResult` discriminated
 * unions. Wiring the real service functions in (they satisfy these shapes) is
 * the composition root's job, not this module's.
 */
import type { Database } from 'bun:sqlite';
import type { CaseEffect } from '@nicotind/core';
import type { SongMetadataMutateBody, SongMetadataMutateDeps } from '../song-metadata-mutate.js';
import type {
  ArtistIdentityMutateBody,
  ArtistIdentityMutateDeps,
} from '../artist-identity-mutate.js';
import type { DeletionDeps } from '../library-deletion.js';
import type { SongGenreMutateBody, SongGenreMutateDeps } from '../song-genre-mutate.js';
import type { RebucketResult } from '../library-scanner.js';

export type ApplyEffectResult =
  | {
      ok: true;
      detail: string;
      /**
       * False when the decision was saved but the re-bucket could not read every
       * folder: some rows wait for the next complete scan. Absent for effects
       * that rebuild nothing.
       */
      rebuilt?: boolean;
    }
  | { ok: false; error: string };

/** Whether a re-bucket rebuilt everything it was asked to; true when none ran. */
const rebuiltBy = (result: RebucketResult | undefined): boolean => result?.complete ?? true;

/** The result shape this dispatcher reads back from `mutateSongMetadata`. */
type SongMetadataApplyResult = { ok: true } | { ok: false; error: string };

/** The result shape this dispatcher reads back from `mutateArtistIdentity`. */
type ArtistIdentityApplyResult = { ok: true } | { ok: false; error: string };

/** The result shape this dispatcher reads back from `mutateSongGenre`. */
type SongGenreApplyResult = { ok: true } | { ok: false; error: string };

/** The result shape this dispatcher reads back from `deleteOne`. */
type DeleteSongApplyResult = { ok: boolean; error?: string };

export interface ApplyEffectDeps {
  mutateSongMetadata: (
    db: Database,
    deps: SongMetadataMutateDeps,
    songId: string,
    body: SongMetadataMutateBody,
  ) => Promise<SongMetadataApplyResult>;
  mutateArtistIdentity: (
    db: Database,
    deps: ArtistIdentityMutateDeps,
    body: ArtistIdentityMutateBody,
  ) => ArtistIdentityApplyResult;
  /** `deleteOne` — the same file-and-rows path `delete_song` and the HTTP delete run. */
  deleteSong: (db: Database, songId: string, deps: DeletionDeps) => Promise<DeleteSongApplyResult>;
  mutateSongGenre: (
    db: Database,
    deps: SongGenreMutateDeps,
    songId: string,
    body: SongGenreMutateBody,
  ) => Promise<SongGenreApplyResult>;
  songMetadataDeps: SongMetadataMutateDeps;
  songGenreDeps: SongGenreMutateDeps;
  artistIdentityDeps: ArtistIdentityMutateDeps;
  deletionDeps: DeletionDeps;
  /** Scoped re-bucket (#1521); without it an applied merge waited for the next full scan. */
  rebucket?: (names: string[]) => Promise<RebucketResult>;
}

export async function applyCaseEffect(
  db: Database,
  effect: CaseEffect,
  deps: ApplyEffectDeps,
): Promise<ApplyEffectResult> {
  // No case here writes an album-row override. That isn't enforced by this
  // function — it's enforced upstream: `CaseEffect` (packages/core/src/types/
  // curation-case.ts) is a closed union with no such variant, and this switch
  // is exhaustive with no `default`, so a variant added without a case here
  // fails `tsc --build`, not a runtime check.
  switch (effect.type) {
    case 'resolve-only':
      return { ok: true, detail: 'reviewed, no data change' };

    case 'song-metadata': {
      const res = await deps.mutateSongMetadata(
        db,
        deps.songMetadataDeps,
        effect.songId,
        effect.fields,
      );
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true, detail: `retagged ${effect.songId}: ${JSON.stringify(effect.fields)}` };
    }

    case 'artist-merge': {
      const res = deps.mutateArtistIdentity(db, deps.artistIdentityDeps, {
        rawName: effect.rawName,
        mergeInto: effect.mergeInto,
      });
      if (!res.ok) return { ok: false, error: res.error };
      const rebuilt = rebuiltBy(await deps.rebucket?.([effect.rawName, effect.mergeInto]));
      return { ok: true, detail: `merged ${effect.rawName} into ${effect.mergeInto}`, rebuilt };
    }

    case 'artist-split': {
      const res = deps.mutateArtistIdentity(db, deps.artistIdentityDeps, {
        rawName: effect.rawName,
        decision: 'split',
        members: effect.members,
      });
      if (!res.ok) return { ok: false, error: res.error };
      const rebuilt = rebuiltBy(await deps.rebucket?.([effect.rawName, ...effect.members]));
      return {
        ok: true,
        detail: `split ${effect.rawName} into ${effect.members.join(' + ')}`,
        rebuilt,
      };
    }

    case 'artist-single': {
      const res = deps.mutateArtistIdentity(db, deps.artistIdentityDeps, {
        rawName: effect.rawName,
        decision: 'single',
      });
      if (!res.ok) return { ok: false, error: res.error };
      const rebuilt = rebuiltBy(await deps.rebucket?.([effect.rawName]));
      return { ok: true, detail: `kept ${effect.rawName} as one act`, rebuilt };
    }

    case 'song-genre': {
      // All or nothing up front: the route audits only an applied effect, so a
      // half-applied card would leave genre writes no audit row records. A
      // missing song is the one per-song failure `mutateSongGenre` has.
      const missing = effect.songIds.filter(
        (id) => !db.query('SELECT 1 FROM library_songs WHERE id = ?').get(id),
      );
      if (missing.length > 0) {
        return { ok: false, error: `songs no longer in the library: ${missing.join(', ')}` };
      }
      // Sequential: each call rewrites `library_genres` counts.
      const failed: string[] = [];
      for (const songId of effect.songIds) {
        const res = await deps.mutateSongGenre(db, deps.songGenreDeps, songId, {
          genre: effect.genre,
          mode: 'replace',
        });
        if (!res.ok) failed.push(`${songId}: ${res.error}`);
      }
      const applied = effect.songIds.length - failed.length;
      if (failed.length > 0) {
        return {
          ok: false,
          error: `genre ${effect.genre} on ${applied}/${effect.songIds.length}; ${failed.join('; ')}`,
        };
      }
      return { ok: true, detail: `genre ${effect.genre} on ${applied} song(s)` };
    }

    case 'song-delete': {
      const res = await deps.deleteSong(db, effect.songId, deps.deletionDeps);
      if (!res.ok) return { ok: false, error: res.error ?? 'delete failed' };
      return { ok: true, detail: `deleted song ${effect.songId}` };
    }
  }
}
