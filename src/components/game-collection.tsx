import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type Collection, patchMonths } from "../lib/collections";
import { buildItemListJsonLd, SITE_URL } from "../lib/seo";
import { formatUtcDate } from "../lib/status-engine";

export function collectionMetadata(item?: Collection): Metadata {
  if (!item?.games.length) return { robots: { index: false, follow: true } };
  return {
    title: item.title,
    description: item.rule,
    robots: { index: item.indexable, follow: true },
    alternates: { canonical: SITE_URL + item.path },
    openGraph: { title: item.title, description: item.rule, url: SITE_URL + item.path },
  };
}

export function GameCollection({ item, genre }: {
  item?: Collection;
  genre?: { name: string; slug: string };
}) {
  if (!item?.games.length) notFound();
  const { games, title, path, rule } = item;
  const displayed = games.slice(0, 50);
  const counts = games.map((g) => g.patches12m).sort((a, b) => a - b);
  const middle = Math.floor(counts.length / 2);
  const median = (counts[middle]! + counts[Math.floor((counts.length - 1) / 2)]!) / 2;
  const schema = buildItemListJsonLd({ title, description: rule, url: SITE_URL + path, games: displayed });
  return (
    <article className="mx-auto max-w-5xl px-4 py-10">
      <script type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <Link href={genre ? `/genre/${genre.slug}` : "/"} className="text-sm text-emerald-400 hover:underline">
        ← {genre?.name ?? "EA Tracker"}
      </Link>
      <h1 className="mt-4 text-3xl font-bold text-slate-50">{title}</h1>
      <p className="mt-3 max-w-3xl text-slate-300">{rule}</p>
      <dl className="my-7 grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        {[
          ["Matching games", games.length],
          ["Median patches in 12 months", median],
          ["No patches in 12 months", counts.filter((n) => n === 0).length],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-slate-400">{label}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-emerald-300">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mb-4 text-sm text-slate-400">
        Showing {displayed.length} of {games.length} qualifying games. We include current
        Early Access titles with dated activity and enough evidence for a public listing.
        Delisted and adult titles are excluded.
        Activity includes developer posts and public builds. The monthly bars count months
        with patch notes only, oldest first. Missing history can lower the counts.{" "}
        <Link className="text-emerald-400 underline" href="/methodology">How we track updates</Link>
      </p>
      <ol className="divide-y divide-slate-800 border-y border-slate-800">
        {displayed.map((game, i) => (
          <li key={game.appid} className="grid gap-3 py-4 sm:grid-cols-[1fr_12rem_9rem] sm:items-center">
            <div>
              <Link href={`/game/${game.slug}`} className="font-semibold text-slate-100 hover:text-emerald-300">
                <span className="mr-3 text-slate-500">{i + 1}</span>{game.name}
              </Link>
              <p className="mt-1 text-xs text-slate-400">Last activity {formatUtcDate(game.lastActivityAt)}</p>
            </div>
            <div>
              <div className="flex gap-1" aria-hidden="true">
                {game.monthlyTimeline.slice(-12).map((bin) => (
                  <span key={bin.month} title={`${bin.label} · ${bin.patches} patches`}
                    className={`h-3 w-2 rounded-sm ${bin.patches ? "bg-emerald-400" : "bg-slate-800"}`} />
                ))}
              </div>
              <p className="mt-1 text-xs text-slate-400">{patchMonths(game)} months with patches</p>
              <p className="text-xs text-slate-400">{game.patches12m} patches in 12 months</p>
            </div>
            <div className="text-sm tabular-nums text-slate-200 sm:text-right">
              {game.reviewPercentPositive == null ? "Rating unavailable" : `${game.reviewPercentPositive}% positive`}
              <p className="text-xs text-slate-400">{game.totalReviews.toLocaleString("en-US")} reviews</p>
            </div>
          </li>
        ))}
      </ol>
    </article>
  );
}
