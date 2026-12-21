import { z } from "zod";
import { getDb } from "../../../db";
import { creatorInquiries } from "../../../db/schema";
import { emailAddress } from "../../../lib/newsletter";
import { submissionLimit } from "../../../lib/submission-limit";

const limit = submissionLimit();
const inquiry = z.object({
  email: emailAddress,
  channel: z.string().trim().max(500).pipe(z.httpUrl()),
  topics: z.string().trim().min(1).max(800),
}).strict();

export async function POST(req: Request) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      req.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 400 });
  if (limit(req)) return new Response(null, { status: 429 });
  const body = inquiry.safeParse(await req.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400 });
  const db = getDb();
  if (!db) return new Response(null, { status: 503 });
  try {
    await db.insert(creatorInquiries).values(body.data);
    return Response.json({ ok: true }, { status: 201 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
