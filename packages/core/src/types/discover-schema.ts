/**
 * The zod side of `discover.ts`, for the API's request validation. Kept out of
 * that file so the web never pays for zod.
 */
import { z } from 'zod';
import {
  DISCOVER_MAX_GENRES,
  DISCOVER_MAX_GENRE_LENGTH,
  DISCOVER_MAX_YEAR,
  DISCOVER_MIN_YEAR,
  DISCOVER_RELEASE_TYPES,
  DISCOVER_SEED_SOURCES,
  type DiscoverPreferences,
} from './discover.js';

const genres = z
  .array(z.string().trim().min(1).max(DISCOVER_MAX_GENRE_LENGTH))
  .max(DISCOVER_MAX_GENRES);
const year = z.number().int().min(DISCOVER_MIN_YEAR).max(DISCOVER_MAX_YEAR).nullable();

export const DiscoverPreferencesSchema = z
  .object({
    seedSource: z.enum(DISCOVER_SEED_SOURCES),
    genresFavoured: genres,
    genresAvoided: genres,
    releaseTypes: z.array(z.enum(DISCOVER_RELEASE_TYPES)).min(1),
    yearFrom: year,
    yearTo: year,
  })
  .strict()
  .refine((p) => p.yearFrom === null || p.yearTo === null || p.yearFrom <= p.yearTo, {
    message: 'yearFrom must not be after yearTo',
  }) satisfies z.ZodType<DiscoverPreferences>;

export const DiscoverDismissSchema = z
  .object({
    mbid: z.string().uuid(),
    name: z.string().trim().min(1).max(200),
  })
  .strict();
