import type { Metadata } from "next";
import Link from "next/link";
import { GuideShell, guideMetadata } from "../../../components/guide-shell";
import { GameSearchAutocomplete } from "../../../components/game-search";
import { parseGuideMarkdown } from "../../../lib/guide-markdown";
import { ABANDONED_GUIDE_PATH } from "../../../lib/guides";
import { loadGuideMarkdownByFile } from "../../../lib/load-guide";

export const revalidate = 86400;

const PAGE_PATH = ABANDONED_GUIDE_PATH;
const PAGE_TITLE =
  "How to Tell If a Steam Early Access Game Has Been Abandoned";
const PAGE_DESCRIPTION =
  "Before you buy a Steam Early Access game: read developer statements that end development, understand Steam’s 12-month warning, and decide whether the evidence applies to how you play.";
const H1 =
  "How to Tell If a Steam Early Access Game Has Been Abandoned Before You Buy";

const STEAMWORKS_EA_DOC =
  "https://partner.steamgames.com/doc/store/earlyaccess";
const STEAM_REFUNDS_URL = "https://store.steampowered.com/steam_refunds/";
const SINGULARITY_SURVIVORS_URL =
  "https://store.steampowered.com/app/2826570/Singularity_Survivors/";
const STEAMDB_BRANCHES_URL = "https://steamdb.info/app/108600/depots/";
const PZ_MP_TEST_URL =
  "https://projectzomboid.com/blog/news/2025/12/unstable-42-mp-released/";

export function generateMetadata(): Metadata {
  return guideMetadata({
    path: PAGE_PATH,
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
  });
}

export default function HowToTellAbandonedGuidePage() {
  const markdown = loadGuideMarkdownByFile("07-before-you-buy.md");
  const article = parseGuideMarkdown(markdown);

  const faqs = [
    {
      question: "How long without updates means abandoned?",
      answer:
        "There is no official Steam “abandoned” label. Steam’s store note appears after 12 months without a default-branch build or update-type event. EA Tracker classifies Likely Abandoned after 12+ months without a Steam community announcement (feed_type=1) or public depot build. Shorter gaps may be a hiatus or slow cadence — stack several signals before you decide.",
    },
    {
      question: "Do Discord-only updates count?",
      answer:
        "Not for Steam’s note, and not for EA Tracker’s automated status. Discord, Patreon, or blog-only updates stay invisible to Steam’s 12-month criteria and to our Steam-only crawl until evidenced on Steam or corrected via /report.",
    },
    {
      question: "Can a game come back after being abandoned?",
      answer:
        "Yes in principle — a new default-branch build or update-type event can clear Steam’s note, and fresh Steam activity can move a title out of Likely Abandoned on EA Tracker. Comebacks are case-by-case; always re-check current dates rather than assuming a status is permanent.",
    },
    {
      question: "Can I refund an Early Access game that got abandoned?",
      answer:
        "Steam’s standard refund offer is within 14 days of purchase with under two hours of playtime (see store.steampowered.com/steam_refunds/). Early Access playtime counts toward that limit. Falling outside those rules does not guarantee a refund — Steam may review exceptions, but there are no promises. Consumers in some jurisdictions may have additional rights.",
    },
  ];

  return (
    <GuideShell
      path={PAGE_PATH}
      title={PAGE_TITLE}
      h1={H1}
      eyebrow="Buyer Checklist · Before You Buy Early Access"
      intro={
        <>
          {article.introPlain}{" "}
          <Link
            href="/guides/steam-early-access-not-updated-warning"
            className="text-emerald-300 hover:underline font-medium"
          >
            Read Steam&apos;s 12-month note explained
          </Link>
          .
        </>
      }
      faqs={faqs}
      related={[
        {
          href: "/guides/steam-early-access-not-updated-warning",
          label: "Steam 12-month note explained",
        },
        {
          href: "/guides/comparing-early-access-trackers",
          label: "Comparing Early Access trackers",
        },
        {
          href: "/guides/ea-tracker-vs-manual-steam-research",
          label: "EA Tracker vs manual Steam research",
        },
        {
          href: "/guides/evaluate-patch-history-and-communication",
          label: "Patch history & developer communication",
        },
        {
          href: "/abandoned-early-access-games",
          label: "Abandoned Early Access list",
        },
        { href: "/methodology", label: "Methodology" },
        { href: "/stats", label: "Stats" },
        { href: "/report", label: "Report incorrect data" },
      ]}
      sources={[
        {
          href: STEAMWORKS_EA_DOC,
          label: "Steamworks: Early Access (store page notice)",
        },
        {
          href: SINGULARITY_SURVIVORS_URL,
          label: "Singularity Survivors — Steam Early Access answers",
        },
        {
          href: STEAMDB_BRANCHES_URL,
          label: "SteamDB branch / depot view (example: Project Zomboid)",
        },
        {
          href: PZ_MP_TEST_URL,
          label: "Project Zomboid multiplayer test announcement (2025-12)",
        },
        {
          href: STEAM_REFUNDS_URL,
          label: "Steam Refunds policy",
        },
      ]}
      afterBody={
        <>
          <section className="space-y-3 text-sm text-slate-300 leading-relaxed">
            <h2 className="text-lg font-bold text-slate-100">
              Already bought it?
            </h2>
            <p>
              If you are still inside Steam&apos;s refund window, review{" "}
              <a
                href={STEAM_REFUNDS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-300 hover:underline"
              >
                Steam&apos;s refund policy
              </a>
              : typically within 14 days of purchase and under two hours of
              playtime. Early Access playtime counts. Outside those rules, you
              can still ask Steam Support, but{" "}
              <strong className="font-semibold text-slate-200">
                there are no promises
              </strong>
              . If our page looks wrong (for example, you ship on a public
              branch we missed), use{" "}
              <Link href="/report" className="text-emerald-300 hover:underline">
                /report
              </Link>
              .
            </p>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <h2 className="text-lg font-bold text-slate-100">
              Check any game instantly
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Search EA Tracker&apos;s catalog for a dated status, last Steam
              update, and evidence links — or start from the{" "}
              <Link href="/" className="text-emerald-300 hover:underline">
                home page
              </Link>
              .
            </p>
            <GameSearchAutocomplete placeholder="Search a Steam Early Access game..." />
          </section>
        </>
      }
    >
      {article.body}
    </GuideShell>
  );
}
