import { alertPilot } from "../src/config/alert-pilot";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { detectEvent } from "./events";
import { getDb, type DbClient } from "../src/db";
import {
  builds,
  crawlRuns,
  crawlState,
  games,
  gameStatus,
  newsItems,
  slugHistory,
  statusEvents,
} from "../src/db/schema";
import {
  CRON_BATCH_SIZE,
  DISCOVERY_TARGET_GAMES,
  DISCOVER_PAGES_PER_RUN,
} from "../src/config/discovery";
import { STATUS_CONFIG } from "../src/config/status";
import { evaluateGameStatus, maxDate } from "../src/lib/status-engine";
import { createUniqueGameSlug } from "../src/lib/slug";
import {
  discoverEarlyAccessCandidateAppIds,
  fetchCurrentPlayerCount,
  fetchEarlyAccessPlanFromStorePage,
  fetchSteamAppDetails,
  fetchSteamCmdBuildInfo,
  fetchSteamDeveloperNews,
  fetchSteamReviewSummariesBatch,
  fetchSteamCatalogBatch,
  type SteamReviewSummary,
} from "./fetchers";

export type CrawlJobName =
  | "discover"
  | "refresh-hot"
  | "refresh-store"
  | "refresh-news"
  | "refresh-players"
  | "refresh-reviews"
  | "rescore"
  | "seed-migrate";

async function getCrawlCursor(job: string): Promise<string | null> {
  const db = getDb();
  if (!db) return null;
  const row = await db.query.crawlState.findFirst({ where: eq(crawlState.job, job) });
  return row?.cursor ?? null;
}

async function setCrawlCursor(job: string, cursor: string | null) {
  const db = getDb();
  if (!db) return;
  await db
    .insert(crawlState)
    .values({ job, cursor, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: crawlState.job,
      set: { cursor, updatedAt: new Date() },
    });
}

export function discoveryBatch(
  unseen: number[],
  earlyAccess: ReadonlySet<number>,
  batchSize: number
): number[] {
  // Keep appdetails as the authority. Missing GetItems signals should
  // still get a chance if there are too few confirmed EA candidates.
  const preferred = unseen.filter((id) => earlyAccess.has(id));
  const fallback = unseen.filter((id) => !earlyAccess.has(id));
  function sample(ids: number[], count: number) {
    if (ids.length <= count) return ids;
    const start = Math.floor(Math.random() * ids.length);
    return Array.from({ length: count }, (_, i) => ids[(start + i) % ids.length]!);
  }
  const batch = sample(preferred, batchSize);
  return batch.concat(sample(fallback, batchSize - batch.length));
}

