import { describe, it, expect } from "vitest";
import {
  CANONICAL_HOST,
  CANONICAL_ORIGIN,
  LEGACY_REDIRECT_HOSTS,
  PATH_ALIAS_REDIRECTS,
  normalizeAliasPath,
  normalizeRequestHost,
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
