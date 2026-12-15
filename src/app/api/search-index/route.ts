import { NextResponse } from "next/server";
import { loadCatalog } from "../../../lib/repository";
import { buildSearchIndex } from "../../../lib/search-index";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Autocomplete catalog for the site header / search UI.
 * Served on demand so full game lists are not inlined into every page's RSC HTML.
 */
export async function GET() {
  const catalog = await loadCatalog();
  const items = buildSearchIndex(catalog.games);
  return NextResponse.json(
    { items },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
