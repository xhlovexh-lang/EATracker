import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { builds, games, gameStatus, newsItems, slugHistory } from "../db/schema";
import type { StatusReason } from "../db/schema";
import { evaluateGameStatus } from "./status-engine";
import type {
  GameAnnouncement,
  GameRecord,
  GlobalCatalogStats,
  MonthlyActivityBin,
} from "./catalog";
import {
  buildCatalogStatsFromGames,
  buildGenreCategoriesFromGames,
  getJsonFallbackGames,
  withFreshVerdict,
} from "./catalog";
import { getLegacySlugEntry } from "./legacy-slugs";

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  return value.toISOString();
}

function dateOnly(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

const monthLabel = new Intl.DateTimeFormat("en-US", {
  month: "short", year: "2-digit", timeZone: "UTC",
});

// Share immutable empty bins across the catalog. Only months with activity need
// their own objects. Calendar labels and PostgreSQL buckets both use UTC.
export function timelineTemplate(now = new Date()): MonthlyActivityBin[] {
  return Array.from({ length: 36 }, (_, i) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 35 + i, 1));
    return Object.freeze({
      month: date.toISOString().slice(0, 7), label: monthLabel.format(date), patches: 0, posts: 0,
    });
  });
}

function announcement(item: typeof newsItems.$inferSelect): GameAnnouncement {
  return {
    gid: item.gid, title: item.title, url: item.url, date: item.date.toISOString(),
    tags: item.tags ?? [], isPatch: item.isPatch, isPatchHeuristic: item.isPatchHeuristic,
    excerpt: item.excerpt ?? "",
  };
}

// The catalog only carries statement candidates. Fetch the visible history
// through the existing (appid, date) index for the requested title.
export async function loadGameAnnouncements(game: GameRecord): Promise<GameAnnouncement[]> {
  const db = getDb();
  if (!db) return game.announcements;
  const news = await db.select().from(newsItems).where(eq(newsItems.appid, game.appid))
    .orderBy(desc(newsItems.date), desc(newsItems.gid)).limit(12);
  return news.map(announcement);
}

function mapDbRowToGameRecord(params: {
  game: typeof games.$inferSelect;
  status: typeof gameStatus.$inferSelect | null;
  announcements: GameAnnouncement[];
  totalPosts?: number;
  timeline?: MonthlyActivityBin[];
}): GameRecord {
  const { game, status, announcements } = params;
  const totalReviews = game.totalReviews ?? 0;
  const evaluated = evaluateGameStatus({
    isEarlyAccessNow: game.isEarlyAccess,
    wasTrackedInEarlyAccess: true,
    eaStartDate: dateOnly(game.eaStartDate),
    leftEarlyAccessAt: dateOnly(game.leftEaAt),
    lastPatchAt: status?.lastPatchAt ?? null,
    lastDevPostAt: status?.lastDevPostAt ?? null,
    lastBuildAt: status?.lastBuildAt ?? null,
    posts12m: status?.posts12m ?? 0,
    patches12m: status?.patches12m ?? 0,
    post10Patches: status?.post10Patches ?? 0,
    totalReviews,
    totalPosts: Math.max(params.totalPosts ?? announcements.length, status?.posts12m ?? 0, 0),
    adult: game.adult ?? false,
    delisted: game.delisted ?? false,
    externalUpdatesUrl: game.externalUpdatesUrl,
  });

  return {
    appid: game.appid,
    name: game.name,
    slug: game.slug,
    developers: game.developers ?? [],
    publishers: game.publishers ?? [],
    genres: game.genres ?? [],
    tags: game.tags ?? [],
    isFree: game.isFree ?? false,
    priceCents: game.priceCents ?? null,
    currency: game.currency ?? "USD",
    headerImage:
      game.headerImage ??
      `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.appid}/header.jpg`,
    shortDescription: game.shortDescription ?? "",
    isEarlyAccess: game.isEarlyAccess,
    eaStartDate: dateOnly(game.eaStartDate),
    leftEaAt: dateOnly(game.leftEaAt),
    reviewScoreDesc: game.reviewScoreDesc ?? "Reviews unavailable",
    reviewPercentPositive: game.reviewPercentPositive,
    totalPositive: game.totalPositive ?? 0,
    totalNegative: game.totalNegative ?? 0,
    totalReviews,
    adult: game.adult ?? false,
    delisted: game.delisted ?? false,
    externalUpdatesUrl: game.externalUpdatesUrl ?? null,
    currentPlayers: game.currentPlayers ?? null,
    plannedEaEndDate: dateOnly(game.plannedEaEndDate),
    plannedEaDurationText: game.plannedEaDurationText ?? null,
    planned10TimingText: game.planned10TimingText ?? null,
    status: status?.status ?? evaluated.status,
    activityScore: status?.activityScore ?? evaluated.activityScore,
    lastPatchAt: iso(status?.lastPatchAt),
    lastDevPostAt: iso(status?.lastDevPostAt),
    lastBuildAt: iso(status?.lastBuildAt),
    lastActivityAt: iso(status?.lastActivityAt) ?? evaluated.lastActivityAt?.toISOString() ?? null,
    lastShipAt: iso(status?.lastShipAt) ?? evaluated.lastShipAt?.toISOString() ?? null,
    posts12m: status?.posts12m ?? 0,
    patches12m: status?.patches12m ?? 0,
    post10Patches: status?.post10Patches ?? 0,
    // Ongoing stays grow every UTC day, even between crawler visits.
    eaDurationDays: game.isEarlyAccess && game.eaStartDate && !game.leftEaAt
      ? evaluated.eaDurationDays
      : status?.eaDurationDays ?? evaluated.eaDurationDays,
    reasons: (status?.reasons as StatusReason[] | undefined) ?? evaluated.reasons,
    indexable: status?.indexable ?? evaluated.indexable,
    verdictSummary: evaluated.verdictSummary,
    statusChangedAt: iso(status?.statusChangedAt) ?? new Date().toISOString(),
    storeCheckedAt: iso(game.storeCheckedAt),
    newsCheckedAt: iso(game.newsCheckedAt),
    announcements,
    monthlyTimeline: params.timeline ?? timelineTemplate(),
  };
}

