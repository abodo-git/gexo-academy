ALTER TABLE "two_factor" ADD COLUMN "last_used_step" bigint;--> statement-breakpoint
ALTER TABLE "two_factor" ADD COLUMN "backup_codes_remaining" integer DEFAULT 0 NOT NULL;