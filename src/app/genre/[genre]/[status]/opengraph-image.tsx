import { collectionCard } from "../../../../lib/social-card";
import { genreListBySlug } from "../../../../lib/collection-repository";

export { size, contentType } from "../../../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Early Access games by genre and activity";

export default async function Image({ params }: { params: Promise<{ genre: string; status: string }> }) {
  const { genre, status } = await params;
  return collectionCard((await genreListBySlug(genre, status)).item);
}
