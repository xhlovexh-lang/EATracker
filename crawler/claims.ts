import { and, eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { games, reports } from "../src/db/schema";
import { newsletterReady } from "../src/lib/newsletter";
import { issueCode, removeClaim, reviewQueue } from "./claim-review";

async function main() {
  const db = getDb();
  if (!db) throw new Error("Missing database");
  const [action, value, flag] = process.argv.slice(2);
  const id = Number(value);
  if (action === "list" || (action === "show" && Number.isSafeInteger(id) && id > 0)) {
    const rows = await reviewQueue(db, action === "show" ? id : undefined);
    console.log(JSON.stringify(action === "list"
      ? rows.map(({ id, appid, game, requested }) => ({ id, appid, game, requested }))
      : rows, null, 2));
    return;
  }
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid ID");
  if (action === "verified") {
    const [row] = await db.select({ id: reports.id }).from(reports).where(and(
      eq(reports.kind, "developer_claim"), eq(reports.appid, id), eq(reports.status, "verified"),
    ));
    console.log(row ? "Verified claim ID " + row.id : "No verified claim");
    return;
  }
  if (action === "verify" || action === "renew") {
    if (flag !== "--send" || !newsletterReady()) throw new Error("Missing mail configuration or --send");
    await issueCode(db, id, action);
    console.log("Publishing code sent.");
    return;
  }
  if (action === "dismiss") {
    await removeClaim(db, id, action);
    console.log("Claim dismissed.");
    return;
  }
  if (action === "revoke" || action === "refresh") {
    const origin = process.env.NEXT_PUBLIC_SITE_URL;
    const secret = process.env.REVALIDATE_SECRET;
    if (!origin || !secret) throw new Error("Missing revalidation configuration");
    const appid = action === "revoke" ? await removeClaim(db, id, action) : id;
    console.log("Refreshing game", appid);
    const [game] = await db.select({ slug: games.slug }).from(games).where(eq(games.appid, appid));
    if (!game) throw new Error("Game missing");
    const res = await fetch(new URL("/api/revalidate", origin), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ slug: game.slug }),
    });
    if (!res.ok || !(await res.json()).revalidated) throw new Error("Refresh failed");
    console.log("Game cache invalidated.");
    return;
  }
  throw new Error("Unknown command");
}

main().then(() => process.exit(0), (error) => {
  // DB failures may contain SQL parameters. Keep private submissions out of logs.
  const reason = error?.cause?.code === "23505" ? "Game already claimed."
    : error?.cause || !error?.message || error.message.includes("query") ? "Check the database and deployment." : error.message;
  console.error("Claim operation failed.", reason);
  process.exit(1);
});
