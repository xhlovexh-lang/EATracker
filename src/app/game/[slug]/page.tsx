import { GrowthView } from "../../../components/growth-events";
import { alertPilot } from "../../../config/alert-pilot";
import { getDb } from "../../../db";
import { publishedStatement } from "../../../lib/developer-claims";
import { NewsletterForm } from "../../../components/newsletter-form";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import {
  ExternalLink,
  ShieldCheck,
  Code2,
  CheckCircle2,
  AlertCircle,
  Clock,
  FileText,
  Cpu,
  MessageSquare,
  HelpCircle,
  Flag,
} from "lucide-react";
import {
  getAdjustedStatusLabel,
  getDeveloperStatement,
  getReviewLabel,
  getLastUpdateAt,
  JSON_SNAPSHOT_DATE,
} from "../../../lib/catalog";
import {
  findGameBySlug,
  getTopGamesForStaticParams,
  loadCatalog,
  loadGameAnnouncements,
} from "../../../lib/repository";
import {
  buildGameFaqItems,
  buildGameJsonLd,
  buildGameSeoMeta,
  gameHeading,
  feedTypes,
  getGameIntroOverride,
} from "../../../lib/seo";
import { formatDurationDays, formatUtcDate } from "../../../lib/status-engine";
import { STATUS_META } from "../../../config/status";
import { PREBUILD_GAME_LIMIT } from "../../../config/discovery";
import { EmbedBadge } from "../../../components/embed-badge";
import { StatusBadge } from "../../../components/status-badge";
import { GameCover } from "../../../components/game-cover";
import { getGameComparison } from "../../../lib/genre-stats";
import { UpdateTimelineChart } from "../../../components/update-timeline-chart";
import { GameCard } from "../../../components/game-card";

export const revalidate = 86400; // 24h ISR + on-demand revalidation via /api/revalidate
export const dynamicParams = true; // remaining games render on demand (ISR)

export async function generateStaticParams() {
  // The standalone image gets its database at runtime. Generate ISR pages on first use.
  if (!process.env.DATABASE_URL) return [];
  const top = await getTopGamesForStaticParams(PREBUILD_GAME_LIMIT);
  return top.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { game, redirectToSlug, redirectToPath } = await findGameBySlug(slug);
  if (redirectToSlug && redirectToSlug !== slug) {
    permanentRedirect(`/game/${redirectToSlug}`);
  }
  if (redirectToPath) {
    permanentRedirect(redirectToPath);
  }
  if (!game) {
    return {
      title: "Game Not Found",
      robots: { index: false, follow: false },
    };
  }

  const seo = buildGameSeoMeta(game);

  return {
    title: { absolute: seo.title },
    description: seo.description,
    alternates: {
      types: feedTypes(game),
      canonical: seo.canonical,
    },
    robots: game.indexable
      ? { index: true, follow: true }
      : { index: false, follow: true },
    openGraph: {
      title: seo.title,
      description: seo.description,
      url: seo.canonical,
      type: "article",
    },
  };
}

