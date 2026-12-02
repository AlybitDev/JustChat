ALTER TABLE "users" DROP CONSTRAINT "users_default_model_id_models_id_fk";
--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "role";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "default_model_id";--> statement-breakpoint
DROP TYPE "public"."user_role";