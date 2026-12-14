import { and, desc, eq, lte, sql } from "drizzle-orm";
import { CANONICAL_ORIGIN as origin } from "../config/site";
import { getDb } from "../db";
import { games, newsItems, statusEvents, type StatusEventKind } from "../db/schema";
import type { GameRecord } from "./catalog";

const labels: Record<StatusEventKind, string> = {
  left_ea: "Left Steam Early Access",
  went_stalled: "Public activity moved to Stalled",
  revived: "Renewed developer activity",
  major_update: "New patch or build",
  delisted: "No longer listed on Steam",
};

export type RssItem = { guid: string; title: string; date: Date; link: string };

function xml(value: string) {
  return value.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export function renderFeed(items: RssItem[], game?: Pick<GameRecord, "name" | "slug">) {
  const path = game ? `/game/${game.slug}` : "";
  const title = game ? `${game.name} news and activity` : "EA Tracker activity";
  const entries = items.filter((item) => Number.isFinite(item.date.getTime()))
    .sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 100);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${xml(title)}</title>
<link>${xml(origin + (path || "/"))}</link>
<description>${xml(title)} on Steam Early Access</description>
<atom:link href="${xml(origin + path)}/feed.xml" rel="self" type="application/rss+xml"/>
${entries.map(({ guid, title, date, link }) => `<item>
<guid isPermaLink="false">${xml(guid)}</guid>
<title>${xml(title)}</title>
<link>${xml(link)}</link>
<pubDate>${date.toUTCString()}</pubDate>
</item>`).join("\n")}
</channel></rss>`;
}

export async function rssResponse(game?: GameRecord) {
  const db = getDb();
  const now = new Date();
  const items: RssItem[] = [];
  if (db) {
    const e = statusEvents;
    const events = await db.select({
      id: e.id, kind: e.kind, date: e.occurredAt, name: games.name, slug: games.slug,
    }).from(e).innerJoin(games, eq(games.appid, e.appid))
      .where(and(sql`${games.adult} IS NOT TRUE`, lte(e.occurredAt, now),
        game ? eq(e.appid, game.appid) : undefined))
      .orderBy(desc(e.occurredAt), desc(e.id)).limit(100);
    for (const event of events) {
      items.push({
        guid: `eatrackers:event:${event.id}`,
        title: `${event.name} — ${labels[event.kind]}`,
        link: `${origin}/game/${event.slug}`,
        date: event.date,
      });
    }
  }
  if (game) {
    const news = db ? await db.select({
      gid: newsItems.gid, title: newsItems.title, date: newsItems.date,
    }).from(newsItems).where(and(eq(newsItems.appid, game.appid), lte(newsItems.date, now)))
      .orderBy(desc(newsItems.date), desc(newsItems.gid)).limit(100) : game.announcements;
    for (const post of news) {
      if (new Date(post.date) > now) continue;
      items.push({
        guid: `eatrackers:news:${game.appid}:${post.gid}`,
        title: post.title,
        link: `https://store.steampowered.com/news/app/${game.appid}/view/${encodeURIComponent(post.gid)}`,
        date: new Date(post.date),
      });
    }
  }
  return new Response(renderFeed(items, game), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
