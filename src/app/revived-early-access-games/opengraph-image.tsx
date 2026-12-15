import { feedCard } from "../../lib/social-card";

export { size, contentType } from "../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Games showing renewed activity";

export default async function Image() {
  return feedCard("revived");
}
