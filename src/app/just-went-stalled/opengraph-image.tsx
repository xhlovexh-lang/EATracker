import { feedCard } from "../../lib/social-card";

export { size, contentType } from "../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Newly stalled games";

export default async function Image() {
  return feedCard("went_stalled");
}
