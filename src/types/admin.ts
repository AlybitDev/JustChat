import type { ProviderType, ThinkingEffort } from "@/types/chat";

export type ProviderDTO = {
  id: string;
  name: string;
  type: ProviderType;
  baseUrl: string | null;
  apiKeyHint: string;
  enabled: boolean;
  modelCount: number;
  createdAt: string;
  updatedAt: string;
};

export type ModelDTO = {
  id: string;
  providerId: string;
  providerName: string;
  providerType: ProviderType;
  providerModelId: string;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
  supportsVision: boolean;
  supportsDeepThinking: boolean;
  fastThinkingEffort: ThinkingEffort;
  deepThinkingEffort: ThinkingEffort;
  enabled: boolean;
  isDefault: boolean;
  sortOrder: number;
};

export type AdminUserDTO = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  defaultModelId: string | null;
  defaultModelName: string | null;
  createdAt: string;
};

export type AdminStats = {
  providerCount: number;
  modelCount: number;
  userCount: number;
  conversationCount: number;
  hasDefaultModel: boolean;
};

export type InviteAdminDTO = {
  id: string;
  createdByName: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  status: "active" | "expired" | "used";
};
