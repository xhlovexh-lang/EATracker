import Link from "next/link";
import { ArrowUpRight, Download } from "lucide-react";
import { pageUrls } from "../../lib/seo";
import data from "../../../public/research/2026/report.json";

export const metadata = {
  title: "Steam Early Access research and datasets",
  description:
    "Explore annual EA Tracker studies of Steam update gaps and time to full release. Download the underlying data.",
  ...pageUrls("/research"),
};

export default function Research() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-16 text-slate-300">
      <p className="font-mono text-xs tracking-widest text-emerald-300">
        EA TRACKER / OPEN DATA
      </p>
      <h1 className="my-5 text-4xl font-bold text-white">
        Early Access research
      </h1>
      <p className="max-w-2xl leading-7">
        Each study preserves the games, dates and measurements used in its
        charts. For the latest numbers, visit{" "}
        <Link className="text-emerald-300 underline" href="/stats">
          live statistics
        </Link>
        .
      </p>
      <article className="mt-10 rounded-2xl border border-slate-800 bg-slate-900/60 p-7">
        <p className="text-sm text-slate-400">
          {data.date} · {data.tracked.toLocaleString("en-US")} tracked games
        </p>
        <h2 className="my-4 text-2xl font-bold text-white">
          <Link
            className="hover:text-emerald-300"
            href="/research/early-access-abandonment-2026"
          >
            2026 · How long do Early Access games go quiet?{" "}
            <ArrowUpRight className="inline" />
          </Link>
        </h2>
        <p>
          Compare gaps in public updates by review count, price and genre.
          Follow entry years through their first three anniversaries and explore
          how long recorded releases took.
        </p>
        <a
          className="mt-6 inline-flex items-center gap-2 text-emerald-300"
          download
          href="/research/2026/games.csv"
        >
          <Download size={16} /> Download game data (CSV)
        </a>
      </article>
    </div>
  );
}
