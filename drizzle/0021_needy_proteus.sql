-- Destructive migration: back up the database before applying.
-- 0020 copied study_plan_sessions into study_plan_items before this step.
-- Verify the copy after 0020 and before applying this migration if the plan
-- data matters.
DROP TABLE "study_plan_sessions" CASCADE;--> statement-breakpoint
ALTER TABLE "study_plans" DROP COLUMN "minutes_per_day";--> statement-breakpoint
ALTER TABLE "study_plans" DROP COLUMN "unscheduled_pages";--> statement-breakpoint
DROP TYPE "public"."study_plan_session_kind";