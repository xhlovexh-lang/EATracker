import { listCard } from "../../../lib/social-card";
import { loadCatalog } from "../../../lib/repository";
import { notFound } from "next/navigation";
import { getGamesByGenreSlug, isKnownGenreSlug } from "../../../lib/catalog";

export { size, contentType } from "../../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Early Access games in this genre";

export default async function Image({ params }: { params: Promise<{ genre: string }> }) {
  const { genre } = await params;
  const catalog = await loadCatalog();
  const slug = genre.toLowerCase();
  const cat = catalog.genres.find(c => c.slug === slug);
  if (!cat && !isKnownGenreSlug(slug)) notFound();
  return listCard((cat?.name ?? slug) + " Early Access games", getGamesByGenreSlug(slug, catalog.games), "Steam genre");
}
