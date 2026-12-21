// Runs in CI's isolated Postgres network. Never call the real provider.
import { checkAlerts } from "./check-alerts";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { subscribers } from "../src/db/schema";
import { confirmSubscription, requestSubscription, unsubscribe, type Message } from "../src/lib/newsletter";
import { deliverWeek } from "../src/lib/weekly-email";

async function check() {
  assert.equal(process.env.DATABASE_URL, "postgresql://postgres@db/postgres");
  const db = getDb()!;
  const outbox: Message[] = [];
  const send = async (mail: Message) => { outbox.push(mail); };
  const email = "confirmed@example.org";
  const pending = "pending@example.org";
  const token = (index: number) => outbox[index]!.text.match(/token=([a-f0-9]{64})/)![1]!;
  await requestSubscription(db, email, send);
  await requestSubscription(db, email, send);
  await requestSubscription(db, pending, send);
  assert.equal(outbox.length, 2);
  assert.equal(await confirmSubscription(db, token(0)), true);
  assert.equal(await confirmSubscription(db, token(0)), false);
  assert.equal(await confirmSubscription(db, token(1), new Date(Date.now() + 86401_000)), false);
  await requestSubscription(db, email, send);
  assert.equal(outbox.length, 2);
  const failed = await deliverWeek(db, "2026-w50", "sample", async () => { throw new Error("offline"); });
  assert.equal(failed.failed, 1);
  await Promise.all([deliverWeek(db, "2026-w50", "sample", send), deliverWeek(db, "2026-w50", "sample", send)]);
  assert.equal(outbox.length, 3);
  assert.equal(outbox[2]!.to, email);
  await unsubscribe(db, token(2));
  await unsubscribe(db, token(2));
  assert.equal((await deliverWeek(db, "2026-w51", "sample", send)).sent, 0);
  await db.delete(subscribers).where(eq(subscribers.email, pending));
  await checkAlerts(db);
}

check().then(() => process.exit(0), (err) => { console.error(err); process.exit(1); });
