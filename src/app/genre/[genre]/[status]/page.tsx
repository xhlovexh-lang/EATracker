import { cache } from "react";
import { collectionMetadata, GameCollection } from "../../../../components/game-collection";
import { genreCollections } from "../../../../lib/collections";
import { loadCatalog } from "../../../../lib/repository";

export const revalidate = 86400;
export const dynamic = "force-static";
type Props = { params: Promise<{ genre: string; status: string }> };

const lookup = cache(async (slug: string, status: string) => {
  const catalog = await loadCatalog();
  const genre = catalog.genres.find((g) => g.slug === slug);
  const item = genre && genreCollections(genre, catalog.games)
    .find((entry) => entry.path === `/genre/${slug}/${status}`);
  return { genre, item };
});

export async function generateMetadata({ params }: Props) {
  const { genre, status } = await params;
  return collectionMetadata((await lookup(genre, status)).item);
}

export default async function GenreStatusPage({ params }: Props) {
  const { genre, status } = await params;
  return <GameCollection {...await lookup(genre, status)} />;
}
