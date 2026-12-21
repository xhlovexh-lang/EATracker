import Link from "next/link";
import { CreatorInquiry } from "../../components/creator-inquiry";
import { pageUrls } from "../../lib/seo";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Steam story leads for creators",
  description: "Three researched Steam Early Access leads for your next video, podcast or newsletter. Read a free sample.",
  ...pageUrls("/for-creators"),
};

export default function Creators() {
  const next = new Date();
  next.setUTCDate(next.getUTCDate() + ((8 - next.getUTCDay()) % 7 || 7));
  const date = next.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  return (
    <div className="mx-auto grid max-w-5xl items-start gap-10 px-5 py-12 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-6">
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">EA Tracker / For creators</p>
        <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">Three Steam stories for your next issue</h1>
        <p className="text-lg leading-relaxed text-slate-300">We compare public builds with developer posts. Each English brief gives you three angles, evidence links and questions to check before you publish.</p>
        <Link className="inline-block font-semibold text-emerald-300 hover:underline" href="/for-creators/sample">Read the free sample →</Link>
        <dl className="divide-y divide-slate-800 border-y border-slate-800 text-slate-200">
          <div className="flex justify-between gap-3 py-4"><dt>One issue · 3 fresh leads</dt><dd className="font-bold">$39</dd></div>
          <div className="flex justify-between gap-3 py-4"><dt>Monthly · 4 issues</dt><dd className="font-bold">$99/month</dd></div>
        </dl>
        <p className="text-sm leading-relaxed text-slate-400">Prices in USD. Readers get the same brief. Coverage is non-exclusive. Public tracking, corrections and the <Link href="/this-week" className="underline">weekly recap</Link> stay free. Payments never affect ratings or rankings.</p>
      </div>
      <section id="request" className="rounded-2xl border border-slate-700 bg-slate-900 p-6">
        <h2 className="text-xl font-bold text-white">Request a brief</h2>
        <p className="mb-5 mt-2 text-sm text-slate-300">Proposed delivery · {date} (UTC). We aim to confirm availability by email within one business day.</p>
        <CreatorInquiry />
      </section>
    </div>
  );
}
