/**
 * Every number Discover runs on (docs/discover.md), in one place. None of them
 * is measured to be optimal; they are sized so a first visit costs about 140
 * polite requests and a row is worth scrolling.
 */
import { RELATION_TTL_MS } from '../artist-relations.js';

/** What is stored about an artist's releases is trusted as long as its relations are. */
export const DISCOVER_TTL_MS = RELATION_TTL_MS;

/** Library artists a person's taste is read from. */
export const SEED_LIMIT = 20;
/** `auto` moves on to the next seed source below this many seeds. */
export const AUTO_MIN_SEEDS = 5;
/** History reads this far back first, and all of it only when that is thin. */
export const HISTORY_WINDOW_MS = 365 * 24 * 3_600_000;

/** Tiles in "Across your taste". */
export const ACROSS_TILES = 10;
/** Tiles in a "Because you play …" row. */
export const SEED_TILES = 6;
/** A row with fewer tiles than this is not shown. */
export const MIN_ROW = 3;
/** Seed rows under the across row. */
export const MAX_SEED_ROWS = 8;
/** Releases kept per suggested artist: the tile and what "More from" shows. */
export const MAX_RELEASES = 4;
/** Library artists named as the reason for one suggestion. */
export const MAX_BECAUSE = 3;

/** A favoured genre multiplies a candidate's standing inside its row by this. */
export const FAVOURED_BOOST = 1.5;

/** Outbound requests one lookup run may make. A first visit needs about 140. */
export const LOOKUP_BUDGET = 150;
/** Times one lookup is tried in a run: once, and once more after everything else. */
export const LOOKUP_ATTEMPTS = 2;
/** This many failed lookups in a row end the run and hold lookups back. */
export const LOOKUP_MAX_FAILURES = 5;
/** How long lookups are held back after that. */
export const LOOKUP_PAUSE_MS = 15 * 60_000;
