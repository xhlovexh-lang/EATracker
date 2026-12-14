CREATE TABLE IF NOT EXISTS "status_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"appid" integer NOT NULL REFERENCES "games"("appid") ON DELETE CASCADE,
	"kind" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "status_events_time_idx" ON "status_events" USING btree ("occurred_at" DESC NULLS LAST);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "status_events_app_time_idx" ON "status_events" USING btree ("appid","occurred_at" DESC NULLS LAST);
--> statement-breakpoint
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
