import { feedCard } from "../../lib/social-card";

export { size, contentType } from "../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Recent Early Access graduations";

export default async function Image() {
  return feedCard("left_ea");
}
