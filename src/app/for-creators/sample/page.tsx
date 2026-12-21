import { loadCatalog } from "../../../lib/repository";
import Link from "next/link";
import { GrowthView } from "../../../components/growth-events";
import { pageUrls } from "../../../lib/seo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sample creator brief · December 14–20, 2026", ...pageUrls("/for-creators/sample") };

const leads = [
  ["Rolled Out!", 873270, "A build with release notes",
    "A public build and a developer explanation appeared together. Pick one change from the notes and test it against the previous version.",
    "Do the notes describe the public branch, and can players reproduce the change?"],
  ["Spaceflight Simulator", 1718870, "A quiet release",
    "A new public build appeared without a matching post in the records reviewed. Look for what players noticed before calling it a content update.",
    "Did the studio publish notes elsewhere, or was this maintenance?"],
  ["Lords of the Void", 3431770, "The studio speaks again",
    "A developer post brought the game back into the weekly activity list. Compare the message with the last playable build.",
    "What can players try today, and what remains on the roadmap?"],
] as const;

export default async function Sample() {
  const { games } = await loadCatalog();
  const slugs = new Map(games.map(game => [game.appid, game.slug]));
  return (
    <article className="mx-auto max-w-3xl space-y-6 px-5 py-12 text-slate-300">
      <GrowthView event="creator_sample_view" />
      <Link href="/this-week/2026-w51" className="text-sm font-semibold text-emerald-300 hover:underline">Weekly archive · December 14–20, 2026 ↗</Link>
      <h1 className="text-4xl font-bold tracking-tight text-white">Three signs of life. Two public builds.</h1>
      <p>Sample brief based on that week’s records. The linked game histories continue to change.</p>
      {leads.map(([name, appid, title, angle, check], index) => (
        <section key={appid} className="space-y-2 border-t border-slate-700 pt-5">
          <p className="font-mono text-sm text-emerald-300">0{index + 1} / {name}</p>
          <h2 className="text-xl font-bold text-white">{title}</h2>
          <p>{angle}</p>
          <p><strong className="text-slate-100">Verify before publishing. </strong>{check}</p>
          <div className="flex flex-wrap gap-4 text-sm text-emerald-300">
            {slugs.has(appid) && <Link className="hover:underline" href={`/game/${slugs.get(appid)}`}>Check {name} history →</Link>}
            <a className="hover:underline" href={`https://store.steampowered.com/news/app/${appid}`}>Steam announcements ↗</a>
            <a className="hover:underline" href={`https://store.steampowered.com/app/${appid}/`}>Steam store ↗</a>
          </div>
        </section>
      ))}
      <Link href="/for-creators#request" className="inline-block rounded-lg bg-emerald-300 px-5 py-3 font-bold text-slate-950">Request a fresh issue · $39</Link>
    </article>
  );
}
