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
