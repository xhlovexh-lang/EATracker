import { describe, expect, it } from "vitest";
import { detectEvent } from "../../crawler/events";
import { getAllGames } from "../lib/catalog";
import { indexEvents, isoWeek, weekStart, type EventRow } from "../lib/event-index";

const now = new Date("2026-12-14T12:00:00Z");
const old = new Date("2026-01-01");
const stalled = { status: "stalled", lastActivityAt: old, lastShipAt: old } as const;
const active = { status: "active", lastActivityAt: now, lastShipAt: now } as const;
const game = getAllGames()[0]!;
const sample = { appid: game.appid, kind: "went_stalled", occurredAt: now } as const;

describe("crawler change detection", () => {
  it("avoids synthetic changes on discovery, identical retries and ordinary announcements", () => {
    expect(detectEvent(undefined, active, false, now)).toBeNull();
    expect(detectEvent(active, active, false, now)).toBeNull();
    expect(detectEvent({ ...active, lastActivityAt: old }, active, false, now)).toBeNull();
    expect(detectEvent(undefined, stalled, false, now)).toBeNull();
  });

  it("records graduation once, independently of patch activity", () => {
    const left = { ...active, status: "left_early_access" } as const;
    expect(detectEvent(stalled, left, true, now)?.kind).toBe("left_ea");
    expect(detectEvent(left, left, false, now)).toBeNull();
  });

  it("records a stall and recognizes recovery only with newer activity", () => {
    expect(detectEvent(active, stalled, false, now)?.kind).toBe("went_stalled");
    expect(detectEvent(stalled, active, false, now)?.kind).toBe("revived");
    expect(detectEvent({ ...stalled, status: "likely_abandoned" }, active, false, now)?.kind).toBe("revived");
    expect(detectEvent(stalled, { ...stalled, status: "active" }, false, now)).toBeNull();
    expect(detectEvent(stalled, { ...stalled, status: "likely_abandoned" }, false, now)).toBeNull();
  });

  it("retains the actual ship timestamp even if the label stays active", () => {
    const shipped = new Date("2026-12-13");
    expect(detectEvent({ ...active, lastShipAt: old }, { ...active, lastShipAt: shipped }, false, now))
      .toEqual({ kind: "major_update", occurredAt: shipped });
  });
});

describe("UTC weekly archive and public feeds", () => {
  it.each([
    ["2021-01-03T23:59:59Z", "2020-w53", "2020-12-28"],
    ["2021-01-04T00:00:00Z", "2021-w01", "2021-01-04"],
    ["2025-12-29T00:00:00Z", "2026-w01", "2025-12-29"],
    ["2026-12-14T00:00:00Z", "2026-w51", "2026-12-14"],
  ])("maps %s to the correct ISO year", (date, key, monday) => {
    expect(isoWeek(new Date(date))).toBe(key);
    expect(weekStart(key)?.toISOString().slice(0, 10)).toBe(monday);
  });

  it("rejects invalid week identifiers", () => {
    for (const key of ["2026-w00", "2025-w53", "2026-w54", "2026-w1", "bogus"]) {
      expect(weekStart(key)).toBeNull();
    }
  });

  it("keeps 4-event weeks accessible but only lists weeks with at least 5 public changes", () => {
    const games = Array.from({ length: 6 }, (_, appid) => ({ ...game, appid, adult: appid === 5 }));
    const rows = games.map(({ appid }) => ({ ...sample, appid }));
    const hidden = indexEvents([...rows.slice(0, 4), rows[5]!], games, now);
    expect(hidden.weeks.get("2026-w51")).toHaveLength(4);
    expect(hidden.paths).not.toContain("/this-week");
    const live = indexEvents(rows, games, now);
    expect(live.paths).toContain("/this-week");
    expect(live.paths).not.toContain("/this-week/2026-w51");
    const archive = indexEvents(rows, games, new Date("2026-12-21"));
    expect(archive.paths).toContain("/this-week/2026-w51");
    expect(archive.paths).not.toContain("/this-week");
  });

  it("keeps weekly transitions, deduplicates updates and omits hidden, missing and future rows", () => {
    const rows: EventRow[] = [
      { ...sample, occurredAt: new Date(now.getTime() + 1) },
      { ...sample, kind: "revived" },
      { ...sample, kind: "major_update", occurredAt: new Date(now.getTime() - 1000) },
      sample, { ...sample, kind: "delisted" }, { ...sample, appid: -1 },
    ];
    const result = indexEvents(rows, [game], now);
    expect(result.recent.major_update.size).toBe(1);
    expect(result.recent.major_update.get(game.appid)?.kind).toBe("revived");
    expect(result.weeks.get(result.current)).toHaveLength(2);
    expect(indexEvents(rows, [{ ...game, delisted: true }], now).paths).toEqual([]);
  });

  it("honors rolling 90- and 365-day limits independently of weekly archives", () => {
    for (const kind of ["revived", "went_stalled", "major_update", "left_ea"] as const) {
      const cutoff = now.getTime() - (kind === "left_ea" ? 365 : 90) * 86400_000;
      const count = (time: number) => indexEvents([{ ...sample, kind, occurredAt: new Date(time) }], [game], now).recent[kind].size;
      expect(count(cutoff)).toBe(1);
      expect(count(cutoff - 1)).toBe(0);
    }
  });
});
