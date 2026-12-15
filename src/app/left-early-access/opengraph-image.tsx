import { listCard } from "../../lib/social-card";
import { loadCatalog } from "../../lib/repository";
import { listLeftEa2026 } from "../../lib/collections";

export { size, contentType } from "../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Games that left Early Access in 2026";

export default async function Image() {
  const catalog = await loadCatalog();
  return listCard("Games that left Early Access in 2026", listLeftEa2026(catalog.games));
}
