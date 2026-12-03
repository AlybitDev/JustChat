import "server-only";

import { cache } from "react";

import { listAvailableModels } from "@/lib/ai/models";
import { listConversations } from "@/lib/chat/service";
import type { User } from "@/lib/db/schema";
import { listCourses } from "@/lib/study/courses";
import { listFolders } from "@/lib/study/folders";
import { getSettings } from "@/lib/settings";
import type {
  AppSettingsValues,
  ConversationSummary,
  ModelOption,
  SessionUser,
} from "@/types/chat";
import type { CourseSummary, FolderSummary } from "@/types/study";

export function toSessionUser(user: User): SessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

export function toSettingsValues(settings: {
  invitesEnabled: boolean;
  maxContextTokens: number;
  maxImagesPerMessage: number;
  materialToolsEnabled: boolean;
  generationEnabled: boolean;
  maxCardsPerSet: number;
  maxGenerationsPerUserPerDay: number;
  maxGenerationsPerDay: number;
}): AppSettingsValues {
  return {
    invitesEnabled: settings.invitesEnabled,
    maxContextTokens: settings.maxContextTokens,
    maxImagesPerMessage: settings.maxImagesPerMessage,
    materialToolsEnabled: settings.materialToolsEnabled,
    generationEnabled: settings.generationEnabled,
    maxCardsPerSet: settings.maxCardsPerSet,
    maxGenerationsPerUserPerDay: settings.maxGenerationsPerUserPerDay,
    maxGenerationsPerDay: settings.maxGenerationsPerDay,
  };
}

// The chat layout and the dashboard both need the sidebar data. React's cache
// deduplicates the query within a single request even though the layout and page
// are separate server components.
export const loadSidebarData = cache(
  async (
    userId: string,
  ): Promise<{
    conversations: ConversationSummary[];
    courses: CourseSummary[];
    folders: FolderSummary[];
    settings: AppSettingsValues;
  }> => {
    const [conversations, courses, folders, settings] = await Promise.all([
      listConversations(userId),
      listCourses(userId),
      listFolders(userId),
      getSettings(),
    ]);

    return {
      conversations,
      courses,
      folders,
      settings: toSettingsValues(settings),
    };
  },
);

export async function loadChatData(): Promise<{
  models: ModelOption[];
  defaultModelId: string | null;
  settings: AppSettingsValues;
}> {
  const [modelData, settings] = await Promise.all([listAvailableModels(), getSettings()]);

  return {
    models: modelData.models,
    defaultModelId: modelData.defaultModelId,
    settings: toSettingsValues(settings),
  };
}
