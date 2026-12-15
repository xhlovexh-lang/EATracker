import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { DeveloperForms } from "../../../components/developer-forms";
import { loadCatalog } from "../../../lib/repository";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Developer verification",
  robots: { index: false, follow: false },
};

export default async function DeveloperPage({ params }: { params: Promise<{ appid: string }> }) {
  const { appid } = await params;
  if (!/^[1-9]\d{0,9}$/.test(appid)) notFound();
  const game = (await loadCatalog()).games.find(g => g.appid === Number(appid));
  if (!game) notFound();

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-10">
      <Link href={`/game/${game.slug}`} className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-emerald-300">
        <ArrowLeft size={16} aria-hidden /> Back to game
      </Link>
      <header>
        <div className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-emerald-300">
          <ShieldCheck size={17} aria-hidden /> Developer verification · AppID {game.appid}
        </div>
        <h1 className="break-words text-3xl font-bold">{game.name}</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Tell players what your team is working on. We verify your connection to the game before
          you can publish. Your statement does not affect the Steam activity score or status.
        </p>
      </header>
      <DeveloperForms appid={game.appid} />
      <p className="text-sm text-slate-400">Just need a data correction?{" "}
        <Link className="text-emerald-300 hover:underline" href={`/report?appid=${game.appid}&game=${encodeURIComponent(game.name)}`}>Report an issue</Link>
      </p>
    </div>
  );
}
