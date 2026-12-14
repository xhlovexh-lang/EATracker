import { MIN_GAMES_FOR_GENRE_INDEX } from "../config/discovery";
import { STATUS_META } from "../config/status";
import type { GameRecord } from "./catalog";
import type { CatalogSnapshot } from "./repository";

const states = [
  { slug: "active", label: "Active", status: "active" },
  { slug: "slowing", label: "Slowing", status: "slowing" },
  { slug: "stalled", label: "Stalled", status: "stalled" },
  { slug: "long-silence", label: "Long silence", status: "likely_abandoned" },
] as const;

function eligible(g: GameRecord) {
  return g.isEarlyAccess && g.indexable && !g.adult && !g.delisted && !!g.lastActivityAt && Number.isFinite(Date.parse(g.lastActivityAt));
}

export function patchMonths(game: GameRecord) {
  return game.monthlyTimeline.slice(-12).filter((bin) => bin.patches > 0).length;
}

function ranked(title: string, path: string, rule: string, games: GameRecord[]) {
  return { title, path, rule, games, indexable: games.length >= MIN_GAMES_FOR_GENRE_INDEX };
}

export type Collection = ReturnType<typeof ranked>;

export function rankings(pool: GameRecord[]) {
  const active = pool.filter((g) => eligible(g) && g.status === "active");
  const steady = active.filter((g) => patchMonths(g) >= 6)
    .sort((a, b) => patchMonths(b) - patchMonths(a) || b.patches12m - a.patches12m || a.appid - b.appid);
  const gems = active.filter((g) => g.totalReviews >= 50 && g.totalReviews < 1000 &&
    (g.reviewPercentPositive ?? 0) >= 85)
    .sort((a, b) => b.reviewPercentPositive! - a.reviewPercentPositive! ||
      b.totalReviews - a.totalReviews || a.appid - b.appid);
  return [
    ranked("Most consistent Early Access games", "/lists/most-consistent",
      "Active games with recorded Steam patches in at least six of the last 12 calendar months, including this month. Ranked by months with patches, then by patch count.", steady),
    ranked("Early Access hidden gems", "/lists/hidden-gems",
      "Active games with 50–999 Steam reviews and at least 85% positive ratings. Ranked by positive percentage, then by review count.", gems),
  ];
}

export function genreCollections(genre: { slug: string; name: string }, pool: GameRecord[]) {
  if (genre.slug === "early-access") return [];
  const members = pool.filter((g) => eligible(g) &&
    (g.tags.includes(genre.slug) || g.genres.some((name) => name.toLowerCase() === genre.slug)));
  return states.map(({ slug, label, status }) => {
    const games = members.filter((g) => g.status === status)
      .sort((a, b) => Date.parse(b.lastActivityAt!) - Date.parse(a.lastActivityAt!) || a.appid - b.appid);
    const title = status === "likely_abandoned"
      ? `${genre.name} Early Access games with no updates in over a year`
      : `${label} ${genre.name} Early Access games`;
    return ranked(title, `/genre/${genre.slug}/${slug}`,
      `${games.length} of ${members.length} eligible ${genre.name} titles. ${STATUS_META[status].description} Sorted by most recent Steam activity.`,
      games);
  });
}

export function collectionPaths(catalog: Pick<CatalogSnapshot, "games" | "genres">) {
  return [
    ...rankings(catalog.games),
    ...catalog.genres.flatMap((genre) => genreCollections(genre, catalog.games)),
  ].filter((item) => item.indexable).map((item) => item.path);
}
