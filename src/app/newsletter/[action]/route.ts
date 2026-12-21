import { confirmAlert, unsubscribeAlert } from "../../../lib/game-alerts";
import { getDb } from "../../../db";
import { confirmSubscription, unsubscribe, validToken } from "../../../lib/newsletter";

type Context = { params: Promise<{ action: string }> };

// Standalone responses keep bearer links out of analytics and third-party requests.
function result(message: string, status = 200, button?: string) {
  return new Response(`<!doctype html><html lang="en"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>EA Tracker email</title>
    <style>body{margin:12vh auto;max-width:32rem;padding:1.5rem;background:#020617;color:#e2e8f0;font:18px/1.6 system-ui}a{color:#6ee7b7}button{cursor:pointer;padding:.8rem 1.3rem;background:#6ee7b7;border:0;border-radius:.5rem;font-weight:bold}</style>
    </head><body><main><a href="/">EA Tracker</a><h1>Email preferences</h1><p>${message}</p>
    ${button ? `<form method="post"><button>${button}</button></form>` : ""}
    </main></body></html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
    },
  });
}

async function handle(req: Request, { params }: Context) {
  const { action } = await params;
  const alert = action === "confirm-alert" || action === "unsubscribe-alert";
  if (!alert && action !== "unsubscribe" && action !== "confirm") return result("Page not found.", 404);
  const value = new URL(req.url).searchParams.get("token") ?? "";
  if (!validToken.test(value)) return result("Invalid link.", 400);

  // Link scanners can fetch GET requests. Only an intentional POST changes consent.
  if (req.method === "GET") {
    if (alert) return action === "confirm-alert"
      ? result("Receive public build alerts only for the game named in your email.", 200, "Confirm game alert")
      : result("Stop alerts for this game only. Other subscriptions will stay active.", 200, "Unsubscribe");
    return action === "confirm"
      ? result("Receive one recap of Steam Early Access changes every Monday.", 200, "Confirm subscription")
      : result("Stop receiving EA Tracker email emails.", 200, "Unsubscribe");
  }
  const db = getDb();
  if (!db) return result("Please try again later.", 503);
  try {
    if (action === "confirm-alert") {
      return await confirmAlert(db, value)
        ? result("Game alert confirmed. We will email you when we detect a new public build.")
        : result("This link expired or was already used. Request another on the game page.", 410);
    }
    if (action === "unsubscribe-alert") {
      await unsubscribeAlert(db, value);
      return result("Alerts for this game have stopped.");
    }
    if (action === "unsubscribe") {
      await unsubscribe(db, value);
      return result("You are unsubscribed.");
    }
    return await confirmSubscription(db, value)
      ? result("Your email is confirmed. Look for your first recap on Monday.")
      : result("This link expired or was already used. You can sign up again on the homepage.", 410);
  } catch {
    return result("Please try again later.", 503);
  }
}

export { handle as GET, handle as POST };
