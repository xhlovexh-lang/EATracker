import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverEarlyAccessCandidateAppIds, fetchSteamCatalogBatch } from "../../crawler/fetchers";
import { rateLimitedGetJson } from "../../crawler/http-client";
import { exceedsFailureThreshold } from "../../crawler/index";
import { discoveryBatch } from "../../crawler/jobs";
import { authorizeCronRequest } from "../lib/cron-auth";

vi.mock("../../crawler/http-client", () => ({ rateLimitedGetJson: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("crawler configuration", () => {
  it.each([
    [undefined, undefined, 8, 2],
    ["50", "5", 50, 5],
    ["0", "-1", 8, 2],
    ["2.5", "5pages", 8, 2],
  ] as const)("reads batch %s and pages %s", async (batch, pages, size, count) => {
    vi.stubEnv("CRAWL_BATCH_SIZE", batch);
    vi.stubEnv("DISCOVER_PAGES_PER_RUN", pages);
    vi.resetModules();
    const config = await import("../config/discovery");
    expect(config.CRON_BATCH_SIZE).toBe(size);
    expect(config.DISCOVER_PAGES_PER_RUN).toBe(count);
  });
});

describe("Steam discovery", () => {
  it("uses Steam’s actual result count beyond 10k and wraps at the last page", async () => {
    const get = vi.mocked(rateLimitedGetJson);
    get.mockResolvedValueOnce({ results_html: 'data-ds-appid="42"', total_count: 10150 })
      .mockResolvedValueOnce({ results_html: 'data-ds-appid="42" data-ds-appid="43"', total_count: 10150 });
    expect(await discoverEarlyAccessCandidateAppIds(5, 10000))
      .toEqual({ candidates: [42, 43], nextOffset: 0 });
    expect(get.mock.calls.map(([, url]) => {
      const query = new URL(url).searchParams;
      return [query.get("start"), query.get("hidecomingsoon")];
    })).toEqual([["10000", "1"], ["10100", "1"]]);
  });

  it("advances when more results exist and resets on empty pages", async () => {
    const get = vi.mocked(rateLimitedGetJson);
    get.mockResolvedValueOnce({ results_html: 'data-ds-appid="1"', total_count: 15000 })
      .mockResolvedValueOnce({ results_html: "" });
    expect((await discoverEarlyAccessCandidateAppIds(1, 9900)).nextOffset).toBe(10000);
    expect((await discoverEarlyAccessCandidateAppIds(1, 15100)).nextOffset).toBe(0);
  });

  it("does not treat a failed page as a successful empty search", async () => {
    vi.mocked(rateLimitedGetJson).mockResolvedValueOnce(null);
    await expect(discoverEarlyAccessCandidateAppIds(2, 400)).rejects.toThrow("offset 400");
  });

  it("prioritizes EA signals and preserves a fallback for incomplete Steam results", () => {
    const preferred = new Set([3, 5]);
    expect(discoveryBatch([1, 3, 5], preferred, 2)).toEqual([3, 5]);
    expect(discoveryBatch([1, 3, 5], preferred, 3)).toEqual([3, 5, 1]);
    expect(discoveryBatch([], preferred, 2)).toEqual([]);
    vi.spyOn(Math, "random").mockReturnValue(0.9);
    expect(discoveryBatch([1, 3, 4], new Set(), 2)).toEqual([4, 1]);
  });

  it("collects tags and release signals without requiring reviews or accepting unsolicited IDs", async () => {
    const get = vi.mocked(rateLimitedGetJson);
    get.mockResolvedValueOnce([{ tagid: 9, name: "Open World" }])
      .mockResolvedValueOnce({ response: { store_items: [
        { appid: 1, success: 1, release: { is_early_access: true }, tags: [{ tagid: 9 }, { tagid: 7 }] },
        { appid: 2, success: 1, release: { is_early_access: true, is_coming_soon: true } },
        { appid: 3, success: 1, release: { is_early_access: true } },
      ] } });
    const batch = await fetchSteamCatalogBatch([1, 2]);
    expect([...batch.earlyAccess]).toEqual([1]);
    expect(batch.tags.get(1)).toEqual(["open-world"]);
    expect(batch.summaries.size).toBe(0);
  });
});

it("alerts above 10% failures even in a short batch", () => {
  expect(exceedsFailureThreshold(0, 0)).toBe(false);
  expect(exceedsFailureThreshold(9, 1)).toBe(false);
  expect(exceedsFailureThreshold(7, 1)).toBe(true);
  expect(exceedsFailureThreshold(0, 1)).toBe(true);
});

it("requires a configured manual secret even with a legacy scheduler header", () => {
  const auth = (headers: HeadersInit) =>
    authorizeCronRequest(new Request("https://example.org/api/cron/discover", { headers }));
  vi.stubEnv("CRON_SECRET", undefined);
  expect(auth({ "x-vercel-cron": "1" })?.status).toBe(401);
  vi.stubEnv("CRON_SECRET", "test-key");
  expect(auth({ "x-vercel-cron": "1" })?.status).toBe(401);
  expect(auth({ authorization: "Bearer test-key" })).toBeNull();
  expect(auth({ "x-cron-secret": "test-key" })).toBeNull();
});

it("prioritizes overdue pilot games within the existing hot batch limit", async () => {
  const { hotBatch } = await import("../../crawler/jobs");
  expect(hotBatch([1,2,3,4], [5,1,6], 4)).toEqual([5,1,2,3]);
  expect(hotBatch([1,2], [3], 1)).toEqual([1]);
  expect(hotBatch([1,2,3,4,5,6], [7,8,9,10,11], 10)).toEqual([7,8,9,10,1,2,3,4,5,6]);
});
