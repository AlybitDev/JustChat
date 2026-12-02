ALTER TABLE "app_settings" ADD COLUMN "material_tools_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ADD COLUMN "supports_tools" boolean DEFAULT false NOT NULL;