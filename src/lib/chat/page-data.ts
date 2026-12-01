import "server-only";

import { listAvailableModels } from "@/lib/ai/models";
import { listConversations } from "@/lib/chat/service";
import type { User } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import type {
  AppSettingsValues,
  ConversationSummary,
  ModelOption,
  SessionUser,
} from "@/types/chat";

export function toSessionUser(user: User): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    defaultModelId: user.defaultModelId,
  };
}

export function toSettingsValues(settings: {
  invitesEnabled: boolean;
  maxContextTokens: number;
  maxImagesPerMessage: number;
}): AppSettingsValues {
  return {
    invitesEnabled: settings.invitesEnabled,
    maxContextTokens: settings.maxContextTokens,
    maxImagesPerMessage: settings.maxImagesPerMessage,
  };
}

export async function loadShellData(user: User): Promise<{
  user: SessionUser;
  conversations: ConversationSummary[];
  models: ModelOption[];
  defaultModelId: string | null;
  settings: AppSettingsValues;
}> {
  const [conversations, modelData, settings] = await Promise.all([
    listConversations(user.id),
    listAvailableModels(user),
    getSettings(),
  ]);

  return {
    user: toSessionUser(user),
    conversations,
    models: modelData.models,
    defaultModelId: modelData.defaultModelId,
    settings: toSettingsValues(settings),
  };
}
