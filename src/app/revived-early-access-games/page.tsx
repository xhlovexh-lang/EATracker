import { ActivityFeed, feedMetadata } from "../../components/activity-pages";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return feedMetadata("revived");
}

export default function Page() {
  return <ActivityFeed feed="revived" />;
}
