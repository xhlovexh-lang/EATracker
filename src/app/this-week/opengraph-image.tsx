import { weekCard } from "../../lib/social-card";

export { size, contentType } from "../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "This week in Steam Early Access";

export default async function Image() {
  return weekCard();
}
