import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { STUDY_MODES } from "@/lib/study/modes";
import { FOLDER_SCOPES } from "@/types/study";

export const userRoleEnum = pgEnum("user_role", ["admin", "user"]);

export const providerTypeEnum = pgEnum("provider_type", [
  "openai",
  "anthropic",
  "google",
  "openrouter",
  "openai-compatible",
]);

export const thinkingEffortEnum = pgEnum("thinking_effort", [
  "minimal",
  "low",
  "medium",
  "high",
  "max",
]);

export const thinkingModeEnum = pgEnum("thinking_mode", ["fast", "deep"]);

export const studyModeEnum = pgEnum("study_mode", STUDY_MODES);

export const folderScopeEnum = pgEnum("folder_scope", FOLDER_SCOPES);

export const messageRoleEnum = pgEnum("message_role", ["system", "user", "assistant"]);

export const messageStatusEnum = pgEnum("message_status", [
  "streaming",
  "complete",
  "stopped",
  "error",
]);

export type MessagePart =
  | { type: "text"; text: string }
  | { type: "image"; attachmentId: string; mimeType: string; filename: string };

export const providers = pgTable(
  "providers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    type: providerTypeEnum("type").notNull(),
    baseUrl: text("base_url"),
    apiKeyEncrypted: text("api_key_encrypted").notNull(),
    apiKeyHint: text("api_key_hint").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("providers_name_idx").on(table.name)],
);

export const models = pgTable(
  "models",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    providerModelId: text("provider_model_id").notNull(),
    displayName: text("display_name").notNull(),
    contextWindow: integer("context_window").notNull().default(128000),
    maxOutputTokens: integer("max_output_tokens").notNull().default(8192),
    supportsVision: boolean("supports_vision").notNull().default(false),
    supportsDeepThinking: boolean("supports_deep_thinking").notNull().default(false),
    fastThinkingEffort: thinkingEffortEnum("fast_thinking_effort").notNull().default("low"),
    deepThinkingEffort: thinkingEffortEnum("deep_thinking_effort").notNull().default("high"),
    enabled: boolean("enabled").notNull().default(true),
    isDefault: boolean("is_default").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("models_provider_model_idx").on(table.providerId, table.providerModelId),
    uniqueIndex("models_single_default_idx")
      .on(table.isDefault)
      .where(sql`${table.isDefault} = true`),
    index("models_provider_idx").on(table.providerId),
  ],
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: userRoleEnum("role").notNull().default("user"),
    defaultModelId: uuid("default_model_id").references(() => models.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("users_email_idx").on(table.email)],
);

export const invites = pgTable(
  "invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    usedBy: uuid("used_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("invites_token_hash_idx").on(table.tokenHash),
    index("invites_created_by_idx").on(table.createdBy),
  ],
);

export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    scope: folderScopeEnum("scope").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("folders_user_scope_updated_idx").on(table.userId, table.scope, table.updatedAt),
  ],
);

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("courses_user_updated_idx").on(table.userId, table.updatedAt),
    index("courses_folder_idx").on(table.folderId),
  ],
);

export const materials = pgTable(
  "materials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    pageCount: integer("page_count").notNull(),
    storageKey: text("storage_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("materials_course_created_idx").on(table.courseId, table.createdAt),
    index("materials_user_idx").on(table.userId),
  ],
);

export const materialPages = pgTable(
  "material_pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    materialId: uuid("material_id")
      .notNull()
      .references(() => materials.id, { onDelete: "cascade" }),
    pageNumber: integer("page_number").notNull(),
    content: text("content").notNull(),
  },
  (table) => [
    uniqueIndex("material_pages_material_page_idx").on(table.materialId, table.pageNumber),
  ],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    folderId: uuid("folder_id").references(() => folders.id, { onDelete: "set null" }),
    title: text("title").notNull().default("New chat"),
    mode: studyModeEnum("mode").notNull().default("tutor"),
    modelId: uuid("model_id").references(() => models.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("conversations_user_updated_idx").on(table.userId, table.updatedAt),
    index("conversations_course_idx").on(table.courseId, table.updatedAt),
    index("conversations_folder_idx").on(table.folderId),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: messageRoleEnum("role").notNull(),
    parts: jsonb("parts")
      .$type<MessagePart[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    text: text("text").notNull().default(""),
    modelId: uuid("model_id").references(() => models.id, { onDelete: "set null" }),
    modelLabel: text("model_label"),
    thinkingMode: thinkingModeEnum("thinking_mode").notNull().default("fast"),
    status: messageStatusEnum("status").notNull().default("complete"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("messages_conversation_created_idx").on(table.conversationId, table.createdAt)],
);

export const attachments = pgTable(
  "attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    messageId: uuid("message_id").references(() => messages.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storageKey: text("storage_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("attachments_user_idx").on(table.userId),
    index("attachments_message_idx").on(table.messageId),
  ],
);

export const appSettings = pgTable("app_settings", {
  id: integer("id").primaryKey().default(1),
  invitesEnabled: boolean("invites_enabled").notNull().default(false),
  maxContextTokens: integer("max_context_tokens").notNull().default(32000),
  maxImagesPerMessage: integer("max_images_per_message").notNull().default(5),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Provider = typeof providers.$inferSelect;
export type NewProvider = typeof providers.$inferInsert;
export type Model = typeof models.$inferSelect;
export type NewModel = typeof models.$inferInsert;
export type User = typeof users.$inferSelect;
export type Invite = typeof invites.$inferSelect;
export type Folder = typeof folders.$inferSelect;
export type NewFolder = typeof folders.$inferInsert;
export type Course = typeof courses.$inferSelect;
export type NewCourse = typeof courses.$inferInsert;
export type Material = typeof materials.$inferSelect;
export type NewMaterial = typeof materials.$inferInsert;
export type MaterialPage = typeof materialPages.$inferSelect;
export type NewMaterialPage = typeof materialPages.$inferInsert;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Attachment = typeof attachments.$inferSelect;
export type AppSettings = typeof appSettings.$inferSelect;
export type ProviderType = (typeof providerTypeEnum.enumValues)[number];
export type ThinkingEffort = (typeof thinkingEffortEnum.enumValues)[number];
export type ThinkingMode = (typeof thinkingModeEnum.enumValues)[number];
