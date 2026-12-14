CREATE TYPE "public"."lesson_kind" AS ENUM('lesson', 'challenge');--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "kind" "lesson_kind" DEFAULT 'lesson' NOT NULL;