export default async function GameDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { game, redirectToSlug, redirectToPath } = await findGameBySlug(slug);

  if (redirectToSlug && redirectToSlug !== slug) {
    permanentRedirect(`/game/${redirectToSlug}`);
  }

  // Legacy real-game demo slug whose appid is not in the catalog yet → genre/home.
  if (redirectToPath) {
    permanentRedirect(redirectToPath);
  }

  if (!game) {
    notFound();
  }

  const catalog = await loadCatalog();
  const schemas = buildGameJsonLd(game);
  const faqs = buildGameFaqItems(game);
  const snapshotDate = catalog.source === "json-fallback" ? new Date(JSON_SNAPSHOT_DATE) : undefined;
  const { genre: primaryGenre, similarActive, days, medianDays, medianPatches } =
    getGameComparison(game, catalog.games, snapshotDate);
  const patchScale = Math.max(1, game.patches12m, medianPatches ?? 0);
  const adjustedStatus = getAdjustedStatusLabel(game);
  const badgeStatus = adjustedStatus.activityScoreNote ? "stalled" : game.status;
  const statusMeta = STATUS_META[badgeStatus];
  // Developer submissions are display-only. Never feed them into scoring or Steam evidence.
  const [roadmap, announcements] = await Promise.all([
    publishedStatement(getDb(), game.appid),
    loadGameAnnouncements(game),
  ]);
  const developerStatement = getDeveloperStatement(game);
  const introOverride = getGameIntroOverride(game.appid);
  const lastUpdateAt = getLastUpdateAt(game);
  const genreTags = game.tags.filter((tag) => catalog.genres.some((genre) => genre.slug === tag));
  const lastCheckedUtc = formatUtcDate(new Date().toISOString());

  // Never show prices for KSP2 (and skip store price CTA wording there).
  const showPrice = game.appid !== 954850;
  const priceDisplay = !showPrice
    ? null
    : game.isFree
      ? "Free to Play"
      : game.priceCents
        ? `$${(game.priceCents / 100).toFixed(2)} USD`
        : "—";

  const latestAnnouncement = announcements[0] ?? null;
  const latestPostKind =
    latestAnnouncement && (latestAnnouncement.isPatch || latestAnnouncement.isPatchHeuristic)
      ? "patch notes"
      : "announcement";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
      {/* Structured Data: VideoGame + FAQPage + BreadcrumbList (No aggregateRating) */}
      {schemas.map((schema, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}

      {/* Breadcrumbs */}
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex items-center gap-2 text-xs text-slate-400"
      >
        <Link href="/" className="hover:text-slate-200">
          Home
        </Link>
        <span>/</span>
        {primaryGenre ? (
          <Link
            href={`/genre/${primaryGenre.slug}`}
            className="hover:text-slate-200"
          >
            {primaryGenre.name}
          </Link>
        ) : (
          <Link
            href="/abandoned-early-access-games"
            className="hover:text-slate-200"
          >
            Abandoned Early Access Games
          </Link>
        )}
        <span>/</span>
        <span className="text-slate-200 font-medium truncate">{game.name}</span>
      </nav>

      {/* Delisted Banner (Spec Section 8.5) */}
      {game.delisted && (
        <div className="mb-6 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-sm text-amber-200">
          <strong>Notice:</strong> This title is no longer available for purchase on the Steam store. Historical update records are preserved below.
        </div>
      )}

      {/* 1. Header Section: Steam Header Image + Title + Studio + Price + View on Steam (Spec 8.1.1) */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:p-7 mb-6">
        <div className="flex flex-col md:flex-row gap-6 items-start">
          <div className="w-full md:w-72 shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            <GameCover
              src={game.headerImage}
              alt={`${game.name} Steam header capsule`}
              width={460}
              height={215}
              className="aspect-[460/215] w-full object-cover"
            />
          </div>

          <div className="w-full flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-2">
              <span className="font-mono">Steam AppID #{game.appid}</span>
              <span>·</span>
              <span>Developer: {game.developers.join(", ") || "Unknown"}</span>
              <span>·</span>
              <span>Publisher: {game.publishers.join(", ") || "Self-published"}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-50 mb-3">
              {gameHeading(game)}
            </h1>

            {alertPilot.has(game.appid) && (
              <div id="updates" className="mb-5 scroll-mt-24">
                <dl className="mt-4 grid gap-3 rounded-xl bg-slate-950/50 p-4 grid-cols-2">
                  <div>
                    <dt className="text-xs text-slate-300">Last public build · UTC</dt>
                    <dd className="font-semibold text-emerald-300">
                      <a className="hover:underline" href={`https://api.steamcmd.net/v1/info/${game.appid}`}>
                        {game.lastBuildAt ? formatUtcDate(game.lastBuildAt) : "Not recorded"} ↗
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-300">Last developer post · UTC</dt>
                    <dd className="font-semibold text-sky-300">
                      <a className="hover:underline" href={`https://store.steampowered.com/news/app/${game.appid}`}>
                        {game.lastDevPostAt ? formatUtcDate(game.lastDevPostAt) : "Not recorded"} ↗
                      </a>
                    </dd>
                  </div>
                </dl>
                <p className="mt-2 text-sm text-slate-300">
                  Past 12 months · {game.posts12m} posts, {game.patches12m} classified as patch notes.
                  {game.status === "left_early_access" && ` Since 1.0 · ${game.post10Patches} recorded patch notes.`}
                  {game.lastBuildAt && game.lastDevPostAt && game.lastDevPostAt.slice(0, 10) > game.lastBuildAt.slice(0, 10)
                    ? " The latest post came after the last recorded public build."
                    : " Public builds can ship without a post."}
                  {game.status === "likely_abandoned" && " Private work may continue."}
                </p>
                {!game.delisted && <NewsletterForm key={game.appid} appid={game.appid} alert />}
              </div>
            )}

            <p className="text-sm text-slate-300 leading-relaxed mb-4">
              {introOverride?.paragraph ?? game.shortDescription}
            </p>
            {introOverride?.sources && introOverride.sources.length > 0 && (
              <p className="text-[11px] text-slate-400 mb-4">
                Sources:{" "}
                {introOverride.sources.map((s, i) => (
                  <span key={s.url}>
                    {i > 0 ? " · " : ""}
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-400 hover:underline"
                    >
                      {s.label}
                    </a>
                  </span>
                ))}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={`https://store.steampowered.com/app/${game.appid}/`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-white transition-colors"
              >
                {priceDisplay
                  ? `View on Steam Store (${priceDisplay})`
                  : "View on Steam Store"}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <a href="#embed-badge" className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-400 hover:text-emerald-300">
                <Code2 aria-hidden size={15} /> Embed badge
              </a>
              {genreTags.map((tag) => (
                <Link
                  key={tag}
                  href={`/genre/${tag.toLowerCase()}`}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300 capitalize"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <GrowthView event="game_view" appid={game.appid} />
      {/* 2. First-Screen Verdict Card + Status Badge (Spec 8.1.2 & GEO Direct Answer Box) */}
      <section
        aria-label="Abandonment Status Verdict"
        className={`rounded-2xl border p-5 sm:p-6 mb-6 ${statusMeta.badgeBg} ${statusMeta.badgeBorder}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-3">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge
              status={badgeStatus}
              size="lg"
              label={adjustedStatus.label}
            />
            <span className="font-mono text-xs sm:text-sm font-semibold text-slate-200 bg-slate-950/60 px-3 py-1 rounded-full border border-slate-800">
              Activity Score: {game.activityScore} / 100
            </span>
          </div>
          <div className="text-xs text-slate-400 font-mono space-y-1 text-right">
            <p>Last checked: {lastCheckedUtc} (UTC)</p>
            <Link
              href={`/report?appid=${game.appid}&game=${encodeURIComponent(game.name)}`}
              className="text-emerald-400 hover:underline"
            >
              Report a correction
            </Link>
            <Link
              href={`/developer/${game.appid}`}
              className="mt-2 flex w-fit items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-950/50 px-3 py-2 font-sans text-xs font-semibold text-slate-100 hover:border-emerald-400 sm:ml-auto"
            >
              <ShieldCheck size={15} aria-hidden /> I’m the developer
            </Link>
          </div>
        </div>

        {/* First paragraph conclusion sentence for Google Featured Snippet & AI Overview citation */}
        <p className="text-base sm:text-lg font-semibold text-slate-100 leading-snug">
          {adjustedStatus.activityScoreNote
            ? `${adjustedStatus.label}. Activity score ${game.activityScore}/100.`
            : game.verdictSummary}
        </p>

        {adjustedStatus.activityScoreNote && (
          <p className="mt-2.5 text-xs text-slate-300">
            {adjustedStatus.activityScoreNote}
          </p>
        )}

        {game.status === "likely_abandoned" && !adjustedStatus.activityScoreNote && (
          <p className="mt-2.5 text-xs text-rose-200/90 flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            Based on Steam activity only. Some developers post updates elsewhere.
          </p>
        )}

        {game.externalUpdatesUrl && (
          <p className="mt-2.5 text-xs text-emerald-300">
            Developer verified external updates channel:{" "}
            <a
              href={game.externalUpdatesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {game.externalUpdatesUrl}
            </a>
          </p>
        )}
      </section>

      {roadmap && (
        <section id="developer-statement" aria-label="Developer statement"
          className="mb-6 scroll-mt-24 rounded-2xl border border-emerald-500/30 bg-slate-900/60 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <ShieldCheck className="text-emerald-300" size={18} aria-hidden /> Developer statement
            </h2>
            <time className="text-xs text-slate-400" dateTime={roadmap.date.toISOString()}>{formatUtcDate(roadmap.date)}</time>
          </div>
          <blockquote dir="auto" className="my-4 whitespace-pre-wrap border-l-2 border-emerald-400 pl-4 text-base leading-relaxed text-slate-100 [overflow-wrap:anywhere]">{roadmap.text}</blockquote>
          <p className="text-xs leading-relaxed text-slate-400">
            Submitted by a verified representative of this game. This statement does not affect the activity score or status.
          </p>
        </section>
      )}

      {developerStatement && (
        <section
          aria-label="Steam announcement"
          className="rounded-2xl border border-sky-500/30 bg-sky-950/20 p-5 sm:p-6 mb-6"
        >
          <div className="flex items-center gap-2 mb-2">
            <MessageSquare className="h-4 w-4 text-sky-300" />
            <h2 className="text-base font-semibold text-slate-100">
              Developer statement on Steam
            </h2>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">
            &ldquo;{developerStatement.quote}&rdquo;{" "}
            <span className="text-slate-400">
              ({formatUtcDate(developerStatement.date)})
            </span>
          </p>
          <a
            href={developerStatement.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:underline"
          >
            Read &ldquo;{developerStatement.title}&rdquo; on Steam
            <ExternalLink className="h-3 w-3" />
          </a>
        </section>
      )}

      {/* 3. Key Metric Cards & Structured Entity Fact Sheet Table (Spec 8.1.3 + GEO Optimization) */}
      <section className="mb-8">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 mb-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              <span>{game.isEarlyAccess ? "In Early Access" : "EA Duration"}</span>
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-100">
              {formatDurationDays(game.eaDurationDays)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Since {formatUtcDate(game.eaStartDate)}
            </p>
            {(game.planned10TimingText || game.plannedEaDurationText) && (
              <p className="mt-1 text-[11px] text-sky-300/90">
                Dev plan:{" "}
                {game.planned10TimingText ??
                  (game.plannedEaDurationText
                    ? `~${game.plannedEaDurationText}`
                    : null)}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-violet-400" />
              <span>Current Players</span>
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-100">
              {game.currentPlayers != null
                ? game.currentPlayers.toLocaleString()
                : "—"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Steam concurrent (no key)
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <FileText className="h-3.5 w-3.5 text-emerald-400" />
              <span>Last Update</span>
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-100">
              {formatUtcDate(lastUpdateAt)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Patch or public build (lastShipAt)
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <MessageSquare className="h-3.5 w-3.5 text-sky-400" />
              <span>Last developer post</span>
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-100">
              {formatUtcDate(game.lastDevPostAt)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Community announcement feed
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-purple-400" />
              <span>Last Build Update</span>
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-100">
              {game.lastBuildAt ? formatUtcDate(game.lastBuildAt) : "Not recorded"}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              via steamcmd.net
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span>Updates (Last 12m)</span>
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-100">
              {game.patches12m} patches · {game.posts12m} posts
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Past 365 days
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span>Steam Reviews</span>
            </div>
            <p className="mt-1.5 text-sm font-bold text-slate-100">
              {getReviewLabel(game)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {game.totalReviews > 0 || game.reviewPercentPositive != null
                ? `${game.totalReviews.toLocaleString("en-US")} ${game.totalReviews === 1 ? "review" : "reviews"} across all languages`
                : "Awaiting Steam data"}
            </p>
          </div>
        </div>
      </section>

      {/* 4. "Why this status?" Signals & Dates Breakdown (Spec 8.1.4) */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 mb-8">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-base font-semibold text-slate-100">
            Why This Status? (Deterministic Signal Audit)
          </h2>
          <Link
            href="/methodology"
            className="text-xs text-emerald-400 hover:underline"
          >
            View full rule thresholds →
          </Link>
        </div>
        <ul className="space-y-2.5 text-sm text-slate-200">
          {game.reasons.map((r, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span>{r.label}</span>
                {r.date && (
                  <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-slate-300">
                    Signal Date: {r.date}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="text-base font-semibold text-slate-100">Update pace</h2>
        {snapshotDate && (
          <p className="text-xs text-slate-400">Data as of {formatUtcDate(snapshotDate.toISOString())}</p>
        )}
        <p className="mt-2 text-sm text-slate-300">
          {days === null
            ? `We have no recorded public update for ${game.name}.`
            : `${game.name} was last updated ${days} day${days === 1 ? "" : "s"} ago.`}{" "}
          {medianDays === null
            ? "There are no comparable update dates for this genre yet."
            : `The median time since the last update for other ${primaryGenre?.name} Early Access games is ${medianDays} day${medianDays === 1 ? "" : "s"}.`}
        </p>
        <h3 className="mt-5 text-xs font-medium uppercase tracking-wide text-slate-400">
          Steam patches in the last 12 months
        </h3>
        <dl className="mt-3 space-y-3 text-sm text-slate-200">
          {[
            { label: game.name, value: game.patches12m, color: "bg-emerald-400" },
            { label: `${primaryGenre?.name ?? "Genre"} median`, value: medianPatches, color: "bg-sky-400" },
          ].map(({ label, value, color }) => (
            <div key={color} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
              <dt>{label}</dt>
              <dd className="contents">
                <span className="font-semibold tabular-nums">{value ?? "Unavailable"}</span>
                <span aria-hidden="true" className="col-span-2 h-2 overflow-hidden rounded-full bg-slate-800">
                  <span className={`block h-full rounded-full ${color}`} style={{ width: `${100 * (value ?? 0) / patchScale}%` }} />
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 5. 36-Month Update Timeline Chart (Spec 8.1.5) */}
      <section className="mb-8">
        <UpdateTimelineChart
          bins={game.monthlyTimeline}
          gameName={game.name}
        />
      </section>

      {/* 6. Recent Developer Announcements (Up to 10 items, excerpt <=300 chars, link to Steam) (Spec 8.1.6) */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 mb-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Recent Official Developer Announcements
            </h2>
            <p className="text-xs text-slate-400">
              Filtered strictly to official Steam Community Announcements (feed_type = 1), excluding third-party press articles.
            </p>
          </div>
        </div>

        {announcements.length === 0 ? (
          <p className="text-sm text-slate-400 py-4">
            No developer announcements found in the `steam_community_announcements` feed.
          </p>
        ) : (
          <div className="divide-y divide-slate-800">
            {announcements.slice(0, 10).map((item) => (
              <article key={item.gid} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">
                      {formatUtcDate(item.date)}
                    </span>
                    {item.isPatch && (
                      <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                        Patchnotes
                      </span>
                    )}
                    {!item.isPatch && item.isPatchHeuristic && (
                      <span className="rounded bg-teal-500/15 border border-teal-500/30 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-teal-300">
                        Update / Changelog
                      </span>
                    )}
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:underline"
                  >
                    Read full post on Steam <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <h3 className="text-sm font-semibold text-slate-100 mb-1">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {item.excerpt}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 6b. Still being developed? (fairness / how-to-judge block) */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 mb-8">
        <h2 className="text-base font-semibold text-slate-100 mb-2">
          Is {game.name} still being developed?
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          {game.name}&rsquo;s last public Steam update was {formatUtcDate(lastUpdateAt)}.
          The developer&rsquo;s latest Steam post was on {formatUtcDate(game.lastDevPostAt)} (
          {latestPostKind}).
          {developerStatement
            ? ` The developer said "${developerStatement.quote}" on ${formatUtcDate(developerStatement.date)}.`
            : ""}{" "}
          To judge for yourself, see{" "}
          <Link
            href="/guides/how-to-tell-if-early-access-game-is-abandoned"
            className="text-emerald-400 hover:underline"
          >
            How to tell if an Early Access game is abandoned
          </Link>
          .
        </p>
      </section>

      {/* 7. Automated FAQ Section + FAQPage Schema (Spec 8.1.7) */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 mb-8">
        <div className="flex items-center gap-2 mb-4">
          <HelpCircle className="h-4 w-4 text-emerald-400" />
          <h2 className="text-base font-semibold text-slate-100">
            Frequently Asked Questions About {game.name}
          </h2>
        </div>
        <dl className="space-y-4 divide-y divide-slate-800/80">
          {faqs.map((faq, idx) => (
            <div key={idx} className="pt-4 first:pt-0">
              <dt className="text-sm font-semibold text-slate-100">
                {faq.question}
              </dt>
              <dd className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                {faq.answer}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 8. Similar Early Access Games That Are Still Active (Spec 8.1.8 & Section 12 Monetization safety) */}
      {similarActive.length > 0 && (
        <section className="mb-8">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-100">
              Active {primaryGenre?.name} Early Access games
            </h2>
            <p className="text-xs text-slate-400">
              Other active games in this genre, ranked by Steam review count.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {similarActive.map((sim) => (
              <GameCard key={sim.appid} game={sim} />
            ))}
          </div>
        </section>
      )}

      <EmbedBadge slug={game.slug} name={game.name} />

      <NewsletterForm appid={game.appid} gameSlug={game.slug} />

      {/* 9. Disclaimer & Developer Correction Callout (Spec 8.1.9) */}
      <section className="rounded-xl border border-slate-800/80 bg-slate-950 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
        <p>
          Status is calculated automatically from public Steam data (Community Announcements &amp; Steam PICS depot timestamps).
        </p>
        <Link
          href={`/report?appid=${game.appid}&game=${encodeURIComponent(game.name)}`}
          className="inline-flex items-center gap-1.5 shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 transition-colors"
        >
          <Flag className="h-3.5 w-3.5 text-emerald-400" />
          Developer? Report incorrect data
        </Link>
      </section>
    </div>
  );
}
