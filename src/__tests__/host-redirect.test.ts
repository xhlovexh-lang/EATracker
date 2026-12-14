import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { pageUrls, SITE_URL } from "../lib/seo";
import {
  CANONICAL_HOST,
  CANONICAL_ORIGIN,
  LEGACY_REDIRECT_HOSTS,
  PATH_ALIAS_REDIRECTS,
  normalizeAliasPath,
  normalizeRequestHost,
  proxy,
} from "../proxy";

describe("canonical host cutover helpers", () => {
  it("keeps apex origin without trailing slash", () => {
    expect(CANONICAL_HOST).toBe("eatrackers.com");
    expect(CANONICAL_ORIGIN).toBe("https://eatrackers.com");
    expect(CANONICAL_ORIGIN.endsWith("/")).toBe(false);
  });

  it("lists www + clear-frames hosts for 301 (not vercel.app — that stays in vercel.json)", () => {
    expect(LEGACY_REDIRECT_HOSTS.has("www.eatrackers.com")).toBe(true);
    expect(LEGACY_REDIRECT_HOSTS.has("eatracker.clear-frames.com")).toBe(true);
    expect(LEGACY_REDIRECT_HOSTS.has("www.eatracker.clear-frames.com")).toBe(true);
    expect(LEGACY_REDIRECT_HOSTS.has("eatrackers.com")).toBe(false);
    expect(LEGACY_REDIRECT_HOSTS.has("eatrackers.vercel.app")).toBe(false);
  });

  it("normalizes Host values (case, port, forwarded list)", () => {
    expect(normalizeRequestHost("WWW.EAtrackers.com")).toBe("www.eatrackers.com");
    expect(normalizeRequestHost("eatracker.clear-frames.com:443")).toBe(
      "eatracker.clear-frames.com"
    );
    expect(normalizeRequestHost("www.eatrackers.com, eatrackers.com")).toBe(
      "www.eatrackers.com"
    );
    expect(normalizeRequestHost(null)).toBeNull();
    expect(normalizeRequestHost("   ")).toBeNull();
  });
});

describe("path alias redirects", () => {
  it("maps /longest-early-access → /longest-early-access-games", () => {
    expect(PATH_ALIAS_REDIRECTS["/longest-early-access"]).toBe(
      "/longest-early-access-games"
    );
  });

  it("normalizes trailing slashes for alias lookup", () => {
    expect(normalizeAliasPath("/longest-early-access/")).toBe(
      "/longest-early-access"
    );
    expect(normalizeAliasPath("/longest-early-access")).toBe(
      "/longest-early-access"
    );
    expect(normalizeAliasPath("/")).toBe("/");
  });
});

it("uses the same apex path for canonical and Open Graph metadata", () => {
  const path = "/genre/survival";
  expect(SITE_URL).toBe(CANONICAL_ORIGIN);
  const links = pageUrls(path);
  expect(links.alternates.canonical).toBe("https://eatrackers.com/genre/survival");
  expect(links.openGraph.url).toBe(links.alternates.canonical);
});

it.each([...LEGACY_REDIRECT_HOSTS])("redirects %s with path and query intact", (host) => {
  const response = proxy(new NextRequest("http://localhost/game/valheim?ref=link", {
    headers: { "x-forwarded-host": host },
  }));
  expect(response.status).toBe(301);
  expect(response.headers.get("location")).toBe("https://eatrackers.com/game/valheim?ref=link");
});
