import { afterEach, expect, it, vi } from "vitest";
import { POST as signup } from "../app/api/newsletter/route";
import { POST as inquire } from "../app/api/creator-inquiry/route";
import { GET } from "../app/newsletter/[action]/route";
import { getAllGames } from "../lib/catalog";
import { buildGameSeoMeta } from "../lib/seo";

afterEach(() => vi.unstubAllEnvs());

function request(body: object) {
  return new Request("https://eatrackers.com", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

it("never falls back to weekly signup for unknown games or subscription kinds", async () => {
  vi.stubEnv("DATABASE_URL", "");
  const email = "reader@example.org";
  for (const body of [{ kind: "alert" }, { kind: "alert", appid: 9 }, { kind: "other" }]) {
    expect((await signup(request({ ...body, email }))).status).toBe(400);
  }
  expect((await signup(request({ kind: "alert", email, appid: 892970 }))).status).toBe(503);
});

it("keeps game consent links private and requires POST", async () => {
  for (const action of ["confirm-alert", "unsubscribe-alert"]) {
    const token = "a".repeat(64);
    const res = await GET(new Request(`https://eatrackers.com/newsletter/${action}?token=${token}`),
      { params: Promise.resolve({ action }) });
    const html = await res.text();
    expect(html).toContain('method="post"');
    expect(html).not.toContain(token);
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  }
});

it("validates creator inquiries and never acknowledges unsaved requests", async () => {
  vi.stubEnv("DATABASE_URL", "");
  const body = { email: "editor@example.org", channel: "https://example.org", topics: "Indie games" };
  expect((await inquire(request({ ...body, channel: "javascript:void(0)" }))).status).toBe(400);
  expect((await inquire(request({ ...body, topics: "  " }))).status).toBe(400);
  expect((await inquire(request(body))).status).toBe(503);
});

it("uses post-release titles only after graduation", () => {
  const game = getAllGames().find(g => g.appid === 892970)!;
  expect(buildGameSeoMeta({ ...game, status: "left_early_access", isEarlyAccess: false }).title)
    .toContain("Valheim Updates After 1.0");
  expect(buildGameSeoMeta({ ...game, status: "active", isEarlyAccess: true }).title)
    .not.toContain("After 1.0");
});

it("accepts exactly the twenty pilot IDs without changing weekly consent", async () => {
  const { alertPilot } = await import("../config/alert-pilot");
  vi.stubEnv("DATABASE_URL", "");
  expect(alertPilot.size).toBe(20);
  for (const appid of [671860, 1966720, 892970]) expect(alertPilot.has(appid)).toBe(true);
  for (const appid of alertPilot) {
    expect((await signup(request({ appid, kind: "alert", email: "reader@example.org" }))).status).toBe(503);
  }
});

it("keeps title experiment assignments and distinguishes a post from a build", async () => {
  const { gameHeading, gameTitleTest, buildGameFaqItems } = await import("../lib/seo");
  const game = { ...getAllGames()[0], appid: 108600, name: "Project Zomboid", status: "active" as const,
    isEarlyAccess: true, indexable: true, announcements: [], lastShipAt: "2026-12-18",
    lastDevPostAt: "2026-12-18", lastBuildAt: "2026-12-14" };
  const now = new Date("2026-12-22");
  expect(gameHeading(game)).toContain("Last Update");
  expect(gameHeading({ ...game, status: "stalled" })).toContain("Abandoned?");
  expect(buildGameFaqItems(game)[0].answer).toContain("Dec 14, 2026");
  vi.stubEnv("TITLE_EXPERIMENT_START", "2026-12-15");
  expect(buildGameSeoMeta(game, now).title).toBe(gameTitleTest(game, now)?.title);
});
