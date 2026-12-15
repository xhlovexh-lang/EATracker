import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { clearCatalogCache } from "../../../lib/repository";

/** Accept existing single-game and review requests during rolling crawler upgrades. */
export async function POST(req: Request) {
  const secret = req.headers.get("x-revalidate-secret");
  if (!process.env.REVALIDATE_SECRET || secret !== process.env.REVALIDATE_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const groups = [body.slugs, body.reviewSlugs].filter((value) => value !== undefined);
  const slugs = groups.flat();
  if (body.slug !== undefined) slugs.push(body.slug);
  if (
    !groups.every(Array.isArray) || slugs.length > 500 ||
    slugs.some((slug) => typeof slug !== "string" || !/^[a-z0-9-]{1,1000}$/.test(slug))
  ) {
    return NextResponse.json({ error: "Invalid game slugs" }, { status: 400 });
  }

  clearCatalogCache();
  for (const slug of new Set(slugs)) revalidatePath(`/game/${slug}`);
  revalidatePath("/genre/[genre]", "page");
  revalidatePath("/genre/[genre]/[status]", "page");
  revalidatePath("/lists/[list]", "page");
  revalidatePath("/longest-early-access-games");
  revalidatePath("/api/search-index");
  revalidatePath("/api/longest-early-access/still-in-ea");
  revalidatePath("/llms.txt");
  revalidatePath("/sitemap.xml");
  revalidatePath("/sitemaps/lists.xml");
  revalidatePath("/");
  revalidatePath("/abandoned-early-access-games");
  revalidatePath("/this-week");
  revalidatePath("/this-week/[week]", "page");
  revalidatePath("/just-went-stalled");
  revalidatePath("/revived-early-access-games");
  revalidatePath("/recently-updated-early-access-games");
  revalidatePath("/left-early-access");
  revalidatePath("/recently-left-early-access");
  revalidatePath("/coming-to-1-0-soon");
  revalidatePath("/stats");

  return NextResponse.json({
    revalidated: true,
    slug: body.slug ?? null,
    appid: body.appid ?? null,
    timestamp: new Date().toISOString(),
  });
}