async function loadGamesFromDb(): Promise<GameRecord[] | null> {
  const db = getDb();
  if (!db) return null;

  const rows = await db
    .select({
      game: games,
      status: gameStatus,
    })
    .from(games)
    .leftJoin(gameStatus, eq(games.appid, gameStatus.appid))
    .orderBy(desc(games.totalReviews));

  if (rows.length === 0) throw new Error("Database catalog is empty");

  const template = timelineTemplate();
  const months = new Map(template.map((bin, i) => [bin.month, i]));
  const timelines = new Map<number, MonthlyActivityBin[]>();
  const totals = new Map<number, number>();
  // Fold all older news into one bucket per game. It still counts for indexing.
  const start = template[0].month + "-01T00:00:00Z";
  const counts = await db.execute<{ appid: number; month: string | null; patches: number; posts: number }>(sql`
    SELECT appid,
      CASE WHEN date >= ${start}::timestamptz THEN to_char(date AT TIME ZONE 'UTC', 'YYYY-MM') END AS month,
      (count(*) FILTER (WHERE is_patch OR is_patch_heuristic))::int AS patches,
      (count(*) FILTER (WHERE NOT (is_patch OR is_patch_heuristic)))::int AS posts
    FROM news_items GROUP BY 1, 2
  `);
  for (const { appid, month, patches, posts } of counts.rows) {
    totals.set(appid, (totals.get(appid) ?? 0) + patches + posts);
    const index = month && months.get(month);
    if (typeof index !== "number") continue;
    const bins = timelines.get(appid) ?? template.slice();
    bins[index] = { ...template[index], patches, posts };
    timelines.set(appid, bins);
  }

  // Preserve getDeveloperStatement's latest-12 rule for list badges and SEO.
  const candidates = await db.select().from(newsItems).where(sql`
    title ILIKE '%abandon%' AND NOT is_patch AND NOT is_patch_heuristic
    AND gid IN (
      SELECT recent.gid FROM news_items recent
      WHERE recent.appid = ${newsItems.appid}
      ORDER BY recent.date DESC, recent.gid DESC LIMIT 12
    )
  `).orderBy(desc(newsItems.date), desc(newsItems.gid));
  const statements = new Map<number, GameAnnouncement[]>();
  for (const item of candidates) {
    const list = statements.get(item.appid) ?? [];
    list.push(announcement(item));
    statements.set(item.appid, list);
  }

  return rows.map(({ game, status }) => mapDbRowToGameRecord({
    game, status,
    announcements: statements.get(game.appid) ?? [],
    totalPosts: totals.get(game.appid) ?? 0,
    timeline: timelines.get(game.appid) ?? template.slice(),
  }));
}

