import type { EquationCheck } from "@/lib/math/equation-check";
import type { PlotSpec } from "@/lib/math/plot-spec";
import type { StepExplanation } from "@/lib/math/step-contract";
import type { MathUnitResult } from "@/lib/math/unit-contract";
import type { StudyMode } from "@/lib/study/modes";
import type { MessageCitation } from "@/lib/study/citation-contract";
import type { PhysicsResult } from "@/lib/subjects/physics/contract";

export type { MessageCitation, MessageCitationStatus } from "@/lib/study/citation-contract";

export const THINKING_EFFORTS = ["minimal", "low", "medium", "high", "max"] as const;
export type ThinkingEffort = (typeof THINKING_EFFORTS)[number];

export const THINKING_MODES = ["fast", "deep"] as const;
export type ThinkingMode = (typeof THINKING_MODES)[number];

export const PROVIDER_TYPES = [
  "openai",
  "anthropic",
  "google",
  "openrouter",
  "openai-compatible",
] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export type ChatPart =
  | { type: "text"; text: string }
  | { type: "image"; attachmentId: string; mimeType: string; filename: string };

export type AttachmentMeta = {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  parts: ChatPart[];
  text: string;
  citations: MessageCitation[];
  plots: PlotSpec[];
  mathChecks: EquationCheck[];
  mathUnits: MathUnitResult[];
  mathSteps: StepExplanation[];
  subjectResults: PhysicsResult[];
  modelLabel: string | null;
  thinkingMode: ThinkingMode;
  status: "streaming" | "complete" | "stopped" | "error";
  inputTokens: number | null;
  outputTokens: number | null;
  createdAt: string;
  attachments: AttachmentMeta[];
};

export type ModelOption = {
  id: string;
  displayName: string;
  providerName: string;
  providerType: ProviderType;
  contextWindow: number;
  maxOutputTokens: number;
  supportsVision: boolean;
  supportsDeepThinking: boolean;
  supportsTools: boolean;
  fastThinkingEffort: ThinkingEffort;
  deepThinkingEffort: ThinkingEffort;
  isDefault: boolean;
};

export type ConversationSummary = {
  id: string;
  title: string;
  courseId: string | null;
  folderId: string | null;
  mode: StudyMode;
  modelId: string | null;
  updatedAt: string;
};

export type AppSettingsValues = {
  invitesEnabled: boolean;
  maxContextTokens: number;
  maxImagesPerMessage: number;
  materialToolsEnabled: boolean;
  generationEnabled: boolean;
  maxCardsPerSet: number;
  maxGenerationsPerUserPerDay: number;
  maxGenerationsPerDay: number;
};

export type SessionUser = {
  id: string;
  name: string;
  email: string;
};

export type InviteInfo = {
  id: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  status: "active" | "expired" | "used";
};

export type CreatedInvite = InviteInfo & {
  url: string;
};
