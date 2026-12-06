import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { eq, inArray, sql } from "drizzle-orm";

import { encryptSecret, maskSecret } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { appSettings, models, providers } from "@/lib/db/schema";
import {
  ConfigError,
  parseConfig,
  readProviderApiKey,
  type JustChatConfig,
} from "@/lib/config/schema";

let syncPromise: Promise<void> | null = null;

export function getConfigPath(): string {
  return path.resolve(
    /* turbopackIgnore: true */
    process.env.JUSTCHAT_CONFIG || path.join(process.cwd(), "justchat.toml"),
  );
}

/**
 * Load `justchat.toml` once per process and mirror it into the existing
 * providers, models, and app_settings tables. The database keeps the foreign
 * keys used by conversations and messages; it is a cache, not the source of
 * truth.
 */
export function ensureConfigSynced(): Promise<void> {
  if (!syncPromise) {
    const promise = syncConfig();
    syncPromise = promise;
    void promise.catch(() => {
      // Let the next request retry after a transient DB or file failure.
      if (syncPromise === promise) syncPromise = null;
    });
  }
  return syncPromise;
}

async function syncConfig(): Promise<void> {
  const filePath = getConfigPath();
  let raw: string;
  try {
    raw = await readFile(filePath, "utf8");
  } catch {
    throw new ConfigError(
      `Could not read ${filePath}. Copy justchat.example.toml to justchat.toml and restart the app.`,
    );
  }

  const config = parseConfig(raw, filePath);
  await applyConfig(config);
}

async function applyConfig(config: JustChatConfig): Promise<void> {
  const db = getDb();

  await db.transaction(async (tx) => {
    // Serialize startup syncs across app instances.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('justchat-config'))`);

    const existingProviders = await tx.select().from(providers);
    const providerByName = new Map(existingProviders.map((provider) => [provider.name, provider]));
    const providerIdByName = new Map<string, string>();
    const keptProviderIds = new Set<string>();

    for (const providerConfig of config.providers) {
      const apiKey = readProviderApiKey(providerConfig);
      const values = {
        name: providerConfig.name,
        type: providerConfig.type,
        baseUrl: providerConfig.base_url || null,
        apiKeyEncrypted: encryptSecret(apiKey),
        apiKeyHint: maskSecret(apiKey),
        enabled: providerConfig.enabled,
        updatedAt: new Date(),
      };

      const existing = providerByName.get(providerConfig.name);
      const [provider] = existing
        ? await tx.update(providers).set(values).where(eq(providers.id, existing.id)).returning()
        : await tx.insert(providers).values(values).returning();

      if (!provider) throw new Error("Could not save a configured provider");
      providerIdByName.set(providerConfig.name, provider.id);
      keptProviderIds.add(provider.id);
    }

    const staleProviderIds = existingProviders
      .filter((provider) => !keptProviderIds.has(provider.id))
      .map((provider) => provider.id);
    if (staleProviderIds.length > 0) {
      await tx
        .update(providers)
        .set({ enabled: false, updatedAt: new Date() })
        .where(inArray(providers.id, staleProviderIds));
    }

    const existingModels = await tx.select().from(models);
    const modelByKey = new Map(
      existingModels.map((model) => [`${model.providerId}\u0000${model.providerModelId}`, model]),
    );
    const keptModelIds = new Set<string>();
    let defaultModelId: string | null = null;

    for (const modelConfig of config.models) {
      const providerId = providerIdByName.get(modelConfig.provider);
      if (!providerId) {
        throw new ConfigError(`Unknown provider "${modelConfig.provider}"`);
      }

      const values = {
        providerId,
        providerModelId: modelConfig.provider_model_id,
        displayName: modelConfig.display_name,
        contextWindow: modelConfig.context_window,
        maxOutputTokens: modelConfig.max_output_tokens,
        supportsVision: modelConfig.supports_vision,
        supportsDeepThinking: modelConfig.supports_deep_thinking,
        supportsTools: modelConfig.supports_tools,
        fastThinkingEffort: modelConfig.fast_thinking_effort,
        deepThinkingEffort: modelConfig.deep_thinking_effort,
        enabled: modelConfig.enabled,
        isDefault: false,
        sortOrder: modelConfig.sort_order,
        updatedAt: new Date(),
      };

      const existing = modelByKey.get(`${providerId}\u0000${modelConfig.provider_model_id}`);
      const [model] = existing
        ? await tx.update(models).set(values).where(eq(models.id, existing.id)).returning()
        : await tx.insert(models).values(values).returning();

      if (!model) throw new Error("Could not save a configured model");
      keptModelIds.add(model.id);
      if (modelConfig.default) defaultModelId = model.id;
    }

    const staleModelIds = existingModels
      .filter((model) => !keptModelIds.has(model.id))
      .map((model) => model.id);
    if (staleModelIds.length > 0) {
      await tx
        .update(models)
        .set({ enabled: false, isDefault: false, updatedAt: new Date() })
        .where(inArray(models.id, staleModelIds));
    }

    await tx.update(models).set({ isDefault: false }).where(eq(models.isDefault, true));
    if (!defaultModelId) throw new ConfigError("No default model is configured");
    await tx.update(models).set({ isDefault: true }).where(eq(models.id, defaultModelId));

    await tx
      .insert(appSettings)
      .values({
        id: 1,
        invitesEnabled: config.app.invites_enabled,
        maxContextTokens: config.app.max_context_tokens,
        maxImagesPerMessage: config.app.max_images_per_message,
        materialToolsEnabled: config.app.material_tools_enabled,
        generationEnabled: config.app.generation_enabled,
        physicsPackEnabled: config.app.physics_pack_enabled,
        maxCardsPerSet: config.app.max_cards_per_set,
        maxGenerationsPerUserPerDay: config.app.max_generations_per_user_per_day,
        maxGenerationsPerDay: config.app.max_generations_per_day,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: appSettings.id,
        set: {
          invitesEnabled: config.app.invites_enabled,
          maxContextTokens: config.app.max_context_tokens,
          maxImagesPerMessage: config.app.max_images_per_message,
          materialToolsEnabled: config.app.material_tools_enabled,
          generationEnabled: config.app.generation_enabled,
          physicsPackEnabled: config.app.physics_pack_enabled,
          maxCardsPerSet: config.app.max_cards_per_set,
          maxGenerationsPerUserPerDay: config.app.max_generations_per_user_per_day,
          maxGenerationsPerDay: config.app.max_generations_per_day,
          updatedAt: new Date(),
        },
      });
  });
}
