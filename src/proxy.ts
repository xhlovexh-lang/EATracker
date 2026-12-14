import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isLegacyGoneSlug } from "./lib/legacy-slugs";
import { CANONICAL_ORIGIN } from "./config/site";
export { CANONICAL_HOST, CANONICAL_ORIGIN } from "./config/site";

/**
 * Hostnames that must 301 to {@link CANONICAL_ORIGIN} with path + query preserved.
 * Vercel preview host `eatrackers.vercel.app` is handled in vercel.json (PRs #15/#16).
 */
export const LEGACY_REDIRECT_HOSTS = new Set([
  "www.eatrackers.com",
  "eatracker.clear-frames.com",
  "www.eatracker.clear-frames.com",
]);

/**
 * Same-host path aliases → permanent destination (query string preserved).
 * Keys are normalized without a trailing slash (except bare `/`).
 */
export const PATH_ALIAS_REDIRECTS: Record<string, string> = {
  "/longest-early-access": "/longest-early-access-games",
};

/** Normalize pathname for alias lookup (strip trailing slash except root). */
export function normalizeAliasPath(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

/** Normalize Host / X-Forwarded-Host (strip port, lowercase). */
export function normalizeRequestHost(raw: string | null): string | null {
  if (!raw) return null;
  const host = raw.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!host) return null;
  // Drop trailing port (e.g. eatrackers.com:443) but keep IPv6 brackets untouched — we only see DNS names.
  return host.replace(/:\d+$/, "");
}

export function resolveIncomingHost(request: NextRequest): string | null {
  return (
    normalizeRequestHost(request.headers.get("x-forwarded-host")) ||
    normalizeRequestHost(request.headers.get("host"))
  );
}

/**
 * Fake SEED_GAMES demo slugs are permanently removed.
 * Next.js App Router has no first-class `gone()` yet, so this proxy returns
 * a real HTTP 410 (preferred over a 301-to-home for invented titles).
 *
 * Also 301s legacy / www hosts to the SEO primary origin (eatrackers.com).
 */
export function proxy(request: NextRequest) {
  const incomingHost = resolveIncomingHost(request);
  if (incomingHost && LEGACY_REDIRECT_HOSTS.has(incomingHost)) {
    const dest = new URL(CANONICAL_ORIGIN);
    dest.pathname = request.nextUrl.pathname;
    dest.search = request.nextUrl.search;
    return NextResponse.redirect(dest, 301);
  }

  const aliasPath = normalizeAliasPath(request.nextUrl.pathname);
  const aliasDestination = PATH_ALIAS_REDIRECTS[aliasPath];
  if (aliasDestination) {
    const dest = new URL(CANONICAL_ORIGIN);
    dest.search = request.nextUrl.search;
    dest.pathname = aliasDestination;
    return NextResponse.redirect(dest, 301);
  }

  const match = request.nextUrl.pathname.match(/^\/game\/([^/]+)\/?$/);
  if (!match) return NextResponse.next();

  const slug = match[1]!;
  if (!isLegacyGoneSlug(slug)) return NextResponse.next();

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="robots" content="noindex, nofollow" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>410 Gone · EA Trackers</title>
  <style>
    body { margin: 0; font-family: ui-sans-serif, system-ui, sans-serif; background: #020617; color: #e2e8f0; }
    main { max-width: 36rem; margin: 0 auto; padding: 4rem 1.25rem; text-align: center; }
    h1 { font-size: 1.5rem; margin: 0 0 0.75rem; }
    p { color: #94a3b8; line-height: 1.5; margin: 0 0 1.5rem; }
    a { color: #34d399; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <main>
    <h1>410 Gone</h1>
    <p>This demo game page was removed. It was never a real catalog entry.</p>
    <p><a href="/">Back to EA Trackers</a></p>
  </main>
</body>
</html>`;

  return new NextResponse(html, {
    status: 410,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
    },
  });
}

export const config = {
  // Host redirects need broad coverage (include bare `/`); skip Next internals / common static assets.
  matcher: [
    "/",
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