export async function syncSingleApp(
  appid: number,
  options?: {
    pendingSlugs?: Set<string>;
    tags?: string[];
    includePlayers?: boolean;
    includeEaPlan?: boolean;
    reviewBatch?: ReadonlyMap<number, SteamReviewSummary>;
  }
): Promise<boolean> {
  const db = getDb();
  if (!db) {
    throw new Error("DATABASE_URL is required to run crawler jobs against Postgres.");
  }

  const includePlayers = options?.includePlayers ?? true;
  const includeEaPlan = options?.includeEaPlan ?? true;

  const existing = await db.query.games.findFirst({
    where: eq(games.appid, appid),
  });

  const store = await fetchSteamAppDetails(appid);
  if (!store) return false;

  const pending = options?.pendingSlugs ?? new Set<string>();
  if (store.delisted) {
    if (existing) {
      await db.transaction(async (tx) => {
        const [row] = await tx.select().from(games).where(eq(games.appid, appid)).for("update");
        if (!row) return;
        await tx.update(games).set({ delisted: true, storeCheckedAt: new Date() })
          .where(eq(games.appid, appid));
        if (!row.delisted) {
          const last = await tx.query.gameStatus.findFirst({ where: eq(gameStatus.appid, appid) });
          await tx.insert(statusEvents).values({ appid, kind: "delisted", fromStatus: last?.status });
        }
      });
      pending.add(existing.slug);
      if (!options?.pendingSlugs) await notifySite(pending);
    }
    return true;
  }

  if (store.type !== "game" || store.comingSoon) {
    return true;
  }

  // Only track if currently in Early Access OR was already tracked
  if (!store.isEarlyAccess && !existing) {
    return true;
  }

  const batch = options?.reviewBatch ?? await fetchSteamReviewSummariesBatch([appid]);
  const reviews = batch.get(appid);
  // Omit these columns when Steam has no result, preserving the last good snapshot.
  const reviewFields = reviews ? { ...reviews, reviewsCheckedAt: new Date() } : {};
  const buildInfo = await fetchSteamCmdBuildInfo(appid);
  const players = includePlayers ? await fetchCurrentPlayerCount(appid) : null;
  const eaPlan = includeEaPlan ? await fetchEarlyAccessPlanFromStorePage(appid) : null;

  const eaStartDate =
    existing?.eaStartDate ??
    store.parsedReleaseDate ??
    (buildInfo?.steamReleaseDate
      ? buildInfo.steamReleaseDate.toISOString().slice(0, 10)
      : null);

  // When a tracked game loses genre 70, prefer Steam release_date, else detection date.
  const leftEaAt =
    existing?.isEarlyAccess && !store.isEarlyAccess
      ? existing.leftEaAt ??
        store.parsedReleaseDate ??
        new Date().toISOString().slice(0, 10)
      : existing?.leftEaAt ?? null;

  const baseSlug = createUniqueGameSlug(store.name ?? `Game ${appid}`, appid);
  const slugConflict = await db.query.games.findFirst({
    where: eq(games.slug, baseSlug),
  });
  const finalSlug = createUniqueGameSlug(
    store.name ?? `Game ${appid}`,
    appid,
    slugConflict?.appid
  );

  const news = await fetchSteamDeveloperNews(
    appid,
    eaStartDate ? new Date(eaStartDate) : null
  );

  // Finish Steam requests before locking. Commit the store snapshot, score and
  // transition together so a retry cannot lose a graduation or log it twice.
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(games).where(eq(games.appid, appid)).for("update");
    if (existing && existing.slug !== finalSlug) {
      await tx
        .insert(slugHistory)
        .values({ oldSlug: existing.slug, appid })
        .onConflictDoNothing();
    }

    await tx
      .insert(games)
      .values({
        appid,
        name: store.name ?? `App ${appid}`,
        slug: finalSlug,
        type: store.type,
        isFree: store.isFree,
        priceCents: store.priceCents ?? null,
        currency: store.currency ?? "USD",
        developers: store.developers ?? [],
        publishers: store.publishers ?? [],
        genres: store.genres ?? [],
        tags: options?.tags ?? [],
        headerImage: store.headerImage,
        shortDescription: store.shortDescription,
        isEarlyAccess: store.isEarlyAccess ?? false,
        eaStartDate,
        leftEaAt,
        releaseDateRaw: store.releaseDateRaw,
        comingSoon: store.comingSoon ?? false,
        ...reviewFields,
        adult: store.adult ?? false,
        delisted: false,
        currentPlayers: players ?? existing?.currentPlayers ?? null,
        currentPlayersCheckedAt: players != null ? new Date() : existing?.currentPlayersCheckedAt,
        plannedEaEndDate: eaPlan?.plannedEaEndDate ?? existing?.plannedEaEndDate ?? null,
        plannedEaDurationText:
          eaPlan?.plannedEaDurationText ?? existing?.plannedEaDurationText ?? null,
        planned10TimingText:
          eaPlan?.planned10TimingText ?? existing?.planned10TimingText ?? null,
        storeCheckedAt: new Date(),
        newsCheckedAt: new Date(),
        buildCheckedAt: buildInfo ? new Date() : existing?.buildCheckedAt,
      })
      .onConflictDoUpdate({
        target: games.appid,
        set: {
          name: store.name ?? `App ${appid}`,
          slug: finalSlug,
          priceCents: store.priceCents ?? null,
          developers: store.developers ?? [],
          publishers: store.publishers ?? [],
          genres: store.genres ?? [],
          headerImage: store.headerImage,
          shortDescription: store.shortDescription,
          isEarlyAccess: store.isEarlyAccess ?? false,
          leftEaAt,
          ...reviewFields,
          adult: store.adult ?? false,
          delisted: false,
          currentPlayers: players ?? existing?.currentPlayers ?? null,
          currentPlayersCheckedAt:
            players != null ? new Date() : existing?.currentPlayersCheckedAt,
          plannedEaEndDate: eaPlan?.plannedEaEndDate ?? existing?.plannedEaEndDate ?? null,
          plannedEaDurationText:
            eaPlan?.plannedEaDurationText ?? existing?.plannedEaDurationText ?? null,
          planned10TimingText:
            eaPlan?.planned10TimingText ?? existing?.planned10TimingText ?? null,
          storeCheckedAt: new Date(),
          newsCheckedAt: new Date(),
          buildCheckedAt: buildInfo ? new Date() : existing?.buildCheckedAt,
        },
      });

    if (buildInfo?.buildid && buildInfo.timeUpdated) {
      await tx
        .insert(builds)
        .values({
          appid,
          buildid: buildInfo.buildid,
          timeUpdated: buildInfo.timeUpdated,
        })
        .onConflictDoNothing();
    }

    for (const n of news) {
      await tx
        .insert(newsItems)
        .values({
          gid: n.gid,
          appid: n.appid,
          title: n.title,
          url: n.url,
          date: n.date,
          feedname: n.feedname,
          feedType: n.feedType,
          tags: n.tags,
          isPatch: n.isPatch,
          isPatchHeuristic: n.isPatchHeuristic,
          excerpt: n.excerpt,
        })
        .onConflictDoNothing();
    }

    await scoreAndRecord(tx, appid, Boolean(before?.isEarlyAccess && !store.isEarlyAccess));
  });

  pending.add(finalSlug);
  if (existing) pending.add(existing.slug);

  if (!options?.pendingSlugs) await notifySite(pending);
  return true;
}

