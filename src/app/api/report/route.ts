import { submissionLimit } from "../../../lib/submission-limit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "../../../db";
import { claimInput, requestClaim } from "../../../lib/developer-claims";
import { reports } from "../../../db/schema";

const correctionInput = z.object({
  appid: z.number().int().positive(),
  kind: z.enum(["external_roadmap", "incorrect_date", "left_ea", "other"]),
  url: z.string().url().optional(),
  message: z.string().min(5).max(2000),
  email: z.string().email().optional(),
  turnstileToken: z.string().optional(),
});
const ReportPayloadSchema = z.discriminatedUnion("kind", [claimInput, correctionInput]);

const rateLimited = submissionLimit();

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (body?.kind === "developer_claim") {
      if (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
          req.headers.get("sec-fetch-site") === "cross-site") {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
      }
      if (rateLimited(req)) {
        return Response.json({ error: "Too many requests. Please try again in a minute." }, { status: 429 });
      }
    }
    const parsed = ReportPayloadSchema.safeParse(body);

    if (!parsed.success && body?.kind === "developer_claim") {
      return NextResponse.json({ error: "Please enter a work email, a public HTTPS link and a description of your role." }, { status: 400 });
    }
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid submission fields. Please provide a valid Steam AppID and message." },
        { status: 400 }
      );
    }

    // Optional Cloudflare Turnstile verification if TURNSTILE_SECRET_KEY is configured (Spec Section 14)
    if (process.env.TURNSTILE_SECRET_KEY && parsed.data.turnstileToken) {
      const verifyRes = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            secret: process.env.TURNSTILE_SECRET_KEY,
            response: parsed.data.turnstileToken,
          }),
        }
      );
      const verifyJson = (await verifyRes.json()) as { success?: boolean };
      if (!verifyJson.success) {
        return NextResponse.json(
          { error: "Turnstile verification failed." },
          { status: 403 }
        );
      }
    }

    const db = getDb();
    if (!db) return NextResponse.json({ error: "Submission is unavailable." }, { status: 503 });
    if (parsed.data.kind === "developer_claim") {
      if (!await requestClaim(db, parsed.data)) {
        return NextResponse.json({ error: "Game not found." }, { status: 404 });
      }
      return NextResponse.json({ ok: true }, { status: 202 });
    }
    await db.insert(reports).values({
      appid: parsed.data.appid,
      kind: parsed.data.kind,
      url: parsed.data.url ?? null,
      message: parsed.data.message,
      email: parsed.data.email ?? null,
      status: "pending",
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to process report request." },
      { status: 500 }
    );
  }
}
