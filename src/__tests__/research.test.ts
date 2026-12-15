import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  anniversary,
  csv,
  snapshot,
  summarize,
  type Sample,
} from "../lib/research";

type Game = Sample["games"][number];
const base: Game = {
  appid: 42,
  start: "2020-02-29",
  exit: null,
  ea: true,
  cents: 999,
  genres: ["Action", "Early Access", "Action"],
  reviews: 99,
  latest: null,
  y1: null,
  y2: null,
  y3: null,
};
function sample(...rows: Partial<Game>[]) {
  return {
    captured: "2026-12-15T10:00:00",
    games: rows.map((r, i) => ({ ...base, appid: i + 1, ...r })),
  };
}

describe("research snapshot", () => {
  it("keeps missing signals out of denominators and treats exactly 180 days as recent", () => {
    const report = summarize(
      sample(
        {},
        { latest: "2026-06-18" },
        { latest: "2026-06-17", reviews: 100, cents: 1000 },
      ),
    );
    expect(report).toMatchObject({
      measured: 2,
      older: 1,
      unknown: 1,
      current: 3,
    });
    expect(report.genre).toEqual([
      { label: "Action", older: 1, unknown: 1, measured: 2 },
    ]);
    expect(report.price.map((r) => r.label).sort()).toEqual([
      "$10–19.99",
      "Under $10",
    ]);
    expect(report.reviews.map((r) => r.label).sort()).toEqual([
      "0–99",
      "100–999",
    ]);
  });
  it("handles leap days, incomplete follow-up and exits on anniversaries", () => {
    expect(anniversary(base, "2021-02-27", "y1")).toBeNull();
    expect(anniversary(base, "2021-02-28", "y1")).toBe("unknown");
    expect(
      anniversary(
        { ...base, ea: false, exit: "2021-02-28" },
        "2021-02-28",
        "y1",
      ),
    ).toBe("exited");
    expect(() =>
      anniversary({ ...base, y1: "2021-03-01" }, "2021-03-01", "y1"),
    ).toThrow();
  });
  it("uses only fully observable members for a three-year curve", () => {
    const report = summarize(
      sample(
        { start: "2023-12-28" },
        { start: "2023-10-01", ea: false, exit: "2025-01-01" },
      ),
    );
    expect(report.cohorts[0].points.map((p) => p.total)).toEqual([2, 2, 1]);
    expect(report.curves[0].remaining).toEqual([1, 1, 0, 0]);
  });
  it("interpolates quartiles and rejects nonpositive or missing durations", () => {
    const report = summarize(
      sample(
        { ea: false, exit: base.start },
        { ea: false },
        { ea: false, exit: "2020-03-01" },
        { ea: false, exit: "2020-03-03" },
      ),
    );
    expect(report.quartiles).toEqual([1.5, 2, 2.5]);
    expect(report.durations).toBe(2);
    expect(report.measured).toBe(0);
  });
  it("rejects duplicate games and escapes CSV cells", () => {
    expect(() => summarize(sample({ appid: 1 }, { appid: 1 }))).toThrow();
    expect(csv(sample({ genres: ['=a,"b"'] }))).toContain(`"'=a,""b"""`);
  });
  it("reproduces both published files from the frozen input", () => {
    const read = (name: string) =>
      readFileSync("public/research/2026/" + name, "utf8");
    const facts = snapshot.parse(JSON.parse(read("sample.json")));
    expect(summarize(facts)).toEqual(JSON.parse(read("report.json")));
    expect(csv(facts)).toEqual(read("games.csv"));
  });
});
