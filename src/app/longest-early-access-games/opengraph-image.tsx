import { listCard } from "../../lib/social-card";
import { loadCatalog } from "../../lib/repository";
import { listStillInEaByDuration } from "../../lib/longest-early-access";

export { size, contentType } from "../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Longest stays in Steam Early Access";

export default async function Image() {
  const catalog = await loadCatalog();
  return listCard("Longest stays in Steam Early Access", listStillInEaByDuration(catalog.games));
}
