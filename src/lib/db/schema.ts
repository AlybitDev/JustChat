import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { EquationCheck } from "@/lib/math/equation-check";
import type { PlotSpec } from "@/lib/math/plot-spec";
import type { PhysicsResult } from "@/lib/subjects/physics/contract";
import type { StepExplanation } from "@/lib/math/step-contract";
import type { MathUnitResult } from "@/lib/math/unit-contract";
import { STUDY_MODES } from "@/lib/study/modes";
import type { MessageCitation } from "@/types/chat";
import {
  CARD_RATINGS,
  FOLDER_SCOPES,
  STUDY_PLAN_ITEM_SOURCES,
  STUDY_SET_KINDS,
  STUDY_SET_SCOPES,
  type QuizAttemptAnswer,
} from "@/types/study";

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

export const studySetKindEnum = pgEnum("study_set_kind", STUDY_SET_KINDS);

export const studySetScopeEnum = pgEnum("study_set_scope", STUDY_SET_SCOPES);

export const cardRatingEnum = pgEnum("card_rating", CARD_RATINGS);

export const studyPlanItemSourceEnum = pgEnum("study_plan_item_source", STUDY_PLAN_ITEM_SOURCES);

export const usageEventKindEnum = pgEnum("usage_event_kind", [
  "flashcard_generation",
  "quiz_generation",
  "plan_generation",
]);

export const usageEventStatusEnum = pgEnum("usage_event_status", [
  "pending",
  "succeeded",
  "failed",
]);

const tsvector = customType<{ data: string; driverData: string }>({
  dataType() {
    return "tsvector";
  },
});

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
    supportsTools: boolean("supports_tools").notNull().default(false),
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
    // Set when the document is readable but permanently exceeds the chunk
    // index cap. It still uses the page-search fallback.
    chunksSkippedAt: timestamp("chunks_skipped_at", { withTimezone: true }),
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

export const materialChunks = pgTable(
  "material_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    materialId: uuid("material_id")
      .notNull()
      .references(() => materials.id, { onDelete: "cascade" }),
    pageNumber: integer("page_number").notNull(),
    chunkIndex: integer("chunk_index").notNull(),
    section: text("section"),
    content: text("content").notNull(),
    // Generated by PostgreSQL so inserts do not have to maintain it and the
    // GIN index below can use a single expression.
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      sql`to_tsvector('english', "content")`,
    ),
  },
  (table) => [
    uniqueIndex("material_chunks_material_page_chunk_idx").on(
      table.materialId,
      table.pageNumber,
      table.chunkIndex,
    ),
    index("material_chunks_search_idx").using("gin", table.searchVector),
  ],
);

export const studySets = pgTable(
  "study_sets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    materialId: uuid("material_id").references(() => materials.id, { onDelete: "set null" }),
    // Display label: the filename for material scope, a material-count label
    // for course scope. Per-item citations carry the exact filename.
    materialFilename: text("material_filename").notNull(),
    scope: studySetScopeEnum("scope").notNull().default("material"),
    kind: studySetKindEnum("kind").notNull(),
    title: text("title").notNull(),
    cardCount: integer("card_count").notNull(),
    modelId: uuid("model_id").references(() => models.id, { onDelete: "set null" }),
    modelLabel: text("model_label"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("study_sets_user_created_idx").on(table.userId, table.createdAt),
    index("study_sets_course_created_idx").on(table.courseId, table.createdAt),
    index("study_sets_material_idx").on(table.materialId),
    index("study_sets_model_idx").on(table.modelId),
  ],
);

