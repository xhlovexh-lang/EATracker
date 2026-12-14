import { describe, expect, it } from "vitest";
import { evaluateGameStatus, type StatusEvaluationInput } from "../lib/status-engine";
import { getJsonFallbackGames, withFreshVerdict } from "../lib/catalog";

const now = new Date("2026-12-14T00:00:00Z");
const sample: StatusEvaluationInput = {
  isEarlyAccessNow: true,
  wasTrackedInEarlyAccess: true,
  eaStartDate: "2025-01-01",
  lastPatchAt: null,
  lastDevPostAt: now,
  lastBuildAt: null,
  posts12m: 0,
  patches12m: 0,
  totalReviews: 20,
  totalPosts: 3,
  adult: false,
  delisted: false,
  now,
};

describe("game indexing", () => {
  it.each([
    [20, null, 3, 0, true],
    [19, 4, 3, 0, false],
    [19, undefined, 10, 2, false],
    [0, 5, 2, 1, true],
    [20, 5, 2, 0, false],
    [100, 10, 0, 3, true],
  ] as const)("checks %i reviews, %s players, %i posts and %i builds", (
    totalReviews, currentPlayers, totalPosts, totalBuilds, expected
  ) => {
    const result = evaluateGameStatus({
      ...sample, totalReviews, currentPlayers, totalPosts, totalBuilds,
      lastBuildAt: totalBuilds ? now : null,
    });
    expect(result.indexable).toBe(expected);
  });

  it("never double-counts the latest build or bypasses the exclusions", () => {
    const game = { ...sample, totalPosts: 1, totalBuilds: 1, lastBuildAt: now };
    expect(evaluateGameStatus(game).indexable).toBe(false);
    for (const change of [{ adult: true }, { delisted: true }, { lastDevPostAt: null }]) {
      expect(evaluateGameStatus({ ...sample, ...change }).indexable).toBe(false);
    }
  });

  it("rechecks stored flags without inventing records in the fallback catalog", () => {
    const game = getJsonFallbackGames().find((g) => g.announcements.length >= 3 && g.indexable)!;
    const thin = { ...game, announcements: game.announcements.slice(0, 2), lastBuildAt: null };
    expect(withFreshVerdict(thin).indexable).toBe(false);
    expect(withFreshVerdict({ ...thin, lastBuildAt: now.toISOString(), totalReviews: 0,
      currentPlayers: 5, indexable: false }).indexable).toBe(true);
  });
});
