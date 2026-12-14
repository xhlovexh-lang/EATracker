import { cache } from "react";
import { collectionMetadata, GameCollection } from "../../../components/game-collection";
import { rankings } from "../../../lib/collections";
import { loadCatalog } from "../../../lib/repository";

export const revalidate = 86400;
export const dynamic = "force-static";
type Props = { params: Promise<{ list: string }> };

const lookup = cache(async (slug: string) => {
  const catalog = await loadCatalog();
  return rankings(catalog.games).find((entry) => entry.path === `/lists/${slug}`);
});

export async function generateMetadata({ params }: Props) {
  return collectionMetadata(await lookup((await params).list));
}

export default async function RankingPage({ params }: Props) {
  return <GameCollection item={await lookup((await params).list)} />;
}
