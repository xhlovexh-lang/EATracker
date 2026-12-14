import { and, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { CANONICAL_ORIGIN } from "../config/site";
import type { DbClient } from "../db";
import { subscribers } from "../db/schema";
import { feeds, isoWeek, weeklyKinds, type Entry } from "./event-index";
import { sendEmail, type Message } from "./newsletter";

export function previousWeek(now: Date) {
  return isoWeek(new Date(now.getTime() - 7 * 86400_000));
}

export function weeklyDigest(week: string, entries: Entry[]) {
  const sections = weeklyKinds.map((kind) => {
    const group = entries.filter((item) => item.kind === kind);
    const links = group.slice(0, 10).map(({ game }) =>
      `• ${game.name.replace(/[\r\n]/g, " ")}\n  ${CANONICAL_ORIGIN}/game/${game.slug}`);
    return [`${feeds[kind].label} (${group.length})`, ...links].join("\n");
  });
  return [
    `Early Access Weekly · ${week.toUpperCase()} (UTC)`,
    ...sections,
    `See all changes for the week\n${CANONICAL_ORIGIN}/this-week/${week}`,
  ].join("\n\n");
}

export function weeklyMessage(week: string, digest: string, to: string, token: string): Message {
  const link = `${CANONICAL_ORIGIN}/newsletter/unsubscribe?token=${token}`;
  return {
    to,
    subject: `Early Access Weekly · ${week.toUpperCase()}`,
    text: `${digest}\n\nYou confirmed your subscription to EA Tracker.\nUnsubscribe\n${link}`,
    headers: {
      "List-Unsubscribe": `<${link}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

// Recheck consent under a row lock. The provider key covers retries after an
// accepted request whose database transaction could not commit.
export async function deliverWeek(db: DbClient, week: string, digest: string, send = sendEmail) {
  const eligible = and(isNotNull(subscribers.confirmedAt),
    or(isNull(subscribers.lastSentWeek), lt(subscribers.lastSentWeek, week)));
  const recipients = await db.select({ id: subscribers.id }).from(subscribers).where(eligible);
  let sent = 0;
  let failed = 0;
  for (const { id } of recipients) {
    try {
      const delivered = await db.transaction(async (tx) => {
        const [row] = await tx.select().from(subscribers)
          .where(and(eq(subscribers.id, id), eligible)).for("update");
        if (!row) return false;
        const message = weeklyMessage(week, digest, row.email, row.unsubscribeToken);
        await send(message, `weekly-${week}-${id}`);
        await tx.update(subscribers).set({ lastSentWeek: week }).where(eq(subscribers.id, id));
        return true;
      });
      if (delivered) sent++;
    } catch {
      failed++;
    }
    // Leave capacity for concurrent confirmation mail.
    await new Promise((resolve) => setTimeout(resolve, 650));
  }
  return { sent, failed };
}
