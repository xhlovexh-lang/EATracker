import Link from "next/link";
import { Download } from "lucide-react";
import { pageUrls } from "../../../lib/seo";
import data from "../../../../public/research/2026/report.json";

export const metadata = {
  title: "Steam Early Access Abandonment Report 2026",
  description:
    "Measure gaps in public Steam updates, compare entry years and explore time to full release with downloadable game data.",
  ...pageUrls("/research/early-access-abandonment-2026"),
};

const pct = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(1) + "%" : "—";
const fmt = (n: number) => n.toLocaleString("en-US");
const heading = "mb-3 mt-14 text-2xl font-bold tracking-tight text-white";
const subtle = "text-sm leading-6 text-slate-400";
const colors = ["#34d399", "#fbbf24", "#64748b", "#818cf8"];

function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: typeof data.price;
}) {
  return (
    <section className="mt-6 rounded-xl border border-slate-800 bg-slate-900/50 p-5">
      <h3 className="mb-5 font-semibold text-white">{title}</h3>
      <ul className="space-y-4">
        {rows.map((r) => (
          <li key={r.label}>
            <div className="flex justify-between gap-2 text-sm tabular-nums">
              <span>{r.label}</span>
              <span className="whitespace-nowrap text-slate-400">
                {r.older} / {r.measured}{" "}
                <b className="inline-block w-14 text-right text-amber-300">
                  {pct(r.older, r.measured)}
                </b>
              </span>
            </div>
            <svg
              aria-hidden="true"
              className="mt-2 h-1.5 w-full rounded bg-slate-800"
            >
              <rect
                width={pct(r.older, r.measured)}
                height="100%"
                fill={colors[1]}
              />
            </svg>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Cohorts() {
  return (
    <>
      <h2 className={heading}>What was visible at each anniversary?</h2>
      <p>
        Each row follows games that entered Early Access in the same year. Each
        bar shows the records available by that anniversary. The line at right
        tracks the share still in Early Access among games old enough to reach
        all three dates.
      </p>
      <ul className="my-5 flex flex-wrap gap-x-5 gap-y-2 text-xs">
        {[
          "Signal within 180 days",
          "Older signal only",
          "No record",
          "Exited EA",
        ].map((label, i) => (
          <li key={label}>
            <span
              style={{ background: colors[i] }}
              className="mr-2 inline-block size-2.5 rounded-sm"
            />
            {label}
          </li>
        ))}
      </ul>
      <table className="w-full table-fixed text-center text-xs tabular-nums">
        <thead>
          <tr>
            <th className="w-12 text-left">Entry</th>
            <th>Year 1</th>
            <th>Year 2</th>
            <th>Year 3</th>
            <th>In EA</th>
          </tr>
        </thead>
        <tbody>
          {data.cohorts.map(({ year, points }) => {
            const line = data.curves.find((c) => c.year === year);
            return (
              <tr key={year} className="border-b border-slate-800">
                <th scope="row" className="text-left">
                  {year}
                </th>
                {points.map((p, i) => (
                  <td key={i} className="px-1 py-3 sm:px-3">
                    {p.total ? (
                      <>
                        <svg
                          className="mb-1 h-3 w-full rounded-sm"
                          aria-hidden="true"
                        >
                          {[p.recent, p.older, p.unknown, p.exited].map(
                            (n, j, a) => (
                              <rect
                                key={j}
                                x={
                                  (100 *
                                    a.slice(0, j).reduce((x, y) => x + y, 0)) /
                                    p.total +
                                  "%"
                                }
                                width={(100 * n) / p.total + "%"}
                                height="100%"
                                fill={colors[j]}
                              />
                            ),
                          )}
                        </svg>
                        <span
                          className="text-[10px] text-slate-400 sm:text-xs"
                          aria-label={
                            p.recent +
                            " recent, " +
                            p.older +
                            " older, " +
                            p.unknown +
                            " unknown, " +
                            p.exited +
                            " exited"
                          }
                        >
                          {[p.recent, p.older, p.unknown, p.exited].join("·")}
                        </span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                ))}
                <td>
                  {line ? (
                    <>
                      <svg
                        viewBox="0 0 100 26"
                        className="mx-auto h-6 w-full max-w-28"
                        role="img"
                        aria-label={line.remaining
                          .map((n) => pct(n, line.total))
                          .join(", ")}
                      >
                        <path d="M2 2H98V24H2Z" fill="#1e293b" />
                        <polyline
                          points={line.remaining
                            .map((n, i) =>
                              [2 + i * 32, 24 - (22 * n) / line.total].join(
                                ",",
                              ),
                            )
                            .join(" ")}
                          stroke="#6ee7b7"
                          strokeWidth="2"
                          fill="none"
                        />
                      </svg>
                      <span className="text-[10px] text-emerald-300 sm:text-xs">
                        {pct(line.remaining[3], line.total)}
                      </span>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className={subtle + " mt-4"}>
        Counts under bars follow the legend order. A dash means no eligible
        games. Lines run from entry to year three on a 0–100% scale, with the
        final share shown below. Older announcements may be missing from Steam
        feeds. Read small cohorts cautiously. The tracker mainly discovers games
        still in Early Access, so these curves overrepresent long stays and
        cannot estimate Steam-wide graduation odds.
      </p>
    </>
  );
}

export default function Report() {
  const [q1, median, q3] = data.quartiles;
  const low = data.reviews.find((r) => r.label === "0–99");
  const high = data.reviews.find((r) => r.label === "1,000–9,999");
  return (
    <article className="mx-auto max-w-4xl px-4 py-10 leading-7 text-slate-300 sm:px-8">
      <Link
        href="/research"
        className="font-mono text-xs tracking-widest text-emerald-300"
      >
        ← RESEARCH / 2026
      </Link>
      <h1 className="my-5 max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-5xl">
        How long do Early Access games go quiet?
      </h1>
      <p>
        Steam Early Access update study · {data.date} UTC · {fmt(data.tracked)}{" "}
        tracked games
      </p>
      <div className="my-8 rounded-2xl border border-slate-700 bg-slate-900/60 p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-x-7 gap-y-3">
          <strong className="text-6xl tracking-tight text-amber-300">
            {pct(data.older, data.measured)}
          </strong>
          <p className="max-w-md flex-1 basis-64 text-lg text-white">
            {data.older} of {fmt(data.measured)} games with dated activity had
            gone more than 180 days without a recorded public Steam update.
          </p>
        </div>
        <div className="mt-6 flex h-4 overflow-hidden rounded-md bg-emerald-400">
          <div
            className="bg-amber-300"
            style={{ width: pct(data.older, data.measured) }}
          />
        </div>
        <div className="mt-2 flex justify-between text-sm">
          <span className="text-amber-300">{data.older} longer gaps</span>
          <span className="text-emerald-300">
            {data.measured - data.older} recent
          </span>
        </div>
        <p className={subtle + " mt-5"}>
          Of {fmt(data.current)} games still in Early Access, {data.unknown}{" "}
          lacked a dated signal since entry. We excluded them from the rate. A
          gap alone cannot establish whether development has stopped.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-5 text-sm text-emerald-300">
        <a
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-300 px-4 py-2 font-semibold text-slate-950"
          download
          href="/research/2026/games.csv"
        >
          <Download size={16} /> Game data (CSV)
        </a>
        <a download href="/research/2026/report.json">
          Chart data (JSON)
        </a>
        <a download href="/research/2026/sample.json">
          Source snapshot
        </a>
        <a href="#methods">Methods ↓</a>
      </div>
      <h2 className={heading}>Where were longer gaps most common?</h2>
      {low && high && (
        <p className="mb-3">
          Among games with fewer than 100 reviews,{" "}
          {pct(low.older, low.measured)} had a gap over 180 days. Among those
          with 1,000 to 9,999 reviews, the share was{" "}
          {pct(high.older, high.measured)}. Game age and visibility may
          influence both measures.
        </p>
      )}
      <p>
        Each bar compares games with a gap over 180 days against all games with
        dated activity in that group. Prices and review counts reflect the
        snapshot. A game can appear in several genres.
      </p>
      <div className="grid items-start gap-x-5 md:grid-cols-2">
        <div>
          <Breakdown title="Steam reviews" rows={data.reviews} />
          <Breakdown title="Price in USD" rows={data.price} />
        </div>
        <Breakdown
          title="Genres with at least 20 measured games"
          rows={data.genre.filter((g) => g.measured >= 20)}
        />
      </div>
      <Cohorts />
      <h2 className={heading}>How long did full release take?</h2>
      <p>
        We recorded {data.tracked - data.current} exits. Of these,{" "}
        {data.durations} had an exit date strictly after entry. These durations
        describe observed exits only. Games still waiting for release contribute
        no duration.
      </p>
      <dl className="my-6 grid grid-cols-3 divide-x divide-slate-700 rounded-xl bg-slate-900 py-5 text-center">
        {[q1, median, q3].map((v, i) => (
          <div key={i}>
            <dt className={subtle}>
              {["25th percentile", "Median", "75th percentile"][i]}
            </dt>
            <dd className="mt-2 text-lg font-bold text-emerald-300 sm:text-2xl">
              {v} days
            </dd>
          </div>
        ))}
      </dl>
      <h2 id="methods" className={heading + " scroll-mt-24"}>
        Methods and limitations
      </h2>
      <div className="space-y-4">
        <p>
          This snapshot covers only EA Tracker’s catalog, excluding delisted and
          adult titles. Discovery favors current Early Access listings. The
          sample does not represent every game on Steam.
        </p>
        <p>
          We use UTC calendar days and count recorded Steam announcements and
          public builds from entry onward. A post can describe future work.
          Missing records, off-platform updates and polling delays can all
          lengthen apparent gaps. These measurements are separate from the{" "}
          <Link className="text-emerald-300 underline" href="/methodology">
            live status rules
          </Link>
          .
        </p>
        <p>
          Entry dates come from stored release metadata. Exit dates can reflect
          the day a store change was detected. At each anniversary we count
          exits first, then classify the latest signal on or before that date.
          Unreached anniversaries and invalid date pairs are omitted. Duration
          quartiles use linear interpolation between sorted day counts.
        </p>
        <p className={subtle}>
          Suggested citation · EA Tracker, Steam Early Access Abandonment Report
          2026, snapshot {data.date}. Use the Steam AppID in the CSV to identify
          each title.
        </p>
      </div>
    </article>
  );
}
