import "server-only";

import { eq } from "drizzle-orm";

import { ensureConfigSynced } from "@/lib/config";
import { getDb } from "@/lib/db";
import { appSettings, type AppSettings } from "@/lib/db/schema";

export const DEFAULT_SETTINGS = {
  invitesEnabled: false,
  maxContextTokens: 32_000,
  maxImagesPerMessage: 5,
  materialToolsEnabled: false,
  generationEnabled: false,
  physicsPackEnabled: false,
  maxCardsPerSet: 20,
  maxGenerationsPerUserPerDay: 20,
  maxGenerationsPerDay: 200,
} as const;

export async function getSettings(): Promise<AppSettings> {
  await ensureConfigSynced();

  const db = getDb();
  const [existing] = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(appSettings)
    .values({ id: 1 })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const [fallback] = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
  if (!fallback) throw new Error("Could not initialize app settings");
  return fallback;
}
