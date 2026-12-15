import { gameCard } from "../../../lib/social-card";
import { notFound } from "next/navigation";
import { findGameBySlug } from "../../../lib/repository";

export { size, contentType } from "../../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Steam game status, last update and monthly patch history";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { game } = await findGameBySlug(slug);
  if (!game) notFound();
  return gameCard(game);
}
