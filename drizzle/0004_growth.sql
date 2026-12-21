CREATE TABLE IF NOT EXISTS "consent_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"event" text NOT NULL,
	"appid" integer,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "creator_inquiries" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"channel" text NOT NULL,
	"topics" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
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
--> statement-breakpoint
ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "source" text DEFAULT 'weekly' NOT NULL;--> statement-breakpoint
ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "source_appid" integer;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "alert_deliveries" (
	"alert_id" integer NOT NULL REFERENCES game_alerts(id) ON DELETE CASCADE,
	"buildid" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alert_deliveries_alert_id_buildid_pk" PRIMARY KEY("alert_id","buildid")
);
CREATE UNIQUE INDEX IF NOT EXISTS "game_alert_recipient" ON "game_alerts" ("appid","email");
