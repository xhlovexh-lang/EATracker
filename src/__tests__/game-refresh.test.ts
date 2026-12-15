import { afterEach, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { notifySite } from "../../crawler/jobs";
import { POST } from "../app/api/revalidate/route";
import { GET } from "../app/sitemaps/games/[shard]/route";
import { clearCatalogCache } from "../lib/repository";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../lib/repository", () => ({
  clearCatalogCache: vi.fn(),
  listIndexableGamesForSitemap: async () => [
    { slug: "one", storeCheckedAt: "2026-04-02", newsCheckedAt: "2026-04-01" },
    { slug: "two", storeCheckedAt: "2026-04-02", newsCheckedAt: "2026-04-03" },
    { slug: "three", newsCheckedAt: "2026-04-04" },
    { slug: "four", storeCheckedAt: "invalid", lastActivityAt: "2026-05-01" },
  ],
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("uses the latest real check in sitemap order and omits unknown dates", async () => {
  const response = await GET(new Request("https://example.org"), {
    params: Promise.resolve({ shard: "1" }),
  });
  const xml = await response.text();
  expect(xml.match(/<lastmod>[^<]+/g)).toEqual([
    "<lastmod>2026-04-02T00:00:00.000Z",
    "<lastmod>2026-04-03T00:00:00.000Z",
    "<lastmod>2026-04-04T00:00:00.000Z",
  ]);
  expect(xml).toContain("/game/four</loc>");
});

function request(body: unknown, secret = "test") {
  return POST(new Request("https://example.org/api/revalidate", {
    method: "POST", headers: { "x-revalidate-secret": secret }, body: JSON.stringify(body),
  }));
}

it("rejects unauthorized, malformed and oversized batches before clearing caches", async () => {
  vi.stubEnv("REVALIDATE_SECRET", "test");
  expect((await request({}, "bad")).status).toBe(401);
  for (const body of [{ slug: "../stats" }, { slugs: Array(501).fill("one") }, { reviewSlugs: [1] }]) {
    expect((await request(body)).status).toBe(400);
  }
  expect(clearCatalogCache).not.toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});

it("supports existing crawler payloads", async () => {
  vi.stubEnv("REVALIDATE_SECRET", "test");
  await request({ slug: "first" });
  await request({ reviewSlugs: ["second"] });
  expect(revalidatePath).toHaveBeenCalledWith("/game/first");
  expect(revalidatePath).toHaveBeenCalledWith("/game/second");
});

it("sends authenticated batches through the handler and refreshes game and list pages", async () => {
  vi.stubEnv("REVALIDATE_SECRET", "test");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.org");
  const send = vi.fn((url: string, init: RequestInit) => POST(new Request(url, init)));
  vi.stubGlobal("fetch", send);
  await notifySite(new Set(Array.from({ length: 501 }, (_, i) => "slug-" + i)));
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[0]![0]).toBe("https://example.org/api/revalidate");
  expect(clearCatalogCache).toHaveBeenCalledTimes(2);
  expect(revalidatePath).toHaveBeenCalledWith("/game/slug-500");
  expect(revalidatePath).toHaveBeenCalledWith("/genre/[genre]", "page");
  expect(revalidatePath).toHaveBeenCalledWith("/genre/[genre]/[status]", "page");
  expect(revalidatePath).toHaveBeenCalledWith("/lists/[list]", "page");
  expect(revalidatePath).toHaveBeenCalledWith("/longest-early-access-games");
  expect(revalidatePath).toHaveBeenCalledWith("/api/search-index");
  expect(revalidatePath).toHaveBeenCalledWith("/api/longest-early-access/still-in-ea");
  expect(revalidatePath).toHaveBeenCalledWith("/llms.txt");
  expect(revalidatePath).toHaveBeenCalledWith("/this-week/[week]", "page");
  for (const path of ["/this-week", "/just-went-stalled", "/revived-early-access-games"]) {
    expect(revalidatePath).toHaveBeenCalledWith(path);
  }
});
