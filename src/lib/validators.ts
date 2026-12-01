import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password").max(200),
});

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(12, "Use at least 12 characters").max(200, "Password is too long"),
  inviteToken: z.string().min(20, "Invite token is missing").max(200),
});

export const providerTypeSchema = z.enum([
  "openai",
  "anthropic",
  "google",
  "openrouter",
  "openai-compatible",
]);

export const thinkingEffortSchema = z.enum(["minimal", "low", "medium", "high", "max"]);

const providerBaseSchema = z.object({
  name: z.string().trim().min(1, "Enter a provider name").max(80),
  type: providerTypeSchema,
  baseUrl: z.string().trim().max(500).optional().default(""),
  apiKey: z.string().max(500).optional().default(""),
  enabled: z.boolean().optional().default(true),
});

export const createProviderSchema = providerBaseSchema;
export const updateProviderSchema = providerBaseSchema.partial().extend({
  apiKey: z.string().max(500).optional(),
});

export const providerTestSchema = z.object({
  id: z.string().uuid(),
});

const modelBaseSchema = z.object({
  providerId: z.string().uuid(),
  providerModelId: z.string().trim().min(1, "Enter the provider model ID").max(200),
  displayName: z.string().trim().min(1, "Enter a display name").max(120),
  contextWindow: z.coerce.number().int().min(2048).max(2_000_000),
  maxOutputTokens: z.coerce.number().int().min(128).max(200_000),
  supportsVision: z.boolean().optional().default(false),
  supportsDeepThinking: z.boolean().optional().default(false),
  fastThinkingEffort: thinkingEffortSchema.optional().default("low"),
  deepThinkingEffort: thinkingEffortSchema.optional().default("high"),
  enabled: z.boolean().optional().default(true),
  isDefault: z.boolean().optional().default(false),
  sortOrder: z.coerce.number().int().min(0).max(10000).optional().default(0),
});

export const createModelSchema = modelBaseSchema;
export const updateModelSchema = modelBaseSchema.partial();

export const settingsSchema = z.object({
  invitesEnabled: z.boolean(),
  maxContextTokens: z.coerce.number().int().min(1000).max(1_000_000),
  maxImagesPerMessage: z.coerce.number().int().min(0).max(20),
});

export const chatSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  modelId: z.string().uuid(),
  content: z.string().max(100_000).optional().default(""),
  attachmentIds: z.array(z.string().uuid()).max(20).optional().default([]),
  thinkingMode: z.enum(["fast", "deep"]).optional().default("fast"),
  regenerate: z.boolean().optional().default(false),
});

export const conversationTitleSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(120),
});

export const messagePartSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string().max(1_000_000),
  }),
  z.object({
    type: z.literal("image"),
    attachmentId: z.string().uuid(),
    mimeType: z.string().max(100),
    filename: z.string().max(255),
  }),
]);

export const messagePartsSchema = z.array(messagePartSchema).max(32);

export const userUpdateSchema = z
  .object({
    role: z.enum(["admin", "user"]).optional(),
    defaultModelId: z.string().uuid().nullable().optional(),
  })
  .refine((value) => value.role !== undefined || value.defaultModelId !== undefined, {
    message: "Nothing to update",
  });

export const inviteCreateSchema = z.object({
  expiresInDays: z.coerce.number().int().min(1).max(30).optional().default(7),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type CreateProviderInput = z.infer<typeof createProviderSchema>;
export type UpdateProviderInput = z.infer<typeof updateProviderSchema>;
export type CreateModelInput = z.infer<typeof createModelSchema>;
export type UpdateModelInput = z.infer<typeof updateModelSchema>;
export type SettingsInput = z.infer<typeof settingsSchema>;
export type ChatInput = z.infer<typeof chatSchema>;
export type UserUpdateInput = z.infer<typeof userUpdateSchema>;
