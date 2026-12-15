import { findGameBySlug } from "../../../lib/repository";
import { renderBadge } from "../../../lib/share-status";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!file.endsWith(".svg")) return new Response(null, { status: 404 });
  const slug = file.slice(0, -4);
  const game = /^[a-z0-9-]{1,1000}$/.test(slug) ? (await findGameBySlug(slug)).game : null;
  return new Response(renderBadge(game), {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=21600, s-maxage=21600",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
