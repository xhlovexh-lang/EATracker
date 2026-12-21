import { NextResponse } from "next/server";
import { ensureSchema } from "../../../../db/migrate";
import { getGameCountFromDb } from "../../../../lib/repository";
import { getImportedGamesJsonCount } from "../../../../lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A successful bootstrap is valid for this process. Never run DDL on every probe.
let bootstrap: ReturnType<typeof ensureSchema> | undefined;

/**
 * Preview/production check that Postgres is reachable.
 * Returns game row count only — never echoes connection strings or secrets.
 * jsonFallbackCount is data/imported-games.json only (never demo seed rows).
 */
export async function GET() {
  const jsonFallbackCount = getImportedGamesJsonCount();

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      {
        ok: false,
        databaseConfigured: false,
        gameCount: null,
        jsonFallbackCount,
        message: "DATABASE_URL is not set; site will serve JSON fallback.",
      },
      { status: 503 }
    );
  }

  // Ensure tables exist (idempotent) so a fresh database reports a real count.
  const migrated = await (bootstrap ??= ensureSchema());
  if (!migrated.ok) {
    bootstrap = undefined;
    return NextResponse.json(
      {
        ok: false,
        databaseConfigured: true,
        gameCount: null,
        jsonFallbackCount,
        message: "Database migrate failed",
      },
      { status: 503 }
    );
  }

  const countResult = await getGameCountFromDb();
  if (!countResult.ok) {
    return NextResponse.json(
      {
        ok: false,
        databaseConfigured: true,
        gameCount: null,
        jsonFallbackCount,
        message: "Database query failed",
      },
      { status: 503 }
    );
  }

  const ready = (countResult.count ?? 0) > 0;
  return NextResponse.json({
    ok: ready,
    databaseConfigured: true,
    gameCount: countResult.count,
    jsonFallbackCount,
    usingFallback: false,
    message: ready ? "Database reachable" : "Database catalog is empty",
  }, { status: ready ? 200 : 503 });
}
