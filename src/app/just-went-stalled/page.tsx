import { ActivityFeed, feedMetadata } from "../../components/activity-pages";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return feedMetadata("went_stalled");
}

export default function Page() {
  return <ActivityFeed feed="went_stalled" />;
}
