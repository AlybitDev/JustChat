ALTER TABLE "app_settings" ADD COLUMN "material_tools_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "models" ADD COLUMN "supports_tools" boolean DEFAULT true NOT NULL;