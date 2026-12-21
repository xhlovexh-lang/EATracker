import type { Metadata } from "next";
import Link from "next/link";
import { pageUrls } from "../../lib/seo";

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Contact EA Tracker for developer data corrections, press inquiries, or questions.",
  ...pageUrls("/contact"),
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 space-y-5 text-sm text-slate-300 leading-relaxed">
      <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-50">
        Contact EA Tracker
      </h1>
      <p>Looking for a game? <Link href="/" className="text-emerald-300 underline">Search Steam titles</Link> or follow the <Link href="/this-week" className="text-emerald-300 underline">free weekly recap</Link>.</p>
      <p>Developers can <Link href="/report" className="text-emerald-300 underline">report a correction</Link> for free or claim their game from its detail page.</p>
      <p>For press and editorial inquiries, <Link href="/for-creators" className="text-emerald-300 underline">visit For creators</Link> to read a sample and contact us. For dataset citations, see our <Link href="/research" className="text-emerald-300 underline">public research</Link>.</p>
    </div>
  );
}
