CREATE TYPE "public"."study_plan_item_source" AS ENUM('manual', 'ai');--> statement-breakpoint
ALTER TYPE "public"."usage_event_kind" ADD VALUE 'plan_generation';--> statement-breakpoint
CREATE TABLE "study_plan_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"source" "study_plan_item_source" NOT NULL,
	"date" date NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"chapter" text,
	"material_id" uuid,
	"material_filename" text,
	"page_start" integer,
	"page_end" integer,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "study_plan_items" ADD CONSTRAINT "study_plan_items_plan_id_study_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."study_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_plan_items" ADD CONSTRAINT "study_plan_items_material_id_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."materials"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "study_plan_items_plan_date_position_idx" ON "study_plan_items" USING btree ("plan_id","date","position");--> statement-breakpoint
CREATE INDEX "study_plan_items_plan_date_idx" ON "study_plan_items" USING btree ("plan_id","date");--> statement-breakpoint
CREATE INDEX "study_plan_items_material_idx" ON "study_plan_items" USING btree ("material_id");--> statement-breakpoint
-- Preserve existing plans: copy custom tasks as described items and generated
-- page-range sessions as linked material items. The plan is now described by
-- the learner (or the model), not by a minutes budget.
INSERT INTO "study_plan_items" (
	"id", "plan_id", "source", "date", "position", "title", "description",
	"chapter", "material_id", "material_filename", "page_start", "page_end",
	"completed_at", "created_at", "updated_at"
)
SELECT
	"id",
	"plan_id",
	(CASE WHEN "kind" = 'material' THEN 'ai' ELSE 'manual' END)::"study_plan_item_source",
	"date",
	"position",
	"title",
	CASE
		WHEN "kind" = 'material' THEN 'Read this page range.'
		ELSE ''
	END,
	NULL,
	"material_id",
	"material_filename",
	"page_start",
	"page_end",
	"completed_at",
	"created_at",
	"updated_at"
FROM "study_plan_sessions";--> statement-breakpoint
