import { runCrawlJob, syncSingleApp, type CrawlJobName } from "./jobs";

export function exceedsFailureThreshold(ok: number, failed: number): boolean {
  return failed > (ok + failed) * 0.1;
}

async function main() {
  const [, , command, arg] = process.argv;

  if (command === "app" && arg) {
    const appid = Number.parseInt(arg, 10);
    console.log(`[Crawler] Syncing single appid=${appid}...`);
    await syncSingleApp(appid);
    console.log(`[Crawler] Done syncing appid=${appid}.`);
    return;
  }

  const job = (command || "refresh-store") as CrawlJobName;
  const allowed: CrawlJobName[] = [
    "discover",
    "refresh-hot",
    "refresh-store",
    "refresh-news",
    "refresh-players",
    "refresh-reviews",
    "rescore",
    "seed-migrate",
  ];
  if (!allowed.includes(job)) {
    console.error(`[Crawler] Unknown job "${command}". Allowed: ${allowed.join(", ")}`);
    process.exit(1);
  }

  if (job === "seed-migrate") {
    const { ensureSchema } = await import("../src/db/migrate");
    const { seedFromImportedJson } = await import("../src/db/seed");
    const migrated = await ensureSchema();
    if (!migrated.ok) {
      console.error("[Crawler] migrate failed:", migrated.error);
      process.exit(1);
    }
    const seeded = await seedFromImportedJson();
    if (seeded.error) throw new Error(seeded.error);
    console.log("[Crawler] seed-migrate:", seeded);
    return;
  }

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for crawler jobs");
  }
  const result = await runCrawlJob(job, undefined, {
    allReviews: job === "refresh-reviews" && arg === "--all",
  });
  console.log("[Crawler] result:", result);
  if (exceedsFailureThreshold(result.ok, result.failed)) {
    console.error(
      `[Crawler Alert] Failure rate exceeded 10% (${result.failed}/${result.ok + result.failed})`
    );
    process.exit(1);
  }
}

if (require.main === module || process.argv[1]?.endsWith("crawler/index.ts")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
