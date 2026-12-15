import { z } from "zod";

const day = z.iso.date().nullable();
export const snapshot = z.strictObject({
  captured: z.iso.datetime({ local: true }),
  games: z
    .array(
      z.strictObject({
        appid: z.number().int().positive(),
        start: day,
        exit: day,
        ea: z.boolean(),
        genres: z.array(z.string()).nullable(),
        cents: z.number().int().nonnegative().nullable(),
        reviews: z.number().int().nonnegative().nullable(),
        latest: day,
        y1: day,
        y2: day,
        y3: day,
      }),
    )
    .nonempty(),
});
export type Sample = z.infer<typeof snapshot>;
type Game = Sample["games"][number];
const days = (a: string, b: string) =>
  (Date.parse(b) - Date.parse(a)) / 86400000;
const milestones = ["y1", "y2", "y3"] as const;
export const gap = 180;

function state(last: string | null, date: string) {
  if (!last) return "unknown";
  if (last > date) throw Error("Signal after cutoff");
  return days(last, date) > gap ? "older" : "recent";
}

function duration(g: Game, date: string) {
  return !g.ea && g.start && g.exit && g.start < g.exit && g.exit <= date
    ? days(g.start, g.exit)
    : null;
}

export function anniversary(
  g: Game,
  date: string,
  key: (typeof milestones)[number],
) {
  if (!g.start || (!g.ea && duration(g, date) === null)) return null;
  const year = Number(g.start.slice(0, 4)) + Number(key[1]);
  let at = year + g.start.slice(4);
  // Match Postgres interval arithmetic for February 29.
  if (new Date(at).getUTCMonth() !== new Date(g.start).getUTCMonth())
    at = year + "-02-28";
  if (at > date) return null;
  if (g.exit && g.exit <= at) return "exited";
  return state(g[key], at);
}

function bands(g: Game) {
  const p = g.cents,
    r = g.reviews;
  return {
    genre: [...new Set(g.genres)].filter((x) => x !== "Early Access"),
    price:
      p === null
        ? "Unknown"
        : p === 0
          ? "Free / $0"
          : p < 1000
            ? "Under $10"
            : p < 2000
              ? "$10–19.99"
              : p < 3000
                ? "$20–29.99"
                : "$30+",
    reviews:
      r === null
        ? "Unknown"
        : r < 100
          ? "0–99"
          : r < 1000
            ? "100–999"
            : r < 10000
              ? "1,000–9,999"
              : "10,000+",
  };
}

export function summarize({ captured, games }: Sample) {
  if (new Set(games.map((g) => g.appid)).size !== games.length)
    throw Error("Duplicate AppID");
  const date = captured.slice(0, 10);
  const current = games
    .filter((g) => g.ea)
    .map((g) => ({ ...bands(g), activity: state(g.latest, date) }));
  function counts(rows: typeof current) {
    const older = rows.filter((g) => g.activity === "older").length;
    const unknown = rows.filter((g) => g.activity === "unknown").length;
    return { older, unknown, measured: rows.length - unknown };
  }
  function groups(key: keyof ReturnType<typeof bands>) {
    const map = new Map<string, typeof current>();
    for (const row of current) {
      for (const label of [row[key]].flat()) {
        if (!map.has(label)) map.set(label, []);
        map.get(label)!.push(row);
      }
    }
    return Array.from(map, ([label, rows]) => ({
      label,
      ...counts(rows),
    })).sort((a, b) => b.measured - a.measured || (a.label < b.label ? -1 : 1));
  }
  const years = [
    ...new Set(games.flatMap((g) => (g.start ? [g.start.slice(0, 4)] : []))),
  ].sort();
  const cohorts = years.map((year) => {
    const members = games.filter((g) => g.start?.startsWith(year));
    const points = milestones.map((key) => {
      const point = { recent: 0, older: 0, unknown: 0, exited: 0, total: 0 };
      for (const g of members) {
        const result = anniversary(g, date, key);
        if (result) {
          point[result]++;
          point.total++;
        }
      }
      return point;
    });
    return { year, points };
  });
  // Hold the denominator fixed across each three-year retention curve.
  const curves = years.flatMap((year) => {
    const members = games.filter(
      (g) => g.start?.startsWith(year) && anniversary(g, date, "y3"),
    );
    const total = members.length;
    if (!total) return [];
    const remaining = milestones.map(
      (key) =>
        members.filter((g) => anniversary(g, date, key) !== "exited").length,
    );
    return [{ year, total, remaining: [total, ...remaining] }];
  });
  const lengths = games
    .map((g) => duration(g, date))
    .filter((n) => n !== null)
    .sort((a, b) => a - b);
  const quartiles = [0.25, 0.5, 0.75].map((q) => {
    if (!lengths.length) return null;
    const i = (lengths.length - 1) * q;
    const a = lengths[Math.floor(i)];
    return a + (i % 1) * (lengths[Math.ceil(i)] - a);
  });
  return {
    date,
    tracked: games.length,
    current: current.length,
    ...counts(current),
    price: groups("price"),
    reviews: groups("reviews"),
    genre: groups("genre"),
    cohorts,
    curves,
    durations: lengths.length,
    quartiles,
  };
}

export function csv({ captured, games }: Sample) {
  const date = captured.slice(0, 10);
  const lines = [
    "as_of_utc,appid,ea_start,exit_date,in_ea,genres,usd_cents,reviews,last_signal,year1_last,year2_last,year3_last,year1,year2,year3,ea_days_to_exit",
  ];
  for (const g of games) {
    const genres = bands(g)
      .genre.join("|")
      .replace(/^[\s=+@-]/, "'$&")
      .replaceAll('"', '""');
    lines.push(
      [
        date,
        g.appid,
        g.start,
        g.exit,
        g.ea,
        '"' + genres + '"',
        g.cents,
        g.reviews,
        g.latest,
        g.y1,
        g.y2,
        g.y3,
        ...milestones.map((key) => anniversary(g, date, key)),
        duration(g, date),
      ].join(","),
    );
  }
  return lines.join("\n") + "\n";
}
