import { describe, expect, it } from "vitest";
import { getAllGames, type GameRecord } from "../lib/catalog";
import { getGameComparison } from "../lib/genre-stats";

function game(appid: number, overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    ...getAllGames()[0]!, appid, tags: ["survival"], genres: [],
    adult: false, delisted: false, indexable: true, isEarlyAccess: true,
    lastShipAt: "2026-01-10", lastBuildAt: null, lastPatchAt: null,
    status: "active", totalReviews: appid, ...overrides,
  };
}

describe("game page genre comparisons", () => {
  it("excludes self and secondary matches, retaining fractional medians and zero patches", () => {
    const subject = game(1);
    const result = getGameComparison(subject, [
      subject, game(2, { patches12m: 0, status: "stalled" }),
      game(3, { patches12m: 3, lastShipAt: "2026-01-07" }),
      game(4, { tags: ["strategy"], genres: ["Survival"] }),
      game(5, { isEarlyAccess: false }),
    ], new Date("2026-01-12"));
    expect(result.days).toBe(2);
    expect(result.medianDays).toBe(3.5);
    expect(result.medianPatches).toBe(1.5);
    expect(result.similarActive.map((g) => g.appid)).toEqual([3]);
  });

  it("only recommends up to six eligible games ordered by reviews", () => {
    const pool = Array.from({ length: 8 }, (_, i) => game(i));
    pool.push(game(9, { adult: true }), game(10, { delisted: true }),
      game(11, { indexable: false }), game(12, { isEarlyAccess: false }));
    expect(getGameComparison(game(7), pool).similarActive.map((g) => g.appid))
      .toEqual([6, 5, 4, 3, 2, 1]);
  });

  it("keeps missing data distinct from zero and avoids generic EA matches", () => {
    const subject = game(1, { lastShipAt: null, tags: ["early-access"] });
    expect(getGameComparison(subject, [game(2, { tags: subject.tags })]))
      .toMatchObject({ days: null, medianDays: null, medianPatches: null, similarActive: [] });
  });
});
