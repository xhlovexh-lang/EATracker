import { mkdir, rename, writeFile } from "node:fs/promises";
import { z } from "zod";
import { CANONICAL_HOST, CANONICAL_ORIGIN } from "../src/config/site";
import { authenticate, searchConsole, shiftDay } from "./gsc-api";
import { renderReport } from "./gsc-render";

async function siteData(path: string) {
  const response = await fetch(CANONICAL_ORIGIN + path, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(path + " failed, HTTP " + response.status);
  return response;
}

async function main() {
  const site = process.env.GSC_SITE_URL || "sc-domain:" + CANONICAL_HOST;
  const api = searchConsole(await authenticate(), site);
  const now = new Date();
  const period = await api.period(now);
  const [pages, pairs, regional, index, lists] = await Promise.all([
    api.rows(period, ["page"]),
    api.rows(period, ["query", "page"]),
    api.rows(period, ["page", "country"]),
    siteData("/api/search-index"),
    siteData("/sitemaps/lists.xml"),
  ]);
  const catalog = z.object({
    source: z.literal("database"),
    experimentStart: z.iso.date().nullable(),
    items: z.array(z.object({
      appid: z.number().int(), status: z.string(), slug: z.string(), name: z.string(), variant: z.enum(["A", "B"]).optional(),
    })).nonempty(),
  }).parse(await index.json());
  const listPaths = Array.from((await lists.text()).matchAll(/<loc>([^<]+)<\/loc>/g),
    match => new URL(match[1]).pathname);
  if (!listPaths.length) throw new Error("No list pages in the sitemap");

  const startDate = catalog.experimentStart;
  let experimentPages;
  if (startDate && shiftDay(startDate, 27) <= period.endDate) {
    experimentPages = startDate === period.startDate ? pages :
      await api.rows({ startDate, endDate: shiftDay(startDate, 27) }, ["page"]);
  }
  const report = renderReport({ period, pages, pairs, regional, listPaths, catalog, experimentPages });
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(now);
  const file = "docs/gsc/" + day + ".md";
  await mkdir("docs/gsc", { recursive: true, mode: 0o700 });
  const temporary = file + "." + process.pid + ".tmp";
  await writeFile(temporary, report, { mode: 0o600 });
  await rename(temporary, file);
  console.log(file, pages.length, "pages,", pairs.length, "query/page pairs");
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "GSC report failed");
  process.exitCode = 1;
});
