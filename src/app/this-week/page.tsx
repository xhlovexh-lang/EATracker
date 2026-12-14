import { NewsletterForm } from "../../components/newsletter-form";
import { WeeklyActivity, weekMetadata } from "../../components/activity-pages";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return weekMetadata();
}

export default function Page() {
  return (
    <>
      <WeeklyActivity />
      <div className="mx-auto max-w-5xl px-4"><NewsletterForm /></div>
    </>
  );
}
