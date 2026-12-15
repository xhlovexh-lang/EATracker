import { genreListBySlug } from "../../../../lib/collection-repository";
import { collectionMetadata, GameCollection } from "../../../../components/game-collection";

export const revalidate = 86400;
export const dynamic = "force-static";
type Props = { params: Promise<{ genre: string; status: string }> };

export async function generateMetadata({ params }: Props) {
  const { genre, status } = await params;
  return collectionMetadata((await genreListBySlug(genre, status)).item);
}

export default async function GenreStatusPage({ params }: Props) {
  const { genre, status } = await params;
  return <GameCollection {...await genreListBySlug(genre, status)} />;
}
