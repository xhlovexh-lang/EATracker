import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { clearCatalogCache } from "../../../lib/repository";

/**
 * On-demand ISR revalidation endpoint triggered by `/crawler` when a game's
 * status, activity, or Steam reviews change (Spec Section 6.6 & 14).
 */
export async function POST(req: Request) {
  const secret = req.headers.get("x-revalidate-secret");
  if (!process.env.REVALIDATE_SECRET || secret !== process.env.REVALIDATE_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { appid?: number; slug?: string; reviewSlugs?: string[] };
    if (body.reviewSlugs !== undefined) {
      if (
        !Array.isArray(body.reviewSlugs) ||
        body.reviewSlugs.length > 500 ||
        body.reviewSlugs.some((slug) => typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug))
      ) {
        return NextResponse.json({ error: "Invalid review slugs" }, { status: 400 });
      }
      for (const slug of body.reviewSlugs) revalidatePath(`/game/${slug}`);
    }
    clearCatalogCache();
    if (body.slug) {
      revalidatePath(`/game/${body.slug}`);
    }
    revalidatePath("/");
    revalidatePath("/abandoned-early-access-games");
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
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
