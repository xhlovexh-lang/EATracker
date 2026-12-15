import { submissionLimit } from "../../../lib/submission-limit";
import { getDb } from "../../../db";
import { emailAddress, newsletterReady, requestSubscription } from "../../../lib/newsletter";

const rateLimited = submissionLimit();

export async function POST(req: Request) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      req.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json({ ok: false }, { status: 400 });
  }
  if (rateLimited(req)) return Response.json({ ok: false }, { status: 429 });
  const body = await req.json().catch(() => null);
  const email = emailAddress.safeParse(body?.email);
  if (!email.success) return Response.json({ ok: false }, { status: 400 });
  const db = getDb();
  if (!db || !newsletterReady()) return Response.json({ ok: false }, { status: 503 });
  try {
    await requestSubscription(db, email.data);
    return Response.json({ ok: true }, { status: 202 });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
