import { createHash } from "node:crypto";
import { and, eq, gt, isNotNull } from "drizzle-orm";
import { z } from "zod";
import type { DbClient } from "../db";
import { games, reports } from "../db/schema";
import { emailAddress, validToken } from "./newsletter";

const appid = z.number().int().positive().max(2147483647);
export const claimInput = z.strictObject({
  appid, kind: z.literal("developer_claim"), email: emailAddress,
  url: z.string().trim().max(2048).url().refine(value => {
    if (!URL.canParse(value)) return false;
    const link = new URL(value);
    return link.protocol === "https:" && !link.username && !link.password;
  }),
  message: z.string().trim().min(5).max(2000).refine(s => !s.includes("\0")),
  turnstileToken: z.string().optional(),
});

export const statementInput = z.strictObject({
  appid, code: z.string().trim().regex(validToken),
  // Check for blank input without trimming or otherwise rewriting the quote.
  statement: z.string().min(1).max(2000).refine(s => !!s.trim() && !s.includes("\0")),
});

export const claimHash = (code: string) =>
  createHash("sha256").update(code).digest("hex");

const verified = (gameId: number) => and(
  eq(reports.appid, gameId),
  eq(reports.kind, "developer_claim"),
  eq(reports.status, "verified"),
  isNotNull(reports.claimVerifiedAt),
);

export async function requestClaim(db: DbClient, input: z.infer<typeof claimInput>) {
  const [game] = await db.select({ appid: games.appid }).from(games)
    .where(eq(games.appid, input.appid));
  if (!game) return false;
  // A repeated request cannot overwrite evidence already under review.
  await db.insert(reports).values({
    appid: game.appid, kind: "developer_claim", status: "pending",
    email: input.email, message: input.message, url: input.url,
  }).onConflictDoNothing();
  return true;
}

export async function publishedStatement(db: DbClient | null, gameId: number) {
  if (!db) return null;
  const [row] = await db.select({
    text: reports.roadmapStatement, date: reports.statementAt,
  }).from(reports).where(and(verified(gameId), isNotNull(reports.statementAt)));
  return row?.text && row.date ? { text: row.text, date: row.date } : null;
}

export async function publishStatement(db: DbClient, input: z.infer<typeof statementInput>) {
  const [game] = await db.select({ slug: games.slug }).from(games).where(eq(games.appid, input.appid));
  if (!game) return null;
  const now = new Date();
  // Consuming the code and replacing the public quote must be one atomic write.
  const [saved] = await db.update(reports).set({
    roadmapStatement: input.statement, statementAt: now,
    claimCodeHash: null, claimCodeExpiresAt: null,
  }).where(and(
    verified(input.appid), eq(reports.claimCodeHash, claimHash(input.code)),
    gt(reports.claimCodeExpiresAt, now),
  )).returning({ id: reports.id });
  return saved ? game.slug : null;
}
