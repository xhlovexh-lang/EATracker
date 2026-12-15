import { readFileSync, writeFileSync } from "node:fs";
import { Client } from "pg";
import { csv, snapshot, summarize } from "../src/lib/research";

async function build() {
  const dir = "public/research/2026/";
  function read(file: string | number) {
    return JSON.parse(readFileSync(file, "utf8"));
  }
  async function query() {
    if (!process.env.DATABASE_URL)
      throw Error("Set DATABASE_URL or use --replay");
    const db = new Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    try {
      const result = await db.query(
        readFileSync("scripts/research.sql", "utf8"),
      );
      return result.rows[0].json_build_object;
    } finally {
      await db.end();
    }
  }
  const mode = process.argv[2];
  if (mode && !["--stdin", "--replay"].includes(mode))
    throw Error("Invalid input mode");
  const sample = snapshot.parse(
    mode === "--stdin"
      ? read(0)
      : mode === "--replay"
        ? read(dir + "sample.json")
        : await query(),
  );
  if (!sample.captured.startsWith("2026-"))
    throw Error("Expected a 2026 snapshot");
  const report = summarize(sample);
  writeFileSync(dir + "sample.json", JSON.stringify(sample) + "\n");
  writeFileSync(dir + "games.csv", csv(sample));
  writeFileSync(dir + "report.json", JSON.stringify(report, null, 2) + "\n");
  console.log(report.tracked, "games as of", report.date);
}
build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
