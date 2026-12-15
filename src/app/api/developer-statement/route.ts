import { submissionLimit } from "../../../lib/submission-limit";
import { revalidatePath } from "next/cache";
import { getDb } from "../../../db";
import { publishStatement, statementInput } from "../../../lib/developer-claims";

const rateLimited = submissionLimit();

export async function POST(req: Request) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      req.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (rateLimited(req)) {
    return Response.json({ error: "Too many requests. Please try again in a minute." }, { status: 429 });
  }
  const parsed = statementInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Enter the complete code and 1–2,000 characters of plain text." }, { status: 400 });
  }
  const db = getDb();
  if (!db) return Response.json({ error: "Publishing is unavailable." }, { status: 503 });
  try {
    const slug = await publishStatement(db, parsed.data);
    if (!slug) {
      return Response.json({ error: "This code is invalid, expired or already used for this game." }, { status: 403 });
    }
    revalidatePath(`/game/${slug}`);
    return Response.json({ ok: true, slug });
  } catch {
    return Response.json({ error: "Unable to publish. Please try again later." }, { status: 503 });
  }
}
