import { alertPilot } from "../../../config/alert-pilot";
import { requestAlert } from "../../../lib/game-alerts";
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
  const alert = body?.kind === "alert";
  const appid = body?.appid;
  if (!email.success || (body.kind !== undefined && !alert && body.kind !== "weekly") ||
      (alert && !alertPilot.has(appid)) ||
      (appid !== undefined && (!Number.isSafeInteger(appid) || appid < 1 || appid > 2147483647))) return Response.json({ ok: false }, { status: 400 });
  const db = getDb();
  if (!db || !newsletterReady()) return Response.json({ ok: false }, { status: 503 });
  try {
    if (alert) await requestAlert(db, appid, email.data);
    else await requestSubscription(db, email.data, undefined, appid, body.source === "home");
    return Response.json({ ok: true }, { status: 202 });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
