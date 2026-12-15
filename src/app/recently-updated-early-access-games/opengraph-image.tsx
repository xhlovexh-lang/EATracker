import { feedCard } from "../../lib/social-card";

export { size, contentType } from "../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Recently updated games";

export default async function Image() {
  return feedCard("major_update");
}
