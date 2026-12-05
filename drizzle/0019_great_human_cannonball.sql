CREATE TYPE "public"."study_plan_session_kind" AS ENUM('material', 'custom');--> statement-breakpoint
CREATE TABLE "study_plan_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"kind" "study_plan_session_kind" NOT NULL,
	"date" date NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"material_id" uuid,
	"material_filename" text,
	"page_start" integer,
	"page_end" integer,
	"estimated_minutes" integer NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"exam_date" date NOT NULL,
	"minutes_per_day" integer NOT NULL,
	"unscheduled_pages" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "study_plan_sessions" ADD CONSTRAINT "study_plan_sessions_plan_id_study_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."study_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_plan_sessions" ADD CONSTRAINT "study_plan_sessions_material_id_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "study_plan_sessions_plan_date_position_idx" ON "study_plan_sessions" USING btree ("plan_id","date","position");--> statement-breakpoint
CREATE INDEX "study_plan_sessions_plan_date_idx" ON "study_plan_sessions" USING btree ("plan_id","date");--> statement-breakpoint
CREATE INDEX "study_plan_sessions_material_idx" ON "study_plan_sessions" USING btree ("material_id");--> statement-breakpoint
CREATE UNIQUE INDEX "study_plans_course_idx" ON "study_plans" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "study_plans_user_idx" ON "study_plans" USING btree ("user_id");