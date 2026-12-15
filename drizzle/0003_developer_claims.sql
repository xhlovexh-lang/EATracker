ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "claim_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "claim_code_hash" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "claim_code_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "roadmap_statement" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "statement_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "reports_verified_developer" ON "reports" USING btree ("appid") WHERE "kind" = 'developer_claim' AND "status" = 'verified';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "reports_pending_developer" ON "reports" USING btree ("appid","email") WHERE "kind" = 'developer_claim' AND "status" = 'pending';
