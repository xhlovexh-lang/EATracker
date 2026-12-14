import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSteamReviewSummariesBatch } from "../../crawler/fetchers";
import { rateLimitedGetJson } from "../../crawler/http-client";
import { getReviewLabel } from "../lib/catalog";

vi.mock("../../crawler/http-client", () => ({ rateLimitedGetJson: vi.fn() }));
const get = vi.mocked(rateLimitedGetJson);
afterEach(() => vi.resetAllMocks());

const summary = {
  review_count: 11455,
  percent_positive: 97,
  review_score: 9,
  review_score_label: "Overwhelmingly Positive",
};
const item = {
  appid: 1275890,
  success: 1,
  reviews: {
    summary_filtered: summary,
    summary_language_specific: { ...summary, review_count: 7882 },
  },
};

describe("Steam GetItems reviews", () => {
  it("maps global totals by appid, ignoring failed, incomplete and unsolicited items", async () => {
    get.mockResolvedValueOnce({ response: { store_items: [
      { ...item, appid: 2, success: 15 },
      { appid: 3, success: 1 },
      { ...item, appid: 4, reviews: { summary_filtered: { ...summary, percent_positive: 101 } } },
      { ...item, appid: 5 },
      item,
    ] } });
    const ids = [item.appid, 2, 3, 4];
    const result = await fetchSteamReviewSummariesBatch(ids);
    expect(result.size).toBe(1);
    expect(result.get(item.appid)).toEqual({
      totalReviews: 11455, totalPositive: 11111, totalNegative: 344,
      reviewPercentPositive: 97, reviewScoreDesc: "Overwhelmingly Positive",
    });
    const [host, url] = get.mock.calls[0];
    expect(host).toBe("api.steampowered.com");
    const endpoint = new URL(url);
    expect(endpoint.pathname).toBe("/IStoreBrowseService/GetItems/v1/");
    expect(endpoint.searchParams.has("key")).toBe(false);
    expect(JSON.parse(endpoint.searchParams.get("input_json")!)).toEqual({
      ids: ids.map((appid) => ({ appid })),
      context: { language: "english", country_code: "US" },
      data_request: { include_reviews: true },
    });
  });

  it("keeps genuine zero reviews separate from missing summaries", async () => {
    get.mockResolvedValueOnce({ response: { store_items: [{
      appid: 1, success: 1, reviews: { summary_filtered: {
        review_count: 0, percent_positive: 0, review_score: 0, review_score_label: "No user reviews",
      } },
    }] } });
    const result = await fetchSteamReviewSummariesBatch([1, 2]);
    expect(getReviewLabel(result.get(1)!)).toBe("No user reviews");
    expect(result.get(1)?.totalReviews).toBe(0);
    expect(result.has(2)).toBe(false);
  });

  it("deduplicates and chunks IDs, preserving later batches if the first fails", async () => {
    expect((await fetchSteamReviewSummariesBatch([])).size).toBe(0);
    get.mockResolvedValueOnce(null).mockResolvedValueOnce({ response: { store_items: [item] } });
    const ids = Array.from({ length: 50 }, (_, i) => i + 1);
    const result = await fetchSteamReviewSummariesBatch([...ids, 1, item.appid]);
    expect(result.has(item.appid)).toBe(true);
    expect(get.mock.calls.map(([, url]) =>
      JSON.parse(new URL(url).searchParams.get("input_json")!).ids.length
    )).toEqual([50, 1]);
  });

  it("displays Steam's percentage even if estimated votes would round differently", () => {
    expect(getReviewLabel({ reviewScoreDesc: "8 user reviews", totalReviews: 8,
      reviewPercentPositive: 37 })).toBe("37% positive");
    expect(getReviewLabel({ reviewScoreDesc: "Negative", totalReviews: 20,
      reviewPercentPositive: 0 })).toBe("Negative (0% positive)");
    expect(getReviewLabel({ reviewScoreDesc: "Positive", totalReviews: 20 })).toBe("Positive");
  });
});
