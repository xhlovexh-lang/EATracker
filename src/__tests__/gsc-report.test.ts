import { generateKeyPairSync, verify } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { authenticate, searchConsole, type Row } from "../../scripts/gsc-api";
import { renderReport } from "../../scripts/gsc-render";
import { getAllGames } from "../lib/catalog";
import { buildGameSeoMeta, gameTitleTest, titleExperimentStart } from "../lib/seo";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const now = new Date("2026-12-15T03:00:00Z");
const example = {
  ...getAllGames()[0], name: "Example", appid: 120, indexable: true,
  status: "active" as const, isEarlyAccess: true, announcements: [],
  lastShipAt: "2026-11-30T03:00:00Z", lastDevPostAt: "2026-12-14T02:00:00Z",
};

it("uses the tens digit, the last ship date and the reporting timezone", () => {
  vi.stubEnv("TITLE_EXPERIMENT_START", "2026-12-15");
  expect(titleExperimentStart(now)).toBeNull();
  vi.stubEnv("TITLE_EXPERIMENT_START", "2026-12-14");
  expect(buildGameSeoMeta(example, now).title).toBe("Is Example Abandoned? Last Steam update 15 days ago");
  expect(buildGameSeoMeta({ ...example, appid: 130 }, now).title).toBe("Example Early Access Status (Nov 2026)");
  expect(gameTitleTest({ ...example, appid: 129 }, now)?.variant).toBe("A");
  expect(gameTitleTest({ ...example, lastShipAt: null, lastBuildAt: null, lastPatchAt: null }, now)).toBeNull();
  expect(gameTitleTest({ ...example, isEarlyAccess: false }, now)).toBeNull();
  expect(gameTitleTest({ ...example, indexable: false }, now)).toBeNull();
  expect(gameTitleTest({ ...example, name: "x".repeat(80) }, now)).toBeNull();
});

it("signs a read-only service account assertion and does not expose malformed secrets", async () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const post = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ access_token: "mock" }));
  vi.stubGlobal("fetch", post);
  await expect(authenticate("not-a-real-secret")).rejects.toThrow(/^Invalid service account JSON or signing key$/);
  expect(await authenticate(JSON.stringify({
    client_email: "test@example.org",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  }))).toBe("mock");
  const [url, params] = post.mock.calls[0];
  const [header, body, signature] = (params.body as URLSearchParams).get("assertion")!.split(".");
  expect(verify("RSA-SHA256", Buffer.from(header + "." + body), publicKey, Buffer.from(signature, "base64url"))).toBe(true);
  expect(JSON.parse(Buffer.from(body, "base64url").toString())).toMatchObject({
    aud: url, scope: "https://www.googleapis.com/auth/webmasters.readonly",
  });
});

const row = (keys: string[], impressions = 100, clicks = 1, position = 5): Row =>
  ({ keys, impressions, clicks, position });

it("queries a complete 28-day window across month boundaries and paginates", async () => {
  const post = vi.fn(async (_url: string, init: RequestInit) => {
    const q = JSON.parse(String(init.body));
    if (q.dataState === "all") return Response.json({ metadata: { first_incomplete_date: "2026-12-12" } });
    return Response.json(q.startRow === 0 ? { rows: [row(["one","/stats"]), row(["two","/"])] } : {});
  });
  vi.stubGlobal("fetch", post);
  const api = searchConsole("mock", "sc-domain:eatrackers.com");
  const period = await api.period(now);
  expect(period).toEqual({ startDate: "2026-11-14", endDate: "2026-12-11" });
  expect(await api.rows(period, ["query", "page"], 2)).toHaveLength(2);
  const [url, last] = post.mock.calls[2];
  expect(url).toContain("sc-domain%3Aeatrackers.com");
  expect(JSON.parse(String(last.body))).toMatchObject({ dataState: "final", startRow: 2, rowLimit: 2 });
});

it("uses per-page thresholds, checks dedicated pages site-wide, and merges URL aliases", () => {
  const report = renderReport({
    period: { startDate: "2026-11-14", endDate: "2026-12-11" },
    catalog: { items: [{ name: "Example", slug: "example" }], experimentStart: null },
    listPaths: ["/", "/guides/buying-guide"],
    pages: [row(["/good"]), row(["/edge"], 101, 2, 20), row(["/low"], 99),
      row(["/high-ctr"], 100, 2), row(["/bad-rank"], 500, 0, 20.01)],
    pairs: [row(["is Example abandoned?", "/"]), row(["buying guide", "/"]),
      row(["new | query", "/stats"]), row(["new | query", "/game/a"]),
      row(["duplicate", "/stats"]), row(["duplicate", "/stats/?ref=1"]),
      row(["external", "https://example.com/"]), row(["empty", "/"], 0, 0)],
  });
  expect(report).toContain("/good");
  expect(report).toContain("/edge");
  expect(report).not.toMatch(/low|high-ctr|bad-rank|Example|buying guide|external|empty/);
  expect(report).toContain("new &#124; query");
  expect(report.split("## 3.")[1]).not.toContain("duplicate");
});

it("excludes experiment pages from rewrites and compares total clicks over total impressions", () => {
  const input = {
    period: { startDate: "2026-11-14", endDate: "2026-12-11" },
    catalog: { items: ["a","b","c"].map(slug => ({
      name: slug, slug, variant: slug === "b" ? "B" as const : "A" as const,
    })), experimentStart: "2026-11-14" },
    listPaths: [], pairs: [], pages: [row(["/game/a"]), row(["/game/b"], 100, 8), row(["/game/c"], 900, 39)],
  };
  expect(renderReport(input)).toContain("暂不比较");
  const report = renderReport({ ...input, experimentPages: input.pages });
  expect(report).not.toContain("/game/a");
  expect(report).toContain("| A | 2 | 1000 | 40 | 4.00% |");
  expect(report).toContain("| B | 1 | 100 | 8 | 8.00% |");
});

it("reports US and Canadian pilot pages with impression-weighted positions and zero rows", async () => {
  const { pilotTable } = await import("../../scripts/gsc-render");
  const report = pilotTable({ experimentStart: null, items: [
    { appid: 108600, slug: "project-zomboid", name: "Project Zomboid", status: "active", variant: "A" },
    { appid: 892970, slug: "valheim", name: "Valheim" },
    { appid: 11, slug: "other", name: "Other" },
  ] }, [
    row(["/game/project-zomboid", "usa"], 1, 1, 6),
    row(["/game/project-zomboid", "CAN"], 3, 0, 10),
    row(["/game/project-zomboid", "gbr"], 1000, 300, 1),
    row(["/game/other", "usa"], 800, 0),
  ]);
  expect(report).toContain("active | A | 1 | 3 | 4 | 1 | 25.00% | 9.00");
  expect(report).toContain("/game/valheim | — | — | 0 | 0 | 0 | 0 | — | —");
  expect(report).not.toContain("/game/other");
});
