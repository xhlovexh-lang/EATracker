import { findGameBySlug } from "../../../../lib/repository";
import { rssResponse } from "../../../../lib/rss";
import { CANONICAL_ORIGIN } from "../../../../config/site";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { game, redirectToSlug } = await findGameBySlug((await params).slug);
  if (redirectToSlug) return Response.redirect(`${CANONICAL_ORIGIN}/game/${redirectToSlug}/feed.xml`, 308);
  if (!game || game.adult) return new Response("Not found", { status: 404 });
  return rssResponse(game);
}
