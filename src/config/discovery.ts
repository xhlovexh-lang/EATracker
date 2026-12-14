/**
 * Gradual catalog expansion toward ~8,000 real Early Access games
 * (Steam genre 70, excluding unreleased / never-EA titles).
 */
export const DISCOVERY_TARGET_GAMES = 8_000;

/** Games pre-rendered at build time; the rest are on-demand ISR. */
export const PREBUILD_GAME_LIMIT = 500;

/** A game must meet at least one of these two audience thresholds. */
export const MIN_REVIEWS_FOR_INDEX = 20;
export const MIN_PLAYERS_FOR_INDEX = 5;

/** Indexable genre pages need at least this many tracked games. */
export const MIN_GAMES_FOR_GENRE_INDEX = 20;

/** Soft floor for shipping a /genre page at all (still noindex if under INDEX). */
export const MIN_GAMES_FOR_GENRE_PAGE = 10;

/**
 * `/left-early-access` stays noindex,follow until it lists at least this many
 * graduated titles (same thin-page style as genre indexability).
 */
export const MIN_GAMES_FOR_LEFT_EA_INDEX = 10;

function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}

/** Keep manual HTTP jobs small by default. Override in the VPS crawler only. */
export const CRON_BATCH_SIZE = positiveInt(process.env.CRAWL_BATCH_SIZE, 8);
export const DISCOVER_PAGES_PER_RUN = positiveInt(process.env.DISCOVER_PAGES_PER_RUN, 2);
export const DISCOVER_PAGE_SIZE = 100;
export const DISCOVER_SEARCH_LIMIT = 10_000;

/** Sitemap shard size (Spec §9.4). */
export const SITEMAP_SHARD_SIZE = 5_000;
