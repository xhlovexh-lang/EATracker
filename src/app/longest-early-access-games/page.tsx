import type { Metadata } from "next";
import Link from "next/link";
import {
  getAdjustedStatusLabel,
  type GameRecord,
} from "../../lib/catalog";
import {
  LEFT_AFTER_LONG_STAY_TOP_N,
  listLeftAfterLongStay,
  listStillInEaByDuration,
  STILL_IN_EA_TOP_N,
  toStillInEaListItem,
  type StillInEaListItem,
} from "../../lib/longest-early-access";
import { loadCatalog } from "../../lib/repository";
import { feedTypes, buildItemListJsonLd, SITE_NAME, SITE_URL } from "../../lib/seo";
import {
  formatDurationDays,
  formatUtcDate,
  formatUtcMonthYear,
} from "../../lib/status-engine";
import { StatusBadge } from "../../components/status-badge";
import { RankingCover } from "../../components/ranking-cover";
import { StillInEaShowAll } from "../../components/still-in-ea-show-all";

export const dynamic = "force-dynamic";

const PAGE_PATH = "/longest-early-access-games";
/** GSC keyword brief: longest early access + what-game-has-been-in-EA-the-longest intent. */
const PAGE_TITLE =
  "Longest Early Access Games on Steam — What Game Has Been in EA the Longest? | EA Tracker";
const H1 = "Longest Early Access Games on Steam";
const PAGE_DESCRIPTION =
  "See the longest early access games on Steam ranked by days in EA. Find what game has been in early access the longest, plus still-in-EA status and update activity from our tracker.";
const FAQ_LONGEST_Q = "What game has been in early access the longest?";
const FAQ_LONGEST_NOW_Q =
  "What are the longest early access games on Steam right now?";
const FAQ_ABANDONED_Q = "Does a long Early Access mean the game is abandoned?";
const FAQ_UPDATED_Q = "How often is this updated?";
const FAQ_NOT_EVERY_Q = "Why isn't every Steam Early Access game listed?";
const TOP_5_PREVIEW_N = 5;

function buildFaqJsonLd(faqs: Array<{ question: string; answer: string }>) {
  return {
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
}

/** Compact years label for Top 5 / H1 subline (live days, not hardcoded). */
function formatYearsInEa(days: number | null | undefined): string {
  if (days === null || days === undefined || days < 0) return "Unknown";
  const years = Math.floor(days / 365);
  if (years < 1) return formatDurationDays(days);
  return `${years}+ years`;
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { absolute: PAGE_TITLE },
    description: PAGE_DESCRIPTION,
    alternates: {
      types: feedTypes(),
      canonical: `${SITE_URL}${PAGE_PATH}`,
    },
    openGraph: {
      title: PAGE_TITLE,
      description: PAGE_DESCRIPTION,
      url: `${SITE_URL}${PAGE_PATH}`,
      type: "website",
      siteName: SITE_NAME,
    },
  };
}