async function rescoreSingleGame(appid: number) {
  const db = getDb();
  if (!db) return;

  return db.transaction((tx) => scoreAndRecord(tx, appid, false));
}

type Transaction = Parameters<Parameters<DbClient["transaction"]>[0]>[0];

async function scoreAndRecord(db: Transaction, appid: number, leftEA: boolean) {
  const [game] = await db.select().from(games).where(eq(games.appid, appid)).for("update");
  if (!game) return;

  const allNews = await db.query.newsItems.findMany({
    where: eq(newsItems.appid, appid),
  });
  const allBuilds = await db.query.builds.findMany({
    where: eq(builds.appid, appid),
  });
  const prevStatus = await db.query.gameStatus.findFirst({
    where: eq(gameStatus.appid, appid),
  });

  const now = new Date();
  const oneYearAgo = new Date(now.getTime() - 365 * 86400 * 1000);

  const lastPatchAt = maxDate(
    ...allNews.filter((n) => n.isPatch).map((n) => n.date)
  );
  const lastPatchHeuristicAt = maxDate(
    ...allNews.filter((n) => n.isPatchHeuristic).map((n) => n.date)
  );
  const lastDevPostAt = maxDate(...allNews.map((n) => n.date));
  const lastBuildAt = maxDate(...allBuilds.map((b) => b.timeUpdated));

  const posts12m = allNews.filter((n) => n.date >= oneYearAgo).length;
  const patches12m = allNews.filter(
    (n) => (n.isPatch || n.isPatchHeuristic) && n.date >= oneYearAgo
  ).length;

  const leftEaDate = game.leftEaAt ? new Date(game.leftEaAt) : null;
  const post10Patches = leftEaDate
    ? allNews.filter(
        (n) => (n.isPatch || n.isPatchHeuristic) && n.date >= leftEaDate
      ).length
    : 0;

  const evaluated = evaluateGameStatus({
    isEarlyAccessNow: game.isEarlyAccess,
    wasTrackedInEarlyAccess: true,
    eaStartDate: game.eaStartDate,
    leftEarlyAccessAt: game.leftEaAt,
    lastPatchAt,
    lastPatchHeuristicAt,
    lastDevPostAt,
    lastBuildAt,
    posts12m,
    patches12m,
    post10Patches,
    totalReviews: game.totalReviews ?? 0,
    totalPosts: allNews.length,
    adult: game.adult ?? false,
    delisted: game.delisted ?? false,
    externalUpdatesUrl: game.externalUpdatesUrl,
    now,
  });

  const statusChanged = !prevStatus || prevStatus.status !== evaluated.status;
  const snapshot = {
    status: evaluated.status,
    activityScore: evaluated.activityScore,
    lastPatchAt,
    lastPatchHeuristicAt,
    lastDevPostAt,
    lastBuildAt,
    lastActivityAt: evaluated.lastActivityAt,
    lastShipAt: evaluated.lastShipAt,
    posts12m,
    patches12m,
    post10Patches,
    eaDurationDays: evaluated.eaDurationDays,
    reasons: evaluated.reasons,
    indexable: evaluated.indexable,
    statusChangedAt: statusChanged ? now : prevStatus?.statusChangedAt ?? now,
    computedAt: now,
  };
  await db.insert(gameStatus).values({ appid, ...snapshot })
    .onConflictDoUpdate({ target: gameStatus.appid, set: snapshot });

  const event = detectEvent(prevStatus, evaluated, leftEA, now);
  if (!game.delisted && event) {
    await db.insert(statusEvents).values({
      appid, ...event, fromStatus: prevStatus?.status, toStatus: evaluated.status,
    });
  }
  return game.slug;
}

