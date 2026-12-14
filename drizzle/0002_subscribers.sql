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
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "subscriber_follows" (
	"subscriber_id" integer NOT NULL REFERENCES subscribers(id) ON DELETE CASCADE,
	"appid" integer NOT NULL REFERENCES games(appid) ON DELETE CASCADE,
	CONSTRAINT "subscriber_follows_subscriber_id_appid_pk" PRIMARY KEY("subscriber_id","appid")
);
