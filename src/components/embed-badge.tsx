"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Code2, Copy, ExternalLink } from "lucide-react";
import Link from "next/link";
import { badgeLinks } from "../lib/embed";

export function EmbedBadge({ slug, name }: { slug: string; name: string }) {
  const { page, codes } = badgeLinks(slug);
  const preview = `/badge/${encodeURIComponent(slug)}.svg`;
  const [copied, setCopied] = useState("");
  const [manual, setManual] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (manual) field.current?.select();
  }, [manual]);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(""), 2500);
    return () => clearTimeout(id);
  }, [copied]);

  async function copy(format: string, code: string) {
    setCopied("");
    try {
      await navigator.clipboard.writeText(code);
      setManual("");
      setCopied(format);
    } catch {
      setManual(code);
      field.current?.select();
    }
  }

  return (
    <section id="embed-badge" aria-labelledby="embed-heading" className="mb-8 scroll-mt-24 rounded-xl border border-slate-800 bg-slate-900/60 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="embed-heading" className="flex items-center gap-2 font-semibold text-slate-100">
          <Code2 className="h-5 w-5 text-emerald-400" aria-hidden /> Embed a status badge
        </h2>
        <a href={preview} className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-emerald-300">
          Open SVG <ExternalLink aria-hidden size={13} />
        </a>
      </div>
      <p className="mt-2 text-sm text-slate-400">
        Share the latest Steam activity for {name}. The badge links back to this page and may take up to six hours to refresh.
      </p>
      <div className="my-4 flex min-h-24 items-center justify-center rounded-lg border border-slate-800 bg-slate-950/70 px-3"
        style={{ backgroundImage: "radial-gradient(#1e293b 1px, transparent 1px)", backgroundSize: "14px 14px" }}>
        <a href={page} className="max-w-full">
          <img src={preview} alt={`Steam Early Access status for ${name}`} loading="lazy" className="max-h-[30px] max-w-full" />
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {Object.entries(codes).map(([format, code]) => (
          <button type="button" key={format} onClick={() => copy(format, code)}
            aria-label={`Copy ${format} badge code`}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-semibold hover:border-emerald-500 hover:text-emerald-300 focus-visible:outline-emerald-300">
            {copied === format ? <Check aria-hidden size={15} className="text-emerald-300" /> : <Copy aria-hidden size={15} />}
            {copied === format ? "Copied!" : `Copy ${format}`}
          </button>
        ))}
        <Link href="/methodology#badges" className="ml-auto py-2 text-xs text-emerald-300 hover:underline">Where to use it →</Link>
      </div>
      <span role="status" className="sr-only">{copied && `${copied} copied`}</span>
      {manual && <label className="mt-3 block text-sm text-slate-300">
        Clipboard unavailable. Copy the selected code manually.
        <textarea ref={field} value={manual} readOnly onFocus={e => e.target.select()}
          className="mt-2 block w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs" rows={4} />
      </label>}
    </section>
  );
}
