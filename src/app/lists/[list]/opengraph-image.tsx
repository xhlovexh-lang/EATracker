import { collectionCard } from "../../../lib/social-card";
import { rankingBySlug } from "../../../lib/collection-repository";

export { size, contentType } from "../../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Steam Early Access rankings";

export default async function Image({ params }: { params: Promise<{ list: string }> }) {
  const { list } = await params;
  return collectionCard(await rankingBySlug(list));
}
