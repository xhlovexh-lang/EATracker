import { describe, expect, it, vi } from "vitest";
import { GET } from "../app/badge/[file]/route";
import { getAllGames } from "../lib/catalog";
import * as events from "../lib/event-repository";
import { badgeLinks } from "../lib/embed";
import { renderBadge, shareStatus } from "../lib/share-status";
import { gameCard, listCard, weekCard } from "../lib/social-card";

vi.mock("../db", () => ({ getDb: () => null }));

const games = getAllGames();
const sample = games.find(g => g.slug === "valheim")!;
const now = new Date("2026-12-15T00:00:00Z");

function badge(file: string) {
  return GET(new Request("https://eatrackers.com/badge/" + file), { params: Promise.resolve({ file }) });
}

describe("embeddable status badge", () => {
  it("serves a six-hour cacheable SVG and keeps missing games embeddable", async () => {
    const response = await badge("valheim.svg");
    expect(response.headers.get("content-type")).toContain("image/svg+xml");
    expect(response.headers.get("cache-control")).toContain("max-age=21600");
    expect(await response.text()).toContain("EA status: Left Early Access (1.0)");
    for (const file of ["missing-game-test.svg", "<script>.svg"]) {
      const unknown = await badge(file);
      expect(unknown.status).toBe(200);
      const xml = await unknown.text();
      expect(xml).toContain("EA status: unknown");
      expect(xml).not.toContain("<script>");
    }
    expect((await badge("valheim.png")).status).toBe(404);
  });

  it("uses the ship date, handles missing dates and preserves developer corrections", () => {
    const game = { ...sample, lastShipAt: "2026-12-10", lastDevPostAt: "2026-12-14" };
    expect(renderBadge(game, now)).toContain("updated 5d ago");
    expect(renderBadge({ ...game, lastShipAt: null, lastBuildAt: null, lastPatchAt: null }, now))
      .toContain("No update recorded");
    const corrected = games.find(g => g.appid === 1017180)!;
    expect(shareStatus(corrected, now).label).toBe("Stalled");
    expect(renderBadge(corrected, now)).not.toContain("Likely Abandoned");
  });

  it("links every format to the canonical game and encodes unexpected characters", () => {
    const { codes, page, image } = badgeLinks("valheim");
    expect(page).toBe("https://eatrackers.com/game/valheim");
    expect(image).toBe("https://eatrackers.com/badge/valheim.svg");
    expect(codes.Markdown).toBe(`[![Steam Early Access status](${image})](${page})`);
    expect(codes.HTML).toContain(`href="${page}"><img src="${image}"`);
    expect(codes.BBCode).toBe(`[url=${page}][img]${image}[/img][/url]`);
    expect(badgeLinks('a"><script>').codes.HTML).not.toContain("<script>");
  });
});

describe("Open Graph images", () => {
  it("renders nonzero weekly counts through the PNG encoder", async () => {
    const report = await events.weeklyReport("2026-w01");
    vi.spyOn(events, "weeklyReport").mockResolvedValueOnce({
      ...report,
      entries: [{ game: sample, appid: sample.appid, kind: "revived", occurredAt: new Date("2026-01-01") }],
    });
    const response = await weekCard("2026-w01");
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(1000);
    vi.restoreAllMocks();
  });

  it("renders game charts, empty and populated lists and a weekly archive as 1200×630 PNGs", async () => {
    const card = { ...sample, name: "A very long game with patches in the last twelve months" };
    for (const response of [
      gameCard(card),
      gameCard({ ...sample, lastShipAt: null, lastPatchAt: null, lastBuildAt: null,
        monthlyTimeline: sample.monthlyTimeline.map(m => ({ ...m, patches: 0 })) }),
      listCard("Empty list", []),
      listCard("Top games", games.slice(0, 3)),
      await weekCard("2026-w01"),
    ]) {
      expect(response.headers.get("content-type")).toContain("image/png");
      const png = Buffer.from(await response.arrayBuffer());
      expect(png.toString("ascii", 1, 4)).toBe("PNG");
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    }
  }, 15000);
});
