"use client";

import { useState, type FormEvent } from "react";

import { track } from "./growth-events";

type Props = { gameSlug?: string; appid?: number; alert?: boolean; home?: boolean };

export function NewsletterForm({ gameSlug, appid, alert, home }: Props) {
  const source = appid ? "game" : home ? "home" : "weekly";
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const email = new FormData(event.currentTarget).get("email");
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, appid, source, kind: alert ? "alert" : "weekly" }),
      });
      if (response.ok) {
        track(alert ? "alert_submit" : "newsletter_submit", source, appid);
        setSuccess(true);
        setMessage("Check your inbox for a confirmation link. Already confirmed? You're all set.");
      } else if (response.status === 429) {
        setMessage("Too many requests. Please wait a minute and try again.");
      } else if (response.status === 400) {
        setMessage("Enter a valid email address.");
      } else {
        setMessage("Email signups are temporarily unavailable. You can still follow the RSS feed.");
      }
    } catch {
      setMessage("Could not reach EA Tracker. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const signup = (
    <>
      {!success && (
        <form onSubmit={submit} method="post" className="flex flex-wrap gap-2">
          <input aria-label={alert ? "Game alert email" : "Weekly newsletter email"} type="email" name="email" required maxLength={254} autoComplete="email"
            placeholder="you@example.com" className="min-w-0 flex-1 basis-48 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-white" />
          <button type="submit" disabled={pending} onClick={() => alert && track("alert_click", source, appid)}
            className="rounded-lg bg-emerald-300 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-200 disabled:opacity-60">
            {pending ? "Sending…" : alert ? "Email me when the next public build ships" : "Subscribe free"}
          </button>
        </form>
      )}
      <p role="status" className={`mt-2 text-sm ${success ? "text-emerald-300" : "text-amber-200"}`}>{message}</p>
      <p className="mt-2 text-xs text-slate-400">Confirm by email. Unsubscribe anytime. <a href="/privacy" className="underline">Privacy</a></p>
    </>
  );
  if (alert) return (
    <div className="mt-4 border-t border-white/10 pt-4">
      <p className="mb-2 text-sm text-slate-200">Free alerts for this game only. Developer posts alone never trigger an email.</p>
      {signup}
    </div>
  );

  return (
    <section className="my-8 rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-950/40 to-slate-900 p-5 sm:p-7">
      <div className="grid items-center gap-5 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-bold text-slate-50">Early Access Weekly</h2>
          <p className="mt-2 max-w-md text-sm text-slate-300">
            Every Monday, see which games left Early Access, went quiet or started posting again across Steam.
          </p>
        </div>
        <div>
          {signup}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-700/60 pt-3 text-sm text-emerald-300">
        {gameSlug && <a className="hover:underline" href={`/game/${gameSlug}/feed.xml`}>RSS for this game →</a>}
        <a className="hover:underline" href="/feed.xml">All game updates via RSS →</a>
      </div>
    </section>
  );
}