function StillInEaRow({
  game,
  rank,
  priorityCover = false,
}: {
  game: StillInEaListItem;
  rank: number;
  priorityCover?: boolean;
}) {
  return (
    <tr className="hover:bg-slate-800/40 transition-colors align-top">
      <td className="py-3.5 px-4 font-mono text-slate-400">{rank}</td>
      <td className="py-3.5 px-4 font-semibold text-slate-100">
        <Link
          href={`/game/${game.slug}`}
          className="flex items-center gap-3 hover:text-emerald-400"
        >
          <RankingCover
            src={game.headerImage}
            priority={priorityCover}
            className="hidden h-10 w-[86px] shrink-0 rounded-md object-cover sm:block"
          />
          <span>
            <span className="block">{game.name}</span>
            <span className="block text-[11px] font-normal text-slate-400">
              {game.developers.join(", ")}
            </span>
          </span>
        </Link>
        {game.statement && (
          <p className="mt-2 max-w-md text-[11px] font-normal leading-relaxed text-sky-200/90">
            Dev says &ldquo;{game.statement.quote}&rdquo; (
            {formatUtcDate(game.statement.date)},{" "}
            <a
              href={game.statement.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-sky-100"
            >
              source
            </a>
            )
          </p>
        )}
      </td>
      <td className="py-3.5 px-4 font-mono text-slate-300">
        {formatUtcDate(game.eaStartDate)}
      </td>
      <td className="py-3.5 px-4 font-semibold text-amber-300">
        {formatDurationDays(game.eaDurationDays)}{" "}
        <span className="text-xs font-normal text-slate-400">
          ({game.eaDurationDays?.toLocaleString()}d)
        </span>
      </td>
      <td className="py-3.5 px-4 text-slate-300">
        {formatUtcDate(game.lastPatchAt)}
      </td>
      <td className="py-3.5 px-4">
        <StatusBadge
          status={game.status}
          size="sm"
          label={game.statusShortLabel}
        />
      </td>
      <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-200">
        {game.activityScore}/100
      </td>
    </tr>
  );
}

function LeftEaRow({ game, rank }: { game: GameRecord; rank: number }) {
  return (
    <tr className="hover:bg-slate-800/40 transition-colors">
      <td className="py-3.5 px-4 font-mono text-slate-400">{rank}</td>
      <td className="py-3.5 px-4 font-semibold text-slate-100">
        <Link
          href={`/game/${game.slug}`}
          className="flex items-center gap-3 hover:text-emerald-400"
        >
          <RankingCover
            src={game.headerImage}
            className="hidden h-10 w-[86px] shrink-0 rounded-md object-cover sm:block"
          />
          <span>
            <span className="block">{game.name}</span>
            <span className="block text-[11px] font-normal text-slate-400">
              {game.developers.join(", ")}
            </span>
          </span>
        </Link>
      </td>
      <td className="py-3.5 px-4 font-mono text-slate-300">
        {formatUtcDate(game.eaStartDate)}
      </td>
      <td className="py-3.5 px-4 font-mono text-slate-300">
        {formatUtcDate(game.leftEaAt)}
      </td>
      <td className="py-3.5 px-4 font-semibold text-sky-300">
        {formatDurationDays(game.eaDurationDays)}{" "}
        <span className="text-xs font-normal text-slate-400">
          ({game.eaDurationDays?.toLocaleString()}d until 1.0)
        </span>
      </td>
    </tr>
  );
}

export default async function LongestEarlyAccessPage() {
  const catalog = await loadCatalog();
  const stillInEa = listStillInEaByDuration(catalog.games);
  const leftAfterLongStay = listLeftAfterLongStay(catalog.games);
  const stillTopGames = stillInEa.slice(0, STILL_IN_EA_TOP_N);
  const stillTop = stillTopGames.map(toStillInEaListItem);
  const stillPreview = stillInEa.slice(0, TOP_5_PREVIEW_N);
  const stillRestCount = Math.max(0, stillInEa.length - STILL_IN_EA_TOP_N);
  const leftTop = leftAfterLongStay.slice(0, LEFT_AFTER_LONG_STAY_TOP_N);

  const monthYear = formatUtcMonthYear(catalog.stats.lastGlobalSyncUtc);
  const crawlDate = formatUtcDate(catalog.stats.lastGlobalSyncUtc);
  const trackedCount = catalog.gameCount;
  const longest = stillInEa[0] ?? null;
  const famousLongRunner =
    stillInEa.find((g) => /project zomboid/i.test(g.name)) ?? longest;
  const sampleGames = [
    stillInEa.find((g) => g.slug === "baldi-s-basics-plus"),
    stillInEa.find((g) => g.slug === "fraymakers"),
    famousLongRunner,
  ].filter((g, idx, arr): g is GameRecord =>
    Boolean(g && arr.findIndex((x) => x?.appid === g.appid) === idx)
  );

  const longestStatus = longest ? getAdjustedStatusLabel(longest).shortLabel : null;
  const answerBox = longest
    ? `Among the ${trackedCount.toLocaleString()} Steam Early Access games we track, the longest still-in-EA title is ${longest.name} (EA start ${formatUtcDate(longest.eaStartDate)} · ${formatDurationDays(longest.eaDurationDays)} / ${longest.eaDurationDays?.toLocaleString()} days · status ${longestStatus} · score ${longest.activityScore}/100). Long EA ≠ abandoned.`
    : `Among the ${trackedCount.toLocaleString()} Steam Early Access games we track, we rank still-in-EA titles by days since Steam EA launch. Long EA ≠ abandoned. Last catalog sync: ${crawlDate}.`;

  const h1Subline = longest
    ? `Longest still-in-EA right now: ${longest.name} — ${formatYearsInEa(longest.eaDurationDays)} (updated ${monthYear}).`
    : null;

  const faqs: Array<{ question: string; answer: string }> = [
    {
      question: FAQ_LONGEST_Q,
      answer:
        "This ranking lists Steam Early Access titles by days since EA start among games we track. The #1 row is the current longest still-tracked title—open it for dates and status.",
    },
    {
      question: FAQ_LONGEST_NOW_Q,
      answer:
        "Use the still-in-EA table on this page. It is generated from EA Tracker's catalog and refresh cadence—not a hand-picked blog list.",
    },
    {
      question: FAQ_ABANDONED_Q,
      answer:
        "Not by itself. Pair days-in-EA with recent updates and our activity/abandonment signals on each game page.",
    },
    {
      question: FAQ_UPDATED_Q,
      answer:
        "Rankings refresh from our tracked Steam Early Access catalog on the site's normal update cycle.",
    },
    {
      question: "What counts as time in Early Access?",
      answer: `Time in Early Access is the number of days from the game's Steam Early Access start date to today if it is still tagged Early Access, or to the date it left Early Access (usually a 1.0 release) if it has graduated. Durations on this page come from the ${trackedCount.toLocaleString()} games in our tracked catalog. Full rules are on our methodology page at ${SITE_URL}/methodology.`,
    },
    {
      question: FAQ_NOT_EVERY_Q,
      answer: `This ranking only includes titles in EA Tracker's tracked catalog (currently ${trackedCount.toLocaleString()} games), not every Early Access listing on Steam. If a game is missing, you can suggest it via our report form at ${SITE_URL}/report.`,
    },
  ];

  const itemListSchema = buildItemListJsonLd({
    title: H1,
    description: PAGE_DESCRIPTION,
    url: `${SITE_URL}${PAGE_PATH}`,
    games: stillTopGames,
  });
  const faqSchema = buildFaqJsonLd(faqs);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <div className="mb-8">
        <p className="text-xs font-mono uppercase tracking-wider text-amber-400 mb-2">
          Duration Leaderboard · {monthYear} · Verified EA Entry Dates
        </p>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-50 mb-2">
          {H1}
        </h1>
        {h1Subline && (
          <p className="mb-3 max-w-3xl text-sm sm:text-base font-medium text-amber-200/90">
            {h1Subline}
          </p>
        )}
        <p className="max-w-3xl text-sm sm:text-base text-slate-300 leading-relaxed rounded-xl border border-amber-500/20 bg-amber-950/20 px-4 py-3">
          {longest ? (
            <>
              Among the {trackedCount.toLocaleString()} Steam Early Access games we
              track, the longest still-in-EA title is{" "}
              <Link
                href={`/game/${longest.slug}`}
                className="font-semibold text-slate-50 hover:text-emerald-300"
              >
                {longest.name}
              </Link>{" "}
              (EA start {formatUtcDate(longest.eaStartDate)} ·{" "}
              {formatDurationDays(longest.eaDurationDays)} /{" "}
              {longest.eaDurationDays?.toLocaleString()} days · status{" "}
              {longestStatus} · score {longest.activityScore}/100). Long EA ≠
              abandoned.
            </>
          ) : (
            answerBox
          )}
        </p>
      </div>

      {stillPreview.length > 0 && (
        <section className="mb-8" aria-label="Top 5 longest still in Early Access">
          <h2 className="text-base sm:text-lg font-bold text-slate-50 mb-3">
            Top 5 still in Early Access
          </h2>
          <ol className="mb-2 max-w-3xl space-y-2 text-sm text-slate-300">
            {stillPreview.map((g, idx) => {
              const status = getAdjustedStatusLabel(g).shortLabel;
              return (
                <li key={g.appid} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-mono text-slate-500 w-5 shrink-0">
                    {idx + 1}.
                  </span>
                  <Link
                    href={`/game/${g.slug}`}
                    className="font-semibold text-slate-100 hover:text-emerald-300"
                  >
                    {g.name}
                  </Link>
                  <span className="text-slate-500">·</span>
                  <span className="text-amber-300/90">
                    {formatYearsInEa(g.eaDurationDays)}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">{status}</span>
                </li>
              );
            })}
          </ol>
          <p className="text-xs text-slate-500">Full Top {STILL_IN_EA_TOP_N} below.</p>
        </section>
      )}

      <section className="mb-10">
        <h2 className="text-lg sm:text-xl font-bold text-slate-50 mb-2">
          Still in Early Access — Top {STILL_IN_EA_TOP_N}
        </h2>
        <p className="mb-4 max-w-3xl text-sm text-slate-400 leading-relaxed">
          Ranked by days since Steam Early Access launch among titles that are
          still tagged Early Access. Active long-runners can sit next to stalled
          projects; check Score and Status, not duration alone. We measure duration
          from each game&apos;s Steam EA start date to today (still in EA) or to its
          leave/1.0 date (Left EA). Last catalog sync: {crawlDate}.
        </p>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-3.5 px-4">#</th>
                <th className="py-3.5 px-4">Game</th>
                <th className="py-3.5 px-4">EA Start</th>
                <th className="py-3.5 px-4">Time in EA</th>
                <th className="py-3.5 px-4">Last Patch</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {stillTop.map((g, idx) => (
                <StillInEaRow
                  key={g.appid}
                  game={g}
                  rank={idx + 1}
                  priorityCover={idx < 5}
                />
              ))}
              {stillTop.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No still-in-Early-Access titles in the current catalog.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {stillRestCount > 0 && (
          <StillInEaShowAll
            totalCount={stillInEa.length}
            offset={STILL_IN_EA_TOP_N}
          />
        )}
      </section>

      <section className="mb-10">
        <h2 className="text-lg sm:text-xl font-bold text-slate-50 mb-2">
          Left Early Access after a long stay
        </h2>
        <p className="mb-4 max-w-3xl text-sm text-slate-400 leading-relaxed">
          These titles already left Early Access (usually at 1.0). Duration here
          is EA start → leave date — not “still stuck.” See also{" "}
          <Link href="/left-early-access" className="text-sky-300 hover:underline">
            games that left Early Access in 2026
          </Link>
          .
        </p>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-3.5 px-4">#</th>
                <th className="py-3.5 px-4">Game</th>
                <th className="py-3.5 px-4">EA Start</th>
                <th className="py-3.5 px-4">Left EA</th>
                <th className="py-3.5 px-4">Time in EA (until 1.0)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {leftTop.map((g, idx) => (
                <LeftEaRow key={g.appid} game={g} rank={idx + 1} />
              ))}
              {leftTop.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No long-stay graduations in the current catalog yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mb-10 rounded-xl border border-slate-800 bg-slate-900/60 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-100 mb-3">
          How to read Status vs long Early Access
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed mb-3">
          <strong className="text-slate-100">Active</strong> long-runners keep
          shipping; <strong className="text-slate-100">Slowing</strong> and{" "}
          <strong className="text-slate-100">Stalled</strong> mean quieter public
          Steam activity; <strong className="text-slate-100">Likely Abandoned</strong>{" "}
          means over a year without a public patch, build, or developer post on
          Steam. Full rules are on our{" "}
          <Link href="/methodology" className="text-emerald-300 hover:underline">
            methodology
          </Link>{" "}
          page. Status is a heuristic from public Steam signals, not a legal claim
          about a studio or product.
        </p>
        <p className="text-sm text-slate-400 leading-relaxed">
          When a row is labeled Likely Abandoned and we have a developer
          statement on record, we show “Dev says …” with the date and source link
          (for example The Long Drive). We do not invent abandonment accusations
          beyond the activity-based label.
        </p>
      </section>

      <section className="mb-10 rounded-xl border border-slate-800 bg-slate-900/60 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-100 mb-4">FAQ</h2>
        <dl className="space-y-4">
          {faqs.map((item) => (
            <div key={item.question}>
              <dt className="text-sm font-semibold text-slate-100">{item.question}</dt>
              <dd className="mt-1.5 text-sm text-slate-300 leading-relaxed">
                {item.question === FAQ_LONGEST_Q && longest ? (
                  <>
                    This ranking lists Steam Early Access titles by days since EA
                    start among games we track. The #1 row (
                    <Link
                      href={`/game/${longest.slug}`}
                      className="text-emerald-300 hover:underline"
                    >
                      {longest.name}
                    </Link>
                    ) is the current longest still-tracked title—open it for dates
                    and status. See also our{" "}
                    <Link href="/methodology" className="text-emerald-300 hover:underline">
                      methodology
                    </Link>
                    .
                  </>
                ) : item.question === FAQ_ABANDONED_Q ? (
                  <>
                    Not by itself. Pair days-in-EA with recent updates and our
                    activity/abandonment signals on each game page, or browse{" "}
                    <Link
                      href="/abandoned-early-access-games"
                      className="text-emerald-300 hover:underline"
                    >
                      abandoned Early Access games
                    </Link>
                    .
                  </>
                ) : item.question === FAQ_NOT_EVERY_Q ? (
                  <>
                    This ranking only includes titles in EA Tracker&apos;s tracked
                    catalog (currently {trackedCount.toLocaleString()} games), not
                    every Early Access listing on Steam. If a game is missing, you
                    can suggest it via our{" "}
                    <Link href="/report" className="text-emerald-300 hover:underline">
                      report form
                    </Link>
                    .
                  </>
                ) : (
                  item.answer
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <nav
        aria-label="Related EA Tracker pages"
        className="rounded-xl border border-slate-800 bg-slate-950/40 p-5 text-sm text-slate-300"
      >
        <h2 className="text-base font-semibold text-slate-100 mb-3">
          Related pages
        </h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          <li>
            <Link href="/abandoned-early-access-games" className="text-emerald-300 hover:underline">
              Abandoned Early Access games
            </Link>
          </li>
          <li>
            <Link href="/methodology" className="text-emerald-300 hover:underline">
              Methodology
            </Link>
          </li>
          {sampleGames.map((g) => (
            <li key={g.appid}>
              <Link
                href={`/game/${g.slug}`}
                className="text-emerald-300 hover:underline"
              >
                {g.name}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/left-early-access" className="text-emerald-300 hover:underline">
              Left Early Access (2026)
            </Link>
          </li>
          <li>
            <Link href="/stats" className="text-emerald-300 hover:underline">
              Stats
            </Link>
          </li>
          <li>
            <Link
              href="/guides/longest-early-access-games-stories"
              className="text-emerald-300 hover:underline"
            >
              Longest Early Access stories
            </Link>
          </li>
          <li>
            <Link
              href="/guides/why-early-access-takes-years"
              className="text-emerald-300 hover:underline"
            >
              Why Early Access can take years
            </Link>
          </li>
          <li>
            <Link
              href="/guides/how-to-tell-if-early-access-game-is-abandoned"
              className="text-emerald-300 hover:underline"
            >
              How to tell if an EA game is abandoned
            </Link>
          </li>
          <li>
            <Link
              href="/guides/steam-early-access-not-updated-warning"
              className="text-emerald-300 hover:underline"
            >
              Steam EA not-updated warning
            </Link>
          </li>
          <li>
            <Link href="/report" className="text-emerald-300 hover:underline">
              Report a game / statement
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
