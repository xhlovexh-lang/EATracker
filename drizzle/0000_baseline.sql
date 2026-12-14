CREATE TABLE IF NOT EXISTS "games" (
	"appid" integer PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"type" text DEFAULT 'game',
	"is_free" boolean DEFAULT false,
	"price_cents" integer,
	"currency" text DEFAULT 'USD',
	"developers" text[] DEFAULT '{}',
	"publishers" text[] DEFAULT '{}',
	"genres" text[] DEFAULT '{}',
	"tags" text[] DEFAULT '{}',
	"header_image" text,
	"short_description" text,
	"is_early_access" boolean DEFAULT true NOT NULL,
	"ea_start_date" date,
	"left_ea_at" date,
	"release_date_raw" text,
	"coming_soon" boolean DEFAULT false,
	"review_score_desc" text,
	"review_percent_positive" integer,
	"reviews_checked_at" timestamp with time zone,
	"total_positive" integer DEFAULT 0,
	"total_negative" integer DEFAULT 0,
	"total_reviews" integer DEFAULT 0,
	"adult" boolean DEFAULT false,
	"delisted" boolean DEFAULT false,
	"external_updates_url" text,
	"ccu" integer DEFAULT 0,
	"current_players" integer,
	"current_players_checked_at" timestamp with time zone,
	"planned_ea_end_date" date,
	"planned_ea_duration_text" text,
	"planned_10_timing_text" text,
	"first_seen_at" timestamp with time zone DEFAULT now(),
	"store_checked_at" timestamp with time zone,
	"news_checked_at" timestamp with time zone,
	"build_checked_at" timestamp with time zone,
	CONSTRAINT "games_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "builds" (
	"appid" integer NOT NULL REFERENCES "games"("appid") ON DELETE CASCADE,
	"buildid" text NOT NULL,
	"time_updated" timestamp with time zone NOT NULL,
	CONSTRAINT "builds_appid_buildid_pk" PRIMARY KEY("appid","buildid")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "crawl_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"job" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now(),
	"finished_at" timestamp with time zone,
	"ok" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "crawl_state" (
	"job" text PRIMARY KEY NOT NULL,
	"cursor" text,
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "game_status" (
	"appid" integer PRIMARY KEY NOT NULL REFERENCES "games"("appid") ON DELETE CASCADE,
	"status" text NOT NULL,
	"activity_score" integer DEFAULT 0 NOT NULL,
	"last_patch_at" timestamp with time zone,
	"last_patch_heuristic_at" timestamp with time zone,
	"last_dev_post_at" timestamp with time zone,
	"last_build_at" timestamp with time zone,
	"last_activity_at" timestamp with time zone,
	"last_ship_at" timestamp with time zone,
	"posts_12m" integer DEFAULT 0 NOT NULL,
	"patches_12m" integer DEFAULT 0 NOT NULL,
	"post_10_patches" integer DEFAULT 0 NOT NULL,
	"ea_duration_days" integer,
	"reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"indexable" boolean DEFAULT false NOT NULL,
	"status_changed_at" timestamp with time zone DEFAULT now(),
	"computed_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "news_items" (
	"gid" text PRIMARY KEY NOT NULL,
	"appid" integer NOT NULL REFERENCES "games"("appid") ON DELETE CASCADE,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"date" timestamp with time zone NOT NULL,
	"feedname" text NOT NULL,
	"feed_type" integer NOT NULL,
	"tags" text[] DEFAULT '{}',
	"is_patch" boolean DEFAULT false NOT NULL,
	"is_patch_heuristic" boolean DEFAULT false NOT NULL,
	"excerpt" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"appid" integer NOT NULL,
	"kind" text NOT NULL,
	"url" text,
	"message" text NOT NULL,
	"email" text,
	"created_at" timestamp with time zone DEFAULT now(),
	"status" text DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "slug_history" (
	"old_slug" text PRIMARY KEY NOT NULL,
	"appid" integer NOT NULL REFERENCES "games"("appid") ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "builds_appid_time_idx" ON "builds" USING btree ("appid","time_updated");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "game_status_status_idx" ON "game_status" USING btree ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "game_status_score_idx" ON "game_status" USING btree ("activity_score");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "game_status_indexable_idx" ON "game_status" USING btree ("indexable");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "games_slug_idx" ON "games" USING btree ("slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "games_is_ea_idx" ON "games" USING btree ("is_early_access");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "games_planned_ea_end_idx" ON "games" USING btree ("planned_ea_end_date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "games_left_ea_idx" ON "games" USING btree ("left_ea_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "news_appid_date_idx" ON "news_items" USING btree ("appid","date");
