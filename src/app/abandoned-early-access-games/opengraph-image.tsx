import { listCard } from "../../lib/social-card";
import { loadCatalog } from "../../lib/repository";
import { quietGames } from "../../lib/collections";

export { size, contentType } from "../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Stalled or likely abandoned games";

export default async function Image() {
  const catalog = await loadCatalog();
  return listCard("Stalled or likely abandoned games", quietGames(catalog.games));
}
