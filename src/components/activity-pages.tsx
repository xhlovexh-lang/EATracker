import Link from "next/link";
import { notFound } from "next/navigation";
import { feeds, feedKeys, MIN_WEEK_EVENTS, weeklyKinds, weekStart, type Feed } from "../lib/event-index";
import { loadEvents } from "../lib/event-repository";
import { buildItemListJsonLd, pageUrls, SITE_URL } from "../lib/seo";
import { formatUtcDate } from "../lib/status-engine";
import { GameCard } from "./game-card";

export function ActivityLinks() {
  return (
    <nav aria-label="Early Access activity" className="mb-8 flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-sm">
      <Link href="/this-week" className="mr-2 font-semibold text-emerald-300 hover:underline">This week in Early Access →</Link>
      {feedKeys.map((key) => (
        <Link key={key} href={feeds[key].path} className="rounded-lg bg-slate-800 px-3 py-2 text-slate-200 hover:bg-slate-700">
          {feeds[key].label}
        </Link>
      ))}
    </nav>
  );
}

export async function feedMetadata(key: Feed) {
  const { title, description, path } = feeds[key];
  const { recent } = await loadEvents();
  return { title, description, ...pageUrls(path), robots: { index: recent[key].size > 0, follow: true } };
}

export async function ActivityFeed({ feed }: { feed: Feed }) {
  const { recent } = await loadEvents();
  const { title, description, path, days } = feeds[feed];
  const entries = [...recent[feed].values()];
  const schema = buildItemListJsonLd({
    title, description, url: SITE_URL + path, games: entries.map(({ game }) => game),
  });
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <p className="font-mono text-xs uppercase tracking-wider text-emerald-400">
        Past {days} days · {entries.length} {entries.length === 1 ? "game" : "games"}
      </p>
      <h1 className="my-3 text-3xl font-bold text-slate-50">{title}</h1>
      <p className="mb-6 max-w-3xl text-slate-300">
        {description} Dates are in UTC. Cards show current status.
        {feed === "left_ea" && <Link href="/left-early-access" className="ml-2 text-sky-300 hover:underline">All graduations →</Link>}
      </p>
      <ActivityLinks />
      {!entries.length && <p className="text-slate-400">No matching events have been recorded in this period.</p>}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {entries.map(({ game, occurredAt, kind }) => (
          <div key={game.appid}>
            <div className="mb-2 text-sm text-sky-300">
              <time dateTime={occurredAt.toISOString()}>{formatUtcDate(occurredAt)}</time>
              {kind === "left_ea" && ` · ${game.post10Patches} patches since release`}
              {kind === "revived" && " · Renewed activity"}
            </div>
            <GameCard game={game} />
          </div>
        ))}
      </div>
    </div>
  );
}

async function weeklyReport(requested?: string) {
  const { weeks, current } = await loadEvents();
  const week = requested ?? current;
  const start = weekStart(week);
  if (!start || week > current) notFound();
  const entries = weeks.get(week) ?? [];
  const end = new Date(start.getTime() + 6 * 86400_000);
  const range = `${formatUtcDate(start)} – ${formatUtcDate(end)}`;
  return { weeks, current, week, range, entries };
}

export async function weekMetadata(requested?: string) {
  const { week, current, range, entries } = await weeklyReport(requested);
  return {
    title: `Steam Early Access weekly changes · ${week.toUpperCase()}`,
    description: `Games leaving Early Access, stalling or showing renewed Steam activity during ${range}.`,
    robots: { index: entries.length >= MIN_WEEK_EVENTS, follow: true },
    ...pageUrls(week === current ? "/this-week" : `/this-week/${week}`),
  };
}

const colors = { left_ea: "text-sky-300", went_stalled: "text-amber-300", revived: "text-emerald-300" };

export async function WeeklyActivity({ requested }: { requested?: string }) {
  const { current, week, range, entries, weeks } = await weeklyReport(requested);
  const archive = [...weeks.keys()].filter((id) => id !== current);
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">Steam activity · {week}</p>
      <h1 className="my-3 text-3xl font-bold text-slate-50 sm:text-4xl">
        {week === current ? "This week in Early Access" : `Early Access weekly archive · ${week.toUpperCase()}`}
      </h1>
      <p className="text-sm text-slate-300">{range} UTC · {entries.length} recorded {entries.length === 1 ? "change" : "changes"}</p>
      <p className="my-4 text-sm text-slate-400">
        Dates show when we recorded a status change or a known Steam release date. A pause in public updates does not confirm development has stopped.
        <Link className="ml-2 text-sky-300 hover:underline" href="/methodology">How we classify activity</Link>
      </p>
      <ActivityLinks />
      <div className="grid gap-4 md:grid-cols-3">
        {weeklyKinds.map((kind) => {
          const group = entries.filter((entry) => entry.kind === kind);
          return (
            <section key={kind} className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
              <h2 className={`flex justify-between gap-2 font-semibold ${colors[kind]}`}>
                {feeds[kind].label}<span className="font-mono">{group.length}</span>
              </h2>
              {!group.length && <p className="mt-4 text-sm text-slate-400">No events recorded this week.</p>}
              <ul className="mt-3 divide-y divide-slate-800">
                {group.map(({ game, occurredAt }, index) => (
                  <li key={index} className="py-3">
                    <Link href={`/game/${game.slug}`} className="text-sm font-medium text-slate-100 hover:underline">{game.name}</Link>
                    <time dateTime={occurredAt.toISOString()} className="mt-1 block text-xs text-slate-400">{formatUtcDate(occurredAt)}</time>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <nav aria-label="Weekly archive" className="mt-8 flex flex-wrap items-center gap-4 text-sm text-sky-300">
        <Link href={`/this-week/${week}`} className="underline">Permanent link for {week}</Link>
        {archive.filter((id) => id !== week).map((id) => (
          <Link key={id} href={`/this-week/${id}`} className="hover:underline">{id.toUpperCase()}</Link>
        ))}
      </nav>
    </div>
  );
}
