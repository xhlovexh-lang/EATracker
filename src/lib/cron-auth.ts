import { NextResponse } from "next/server";

/** The VPS scheduler runs the CLI directly. Only authenticated manual requests use HTTP. */
export function authorizeCronRequest(req: Request): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  if (
    secret &&
    (req.headers.get("authorization") === `Bearer ${secret}` ||
      req.headers.get("x-cron-secret") === secret)
  ) {
    return null;
  }
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