export const cards = pgTable(
  "cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studySetId: uuid("study_set_id")
      .notNull()
      .references(() => studySets.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    front: text("front").notNull(),
    back: text("back").notNull(),
    topic: text("topic"),
    // Snapshot per item so a course-wide card keeps its citation after the
    // source material is deleted. Null falls back to the study-set label.
    sourceMaterialId: uuid("source_material_id").references(() => materials.id, {
      onDelete: "set null",
    }),
    sourceFilename: text("source_filename"),
    sourcePageNumber: integer("source_page_number"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("cards_study_set_position_idx").on(table.studySetId, table.position),
    index("cards_source_material_idx").on(table.sourceMaterialId),
  ],
);

export const quizQuestions = pgTable(
  "quiz_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studySetId: uuid("study_set_id")
      .notNull()
      .references(() => studySets.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    prompt: text("prompt").notNull(),
    choices: jsonb("choices").$type<string[]>().notNull(),
    correctIndex: integer("correct_index").notNull(),
    explanation: text("explanation").notNull(),
    topic: text("topic"),
    sourceMaterialId: uuid("source_material_id").references(() => materials.id, {
      onDelete: "set null",
    }),
    sourceFilename: text("source_filename"),
    sourcePageNumber: integer("source_page_number"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("quiz_questions_study_set_position_idx").on(table.studySetId, table.position),
    index("quiz_questions_source_material_idx").on(table.sourceMaterialId),
  ],
);

export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studySetId: uuid("study_set_id")
      .notNull()
      .references(() => studySets.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    score: integer("score").notNull(),
    total: integer("total").notNull(),
    answers: jsonb("answers").$type<QuizAttemptAnswer[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("quiz_attempts_study_set_created_idx").on(table.studySetId, table.createdAt),
    index("quiz_attempts_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export const cardReviews = pgTable(
  "card_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: cardRatingEnum("rating").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    intervalDays: real("interval_days").notNull(),
    ease: real("ease").notNull(),
  },
  (table) => [
    index("card_reviews_card_reviewed_idx").on(table.cardId, table.reviewedAt),
    index("card_reviews_user_idx").on(table.userId),
  ],
);

export const usageEvents = pgTable(
  "usage_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    studySetId: uuid("study_set_id").references(() => studySets.id, { onDelete: "set null" }),
    kind: usageEventKindEnum("kind").notNull(),
    status: usageEventStatusEnum("status").notNull().default("pending"),
    modelId: uuid("model_id").references(() => models.id, { onDelete: "set null" }),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("usage_events_user_created_idx").on(table.userId, table.createdAt),
    index("usage_events_created_idx").on(table.createdAt),
    index("usage_events_course_idx").on(table.courseId),
    index("usage_events_study_set_idx").on(table.studySetId),
    index("usage_events_model_idx").on(table.modelId),
  ],
);

export const studyPlans = pgTable(
  "study_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    examDate: date("exam_date").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("study_plans_course_idx").on(table.courseId),
    index("study_plans_user_idx").on(table.userId),
  ],
);

export const studyPlanItems = pgTable(
  "study_plan_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => studyPlans.id, { onDelete: "cascade" }),
    // `ai` items are replaced by a regenerate; `manual` items are learner-owned.
    source: studyPlanItemSourceEnum("source").notNull(),
    date: date("date").notNull(),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    chapter: text("chapter"),
    // Null for described items without a file. A deleted material leaves the
    // filename snapshot so an existing item remains readable.
    materialId: uuid("material_id").references(() => materials.id, { onDelete: "set null" }),
    materialFilename: text("material_filename"),
    pageStart: integer("page_start"),
    pageEnd: integer("page_end"),
    // Completion is optional; null means the learner has not marked it done.
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("study_plan_items_plan_date_position_idx").on(
      table.planId,
      table.date,
      table.position,
    ),
    index("study_plan_items_plan_date_idx").on(table.planId, table.date),
    index("study_plan_items_material_idx").on(table.materialId),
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
    citations: jsonb("citations")
      .$type<MessageCitation[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    plots: jsonb("plots")
      .$type<PlotSpec[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    mathChecks: jsonb("math_checks")
      .$type<EquationCheck[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    mathUnits: jsonb("math_units")
      .$type<MathUnitResult[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    mathSteps: jsonb("math_steps")
      .$type<StepExplanation[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    // Verified results from enabled subject packs. Add a discriminated-union
    // variant, not a column, when a pack needs a new result shape.
    subjectResults: jsonb("subject_results")
      .$type<PhysicsResult[]>()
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
  materialToolsEnabled: boolean("material_tools_enabled").notNull().default(false),
  generationEnabled: boolean("generation_enabled").notNull().default(false),
  physicsPackEnabled: boolean("physics_pack_enabled").notNull().default(false),
  maxCardsPerSet: integer("max_cards_per_set").notNull().default(20),
  maxGenerationsPerUserPerDay: integer("max_generations_per_user_per_day").notNull().default(20),
  maxGenerationsPerDay: integer("max_generations_per_day").notNull().default(200),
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
export type MaterialChunkRow = typeof materialChunks.$inferSelect;
export type NewMaterialChunk = typeof materialChunks.$inferInsert;
export type StudySet = typeof studySets.$inferSelect;
export type NewStudySet = typeof studySets.$inferInsert;
export type Card = typeof cards.$inferSelect;
export type NewCard = typeof cards.$inferInsert;
export type QuizQuestionRow = typeof quizQuestions.$inferSelect;
export type NewQuizQuestion = typeof quizQuestions.$inferInsert;
export type QuizAttempt = typeof quizAttempts.$inferSelect;
export type NewQuizAttempt = typeof quizAttempts.$inferInsert;
export type CardReview = typeof cardReviews.$inferSelect;
export type NewCardReview = typeof cardReviews.$inferInsert;
export type StudyPlan = typeof studyPlans.$inferSelect;
export type NewStudyPlan = typeof studyPlans.$inferInsert;
export type StudyPlanItemRow = typeof studyPlanItems.$inferSelect;
export type NewStudyPlanItem = typeof studyPlanItems.$inferInsert;
export type UsageEvent = typeof usageEvents.$inferSelect;
export type NewUsageEvent = typeof usageEvents.$inferInsert;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Attachment = typeof attachments.$inferSelect;
export type AppSettings = typeof appSettings.$inferSelect;
export type ProviderType = (typeof providerTypeEnum.enumValues)[number];
export type ThinkingEffort = (typeof thinkingEffortEnum.enumValues)[number];
export type ThinkingMode = (typeof thinkingModeEnum.enumValues)[number];
