import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as siteFeed } from "../app/feed.xml/route";
import { GET as gameFeed } from "../app/game/[slug]/feed.xml/route";
import { GET, POST } from "../app/newsletter/[action]/route";
import { POST as signup } from "../app/api/newsletter/route";
import { getAllGames } from "../lib/catalog";
import { feedTypes } from "../lib/seo";
import { emailAddress, sendEmail } from "../lib/newsletter";
import { renderFeed } from "../lib/rss";
import { previousWeek, weeklyDigest, weeklyMessage } from "../lib/weekly-email";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("RSS", () => {
  it("keeps only the latest hundred events, with safe XML and stable GUIDs", () => {
    const xml = renderFeed(Array.from({ length: 102 }, (_, i) => ({
      guid: `eatrackers:event:${i}`, title: "<tag> & 🎲\u0001", link: "https://example.org/?a=1&b=2",
      date: new Date(i * 1000),
    })));
    expect(xml.match(/<item>/g)).toHaveLength(100);
    expect(xml).toContain("&lt;tag&gt; &amp; 🎲</title>");
    expect(xml).toContain("a=1&amp;b=2");
    expect(xml.indexOf("event:101<")).toBeLessThan(xml.indexOf("event:100<"));
    expect(xml).not.toContain("event:1<");
  });

  it("advertises both channels and provides fallback news without a database", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const game = getAllGames().find((g) => g.announcements.length && !g.adult)!;
    expect(feedTypes(game)["application/rss+xml"].map((f) => f.url)).toEqual([
      `https://eatrackers.com/game/${game.slug}/feed.xml`, "https://eatrackers.com/feed.xml",
    ]);
    expect((await siteFeed()).headers.get("content-type")).toContain("application/rss+xml");
    const request = new Request("https://eatrackers.com/");
    const response = await gameFeed(request, { params: Promise.resolve({ slug: game.slug }) });
    expect(await response.text()).toContain(`eatrackers:news:${game.appid}:`);
    expect((await gameFeed(request, { params: Promise.resolve({ slug: "no-such-game" }) })).status).toBe(404);
  });
});

describe("weekly email", () => {
  it("links the completed UTC ISO week even over New Year", () => {
    const now = new Date("2021-01-04T01:00:00Z");
    const week = previousWeek(now);
    expect(week).toBe("2020-w53");
    const game = getAllGames()[0]!;
    const digest = weeklyDigest(week, [{ game, appid: game.appid, kind: "revived", occurredAt: new Date("2021-01-03") }]);
    expect(digest).toContain("Renewed activity (1)");
    expect(digest).toContain(`https://eatrackers.com/game/${game.slug}`);
    expect(digest).toContain("/this-week/2020-w53");
    const mail = weeklyMessage(week, digest, "reader@example.org", "a".repeat(64));
    expect(mail.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(mail.text).toContain(mail.headers!["List-Unsubscribe"]!.slice(1,-1));
  });

  it("normalizes the email, rejects invalid input and fails closed without configuration", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    expect(emailAddress.parse(" Reader@Example.org ")).toEqual("reader@example.org");
    const post = (email: string) => signup(new Request("https://eatrackers.com/api/newsletter", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }),
    }));
    expect((await post("invalid")).status).toBe(400);
    expect((await post("reader@example.org")).status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  });

  it("does not mutate consent on GET and rejects malformed tokens", async () => {
    vi.stubEnv("DATABASE_URL", "");
    for (const action of ["confirm", "unsubscribe"]) {
      const params = Promise.resolve({ action });
      const base = `https://eatrackers.com/newsletter/${action}?token=`;
      const res = await GET(new Request(base + "f".repeat(64)), { params });
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.text()).toContain('<form method="post">');
      expect((await POST(new Request(base + "bad", { method: "POST" }), { params })).status).toBe(400);
    }
  });

  it("passes the idempotency key and rejects failed Resend responses", async () => {
    vi.stubEnv("RESEND_API_KEY", "fake");
    vi.stubEnv("NEWSLETTER_FROM", "weekly@example.org");
    const send = vi.fn().mockResolvedValue(new Response("error", { status: 429 }));
    vi.stubGlobal("fetch", send);
    await expect(sendEmail({ to: "reader@example.org", text: "digest", subject: "weekly" }, "key"))
      .rejects.toThrow("HTTP 429");
    expect(send.mock.calls[0]![1].headers["Idempotency-Key"]).toBe("key");
  });
});
