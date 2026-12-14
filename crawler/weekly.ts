import { getDb } from "../src/db";
import { loadEvents } from "../src/lib/event-repository";
import { newsletterReady, removeExpiredRequests } from "../src/lib/newsletter";
import { deliverWeek, previousWeek, weeklyDigest } from "../src/lib/weekly-email";

async function main() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is required");
  const week = previousWeek(new Date());
  const rows = (await loadEvents()).weeks.get(week) ?? [];
  const digest = weeklyDigest(week, rows);
  if (process.argv[2] !== "--send") {
    console.log(digest);
    return;
  }
  if (!newsletterReady()) throw new Error("Email delivery is not configured");
  await removeExpiredRequests(db);
  if (!rows.length) {
    console.log("[Weekly] No public changes for", week);
    return;
  }
  const result = await deliverWeek(db, week, digest);
  console.log("[Weekly]", week, result);
  if (result.failed) process.exitCode = 1;
}

main().catch(() => {
  console.error("[Weekly] Job failed. Check database, migration and email settings.");
  process.exitCode = 1;
});