export async function notifySite(pending: Set<string>) {
  const slugs = [...pending];
  for (let i = 0; i < slugs.length; i += 500) {
    await notifyBatch(slugs.slice(i, i + 500));
  }
}

async function notifyBatch(slugs: string[]) {
  if (!process.env.NEXT_PUBLIC_SITE_URL || !process.env.REVALIDATE_SECRET) return;
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SITE_URL}/api/revalidate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-revalidate-secret": process.env.REVALIDATE_SECRET,
      },
      body: JSON.stringify({ slugs }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (err) {
    console.warn("[Revalidate Warning] Could not refresh game pages:", err);
  }
}

export interface JobResult {
  job: CrawlJobName;
  ok: number;
  failed: number;
  notes: string;
  trackedGames?: number;
}

// Reserve a small part of the existing hourly batch, including graduates
// and stalled titles which would otherwise wait for a full store sweep.
export function hotBatch(hot: number[], duePilot: number[], size: number) {
  const slots = Math.min(4, Math.floor(size / 2));
  return [...new Set([...duePilot.slice(0, slots), ...hot])].slice(0, size);
}

export async function runCrawlJob(
  job: CrawlJobName,
  batchSize = CRON_BATCH_SIZE,
  options?: { allReviews?: boolean }
): Promise<JobResult> {
  const db = getDb();
  if (!db) {
    return { job, ok: 0, failed: 0, notes: "DATABASE_URL not configured" };
  }

  const [run] = await db.insert(crawlRuns).values({ job }).returning();
  const pendingSlugs = new Set<string>();
  let ok = 0;
  let failed = 0;
  let notes = "";

  try {
    if (job === "discover") {
      const countRow = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(games)
        .where(eq(games.isEarlyAccess, true));
      const trackedEa = Number(countRow[0]?.count ?? 0);

      if (trackedEa >= DISCOVERY_TARGET_GAMES) {
        notes = `Discovery target reached (${trackedEa}/${DISCOVERY_TARGET_GAMES}).`;
      } else {
        const cursorRaw = await getCrawlCursor("discover");
        const offset = Number.parseInt(cursorRaw ?? "0", 10) || 0;
        const { candidates, nextOffset } = await discoverEarlyAccessCandidateAppIds(DISCOVER_PAGES_PER_RUN, offset);
        const tracked = candidates.length
          ? await db.select({ appid: games.appid }).from(games).where(inArray(games.appid, candidates))
          : [];
        const known = new Set(tracked.map((g) => g.appid));
        const unseen = candidates.filter((id) => !known.has(id));
        const { summaries, earlyAccess, tags } = await fetchSteamCatalogBatch(unseen);
        const batch = discoveryBatch(unseen, earlyAccess, batchSize);
        notes = `offset=${offset} candidates=${candidates.length} known=${known.size} trackedEa=${trackedEa} preferred=${earlyAccess.size}`;

        for (const id of batch) {
          try {
            const success = await syncSingleApp(id, {
              pendingSlugs,
              reviewBatch: summaries,
              tags: tags.get(id),
              includePlayers: true,
              includeEaPlan: false,
            });
            if (success) ok++;
            else failed++;
          } catch {
            failed++;
          }
        }

        const added = batch.length
          ? await db.select({ appid: games.appid }).from(games).where(inArray(games.appid, batch))
          : [];
        await setCrawlCursor("discover", String(nextOffset));
        notes += `; processed=${ok + failed} added=${added.length} nextOffset=${nextOffset}`;
      }
    } else if (job === "refresh-reviews") {
      const query = db
        .select({ appid: games.appid, slug: games.slug, tags: games.tags, totalReviews: games.totalReviews })
        .from(games)
        .orderBy(sql`${games.reviewsCheckedAt} ASC NULLS FIRST`, asc(games.appid));
      const rows = await (options?.allReviews ? query : query.limit(500));
      const { summaries, tags } = await fetchSteamCatalogBatch(rows.map((g) => g.appid));
      let tagged = 0;
      for (const game of rows) {
        const reviews = summaries.get(game.appid);
        const missingTags = !game.tags?.length && tags.get(game.appid);
        if (!reviews) failed++;
        if (!reviews && !missingTags) continue;
        await db.update(games)
          .set({
            ...(reviews && { ...reviews, reviewsCheckedAt: new Date() }),
            ...(missingTags && { tags: missingTags }),
          })
          .where(eq(games.appid, game.appid));
        pendingSlugs.add(game.slug);
        if (missingTags) tagged++;
        if (!reviews) continue;
        // Re-evaluate the existing thin-content rule only when its input crosses the threshold.
        const min = STATUS_CONFIG.minIndexableReviews;
        if (((game.totalReviews ?? 0) < min) !== (reviews.totalReviews < min)) {
          await rescoreSingleGame(game.appid);
        }
        ok++;
      }
      notes = `selected=${rows.length} reviewed=${ok} tagged=${tagged} unavailable=${failed}`;
    } else if (job === "rescore") {
      const cursorRaw = await getCrawlCursor("rescore");
      const offset = Number.parseInt(cursorRaw ?? "0", 10) || 0;
      const rows = await db
        .select({ appid: games.appid })
        .from(games)
        .orderBy(asc(games.appid))
        .limit(batchSize * 4)
        .offset(offset);
      for (const g of rows) {
        const slug = await rescoreSingleGame(g.appid);
        if (slug) pendingSlugs.add(slug);
        ok++;
      }
      const next = rows.length < batchSize * 4 ? 0 : offset + rows.length;
      await setCrawlCursor("rescore", String(next));
      notes = `rescored=${ok} offset=${offset}`;
    } else if (job === "refresh-players") {
      const rows = await db
        .select({ appid: games.appid, slug: games.slug })
        .from(games)
        .orderBy(sql`${games.currentPlayersCheckedAt} ASC NULLS FIRST`)
        .limit(batchSize * 3);
      for (const g of rows) {
        try {
          const players = await fetchCurrentPlayerCount(g.appid);
          const plan = await fetchEarlyAccessPlanFromStorePage(g.appid);
          await db
            .update(games)
            .set({
              currentPlayers: players,
              currentPlayersCheckedAt: new Date(),
              ...(plan?.plannedEaEndDate
                ? { plannedEaEndDate: plan.plannedEaEndDate }
                : {}),
              ...(plan?.plannedEaDurationText
                ? { plannedEaDurationText: plan.plannedEaDurationText }
                : {}),
              ...(plan?.planned10TimingText
                ? { planned10TimingText: plan.planned10TimingText }
                : {}),
            })
            .where(eq(games.appid, g.appid));
          pendingSlugs.add(g.slug);
          ok++;
        } catch {
          failed++;
        }
      }
      notes = `playerOrPlanUpdates=${ok}`;
    } else {
      // refresh-hot / refresh-store / refresh-news
      const orderSql =
        job === "refresh-hot"
          ? sql`${games.newsCheckedAt} ASC NULLS FIRST`
          : sql`${games.storeCheckedAt} ASC NULLS FIRST`;

      let targetIds: number[] = [];
      if (job === "refresh-hot") {
        const hot = await db
          .select({ appid: games.appid })
          .from(games)
          .innerJoin(gameStatus, eq(games.appid, gameStatus.appid))
          .where(sql`${gameStatus.status} IN ('active', 'slowing')`)
          .orderBy(orderSql)
          .limit(batchSize);
        const due = await db.select({ appid: games.appid }).from(games)
          .where(sql`${inArray(games.appid, [...alertPilot])}
            AND ${games.delisted} IS NOT TRUE
            AND (${games.buildCheckedAt} IS NULL OR ${games.buildCheckedAt} < now() - interval '12 hours')`)
          .orderBy(sql`${games.buildCheckedAt} ASC NULLS FIRST`, games.appid);
        targetIds = hotBatch(hot.map(r => r.appid), due.map(r => r.appid), batchSize);
      } else {
        const rows = await db
          .select({ appid: games.appid })
          .from(games)
          .orderBy(orderSql)
          .limit(batchSize);
        targetIds = rows.map((r) => r.appid);
      }

      const reviewBatch = await fetchSteamReviewSummariesBatch(targetIds);
      for (const id of targetIds) {
        try {
          const success = await syncSingleApp(id, {
            pendingSlugs,
            reviewBatch,
            includePlayers: job !== "refresh-news",
            includeEaPlan: job === "refresh-store",
          });
          if (success) ok++;
          else failed++;
        } catch {
          failed++;
        }
      }
      notes = `batch=${targetIds.length}`;
    }
  } catch (err) {
    notes = `${notes} error=${err instanceof Error ? err.message : String(err)}`;
    throw err;
  } finally {
    await notifySite(pendingSlugs);
    await db
      .update(crawlRuns)
      .set({ finishedAt: new Date(), ok, failed, notes })
      .where(eq(crawlRuns.id, run.id));
  }

  const totalTracked = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(games);

  return {
    job,
    ok,
    failed,
    notes,
    trackedGames: Number(totalTracked[0]?.count ?? 0),
  };
}
