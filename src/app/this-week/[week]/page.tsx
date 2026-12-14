import { WeeklyActivity, weekMetadata } from "../../../components/activity-pages";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ week: string }> };

export async function generateMetadata({ params }: Props) {
  return weekMetadata((await params).week);
}

export default async function Page({ params }: Props) {
  return <WeeklyActivity requested={(await params).week} />;
}
