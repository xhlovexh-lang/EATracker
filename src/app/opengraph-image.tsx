import { listCard } from "../lib/social-card";
import { loadCatalog } from "../lib/repository";

export { size, contentType } from "../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "EA Tracker — Steam Early Access Abandonment & Update Database";

export default async function Image() {
  const catalog = await loadCatalog();
  return listCard(
    `Track ${catalog.gameCount.toLocaleString("en-US")} Steam Early Access games`,
    catalog.games
  );
}