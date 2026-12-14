/**
 * Public English guide catalog for /guides/* pages.
 * Source drafts live under docs/articles-2026-12-14 (2026-12-14 snapshot).
 */

export const GUIDE_CSV_PUBLIC_PATH = "/data/ea-tracker-2026-12-14.csv";

export type GuideMeta = {
  /** URL segment under /guides/ */
  slug: string;
  path: `/${string}`;
  /** Filename under docs/articles-2026-12-14/en/ */
  sourceFile: string;
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
};

/** New public guides (article 7 updates an existing URL and is handled separately). */
export const NEW_GUIDES: GuideMeta[] = [
  {
    slug: "check-updates-after-early-access",
    path: "/guides/check-updates-after-early-access",
    sourceFile: "01-after-early-access.md",
    title: "How to Check Updates After Steam Early Access Ends",
    description:
      "Mark the 1.0 day zero, follow one concrete post-launch change, and use 7/30/90-day windows to see if a graduated Steam game still gets updates.",
    h1: "How to Check Whether a Steam Game Still Gets Updates After Early Access",
    eyebrow: "Buyer Guide · After Early Access",
  },
  {
    slug: "why-early-access-takes-years",
    path: "/guides/why-early-access-takes-years",
    sourceFile: "02-years-to-1-0.md",
    title: "Why Some Steam Early Access Games Take Years to Reach 1.0",
    description:
      "Why Early Access can take years: staged features, changing 1.0 definitions, and how to estimate the wait for the feature you actually need.",
    h1: "Why Some Steam Early Access Games Take Years to Reach 1.0",
    eyebrow: "Buyer Guide · Development Timelines",
  },
  {
    slug: "find-early-access-games-approaching-1-0",
    path: "/guides/find-early-access-games-approaching-1-0",
    sourceFile: "03-coming-to-1-0.md",
    title: "How to Find Steam Early Access Games Approaching 1.0",
    description:
      "Sort upcoming 1.0 dates by evidence strength, then check co-op limits, wipe policies, and launch-day confirmation posts before you plan a session.",
    h1: "How to Find the Best Steam Early Access Games Approaching 1.0",
    eyebrow: "Buyer Guide · Coming to 1.0",
  },
  {
    slug: "post-1-0-update-trackers",
    path: "/guides/post-1-0-update-trackers",
    sourceFile: "04-post-launch-trackers.md",
    title: "Which Tracker Shows Post-1.0 Steam Updates Clearest?",
    description:
      "Compare EA Tracker’s graduation table, SteamDB patch history, and The Game Census for post-1.0 updates — and turn a patch count into a verifiable claim.",
    h1: "Which Steam Early Access Tracker Shows Post-1.0 Updates Most Clearly?",
    eyebrow: "Buyer Guide · Post-1.0 Tracking",
  },
  {
    slug: "do-early-access-games-get-better-after-launch",
    path: "/guides/do-early-access-games-get-better-after-launch",
    sourceFile: "05-do-games-improve.md",
    title: "Do Early Access Games Get Better After Launch?",
    description:
      "What a Dec 14, 2026 EA Tracker sample shows about post-1.0 patches in 30 days, plus how review medians and personal retests differ from patch counts.",
    h1: "Do Early Access Games Usually Get Better After Launch? What the Data Shows",
    eyebrow: "Data Brief · After 1.0",
  },
  {
    slug: "longest-early-access-games-stories",
    path: "/guides/longest-early-access-games-stories",
    sourceFile: "06-longest-early-access.md",
    title: "Steam’s Longest Early Access Games and Their Stories",
    description:
      "Project Zomboid, BeamNG.drive, and 7 Days to Die: what long Early Access durations mean for saves, mods, and the wait players actually face.",
    h1: "Steam’s Longest-Running Early Access Games and the Stories Behind Them",
    eyebrow: "Buyer Guide · Long-Running Early Access",
  },
  {
    slug: "ea-tracker-vs-manual-steam-research",
    path: "/guides/ea-tracker-vs-manual-steam-research",
    sourceFile: "08-tracker-vs-manual.md",
    title: "EA Tracker vs Manual Steam Research for EA Activity",
    description:
      "Use EA Tracker dates to shortlist, then read Steam and developer notes for save/mod limits — a two-tab workflow with Project Zomboid as the example.",
    h1: "EA Tracker vs. Manual Steam Research for Checking Early Access Activity",
    eyebrow: "Buyer Guide · Research Methods",
  },
  {
    slug: "comparing-early-access-trackers",
    path: "/guides/comparing-early-access-trackers",
    sourceFile: "09-compare-trackers.md",
    title: "Comparing Early Access Trackers for Risk and Patches",
    description:
      "Why EA Tracker, active.games, SteamDB, and Steam’s store notice can disagree on last-update dates — and how to resolve the disagreement before you buy.",
    h1: "Comparing Early Access Trackers for Abandonment Risk and Patch History",
    eyebrow: "Buyer Guide · Tracker Comparison",
  },
  {
    slug: "evaluate-patch-history-and-communication",
    path: "/guides/evaluate-patch-history-and-communication",
    sourceFile: "10-patches-and-communication.md",
    title: "Evaluate Early Access Patch History and Dev Communication",
    description:
      "Follow one bug from report to retest, read patch notes for testable claims, and keep four fields so development diaries turn into buying decisions.",
    h1: "How to Evaluate Early Access Patch History and Developer Communication",
    eyebrow: "Buyer Guide · Patches & Communication",
  },
];

/** Existing abandoned checklist URL — updated in place by article 7. */
export const ABANDONED_GUIDE_PATH =
  "/guides/how-to-tell-if-early-access-game-is-abandoned" as const;

export const ALL_PUBLIC_GUIDE_PATHS: `/${string}`[] = [
  "/guides/steam-early-access-not-updated-warning",
  ABANDONED_GUIDE_PATH,
  ...NEW_GUIDES.map((g) => g.path),
];

export function getGuideBySlug(slug: string): GuideMeta | undefined {
  return NEW_GUIDES.find((g) => g.slug === slug);
}
