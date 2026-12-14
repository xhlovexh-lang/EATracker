import { ActivityFeed, feedMetadata } from "../../components/activity-pages";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return feedMetadata("left_ea");
}

export default function Page() {
  return <ActivityFeed feed="left_ea" />;
}
