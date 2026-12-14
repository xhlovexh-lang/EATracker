import type { StatusEventKind } from "../db/schema";
import type { GameRecord } from "./catalog";

const DAY = 86_400_000;
export const MIN_WEEK_EVENTS = 5;

function monday(date: Date) {
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return midnight - ((date.getUTCDay() + 6) % 7) * DAY;
}

// ISO weeks belong to the year of their Thursday. Week one contains January 4.
export function isoWeek(date: Date) {
  const start = monday(date);
  const year = new Date(start + 3 * DAY).getUTCFullYear();
  const first = monday(new Date(Date.UTC(year, 0, 4)));
  return `${year}-w${String(1 + (start - first) / (7 * DAY)).padStart(2, "0")}`;
}

export function weekStart(week: string): Date | null {
  const match = /^(\d{4})-w(\d{2})$/.exec(week);
  if (!match) return null;
  const first = monday(new Date(Date.UTC(Number(match[1]), 0, 4)));
  const date = new Date(first + (Number(match[2]) - 1) * 7 * DAY);
  return isoWeek(date) === week ? date : null;
}

export const feeds = {
  went_stalled: {
    path: "/just-went-stalled", label: "Newly stalled", title: "Early Access games that just stalled",
    description: "Steam games that entered Stalled in the past 90 days. A gap in public activity does not confirm that development has stopped.",
    days: 90,
  },
  revived: {
    path: "/revived-early-access-games", label: "Renewed activity", title: "Early Access games showing renewed activity",
    description: "Games with a new Steam post, patch or build after a long quiet period. Each moved from Stalled or Likely Abandoned to Active or Slowing in the past 90 days.",
    days: 90,
  },
  left_ea: {
    path: "/recently-left-early-access", label: "Left Early Access", title: "Recently Left Early Access — Steam 1.0 Graduations",
    description: "Games recorded leaving Steam Early Access in the past 365 days, with patch counts since release.",
    days: 365,
  },
  major_update: {
    path: "/recently-updated-early-access-games", label: "Recent updates", title: "Recently Updated Steam Early Access Games",
    description: "Steam Early Access games with recorded patches, builds or renewed activity in the past 90 days.",
    days: 90,
  },
} as const;
export type Feed = keyof typeof feeds;
export const feedKeys = Object.keys(feeds) as Feed[];
export const weeklyKinds = ["left_ea", "went_stalled", "revived"] as const;
export type EventRow = { appid: number; kind: StatusEventKind; occurredAt: Date };
export type Entry = EventRow & { game: GameRecord };

// Input is newest first. Weekly archives retain every transition, rolling lists
// show only the latest qualifying event per game, even after multiple patches.
export function indexEvents(rows: EventRow[], games: GameRecord[], now: Date) {
  const byId = new Map(games.map((game) => [game.appid, game]));
  const weeks = new Map<string, Entry[]>();
  const recent: Record<Feed, Map<number, Entry>> = {
    left_ea: new Map(), major_update: new Map(), went_stalled: new Map(), revived: new Map(),
  };
  for (const row of rows) {
    const game = byId.get(row.appid);
    if (!game || game.adult || game.delisted || row.kind === "delisted" || row.occurredAt > now) continue;
    const entry = { ...row, game };
    if (row.kind !== "major_update") {
      const key = isoWeek(row.occurredAt);
      const group = weeks.get(key) ?? [];
      group.push(entry);
      weeks.set(key, group);
    }
    const age = now.getTime() - row.occurredAt.getTime();
    if (age > feeds[row.kind].days * DAY) continue;
    if (!recent[row.kind].has(row.appid)) recent[row.kind].set(row.appid, entry);
    if (row.kind === "revived" && !recent.major_update.has(row.appid)) {
      recent.major_update.set(row.appid, entry);
    }
  }
  const current = isoWeek(now);
  const paths: string[] = feedKeys.filter((key) => recent[key].size > 0).map((key) => feeds[key].path);
  for (const [week, entries] of weeks) {
    if (entries.length >= MIN_WEEK_EVENTS) paths.push(week === current ? "/this-week" : `/this-week/${week}`);
  }
  return { current, weeks, recent, paths };
}
