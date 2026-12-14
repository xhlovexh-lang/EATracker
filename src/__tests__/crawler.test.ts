import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverEarlyAccessCandidateAppIds } from "../../crawler/fetchers";
import { rateLimitedGetJson } from "../../crawler/http-client";
import { exceedsFailureThreshold } from "../../crawler/index";
import { discoveryBatch, nextDiscoveryOffset } from "../../crawler/jobs";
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
  it("advances by the requested number of pages and wraps at the search limit", () => {
    expect(nextDiscoveryOffset(200, 2)).toBe(400);
    expect(nextDiscoveryOffset(200, 5)).toBe(700);
    expect(nextDiscoveryOffset(9000, 10)).toBe(0);
    expect(nextDiscoveryOffset(9600, 5)).toBe(0);
  });

  it("keeps page requests in range and deduplicates overlapping search results", async () => {
    const get = vi.mocked(rateLimitedGetJson);
    get.mockResolvedValueOnce({ results_html: 'data-ds-appid="42"' })
      .mockResolvedValueOnce({ results_html: 'data-ds-appid="42" data-ds-appid="43"' });
    expect(await discoverEarlyAccessCandidateAppIds(5, 9800)).toEqual([42, 43]);
    expect(get.mock.calls.map(([, url]) => {
      const query = new URL(url).searchParams;
      return [query.get("start"), query.get("count")];
    })).toEqual([["9800", "100"], ["9900", "100"]]);
  });

  it("does not treat a failed page as a successful empty search", async () => {
    vi.mocked(rateLimitedGetJson).mockResolvedValueOnce(null);
    await expect(discoverEarlyAccessCandidateAppIds(2, 400)).rejects.toThrow("offset 400");
  });

  it("filters tracked appids before applying the batch limit", () => {
    const tracked = [{ appid: 2 }, { appid: 5 }];
    expect(discoveryBatch([2, 1, 5, 3], tracked, 2)).toEqual([1, 3]);
    expect(discoveryBatch([2, 5], tracked, 2)).toEqual([]);
    expect(discoveryBatch([], [], 2)).toEqual([]);
    vi.spyOn(Math, "random").mockReturnValue(0.9);
    expect(discoveryBatch([1, 2, 3, 4, 5], tracked, 2)).toEqual([4, 1]);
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
