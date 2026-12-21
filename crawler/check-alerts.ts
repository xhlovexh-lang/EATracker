import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import type { DbClient } from "../src/db";
import { builds, games, newsItems } from "../src/db/schema";
import { confirmAlert, deliverAlerts, requestAlert, unsubscribeAlert } from "../src/lib/game-alerts";
import { confirmSubscription, requestSubscription, unsubscribe, type Message } from "../src/lib/newsletter";
import { deliverWeek } from "../src/lib/weekly-email";

// Only invoked in the disposable newsletter test database.
export async function checkAlerts(db: DbClient) {
  const appid = 2147483601;
  const email = "pilot@example.org";
  const outbox: Message[] = [];
  const send = async (mail: Message) => { outbox.push(mail); };
  const secret = () => outbox.at(-1)!.text.match(/token=([a-f0-9]{64})/)![1]!;
  const start = Date.now();
  const at = (seconds: number) => new Date(start + seconds * 1000);
  const insert = (buildid: string, seconds: number) =>
    db.insert(builds).values({ appid, buildid, timeUpdated: at(seconds) }).onConflictDoNothing();
  const run = () => deliverAlerts(db, send, at(60));

  await db.insert(games).values({ appid, name: "Test Game", slug: "alert-fixture" });
  await requestAlert(db, appid, email, send);
  await requestAlert(db, appid, email, send);
  assert.equal(outbox.length, 1);
  assert.equal(await confirmAlert(db, secret(), at(90000)), false);
  assert.equal(await confirmAlert(db, secret(), at(1)), true);
  assert.equal(await confirmAlert(db, secret(), at(1)), false);
  assert.equal((await deliverWeek(db, "2026-w52", "weekly", send)).sent, 0);
  await requestSubscription(db, email, send);
  await confirmSubscription(db, secret());
  assert.equal((await deliverWeek(db, "2026-w52", "weekly", send)).sent, 1);
  await unsubscribe(db, secret());
  await insert("100", 2);
  assert.equal((await deliverAlerts(db, send, at(3))).sent, 0);
  await db.insert(newsItems).values({
    appid, gid: "alert-fixture", title: "Devlog", date: at(4),
    url: "https://example.org/post", feedname: "steam_community_announcements", feedType: 1,
  });
  await insert("099", -50);
  assert.equal((await run()).sent, 0);
  await requestAlert(db, appid, "pending-alert@example.org", send);
  await insert("101", 10);
  const failed = await deliverAlerts(db, async () => { throw new Error("offline"); }, at(60));
  assert.equal(failed.failed, 1);
  const before = outbox.length;
  await Promise.all([run(), run()]);
  assert.equal(outbox.length, before + 1);
  assert.equal(outbox.at(-1)!.to, email);
  assert.match(outbox.at(-1)!.text, /build 101/);
  await insert("101", 10);
  assert.equal((await run()).sent, 0);
  await unsubscribeAlert(db, secret());
  await insert("102", 20);
  assert.equal((await run()).sent, 0);
  // A fresh subscription uses the existing build as its baseline.
  await requestAlert(db, appid, email, send);
  assert.equal(await confirmAlert(db, secret(), at(30)), true);
  assert.equal((await run()).sent, 0);
  await insert("103", 40);
  await insert("104", 40);
  assert.equal((await run()).sent, 2);
  assert.equal((await run()).sent, 0);
  await db.delete(games).where(eq(games.appid, appid));
}
