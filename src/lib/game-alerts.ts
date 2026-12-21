import { and, asc, desc, eq, gt, gte, ne, notExists, isNotNull, isNull, lt, lte, sql } from "drizzle-orm";
import { CANONICAL_ORIGIN } from "../config/site";
import type { DbClient } from "../db";
import { alertDeliveries, builds, consentEvents, gameAlerts, games } from "../db/schema";
import { hash, sendEmail, token } from "./newsletter";

export async function requestAlert(db: DbClient, appid: number, email: string, send = sendEmail) {
  const [game] = await db.select({ name: games.name }).from(games).where(eq(games.appid, appid));
  if (!game) throw new Error("Game unavailable");
  const secret = token();
  const confirmationHash = hash(secret);
  const requestedAt = new Date();
  const [created] = await db.insert(gameAlerts).values({
    email, appid, confirmationHash, requestedAt, unsubscribeToken: token(),
  }).onConflictDoUpdate({
    target: [gameAlerts.appid, gameAlerts.email],
    set: { confirmationHash, requestedAt },
    setWhere: and(isNull(gameAlerts.confirmedAt), lt(gameAlerts.requestedAt, sql`now() - interval '1 hour'`)),
  }).returning({ id: gameAlerts.id });
  if (!created) return;
  try {
    await send({
      to: email, subject: "Confirm your EA Tracker game alert",
      text: [
        `Receive email when we detect a new public Steam build for ${game.name}.`,
        `${CANONICAL_ORIGIN}/newsletter/confirm-alert?token=${secret}`,
        "This link expires in 24 hours. Ignore it if you didn't request this alert.",
      ].join("\n\n"),
    }, `alert-confirm-${confirmationHash}`);
  } catch {
    await db.delete(gameAlerts).where(eq(gameAlerts.confirmationHash, confirmationHash));
    throw new Error("Confirmation failed");
  }
}

export async function confirmAlert(db: DbClient, secret: string, now = new Date()) {
  return db.transaction(async tx => {
    const [row] = await tx.update(gameAlerts).set({ confirmedAt: now, confirmationHash: null })
      .where(and(eq(gameAlerts.confirmationHash, hash(secret)), isNull(gameAlerts.confirmedAt),
        gt(gameAlerts.requestedAt, new Date(+now - 86400_000))))
      .returning({ id: gameAlerts.id, appid: gameAlerts.appid });
    if (!row) return false;
    const [latest] = await tx.select().from(builds).where(and(eq(builds.appid, row.appid),
      lte(builds.timeUpdated, now))).orderBy(desc(builds.timeUpdated)).limit(1);
    if (latest) await tx.update(gameAlerts).set({ baseline: latest.buildid, cursorAt: now })
      .where(eq(gameAlerts.id, row.id));
    await tx.insert(consentEvents).values({ appid: row.appid, source: "game", event: "alert_confirm" });
    return true;
  });
}

export async function unsubscribeAlert(db: DbClient, secret: string) {
  await db.transaction(async tx => {
    const [row] = await tx.delete(gameAlerts).where(eq(gameAlerts.unsubscribeToken, secret))
      .returning({ appid: gameAlerts.appid });
    if (row) await tx.insert(consentEvents).values({ ...row, source: "game", event: "alert_unsubscribe" });
  });
}

// Handle one build per transaction. A failed send must not advance the cursor.
export async function deliverAlerts(db: DbClient, send = sendEmail, now = new Date()) {
  await db.delete(gameAlerts).where(and(isNull(gameAlerts.confirmedAt),
    lt(gameAlerts.requestedAt, new Date(+now - 86400_000))));
  const active = await db.select({ id: gameAlerts.id }).from(gameAlerts).where(isNotNull(gameAlerts.confirmedAt));
  let sent = 0;
  let failed = 0;
  for (const { id } of active) {
    try {
      while (await db.transaction(async tx => {
        const [row] = await tx.select().from(gameAlerts).where(eq(gameAlerts.id, id)).for("update");
        if (!row?.confirmedAt) return false;
        const [build] = await tx.select().from(builds).where(and(eq(builds.appid, row.appid),
          lte(builds.timeUpdated, now),
          row.cursorAt ? gte(builds.timeUpdated, row.cursorAt) : undefined,
          row.cursorAt ? gt(builds.timeUpdated, row.confirmedAt) : undefined,
          row.baseline ? ne(builds.buildid, row.baseline) : undefined,
          notExists(tx.select().from(alertDeliveries).where(and(
            eq(alertDeliveries.alertId, id), eq(alertDeliveries.buildid, builds.buildid),
          )))))
          .orderBy(row.cursorAt ? asc(builds.timeUpdated) : desc(builds.timeUpdated)).limit(1);
        if (!build) return false;
        // With no public history the first observed version is only a baseline.
        if (!row.cursorAt) {
          await tx.update(gameAlerts).set({ baseline: build.buildid, cursorAt: now }).where(eq(gameAlerts.id, id));
          return false;
        }
        await tx.update(gameAlerts).set({ cursorAt: build.timeUpdated }).where(eq(gameAlerts.id, id));
        const [delivery] = await tx.insert(alertDeliveries).values({ alertId: id, buildid: build.buildid })
          .onConflictDoNothing().returning();
        if (!delivery) return false;
        const [game] = await tx.select({ name: games.name, slug: games.slug }).from(games)
          .where(eq(games.appid, row.appid));
        const link = `${CANONICAL_ORIGIN}/newsletter/unsubscribe-alert?token=${row.unsubscribeToken}`;
        await send({
          to: row.email,
          subject: `New public build for ${game.name.replace(/[\r\n]/g, " ")}`,
          text: [
            `${game.name} · Public Steam build ${build.buildid} · ${build.timeUpdated.toISOString()}`,
            `Update history: ${CANONICAL_ORIGIN}/game/${game.slug}`,
            `Source: Steam public branch via https://api.steamcmd.net/v1/info/${row.appid}`,
            `Stop alerts for this game: ${link}`,
          ].join("\n\n"),
          headers: { "List-Unsubscribe": `<${link}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        }, `game-${row.appid}-build-${build.buildid}-alert-${id}`);
        return true;
      })) {
        sent++;
        if (send === sendEmail) await new Promise(resolve => setTimeout(resolve, 600));
      }
    } catch {
      failed++;
    }
  }
  return { sent, failed };
}
