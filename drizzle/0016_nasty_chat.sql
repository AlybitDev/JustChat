CREATE TYPE "public"."study_set_scope" AS ENUM('material', 'course');--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "source_material_id" uuid;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "source_filename" text;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD COLUMN "source_material_id" uuid;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD COLUMN "source_filename" text;--> statement-breakpoint
ALTER TABLE "study_sets" ADD COLUMN "scope" "study_set_scope" DEFAULT 'material' NOT NULL;--> statement-breakpoint
ALTER TABLE "cards" ADD CONSTRAINT "cards_source_material_id_materials_id_fk" FOREIGN KEY ("source_material_id") REFERENCES "public"."materials"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD CONSTRAINT "quiz_questions_source_material_id_materials_id_fk" FOREIGN KEY ("source_material_id") REFERENCES "public"."materials"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cards_source_material_idx" ON "cards" USING btree ("source_material_id");--> statement-breakpoint
CREATE INDEX "quiz_questions_source_material_idx" ON "quiz_questions" USING btree ("source_material_id");