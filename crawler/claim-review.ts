import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { CANONICAL_ORIGIN } from "../src/config/site";
import type { DbClient } from "../src/db";
import { games, reports } from "../src/db/schema";
import { claimHash } from "../src/lib/developer-claims";
import { sendEmail } from "../src/lib/newsletter";

const claim = eq(reports.kind, "developer_claim");

export async function reviewQueue(db: DbClient, id?: number) {
  return db.select({
    id: reports.id, appid: reports.appid, game: games.name, email: reports.email,
    evidence: reports.url, note: reports.message, status: reports.status,
    requested: reports.createdAt, verified: reports.claimVerifiedAt, published: reports.statementAt,
  }).from(reports).innerJoin(games, eq(games.appid, reports.appid))
    .where(and(claim, id ? eq(reports.id, id) : eq(reports.status, "pending")))
    .orderBy(reports.id);
}

// Called only by the VPS operator after independently checking the studio's contact.
export async function issueCode(db: DbClient, id: number, action: "verify" | "renew", send = sendEmail) {
  const [report] = await reviewQueue(db, id);
  if (!report?.email) throw new Error("Claim unavailable");
  const code = randomBytes(32).toString("hex");
  const hash = claimHash(code);
  const now = new Date();
  await db.transaction(async tx => {
    const [row] = await tx.update(reports).set({
      status: "verified",
      claimVerifiedAt: action === "verify" ? now : report.verified,
      claimCodeHash: hash,
      claimCodeExpiresAt: new Date(now.getTime() + 7 * 86400_000),
    }).where(and(claim, eq(reports.id, id),
      eq(reports.status, action === "verify" ? "pending" : "verified")))
      .returning({ email: reports.email });
    if (!row?.email) throw new Error("Claim not eligible");
    // Roll back the approval/rotation if the provider rejects this delivery.
    await send({
      to: row.email, subject: "Your EA Tracker developer publishing code",
      text: [
        `You can publish a developer statement for ${report.game} (Steam AppID ${report.appid}).`,
        `${CANONICAL_ORIGIN}/developer/${report.appid}#publish`,
        `One-time code: ${code}`,
        "This code expires in seven days. Keep it private. A new statement replaces the previous one.",
        "Your statement is public and has no effect on the game’s activity score or status.",
      ].join("\n\n"),
    }, "developer-" + hash);
  });
}

export async function removeClaim(db: DbClient, id: number, action: "dismiss" | "revoke") {
  const [row] = await db.update(reports).set({
    status: action === "revoke" ? "revoked" : "dismissed",
    claimCodeHash: null, claimCodeExpiresAt: null,
  }).where(and(claim, eq(reports.id, id),
    eq(reports.status, action === "revoke" ? "verified" : "pending")))
    .returning({ appid: reports.appid });
  if (!row) throw new Error("Claim not eligible");
  return row.appid;
}
