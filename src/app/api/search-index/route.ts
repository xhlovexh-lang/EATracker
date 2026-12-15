import { NextResponse } from "next/server";
import { loadCatalog } from "../../../lib/repository";
import { gameTitleTest, titleExperimentStart } from "../../../lib/seo";
import { buildSearchIndex } from "../../../lib/search-index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Autocomplete catalog for the site header / search UI.
 * Served on demand so full game lists are not inlined into every page's RSC HTML.
 */
export async function GET() {
  const catalog = await loadCatalog();
  const now = new Date();
  const experimentStart = titleExperimentStart(now);
  const index = buildSearchIndex(catalog.games);
  const items = experimentStart
    ? index.map((item, i) => ({ ...item, variant: gameTitleTest(catalog.games[i], now)?.variant }))
    : index;
  return NextResponse.json(
    { items, experimentStart, source: catalog.source },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
