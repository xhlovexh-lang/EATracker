"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Mail, Send } from "lucide-react";
import Link from "next/link";

const field = "mt-2 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-base font-normal text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none";
const box = "space-y-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 text-sm sm:p-7";
const button = "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 font-semibold text-slate-950 hover:bg-emerald-300 disabled:opacity-60";

export function DeveloperForms({ appid }: { appid: number }) {
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [slug, setSlug] = useState("");
  const [error, setError] = useState({ form: "", message: "" });
  const [text, setText] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>, form: "claim" | "publish") {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError({ form: "", message: "" });
    try {
      const claim = form === "claim";
      const res = await fetch(claim ? "/api/report" : "/api/developer-statement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(claim ? {
          appid, kind: "developer_claim", url: data.get("proof"),
          email: data.get("email"), message: data.get("role"),
        } : { appid, code: data.get("code"), statement: text }),
      });
      const result = await res.json();
      if (!res.ok) setError({ form, message: result.error || "Please check your submission." });
      else if (claim) setSubmitted(true);
      else setSlug(result.slug);
    } catch {
      setError({ form, message: "Could not reach EA Tracker. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {submitted ? (
        <div className={box} role="status">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-emerald-300"><CheckCircle2 size={20} /> Request received</h2>
          <p>Your details stay private. If we verify your role, we’ll send a publishing code to your work email.</p>
        </div>
      ) : (
        <form className={box} onSubmit={e => submit(e, "claim")} method="post">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Claim this game</h2>
            <a className="text-emerald-300 hover:underline" href="#publish">Already have a code? ↓</a>
          </div>
          <label className="block font-medium">Work email
            <input className={field} name="email" type="email" autoComplete="email" required maxLength={254} placeholder="name@studio.com" />
          </label>
          <label className="block font-medium">Official website or Steam announcement
            <input className={field} name="proof" type="url" required pattern="https://.+" maxLength={2048} placeholder="https://…" />
            <span className="mt-2 block text-xs font-normal text-slate-400">Link to a public page that helps us verify your role and work email.</span>
          </label>
          <label className="block font-medium">Your role on the team
            <textarea className={field} name="role" required minLength={5} maxLength={2000} rows={3} placeholder="How can we confirm you represent this game?" />
          </label>
          <p className="text-xs leading-relaxed text-slate-400">We review these details privately. Never include passwords or Steam keys.{" "}
            <Link className="underline" href="/privacy">Privacy policy</Link>
          </p>
          {error.form === "claim" && <p role="alert" className="text-rose-300">{error.message}</p>}
          <button className={button} disabled={busy}><Mail size={16} aria-hidden /> Submit for review</button>
        </form>
      )}
      <section id="publish" className={box + " scroll-mt-24"}>
        {slug ? (
          <div role="status">
            <h2 className="mb-2 text-lg font-semibold">Statement published</h2>
            <a href={`/game/${slug}#developer-statement`} className="text-emerald-300 hover:underline">View it on the game page →</a>
          </div>
        ) : (
          <form className="space-y-5" onSubmit={e => submit(e, "publish")} method="post">
            <h2 className="text-lg font-semibold">Publish a roadmap statement</h2>
            <label className="block font-medium">One-time code from your approval email
              <input className={field} name="code" type="password" autoComplete="one-time-code" required spellCheck={false} />
            </label>
            <label className="block font-medium">Public statement
              <textarea className={field} required rows={5} maxLength={2000} value={text} onChange={e => setText(e.target.value)} placeholder="What’s coming next for players?" />
              <span className="mt-1 block text-right text-xs text-slate-400">{text.length} / 2,000</span>
            </label>
            <p className="text-sm leading-relaxed text-slate-300">Your exact words will be visible to everyone as plain text and replace any previous statement. Codes expire after seven days. Use the review form above to request a new code.</p>
            {error.form === "publish" && <p role="alert" className="text-rose-300">{error.message}</p>}
            <button className={button} disabled={busy || !text.trim()}><Send size={16} aria-hidden /> Publish statement</button>
          </form>
        )}
      </section>
    </>
  );
}
