import "server-only";

import { asc, count, desc, eq } from "drizzle-orm";

import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { conversations, models, providers, users } from "@/lib/db/schema";
import type { AdminStats, AdminUserDTO, ModelDTO, ProviderDTO } from "@/types/admin";

export async function listProvidersWithCounts(): Promise<ProviderDTO[]> {
  await requireAdmin();
  const db = getDb();
  const rows = await db
    .select({
      provider: providers,
      modelCount: count(models.id),
    })
    .from(providers)
    .leftJoin(models, eq(models.providerId, providers.id))
    .groupBy(providers.id)
    .orderBy(asc(providers.name));

  return rows.map((row) => ({
    id: row.provider.id,
    name: row.provider.name,
    type: row.provider.type,
    baseUrl: row.provider.baseUrl,
    apiKeyHint: row.provider.apiKeyHint,
    enabled: row.provider.enabled,
    modelCount: row.modelCount,
    createdAt: row.provider.createdAt.toISOString(),
    updatedAt: row.provider.updatedAt.toISOString(),
  }));
}

export async function listModelsForAdmin(): Promise<ModelDTO[]> {
  await requireAdmin();
  const db = getDb();
  const rows = await db
    .select({
      model: models,
      provider: providers,
    })
    .from(models)
    .innerJoin(providers, eq(models.providerId, providers.id))
    .orderBy(asc(providers.name), asc(models.sortOrder), asc(models.displayName));

  return rows.map((row) => ({
    id: row.model.id,
    providerId: row.provider.id,
    providerName: row.provider.name,
    providerType: row.provider.type,
    providerModelId: row.model.providerModelId,
    displayName: row.model.displayName,
    contextWindow: row.model.contextWindow,
    maxOutputTokens: row.model.maxOutputTokens,
    supportsVision: row.model.supportsVision,
    supportsDeepThinking: row.model.supportsDeepThinking,
    fastThinkingEffort: row.model.fastThinkingEffort,
    deepThinkingEffort: row.model.deepThinkingEffort,
    enabled: row.model.enabled,
    isDefault: row.model.isDefault,
    sortOrder: row.model.sortOrder,
  }));
}

export async function listUsersForAdmin(): Promise<AdminUserDTO[]> {
  await requireAdmin();
  const db = getDb();
  const rows = await db
    .select({
      user: users,
      defaultModelName: models.displayName,
    })
    .from(users)
    .leftJoin(models, eq(users.defaultModelId, models.id))
    .orderBy(asc(users.name));

  return rows.map((row) => ({
    id: row.user.id,
    name: row.user.name,
    email: row.user.email,
    role: row.user.role,
    defaultModelId: row.user.defaultModelId,
    defaultModelName: row.defaultModelName,
    createdAt: row.user.createdAt.toISOString(),
  }));
}

export async function getAdminStats(): Promise<AdminStats> {
  await requireAdmin();
  const db = getDb();
  const [[providerCount], [modelCount], [userCount], [conversationCount], [defaultModel]] =
    await Promise.all([
      db.select({ value: count() }).from(providers),
      db.select({ value: count() }).from(models),
      db.select({ value: count() }).from(users),
      db.select({ value: count() }).from(conversations),
      db.select({ id: models.id }).from(models).where(eq(models.isDefault, true)).limit(1),
    ]);

  return {
    providerCount: providerCount?.value ?? 0,
    modelCount: modelCount?.value ?? 0,
    userCount: userCount?.value ?? 0,
    conversationCount: conversationCount?.value ?? 0,
    hasDefaultModel: Boolean(defaultModel?.id),
  };
}

export async function listRecentUsers(limit = 5): Promise<AdminUserDTO[]> {
  await requireAdmin();
  const db = getDb();
  const rows = await db
    .select({
      user: users,
      defaultModelName: models.displayName,
    })
    .from(users)
    .leftJoin(models, eq(users.defaultModelId, models.id))
    .orderBy(desc(users.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.user.id,
    name: row.user.name,
    email: row.user.email,
    role: row.user.role,
    defaultModelId: row.user.defaultModelId,
    defaultModelName: row.defaultModelName,
    createdAt: row.user.createdAt.toISOString(),
  }));
}
