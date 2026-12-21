import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { CANONICAL_ORIGIN } from "../config/site";
import type { DbClient } from "../db";
import { consentEvents, subscribers } from "../db/schema";

const DAY = 86400_000;
export const emailAddress = z.string().trim().max(254).email().toLowerCase();
export const validToken = /^[a-f0-9]{64}$/;
export const token = () => randomBytes(32).toString("hex");
export const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export const newsletterReady = () => Boolean(process.env.RESEND_API_KEY && process.env.NEWSLETTER_FROM);

export interface Message {
  to: string;
  subject: string;
  text: string;
  headers?: Record<string, string>;
}

export async function sendEmail(message: Message, key: string) {
  if (!newsletterReady()) throw new Error("Email delivery is not configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({ ...message, from: process.env.NEWSLETTER_FROM }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Email provider returned HTTP ${response.status}`);
}

export async function requestSubscription(db: DbClient, email: string, send = sendEmail, sourceAppid?: number, home = false) {
  const source = sourceAppid ? "game" : home ? "home" : "weekly";
  const confirmation = token();
  const confirmationHash = hash(confirmation);
  const requestedAt = new Date();
  const [row] = await db.insert(subscribers).values({
    email, source, sourceAppid, confirmationHash, requestedAt, unsubscribeToken: token(),
  }).onConflictDoUpdate({
    target: subscribers.email,
    set: { confirmationHash, requestedAt, source, sourceAppid: sourceAppid ?? null },
    setWhere: and(isNull(subscribers.confirmedAt),
      lt(subscribers.requestedAt, new Date(requestedAt.getTime() - 3600_000))),
  }).returning({ id: subscribers.id });

  // Keep responses indistinguishable for existing subscribers and recent requests.
  if (!row) return;
  try {
    await send({
      to: email,
      subject: "Confirm your EA Tracker weekly email",
      text: [
        "Confirm your email to receive a Monday recap of Steam Early Access changes.",
        `${CANONICAL_ORIGIN}/newsletter/confirm?token=${confirmation}`,
        "This link expires in 24 hours. If you didn't request the email, you can ignore it.",
      ].join("\n\n"),
    }, `confirm-${confirmationHash}`);
  } catch {
    // Allow immediate retry without deleting a newer request.
    await db.delete(subscribers).where(eq(subscribers.confirmationHash, confirmationHash));
    throw new Error("Could not send confirmation");
  }
}

export async function confirmSubscription(db: DbClient, value: string, now = new Date()) {
  return db.transaction(async tx => {
    const [row] = await tx.update(subscribers).set({ confirmedAt: now, confirmationHash: null })
      .where(and(eq(subscribers.confirmationHash, hash(value)), isNull(subscribers.confirmedAt),
        gt(subscribers.requestedAt, new Date(now.getTime() - DAY))))
      .returning({ appid: subscribers.sourceAppid, source: subscribers.source });
    if (row) await tx.insert(consentEvents).values({ ...row, event: "newsletter_confirm" });
    return Boolean(row);
  });
}

export async function unsubscribe(db: DbClient, value: string) {
  await db.transaction(async tx => {
    const [row] = await tx.delete(subscribers).where(eq(subscribers.unsubscribeToken, value))
      .returning({ appid: subscribers.sourceAppid, source: subscribers.source });
    if (row) await tx.insert(consentEvents).values({ ...row, event: "newsletter_unsubscribe" });
  });
}

export async function removeExpiredRequests(db: DbClient) {
  await db.delete(subscribers).where(and(isNull(subscribers.confirmedAt),
    lt(subscribers.requestedAt, sql`now() - interval '24 hours'`)));
}