export type CatalogSource = "database" | "json-fallback";

export interface CatalogSnapshot {
  source: CatalogSource;
  games: GameRecord[];
  stats: GlobalCatalogStats;
  genres: ReturnType<typeof buildGenreCategoriesFromGames>;
  gameCount: number;
}

// App pages and route handlers can load separate module instances on the VPS.
// Share the cache within this server process so /api/revalidate clears both.
type CatalogCache = {
  snapshot?: { expiresAt: number; staleUntil: number; value: CatalogSnapshot };
  pending?: Promise<CatalogSnapshot>;
};
const server = globalThis as typeof globalThis & { eatrackerCatalog?: CatalogCache };
const CATALOG_CACHE_MS = 300_000;
const CATALOG_STALE_MS = 1_800_000;

export function clearCatalogCache() {
  // Detach any reads still in flight, which may return pre-crawl data.
  server.eatrackerCatalog = {};
}

/** JSON is for offline runs only. Never publish it after a database failure. */
async function readCatalog(): Promise<CatalogSnapshot> {
  const fromDb = await loadGamesFromDb();
  const games = fromDb ?? getJsonFallbackGames().map(withFreshVerdict);
  return {
    source: fromDb ? "database" : "json-fallback",
    games,
    stats: buildCatalogStatsFromGames(games),
    genres: buildGenreCategoriesFromGames(games),
    gameCount: games.length,
  };
}

export async function loadCatalog(options?: { bypassCache?: boolean }): Promise<CatalogSnapshot> {
  if (options?.bypassCache) clearCatalogCache();
  const cache = (server.eatrackerCatalog ??= {});
  const now = Date.now();
  if (cache.snapshot) {
    if (cache.snapshot.expiresAt > now) return cache.snapshot.value;
    if (cache.snapshot.staleUntil > now) {
      // Stale-while-revalidate: serve immediately and refresh once in background.
      if (!cache.pending) {
        const gen = cache;
        gen.pending = readCatalog()
          .then((value) => {
            const refreshedAt = Date.now();
            gen.snapshot = {
              expiresAt: refreshedAt + CATALOG_CACHE_MS,
              staleUntil: refreshedAt + CATALOG_CACHE_MS + CATALOG_STALE_MS,
              value,
            };
            return value;
          })
          .catch((err) => {
            console.error("[catalog] background refresh failed:", err);
            return gen.snapshot!.value;
          })
          .finally(() => {
            delete gen.pending;
          });
      }
      return cache.snapshot.value;
    }
  }
  if (cache.pending) return cache.pending;

  // Coalesce simultaneous cold requests. Only write to this cache generation.
  cache.pending = readCatalog();
  try {
    const value = await cache.pending;
    const refreshedAt = Date.now();
    cache.snapshot = {
      expiresAt: refreshedAt + CATALOG_CACHE_MS,
      staleUntil: refreshedAt + CATALOG_CACHE_MS + CATALOG_STALE_MS,
      value,
    };
    return value;
  } finally {
    delete cache.pending;
  }
}

export async function getGameCountFromDb(): Promise<{
  ok: boolean;
  count: number | null;
  source: CatalogSource | "unavailable";
  error?: string;
}> {
  const db = getDb();
  if (!db) {
    return { ok: false, count: null, source: "unavailable", error: "DATABASE_URL not set" };
  }
  try {
    const result = await db.select({ count: sql<number>`count(*)::int` }).from(games);
    const count = Number(result[0]?.count ?? 0);
    return { ok: true, count, source: count > 0 ? "database" : "database" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, count: null, source: "unavailable", error: message };
  }
}

export type FindGameBySlugResult = {
  game: GameRecord | null;
  redirectToSlug?: string;
  /** Absolute-path redirect (genre hub or `/`) when a legacy real appid is not catalogued yet. */
  redirectToPath?: string;
  /** Invented demo slug — middleware returns HTTP 410; kept here for callers/tests. */
  gone?: boolean;
  source: CatalogSource;
};

