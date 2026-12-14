CREATE TYPE "public"."proof_status" AS ENUM('submitted', 'auto_ok', 'needs_review', 'accepted', 'redo');--> statement-breakpoint
CREATE TABLE "proofs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"lesson_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"payload" jsonb NOT NULL,
	"file_path" text,
	"file_bytes" integer,
	"file_mime" text,
	"status" "proof_status" DEFAULT 'submitted' NOT NULL,
	"reviewer_id" text,
	"feedback" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "proofs" ADD CONSTRAINT "proofs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proofs" ADD CONSTRAINT "proofs_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "proofs_user_lesson_key" ON "proofs" USING btree ("user_id","lesson_id");--> statement-breakpoint
CREATE INDEX "proofs_status_idx" ON "proofs" USING btree ("status");