// Runs only inside CI's disposable PostgreSQL network. Email never leaves this process.
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { games, gameStatus, reports } from "../src/db/schema";
import { publishStatement, publishedStatement, requestClaim } from "../src/lib/developer-claims";
import { issueCode, removeClaim, reviewQueue } from "./claim-review";

async function check() {
  assert.equal(process.env.DATABASE_URL, "postgresql://postgres@db/postgres");
  const db = getDb()!;
  const [first, second] = await db.select({ appid: games.appid }).from(games).limit(2);
  const appid = first!.appid;
  const scores = () => db.select().from(gameStatus).where(eq(gameStatus.appid, appid));
  const before = await scores();
  const input = { appid, kind: "developer_claim" as const, url: "https://studio.example.org/",
    email: "dev@example.org", message: "Private verification note" };
  const outbox: string[] = [];
  const send = async (mail: { to: string; text: string }) => {
    assert.equal(mail.to, input.email);
    assert.ok(!mail.text.includes(input.message));
    outbox.push(mail.text.match(/One-time code: ([a-f0-9]{64})/)![1]!);
  };
  const read = () => publishedStatement(db, appid);
  const statement = "  Next patch\n<script>plain text</script>  ";
  const publish = (code: string, id = appid) => publishStatement(db, { code, appid: id, statement });

  await Promise.all([requestClaim(db, input), requestClaim(db, input)]);
  const queue = await reviewQueue(db);
  assert.equal(queue.length, 1);
  const id = queue[0]!.id;
  assert.equal(await read(), null);
  assert.equal(await publish("a".repeat(64)), null);
  await assert.rejects(issueCode(db, id, "renew", send));
  await assert.rejects(issueCode(db, id, "verify", async () => { throw new Error("offline"); }));
  assert.equal((await reviewQueue(db, id))[0]!.status, "pending");
  await issueCode(db, id, "verify", send);
  assert.equal(await read(), null);
  assert.equal(await publish(outbox[0]!, second!.appid), null);
  await db.update(reports).set({ claimCodeExpiresAt: new Date(0) }).where(eq(reports.id, id));
  assert.equal(await publish(outbox[0]!), null);
  await issueCode(db, id, "renew", send);
  await issueCode(db, id, "renew", send);
  assert.equal(await publish(outbox[1]!), null);
  const concurrent = await Promise.all([publish(outbox[2]!), publish(outbox[2]!)]);
  assert.equal(concurrent.filter(Boolean).length, 1);
  const published = await read();
  assert.equal(published?.text, statement);
  assert.deepEqual(Object.keys(published!).sort(), ["date", "text"]);
  assert.deepEqual(await scores(), before);

  await requestClaim(db, { ...input, email: "another@example.org" });
  const other = (await reviewQueue(db))[0]!.id;
  await assert.rejects(issueCode(db, other, "verify", send));
  await removeClaim(db, other, "dismiss");
  await assert.rejects(issueCode(db, other, "verify", send));
  await issueCode(db, id, "renew", send);
  assert.equal((await read())?.text, statement);
  await removeClaim(db, id, "revoke");
  assert.equal(await read(), null);
  assert.equal(await publish(outbox[3]!), null);
  assert.deepEqual(await scores(), before);
  console.log("Verified claims, code rotation, publication, privacy, revocation and unchanged activity.");
}

check().then(() => process.exit(0), err => { console.error(err); process.exit(1); });
