import { ActivityFeed, feedMetadata } from "../../components/activity-pages";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return feedMetadata("major_update");
}

export default function Page() {
  return <ActivityFeed feed="major_update" />;
}
