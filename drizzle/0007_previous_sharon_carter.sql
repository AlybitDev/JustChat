CREATE INDEX "study_sets_model_idx" ON "study_sets" USING btree ("model_id");--> statement-breakpoint
CREATE INDEX "usage_events_course_idx" ON "usage_events" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "usage_events_study_set_idx" ON "usage_events" USING btree ("study_set_id");--> statement-breakpoint
CREATE INDEX "usage_events_model_idx" ON "usage_events" USING btree ("model_id");