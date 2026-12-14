import { describe, expect, it } from "vitest";
import { buildCatalogStatsFromGames, getAllGames, type GameRecord } from "../lib/catalog";
import { collectionPaths, genreCollections, patchMonths, rankings } from "../lib/collections";
import { collectionMetadata } from "../components/game-collection";

const genre = { name: "Survival", slug: "survival", description: "", gameCount: 25 };
function game(appid: number, fields: Partial<GameRecord> = {}): GameRecord {
  return {
    ...getAllGames()[0]!, appid, tags: ["survival"], genres: [],
    lastActivityAt: "2026-10-01", isEarlyAccess: true, status: "active",
    indexable: true, delisted: false, adult: false, totalReviews: 100,
    reviewPercentPositive: 85, ...fields,
  };
}

describe("activity collections", () => {
  it("uses actual dates for 365 days of silence, excluding unknown and shorter gaps", () => {
    const stats = buildCatalogStatsFromGames([
      game(1, { status: "stalled", lastActivityAt: "2026-01-01" }),
      game(2, { status: "stalled", lastActivityAt: "2026-05-01" }),
      game(3, { lastActivityAt: null }),
    ], new Date("2027-01-01"));
    expect(stats.overOneYearNoUpdate).toBe(1);
    expect(stats.totalTracked).toBe(3);
  });

  it("applies the same minimum to metadata and sitemap after filtering", () => {
    const games = Array.from({ length: 19 }, (_, i) => game(i));
    games.push(game(20, { indexable: false }), game(21, { adult: true }),
      game(22, { delisted: true }), game(23, { isEarlyAccess: false }),
      game(24, { status: "stalled" }), game(25, { lastActivityAt: null }));
    const catalog = { games, genres: [genre] };
    const active = genreCollections(genre, games)[0]!;
    expect(active.games).toHaveLength(19);
    expect(collectionMetadata(active).robots).toEqual({ index: false, follow: true });
    expect(collectionPaths(catalog)).toEqual([]);
    games.push(game(26));
    expect(collectionMetadata(genreCollections(genre, games)[0]).robots)
      .toEqual({ index: true, follow: true });
    expect(collectionPaths(catalog)).toEqual(["/lists/hidden-gems", "/genre/survival/active"]);
    expect(genreCollections({ ...genre, slug: "early-access" }, games)).toEqual([]);
  });

  it("counts distinct patch months, excluding older bins and announcement-only months", () => {
    const timeline = (months: number) => Array.from({ length: 13 }, (_, i) =>
      ({ month: String(i), label: "", patches: i <= months ? 5 : 0, posts: 2 }));
    const games = [5, 6, 9].map((n) => game(n, { monthlyTimeline: timeline(n) }));
    expect(patchMonths(games[0]!)).toBe(5);
    expect(rankings(games)[0]!.games.map((g) => g.appid)).toEqual([9, 6]);
  });

  it("ranks only active hidden gems by original percentage, then review count", () => {
    const games = [game(1, { totalReviews: 49 }), game(2, { totalReviews: 50 }),
      game(3, { totalReviews: 999 }), game(4, { totalReviews: 1000 }),
      game(5, { reviewPercentPositive: 95 }), game(6, { reviewPercentPositive: null }),
      game(7, { reviewPercentPositive: 84 }), game(8, { status: "slowing" })];
    expect(rankings(games)[1]!.games.map((g) => g.appid)).toEqual([5, 3, 2]);
  });
});
