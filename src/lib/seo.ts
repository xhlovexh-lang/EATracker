import { alertPilot } from "../config/alert-pilot";
import { CANONICAL_ORIGIN } from "../config/site";
import {
  GAME_INTRO_OVERRIDES,
  getAdjustedStatusLabel,
  getDeveloperStatement,
  getLastUpdateAt,
  resolvePrimaryGenre,
  type GameRecord,
} from "./catalog";
import {
  daysBetweenUtc,
  formatDurationDays,
  toUtcDate,
  formatUtcDate,
  formatUtcMonthYear,
} from "./status-engine";

export const SITE_URL = CANONICAL_ORIGIN;
export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME || "EA Tracker";

export function feedTypes(game?: Pick<GameRecord, "slug" | "name">) {
  const feeds = [{ url: `${SITE_URL}/feed.xml`, title: "EA Tracker activity" }];
  if (game) feeds.unshift({ url: `${SITE_URL}/game/${game.slug}/feed.xml`, title: `${game.name} news and activity` });
  return { "application/rss+xml": feeds };
}

/** Keep link previews on the same URL as the page search engines index. */
export function pageUrls(path: `/${string}`) {
  const url = SITE_URL + path;
  return {
    alternates: { canonical: url, types: feedTypes() },
    openGraph: { url, siteName: SITE_NAME, type: "website" as const },
  };
}

/** Truncate SEO titles on a word boundary instead of mid-word. */
export function truncateTitleAtWord(title: string, max = 60): string {
  if (title.length <= max) return title;
  const sliced = title.slice(0, max);
  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace > Math.floor(max * 0.5)) {
    return sliced.slice(0, lastSpace).replace(/[.,:;!?–—-]+$/u, "").trimEnd();
  }
  return sliced.trimEnd();
}

/** First full Search Console reporting day (Pacific time). Opt in after recording a baseline. */
export function titleExperimentStart(now = new Date()): string | null {
  const start = process.env.TITLE_EXPERIMENT_START;
  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  const date = new Date(start);
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== start) return null;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Los_Angeles" }).format(now);
  return start <= today ? start : null;
}

/** Most Steam app IDs end in zero. Use the tens digit for stable cohorts. */
export function gameTitleTest(game: GameRecord, now = new Date()) {
  const shipped = toUtcDate(getLastUpdateAt(game));
  if (!game.indexable || !game.isEarlyAccess || game.status === "left_early_access" ||
      !shipped || shipped > now || getAdjustedStatusLabel(game).activityScoreNote) return null;
  const variant = Math.floor(game.appid / 10) % 2 === 0 ? "A" : "B";
  const days = daysBetweenUtc(shipped, now);
  const fullA = `Is ${game.name} Abandoned? Last Steam update ${days} day${days === 1 ? "" : "s"} ago`;
  const a = fullA.length <= 60 ? fullA : `Is ${game.name} Abandoned? Updated ${days}d ago`;
  const b = `${game.name} Early Access Status (${formatUtcMonthYear(shipped)})`;
  // Apply the same eligibility rules to both groups. Keep the existing title for long names.
  if (Math.max(a.length, b.length) > 60) return null;
  return { variant, title: variant === "A" ? a : b } as const;
}

export function gameHeading(game: GameRecord) {
  if (alertPilot.has(game.appid)) {
    if (game.status === "left_early_access") return `${game.name} Updates After 1.0`;
    if (game.status === "active" || game.status === "slowing") return `${game.name} Last Update & Patch History`;
  }
  return `Is ${game.name} Abandoned?`;
}

export function buildGameSeoMeta(game: GameRecord, now = new Date()) {
  const lastUpdateAt = getLastUpdateAt(game);
  const lastUpdateMonthYear = formatUtcMonthYear(lastUpdateAt);
  const adjusted = getAdjustedStatusLabel(game);
  // Prefer the compact title token so fairness-adjusted pages keep ({Status})
  // in SERP titles instead of dropping status when the long shortLabel overflows.
  const statusShort = adjusted.titleShortLabel;

  const fullTitle = `Is ${game.name} Abandoned? Last Update ${lastUpdateMonthYear} (${statusShort})`;
  const statusOnlyTitle = `Is ${game.name} Abandoned? (${statusShort})`;
  const compactTitle = `Is ${game.name} Abandoned? Last Update ${lastUpdateMonthYear}`;

  let title = fullTitle;
  if (fullTitle.length > 60) {
    // Prefer keeping adjusted ({Status}) over date-only truncation.
    if (statusOnlyTitle.length <= 60) {
      title = statusOnlyTitle;
    } else if (compactTitle.length <= 60) {
      title = compactTitle;
    } else {
      title = truncateTitleAtWord(statusOnlyTitle, 60);
    }
  }

  const experiment = titleExperimentStart(now) ? gameTitleTest(game, now) : null;
  if (experiment) title = experiment.title;
  else if (alertPilot.has(game.appid) && !adjusted.activityScoreNote &&
      (game.status === "active" || game.status === "slowing")) {
    title = truncateTitleAtWord(gameHeading(game), 60);
  }

  const graduatedPilot = alertPilot.has(game.appid) && game.status === "left_early_access";
  if (graduatedPilot) title = truncateTitleAtWord(`${game.name} Updates After 1.0 | Steam Patch History`, 60);
  const durationStr = formatDurationDays(game.eaDurationDays);
  const lastUpdateStr = formatUtcDate(lastUpdateAt);
  const lastPostStr = formatUtcDate(game.lastDevPostAt);

  const period = graduatedPilot ? "was" : "has been";
  const description = `${game.name} ${period} in Early Access for ${durationStr}. Last update: ${lastUpdateStr}. Last developer post: ${lastPostStr}. ${game.patches12m} patch notes in the past year. Status: ${adjusted.label}.`;

  return {
    title,
    description,
    canonical: `${SITE_URL}/game/${game.slug}`,
  };
}

