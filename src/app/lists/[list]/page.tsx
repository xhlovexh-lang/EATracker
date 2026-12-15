import { rankingBySlug } from "../../../lib/collection-repository";
import { collectionMetadata, GameCollection } from "../../../components/game-collection";

export const revalidate = 86400;
export const dynamic = "force-static";
type Props = { params: Promise<{ list: string }> };

export async function generateMetadata({ params }: Props) {
  return collectionMetadata(await rankingBySlug((await params).list));
}

export default async function RankingPage({ params }: Props) {
  return <GameCollection item={await rankingBySlug((await params).list)} />;
}
