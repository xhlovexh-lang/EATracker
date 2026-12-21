import { getDb } from "../src/db";
import { deliverAlerts } from "../src/lib/game-alerts";
import { newsletterReady } from "../src/lib/newsletter";

async function main() {
  const db = getDb();
  if (!db || !newsletterReady() || process.argv[2] !== "--send") throw new Error();
  const result = await deliverAlerts(db);
  console.log("[Alerts]", result);
  if (result.failed) process.exitCode = 1;
}

main().catch(() => {
  console.error("[Alerts] Check database, migrations, email settings and --send.");
  process.exitCode = 1;
});