const KSP2_EXTRA_FAQS: Array<{ question: string; answer: string }> = [
  {
    question: "Is Kerbal Space Program 2 still being developed?",
    answer:
      "The last public Steam update was v0.2.2.0 on June 11, 2024, and its studio Intercept Games has been closed. We have found no newer update on Steam; this page re-checks Steam daily.",
  },
  {
    question: "Should I buy KSP2 or KSP1?",
    answer:
      "We don't make buying recommendations. Kerbal Space Program 2 is still Early Access with no Steam update since June 2024; compare that with the update history on each game's Steam page.",
  },
];

/** GSC intents for Baldi's Basics Plus — answers derived from live catalog fields. */
function buildBaldiExtraFaqs(game: GameRecord): Array<{ question: string; answer: string }> {
  const eaStart = formatUtcDate(game.eaStartDate);
  const lastUpdateDate = formatUtcDate(getLastUpdateAt(game));
  const stillInEa = game.isEarlyAccess
    ? `Yes. ${game.name} is still tagged Early Access on Steam. It entered Early Access on ${eaStart}; last public Steam update we track was ${lastUpdateDate}. Status on this page reflects public Steam activity, not a studio claim.`
    : `No. ${game.name} left Steam Early Access on ${formatUtcDate(game.leftEaAt)}.`;

  const finishedAnswer = !game.isEarlyAccess
    ? `${game.name} already left Steam Early Access on ${formatUtcDate(game.leftEaAt)}.`
    : game.planned10TimingText || game.plannedEaDurationText || game.plannedEaEndDate
      ? `Based on the Steam store Early Access section, the developer has mentioned ${
          game.planned10TimingText
            ? `a 1.0 timing of "${game.planned10TimingText}"`
            : game.plannedEaDurationText
              ? `an Early Access duration of about ${game.plannedEaDurationText}`
              : `a planned end around ${formatUtcDate(game.plannedEaEndDate)}`
        }. This is parsed public store copy, not a contractual commitment.`
      : `The developer hasn't published a confirmed 1.0 finish date via structured Steam store metadata. Check recent announcements on this page and Steam for roadmap updates.`;

  return [
    {
      question: "Is Baldi's Basics Plus still in Early Access?",
      answer: stillInEa,
    },
    {
      question: "When will Baldi's Basics Plus be finished?",
      answer: finishedAnswer,
    },
  ];
}

/** GSC intent for Fraymakers — answer derived from live catalog fields. */
function buildFraymakersExtraFaqs(
  game: GameRecord
): Array<{ question: string; answer: string }> {
  const lastUpdateDate = formatUtcDate(getLastUpdateAt(game));
  const adjusted = getAdjustedStatusLabel(game);
  const answer = game.isEarlyAccess
    ? `We don't label games as "dead." ${game.name} is still tagged Early Access on Steam. Last public Steam update we track: ${lastUpdateDate}. Our status is ${adjusted.label} based on public patch, build, and developer-post signals—not community rumors.`
    : `${game.name} left Steam Early Access on ${formatUtcDate(game.leftEaAt)}. Our status still comes from public Steam activity signals, not a "dead game" claim.`;

  return [
    {
      question: "Is Fraymakers dead?",
      answer,
    },
  ];
}

/**
 * Generates deterministic FAQ items for both UI display and FAQPage JSON-LD.
 * FAQ answer 1 and the FAQPage JSON-LD must stay identical.
 */
