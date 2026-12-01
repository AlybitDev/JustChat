import "server-only";

import { and, asc, desc, eq } from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import { models, providers, type Model, type Provider, type User } from "@/lib/db/schema";
import type { ModelOption } from "@/types/chat";

type ModelRow = {
  model: Model;
  provider: Provider;
};

function toModelOption(row: ModelRow): ModelOption {
  return {
    id: row.model.id,
    displayName: row.model.displayName,
    providerName: row.provider.name,
    providerType: row.provider.type,
    contextWindow: row.model.contextWindow,
    maxOutputTokens: row.model.maxOutputTokens,
    supportsVision: row.model.supportsVision,
    supportsDeepThinking: row.model.supportsDeepThinking,
    fastThinkingEffort: row.model.fastThinkingEffort,
    deepThinkingEffort: row.model.deepThinkingEffort,
    isDefault: row.model.isDefault,
  };
}

export async function listAvailableModels(user: User): Promise<{
  models: ModelOption[];
  defaultModelId: string | null;
}> {
  const db = getDb();
  const rows = await db
    .select({
      model: models,
      provider: providers,
    })
    .from(models)
    .innerJoin(providers, eq(models.providerId, providers.id))
    .where(and(eq(models.enabled, true), eq(providers.enabled, true)))
    .orderBy(desc(models.isDefault), asc(models.sortOrder), asc(models.displayName));

  const options = rows.map(toModelOption);
  const userDefault = options.find((model) => model.id === user.defaultModelId)?.id;
  const globalDefault = options.find((model) => model.isDefault)?.id;
  const defaultModelId = userDefault ?? globalDefault ?? options[0]?.id ?? null;

  return { models: options, defaultModelId };
}

export async function getModelWithProvider(modelId: string): Promise<ModelRow> {
  const db = getDb();
  const [row] = await db
    .select({
      model: models,
      provider: providers,
    })
    .from(models)
    .innerJoin(providers, eq(models.providerId, providers.id))
    .where(eq(models.id, modelId))
    .limit(1);

  if (!row || !row.model.enabled || !row.provider.enabled) {
    throw new ApiError(400, "This model is not available");
  }

  return row;
}
