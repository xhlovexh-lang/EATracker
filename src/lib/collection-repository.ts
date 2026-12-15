import { cache } from "react";
import { genreCollections, rankings } from "./collections";
import { loadCatalog } from "./repository";

export const rankingBySlug = cache(async (slug: string) => {
  const catalog = await loadCatalog();
  return rankings(catalog.games).find((entry) => entry.path === `/lists/${slug}`);
});

export const genreListBySlug = cache(async (slug: string, status: string) => {
  const catalog = await loadCatalog();
  const genre = catalog.genres.find((g) => g.slug === slug);
  const item = genre && genreCollections(genre, catalog.games)
    .find((entry) => entry.path === `/genre/${slug}/${status}`);
  return { genre, item };
});
