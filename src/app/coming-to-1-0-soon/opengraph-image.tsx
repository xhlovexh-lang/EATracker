import { listCard } from "../../lib/social-card";
import { loadCatalog } from "../../lib/repository";
import { plannedGraduations } from "../../lib/collections";

export { size, contentType } from "../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Early Access games with 1.0 plans";

export default async function Image() {
  const catalog = await loadCatalog();
  return listCard("Early Access games with 1.0 plans", plannedGraduations(catalog.games));
}
