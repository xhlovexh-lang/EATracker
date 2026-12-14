import { getDb } from "../../../db";
import { emailAddress, newsletterReady, requestSubscription } from "../../../lib/newsletter";

// One VPS process. Cap requests from a single source as well as total provider usage.
// The database independently limits each address across restarts.
const attempts = new Map<string, number>();
let resetAt = 0;
let count = 0;
function rateLimited(req: Request) {
  if (Date.now() >= resetAt) {
    resetAt = Date.now() + 60_000;
    attempts.clear();
    count = 0;
  }
  if (++count > 30) return true;
  const source = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  if (!source) return false;
  const n = (attempts.get(source) ?? 0) + 1;
  attempts.set(source, n);
  return n > 5;
}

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