async function findGameByAppIdInCatalog(
  appid: number,
  catalog: CatalogSnapshot
): Promise<GameRecord | null> {
  const fromCatalog = catalog.games.find((g) => g.appid === appid);
  if (fromCatalog) return fromCatalog;

  // Direct DB hit so a freshly crawled game redirects even if the 60s catalog cache is stale.
  const db = getDb();
  if (!db) return null;
  try {
    const row = await db.query.games.findFirst({
      where: eq(games.appid, appid),
    });
    if (!row) return null;
    const status = await db.query.gameStatus.findFirst({
      where: eq(gameStatus.appid, appid),
    });
    return mapDbRowToGameRecord({
      game: row,
      status: status ?? null,
      announcements: [],
    });
  } catch {
    return null;
  }
}

export async function findGameBySlug(slug: string): Promise<FindGameBySlugResult> {
  const catalog = await loadCatalog();
  const direct = catalog.games.find((g) => g.slug === slug);
  if (direct) return { game: direct, source: catalog.source };

  const match = slug.match(/-(\d+)$/);
  if (match) {
    const id = Number.parseInt(match[1], 10);
    const byId = catalog.games.find((g) => g.appid === id);
    if (byId) return { game: byId, redirectToSlug: byId.slug, source: catalog.source };
  }

  // Check slug history in DB when available
  const db = getDb();
  if (db) {
    try {
      const hist = await db.query.slugHistory.findFirst({
        where: eq(slugHistory.oldSlug, slug),
      });
      if (hist) {
        const byId = await findGameByAppIdInCatalog(hist.appid, catalog);
        if (byId) {
          return { game: byId, redirectToSlug: byId.slug, source: catalog.source };
        }
      }
    } catch {
      // ignore — fall through to legacy / not found
    }
  }

  // Former SEED_GAMES demo URLs: resolve real titles by appid, mark fakes as gone.
  const legacy = getLegacySlugEntry(slug);
  if (legacy?.kind === "gone") {
    return { game: null, gone: true, source: catalog.source };
  }
  if (legacy?.kind === "real") {
    const byId = await findGameByAppIdInCatalog(legacy.appid, catalog);
    if (byId) {
      if (byId.slug !== slug) {
        return { game: byId, redirectToSlug: byId.slug, source: catalog.source };
      }
      return { game: byId, source: catalog.source };
    }
    return {
      game: null,
      redirectToPath: legacy.fallbackPath,
      source: catalog.source,
    };
  }

  return { game: null, source: catalog.source };
}

export async function listIndexableGamesForSitemap(): Promise<GameRecord[]> {
  const catalog = await loadCatalog();
  return catalog.games
    .filter((g) => g.indexable && !g.delisted && !g.adult)
    .sort((a, b) => a.appid - b.appid);
}

export async function getTopGamesForStaticParams(limit: number): Promise<GameRecord[]> {
  // Prefer JSON at build time for stable, fast params; enrich order by reviews.
  const catalog = await loadCatalog();
  return [...catalog.games]
    .sort((a, b) => b.totalReviews - a.totalReviews || b.activityScore - a.activityScore)
    .slice(0, limit);
}

/** Oldest-checked games for rolling store refresh. */
export async function pickGamesForStoreRefresh(limit: number): Promise<number[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db
    .select({ appid: games.appid })
    .from(games)
    .orderBy(sql`${games.storeCheckedAt} ASC NULLS FIRST`)
    .limit(limit);
  return rows.map((r) => r.appid);
}

export async function pickHotGameIds(limit: number): Promise<number[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db
    .select({ appid: games.appid })
    .from(games)
    .innerJoin(gameStatus, eq(games.appid, gameStatus.appid))
    .where(sql`${gameStatus.status} IN ('active', 'slowing')`)
    .orderBy(desc(gameStatus.activityScore))
    .limit(limit);
  return rows.map((r) => r.appid);
}

export async function countTrackedGames(): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  const result = await db.select({ count: sql<number>`count(*)::int` }).from(games);
  return Number(result[0]?.count ?? 0);
}

export async function listAllAppIdsOrdered(limit?: number): Promise<number[]> {
  const db = getDb();
  if (!db) return [];
  const q = db
    .select({ appid: games.appid })
    .from(games)
    .orderBy(asc(games.appid));
  const rows = limit ? await q.limit(limit) : await q;
  return rows.map((r) => r.appid);
}

export { builds };
