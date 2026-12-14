import { NextResponse } from "next/server";
import { loadEvents } from "../../../lib/event-repository";
import { loadCatalog } from "../../../lib/repository";
import { isGenrePageIndexable } from "../../../lib/genre-stats";
import { collectionPaths } from "../../../lib/collections";
import { SITE_URL } from "../../../lib/seo";

export async function GET() {
  const catalog = await loadCatalog();
  const events = await loadEvents();
  const lastmod = catalog.stats.lastGlobalSyncUtc.slice(0, 10);

  // Genre indexability uses the same catalog source (DB or JSON fallback)
  // and #7's <20-games noindex rule.
  const indexableGenrePaths = catalog.genres
    .filter((g) => isGenrePageIndexable(g.gameCount))
    .map((g) => `/genre/${g.slug}`);

  const staticPaths = [
    "/",
    "/abandoned-early-access-games",
    "/longest-early-access-games",
    ...events.paths,
    "/left-early-access",
    "/coming-to-1-0-soon",
    "/stats",
    "/methodology",
    "/guides/steam-early-access-not-updated-warning",
    "/guides/how-to-tell-if-early-access-game-is-abandoned",
    ...indexableGenrePaths,
    ...collectionPaths(catalog),
  ];

  const urlsXml = staticPaths
    .map(
      (p) => `  <url>
    <loc>${SITE_URL}${p}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>daily</changefreq>
  </url>`
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}
</urlset>`;

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