export function buildGameFaqItems(game: GameRecord): Array<{
  question: string;
  answer: string;
}> {
  const lastUpdateAt = getLastUpdateAt(game);
  const lastUpdateDate = formatUtcDate(lastUpdateAt);
  const lastPostDate = formatUtcDate(game.lastDevPostAt);
  const duration = formatDurationDays(game.eaDurationDays);
  const eaStart = formatUtcDate(game.eaStartDate);
  const developerStatement = getDeveloperStatement(game);

  let isAbandonedAnswer = game.lastBuildAt
    ? `The latest public Steam build we recorded for ${game.name} was on ${formatUtcDate(game.lastBuildAt)}.`
    : `We have no recorded public Steam build date for ${game.name}.`;
  if (developerStatement) {
    isAbandonedAnswer += ` On ${formatUtcDate(developerStatement.date)} the developer said "${developerStatement.quote}" (source: Steam announcement).`;
  }
  isAbandonedAnswer +=
    " Our status only measures public Steam activity, not private development.";

  const lastUpdatedAnswer = `The last update for ${game.name} on Steam (patch note or public build) was on ${lastUpdateDate}. The most recent developer announcement was posted on ${lastPostDate}.`;

  const durationAnswer = game.isEarlyAccess
    ? `${game.name} entered Steam Early Access on ${eaStart} and has been in Early Access for ${duration} (${game.eaDurationDays ?? 0} days).`
    : `${game.name} entered Steam Early Access on ${eaStart} and left Early Access for 1.0 on ${formatUtcDate(game.leftEaAt)}, spending ${duration} in Early Access.`;

  const leaveEaAnswer = !game.isEarlyAccess
    ? `${game.name} already left Steam Early Access on ${formatUtcDate(game.leftEaAt)}.`
    : game.planned10TimingText || game.plannedEaDurationText || game.plannedEaEndDate
      ? `Based on the Steam store Early Access section, the developer has mentioned ${
          game.planned10TimingText
            ? `a 1.0 timing of "${game.planned10TimingText}"`
            : game.plannedEaDurationText
              ? `an Early Access duration of about ${game.plannedEaDurationText}`
              : `a planned end around ${formatUtcDate(game.plannedEaEndDate)}`
        }. This is parsed public store copy, not a contractual commitment.`
      : `The developer (${game.developers.join(", ") || "Unknown"}) hasn't announced a confirmed 1.0 graduation date via structured Steam store metadata. Check the latest community announcements below for roadmap milestones.`;

  const faqs = [
    {
      question: `Is ${game.name} abandoned?`,
      answer: isAbandonedAnswer,
    },
    {
      question: `When was ${game.name} last updated on Steam?`,
      answer: lastUpdatedAnswer,
    },
    {
      question: `How long has ${game.name} been in Early Access?`,
      answer: durationAnswer,
    },
    {
      question: `Will ${game.name} leave Early Access?`,
      answer: leaveEaAnswer,
    },
  ];

  if (game.appid === 954850) {
    faqs.push(...KSP2_EXTRA_FAQS);
  }
  if (game.appid === 1275890) {
    faqs.push(...buildBaldiExtraFaqs(game));
  }
  if (game.appid === 1420350) {
    faqs.push(...buildFraymakersExtraFaqs(game));
  }

  return faqs;
}

/**
 * Generates VideoGame + FAQPage + BreadcrumbList JSON-LD (Spec Section 9.3)
 * Strictly omits `aggregateRating` to comply with Google Rich Results guidelines.
 */
export function buildGameJsonLd(game: GameRecord) {
  const faqs = buildGameFaqItems(game);
  const gameUrl = `${SITE_URL}/game/${game.slug}`;
  const primaryGenre = resolvePrimaryGenre(game);
  const genreCrumb = primaryGenre
    ? {
        name: primaryGenre.name,
        item: `${SITE_URL}/genre/${primaryGenre.slug}`,
      }
    : {
        name: "Abandoned Early Access Games",
        item: `${SITE_URL}/abandoned-early-access-games`,
      };

  const videoGameSchema = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: game.name,
    description: game.shortDescription,
    url: gameUrl,
    image: game.headerImage,
    gamePlatform: ["PC", "Steam"],
    applicationCategory: "Game",
    datePublished: game.eaStartDate ?? undefined,
    dateModified: getLastUpdateAt(game) ?? game.lastActivityAt ?? game.statusChangedAt,
    author: game.developers.map((dev) => ({
      "@type": "Organization",
      name: dev,
    })),
    publisher: game.publishers.map((pub) => ({
      "@type": "Organization",
      name: pub,
    })),
    genre: game.genres,
    sameAs: [`https://store.steampowered.com/app/${game.appid}/`],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: SITE_URL,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: genreCrumb.name,
        item: genreCrumb.item,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: game.name,
        item: gameUrl,
      },
    ],
  };

  return [videoGameSchema, faqSchema, breadcrumbSchema];
}

export function buildItemListJsonLd(params: {
  title: string;
  description: string;
  url: string;
  games: GameRecord[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: params.title,
    description: params.description,
    url: params.url,
    numberOfItems: params.games.length,
    itemListElement: params.games.slice(0, 50).map((g, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      url: `${SITE_URL}/game/${g.slug}`,
      name: g.name,
    })),
  };
}

export function getGameIntroOverride(appid: number) {
  return GAME_INTRO_OVERRIDES[appid] ?? null;
}
