import { Pool } from "pg";

/**
 * Idempotent schema setup for Postgres. Safe to run on every cron
 * invocation — uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS only.
 */
export async function ensureSchema(databaseUrl = process.env.DATABASE_URL): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!databaseUrl) {
    return { ok: false, error: "DATABASE_URL is not set" };
  }

  const pool = new Pool({ connectionString: databaseUrl });

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS games (
        appid integer PRIMARY KEY,
        name text NOT NULL,
        slug text NOT NULL UNIQUE,
        type text DEFAULT 'game',
        is_free boolean DEFAULT false,
        price_cents integer,
        currency text DEFAULT 'USD',
        developers text[] DEFAULT '{}',
        publishers text[] DEFAULT '{}',
        genres text[] DEFAULT '{}',
        tags text[] DEFAULT '{}',
        header_image text,
        short_description text,
        is_early_access boolean NOT NULL DEFAULT true,
        ea_start_date date,
        left_ea_at date,
        release_date_raw text,
        coming_soon boolean DEFAULT false,
        review_score_desc text,
        review_percent_positive integer,
        reviews_checked_at timestamptz,
        total_positive integer DEFAULT 0,
        total_negative integer DEFAULT 0,
        total_reviews integer DEFAULT 0,
        adult boolean DEFAULT false,
        delisted boolean DEFAULT false,
        external_updates_url text,
        ccu integer DEFAULT 0,
        current_players integer,
        current_players_checked_at timestamptz,
        planned_ea_end_date date,
        planned_ea_duration_text text,
        planned_10_timing_text text,
        first_seen_at timestamptz DEFAULT now(),
        store_checked_at timestamptz,
        news_checked_at timestamptz,
        build_checked_at timestamptz
      )
    `);

    await pool.query(`ALTER TABLE games ADD COLUMN IF NOT EXISTS review_percent_positive integer`);
    await pool.query(`ALTER TABLE games ADD COLUMN IF NOT EXISTS reviews_checked_at timestamptz`);
    await pool.query(`ALTER TABLE games ADD COLUMN IF NOT EXISTS tags text[] DEFAULT '{}'`);
    await pool.query(`ALTER TABLE games ADD COLUMN IF NOT EXISTS current_players integer`);
    await pool.query(
      `ALTER TABLE games ADD COLUMN IF NOT EXISTS current_players_checked_at timestamptz`
    );
    await pool.query(`ALTER TABLE games ADD COLUMN IF NOT EXISTS planned_ea_end_date date`);
    await pool.query(
      `ALTER TABLE games ADD COLUMN IF NOT EXISTS planned_ea_duration_text text`
    );
    await pool.query(
      `ALTER TABLE games ADD COLUMN IF NOT EXISTS planned_10_timing_text text`
    );

    await pool.query(`CREATE INDEX IF NOT EXISTS games_slug_idx ON games (slug)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS games_is_ea_idx ON games (is_early_access)`);
    await pool.query(
      `CREATE INDEX IF NOT EXISTS games_planned_ea_end_idx ON games (planned_ea_end_date)`
    );
    await pool.query(`CREATE INDEX IF NOT EXISTS games_left_ea_idx ON games (left_ea_at)`);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS news_items (
        gid text PRIMARY KEY,
        appid integer NOT NULL REFERENCES games(appid) ON DELETE CASCADE,
        title text NOT NULL,
        url text NOT NULL,
        date timestamptz NOT NULL,
        feedname text NOT NULL,
        feed_type integer NOT NULL,
        tags text[] DEFAULT '{}',
        is_patch boolean NOT NULL DEFAULT false,
        is_patch_heuristic boolean NOT NULL DEFAULT false,
        excerpt text
      )
    `);
    await pool.query(
      `CREATE INDEX IF NOT EXISTS news_appid_date_idx ON news_items (appid, date)`
    );

    await pool.query(`
      CREATE TABLE IF NOT EXISTS builds (
        appid integer NOT NULL REFERENCES games(appid) ON DELETE CASCADE,
        buildid text NOT NULL,
        time_updated timestamptz NOT NULL,
        PRIMARY KEY (appid, buildid)
      )
    `);
    await pool.query(
      `CREATE INDEX IF NOT EXISTS builds_appid_time_idx ON builds (appid, time_updated)`
    );

    await pool.query(`
      CREATE TABLE IF NOT EXISTS game_status (
        appid integer PRIMARY KEY REFERENCES games(appid) ON DELETE CASCADE,
        status text NOT NULL,
        activity_score integer NOT NULL DEFAULT 0,
        last_patch_at timestamptz,
        last_patch_heuristic_at timestamptz,
        last_dev_post_at timestamptz,
        last_build_at timestamptz,
        last_activity_at timestamptz,
        last_ship_at timestamptz,
        posts_12m integer NOT NULL DEFAULT 0,
        patches_12m integer NOT NULL DEFAULT 0,
        post_10_patches integer NOT NULL DEFAULT 0,
        ea_duration_days integer,
        reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
        indexable boolean NOT NULL DEFAULT false,
        status_changed_at timestamptz DEFAULT now(),
        computed_at timestamptz DEFAULT now()
      )
    `);
    await pool.query(
      `CREATE INDEX IF NOT EXISTS game_status_status_idx ON game_status (status)`
    );
    await pool.query(
      `CREATE INDEX IF NOT EXISTS game_status_score_idx ON game_status (activity_score)`
    );
    await pool.query(
      `CREATE INDEX IF NOT EXISTS game_status_indexable_idx ON game_status (indexable)`
    );

    await pool.query(`
      CREATE TABLE IF NOT EXISTS slug_history (
        old_slug text PRIMARY KEY,
        appid integer NOT NULL REFERENCES games(appid) ON DELETE CASCADE
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS crawl_state (
        job text PRIMARY KEY,
        cursor text,
        updated_at timestamptz DEFAULT now()
      )
    `);

    // Keep in sync with drizzle/0001_status_events.sql.
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "status_events" (
        "id" serial PRIMARY KEY NOT NULL,
        "appid" integer NOT NULL REFERENCES "games"("appid") ON DELETE CASCADE,
        "kind" text NOT NULL,
        "from_status" text,
        "to_status" text,
        "occurred_at" timestamp with time zone DEFAULT now() NOT NULL
      );
      CREATE INDEX IF NOT EXISTS "status_events_time_idx" ON "status_events" USING btree ("occurred_at" DESC NULLS LAST);
      CREATE INDEX IF NOT EXISTS "status_events_app_time_idx" ON "status_events" USING btree ("appid","occurred_at" DESC NULLS LAST);
      -- Preserve only dated evidence. An unknown previous status stays NULL.
      WITH first_run AS (
        INSERT INTO crawl_state (job, cursor) VALUES ('status_events_baseline_v1', 'done')
        ON CONFLICT DO NOTHING RETURNING job
      )
      INSERT INTO status_events (appid, kind, to_status, occurred_at)
      SELECT g.appid,
             CASE WHEN g.is_early_access THEN 'major_update' ELSE 'left_ea' END,
             CASE WHEN NOT g.is_early_access THEN 'left_early_access' END,
             CASE WHEN g.is_early_access THEN s.last_ship_at ELSE g.left_ea_at::timestamp AT TIME ZONE 'UTC' END
      FROM first_run CROSS JOIN games g JOIN game_status s USING (appid)
      WHERE NOT g.delisted AND (
        (g.is_early_access AND s.last_ship_at <= now()) OR
        (NOT g.is_early_access AND g.left_ea_at <= (now() AT TIME ZONE 'UTC')::date)
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS crawl_runs (
        id serial PRIMARY KEY,
        job text NOT NULL,
        started_at timestamptz DEFAULT now(),
        finished_at timestamptz,
        ok integer NOT NULL DEFAULT 0,
        failed integer NOT NULL DEFAULT 0,
        notes text
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS reports (
        id serial PRIMARY KEY,
        appid integer NOT NULL,
        kind text NOT NULL,
        url text,
        message text NOT NULL,
        email text,
        created_at timestamptz DEFAULT now(),
        status text NOT NULL DEFAULT 'pending'
      )
    `);

    // Keep in sync with drizzle/0003_developer_claims.sql.
    await pool.query(`
      ALTER TABLE reports
        ADD COLUMN IF NOT EXISTS claim_verified_at timestamptz,
        ADD COLUMN IF NOT EXISTS claim_code_hash text,
        ADD COLUMN IF NOT EXISTS claim_code_expires_at timestamptz,
        ADD COLUMN IF NOT EXISTS roadmap_statement text,
        ADD COLUMN IF NOT EXISTS statement_at timestamptz;
      CREATE UNIQUE INDEX IF NOT EXISTS reports_verified_developer ON reports (appid)
        WHERE kind = 'developer_claim' AND status = 'verified';
      CREATE UNIQUE INDEX IF NOT EXISTS reports_pending_developer ON reports (appid, email)
        WHERE kind = 'developer_claim' AND status = 'pending';
    `);

    // Keep in sync with drizzle/0002_subscribers.sql.
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "subscribers" (
        "id" serial PRIMARY KEY NOT NULL,
        "email" text NOT NULL,
        "confirmation_hash" text,
        "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
        "confirmed_at" timestamp with time zone,
        "unsubscribe_token" text NOT NULL,
        "last_sent_week" text,
        CONSTRAINT "subscribers_email_unique" UNIQUE("email"),
        CONSTRAINT "subscribers_confirmation_hash_unique" UNIQUE("confirmation_hash"),
        CONSTRAINT "subscribers_unsubscribe_token_unique" UNIQUE("unsubscribe_token")
      );
      CREATE TABLE IF NOT EXISTS "subscriber_follows" (
        "subscriber_id" integer NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
        "appid" integer NOT NULL REFERENCES games(appid) ON DELETE CASCADE,
        CONSTRAINT "subscriber_follows_subscriber_id_appid_pk" PRIMARY KEY("subscriber_id","appid")
      );
    `);

    // Keep in sync with drizzle/0004_growth.sql.
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "consent_events" (
        "id" serial PRIMARY KEY NOT NULL,
        "event" text NOT NULL,
        "appid" integer,
        "source" text NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
      CREATE TABLE IF NOT EXISTS "creator_inquiries" (
        "id" serial PRIMARY KEY NOT NULL,
        "email" text NOT NULL,
        "channel" text NOT NULL,
        "topics" text NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
      CREATE TABLE IF NOT EXISTS "game_alerts" (
        "id" serial PRIMARY KEY NOT NULL,
        "appid" integer NOT NULL REFERENCES games(appid) ON DELETE CASCADE,
        "email" text NOT NULL,
        "confirmation_hash" text,
        "requested_at" timestamp with time zone DEFAULT now() NOT NULL,
        "confirmed_at" timestamp with time zone,
        "unsubscribe_token" text NOT NULL,
        "baseline" text,
        "cursor_at" timestamp with time zone,
        CONSTRAINT "game_alerts_confirmation_hash_unique" UNIQUE("confirmation_hash"),
        CONSTRAINT "game_alerts_unsubscribe_token_unique" UNIQUE("unsubscribe_token")
      );
      ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "source" text DEFAULT 'weekly' NOT NULL;
      ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "source_appid" integer;
      CREATE TABLE IF NOT EXISTS "alert_deliveries" (
        "alert_id" integer NOT NULL REFERENCES game_alerts(id) ON DELETE CASCADE,
        "buildid" text NOT NULL,
        "sent_at" timestamp with time zone DEFAULT now() NOT NULL,
        CONSTRAINT "alert_deliveries_alert_id_buildid_pk" PRIMARY KEY("alert_id","buildid")
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "game_alert_recipient" ON "game_alerts" ("appid","email");
    `);

    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[migrate] ensureSchema failed:", message);
    return { ok: false, error: message };
  } finally {
    await pool.end();
  }
}
