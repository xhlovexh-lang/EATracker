import { notFound } from "next/navigation";
import { formatUtcDate } from "./status-engine";
import { cache } from "react";
import { and, desc, eq, gte, inArray, lte, or } from "drizzle-orm";
import { getDb } from "../db";
import { statusEvents } from "../db/schema";
import { indexEvents, weeklyKinds, weekStart } from "./event-index";
import { loadCatalog } from "./repository";

// React shares one result across metadata and rendering within the request.
export const loadEvents = cache(async () => {
  const now = new Date();
  const db = getDb();
  if (!db) return indexEvents([], [], now);
  const e = statusEvents;
  const [catalog, rows] = await Promise.all([
    loadCatalog(),
    db.select({ appid: e.appid, kind: e.kind, occurredAt: e.occurredAt })
      .from(e)
      .where(and(lte(e.occurredAt, now), or(
        inArray(e.kind, [...weeklyKinds]),
        and(eq(e.kind, "major_update"), gte(e.occurredAt, new Date(now.getTime() - 90 * 86400_000)))
      )))
      .orderBy(desc(e.occurredAt), desc(e.id)),
  ]);
  return indexEvents(rows, catalog.games, now);
});

export async function weeklyReport(requested?: string) {
  const { weeks, current } = await loadEvents();
  const week = requested ?? current;
  const start = weekStart(week);
  if (!start || week > current) notFound();
  const entries = weeks.get(week) ?? [];
  const end = new Date(start.getTime() + 6 * 86400_000);
  const range = `${formatUtcDate(start)} – ${formatUtcDate(end)}`;
  return { weeks, current, week, range, entries };
}
