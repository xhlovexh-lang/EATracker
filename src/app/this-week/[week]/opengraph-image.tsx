import { weekCard } from "../../../lib/social-card";

export { size, contentType } from "../../../lib/social-card";
export const dynamic = "force-dynamic";
export const alt = "Weekly Steam Early Access status changes";

export default async function Image({ params }: { params: Promise<{ week: string }> }) {
  const { week } = await params;
  return weekCard(week);
}
