"use client";

import { useState, type FormEvent } from "react";
import { track } from "./growth-events";

const field = "mt-1.5 w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 text-white focus:border-emerald-300";

export function CreatorInquiry() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/creator-inquiry", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      if (response.ok) {
        setSent(true);
        track("creator_inquiry", "creators");
      } else if (response.status === 400) {
        setError("Check your work email, channel URL and topics.");
      } else if (response.status === 429) {
        setError("Please wait a minute before trying again.");
      } else {
        setError("Inquiries are temporarily unavailable. Please try again later.");
      }
    } catch {
      setError("Could not reach EA Tracker. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (sent) return <p role="status" className="text-emerald-300">Request received. We aim to reply within one business day to confirm fit, price and delivery. No payment has been taken.</p>;
  return (
    <form method="post" onSubmit={submit} className="grid gap-4 text-sm text-slate-200">
      <label>Work email<input className={field} name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <label>Channel or publication URL<input className={field} name="channel" type="url" placeholder="https://" required maxLength={500} /></label>
      <label>Topics you cover<textarea className={field} name="topics" rows={3} required maxLength={800} /></label>
      <button disabled={pending} className="rounded-lg bg-emerald-300 px-4 py-3 font-bold text-slate-950 hover:bg-emerald-200 disabled:opacity-60">
        {pending ? "Sending…" : "Request the next issue"}
      </button>
      {error && <p role="alert" className="text-amber-200">{error}</p>}
      <p className="text-xs text-slate-400">No charge today. We use these details to respond to your inquiry. <a className="underline" href="/privacy">Privacy</a></p>
    </form>
  );
}
