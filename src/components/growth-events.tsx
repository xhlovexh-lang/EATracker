"use client";

import { useEffect, useRef } from "react";

type View = "game_view" | "creator_sample_view";
type Event = View | "alert_click" | "alert_submit" | "newsletter_submit" | "creator_inquiry";

export function track(event: Event, source: string, appid?: number) {
  const analytics = window as Window & { dataLayer?: unknown[] };
  // Match the gtag queue even before the analytics script loads.
  function enqueue(..._args: unknown[]) {
    (analytics.dataLayer ??= []).push(arguments);
  }
  enqueue("event", event, { source, ...(appid && { game_id: appid }) });
}

export function GrowthView({ event, appid }: { event: View; appid?: number }) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    const key = event + appid;
    if (last.current === key) return;
    last.current = key;
    track(event, appid ? "game" : "creators", appid);
  }, [event, appid]);
  return null;
}
