import { WeeklyActivity, weekMetadata } from "../../components/activity-pages";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return weekMetadata();
}

export default function Page() {
  return <WeeklyActivity />;
}
