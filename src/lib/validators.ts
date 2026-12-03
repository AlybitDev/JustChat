import { z } from "zod";

import { MAX_CITATION_LABEL_CHARS, MAX_CITATIONS_PER_MESSAGE } from "@/lib/study/citations";
import { MAX_CARDS_PER_SET_LIMIT, MAX_QUIZ_CHOICES } from "@/lib/study/generation-limits";
import { STUDY_MODES } from "@/lib/study/modes";
import { MESSAGE_CITATION_STATUSES } from "@/types/chat";
import { CARD_RATINGS, FOLDER_SCOPES, STUDY_SET_KINDS } from "@/types/study";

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

export const MODEL_CONTEXT_RESERVE = 1280;

export function hasModelContextRoom(contextWindow: number, maxOutputTokens: number) {
  return contextWindow >= maxOutputTokens + MODEL_CONTEXT_RESERVE;
}

export const chatSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  // Course and mode are validated by the route only when a conversation is
  // created. Follow-ups keep the stored values, so malformed client values must
  // not reject an otherwise valid message.
  courseId: z.string().trim().max(100).optional().nullable(),
  mode: z.string().trim().max(32).optional(),
  content: z.string().max(100_000).optional().default(""),
  attachmentIds: z.array(z.string().uuid()).max(20).optional().default([]),
  thinkingMode: z.enum(["fast", "deep"]).optional().default("fast"),
  regenerate: z.boolean().optional().default(false),
});

export const studyModeSchema = z.enum(STUDY_MODES);
export const folderScopeSchema = z.enum(FOLDER_SCOPES);

const noNulCharacter = (value: string) => !value.includes("\u0000");

export const messageCitationSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1)
      .max(MAX_CITATION_LABEL_CHARS)
      .refine(noNulCharacter, "Citation label contains an invalid character"),
    filename: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .refine(noNulCharacter, "Citation filename contains an invalid character"),
    pageNumber: z.number().int().min(1).max(100_000),
    materialId: z.string().uuid().nullable(),
    status: z.enum(MESSAGE_CITATION_STATUSES),
  })
  .superRefine((citation, context) => {
    if (citation.status === "verified" && !citation.materialId) {
      context.addIssue({
        code: "custom",
        message: "A verified citation needs a material",
        path: ["materialId"],
      });
    }
  });

export const messageCitationsSchema = z.array(messageCitationSchema).max(MAX_CITATIONS_PER_MESSAGE);

export const folderNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a folder name")
  .max(80)
  .refine(noNulCharacter, "Folder name contains an invalid character");

export const createFolderSchema = z.object({
  name: folderNameSchema,
  scope: folderScopeSchema,
});

export const updateFolderSchema = z
  .object({
    name: folderNameSchema.optional(),
  })
  .refine((value) => value.name !== undefined, {
    message: "Nothing to update",
  });

export const courseNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a course name")
  .max(120)
  .refine(noNulCharacter, "Course name contains an invalid character");
export const courseDescriptionSchema = z
  .string()
  .trim()
  .max(1_000)
  .refine(noNulCharacter, "Description contains an invalid character");

export const createCourseSchema = z.object({
  name: courseNameSchema,
  description: courseDescriptionSchema.optional().default(""),
  folderId: z.string().uuid().nullable().optional(),
});

export const updateCourseSchema = z
  .object({
    name: courseNameSchema.optional(),
    description: courseDescriptionSchema.optional(),
    folderId: z.string().uuid().nullable().optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined || value.description !== undefined || value.folderId !== undefined,
    {
      message: "Nothing to update",
    },
  );

export const conversationTitleSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(120),
});

export const updateConversationSchema = z
  .object({
    title: z.string().trim().min(1, "Enter a title").max(120).optional(),
    folderId: z.string().uuid().nullable().optional(),
  })
  .refine((value) => value.title !== undefined || value.folderId !== undefined, {
    message: "Nothing to update",
  });

export const uuidParamSchema = z.string().uuid();
export const MAX_STORED_TEXT_LENGTH = 1_000_000;

export const createStudySetSchema = z.object({
  materialId: z.string().uuid("Choose a material"),
  kind: z.enum(STUDY_SET_KINDS).optional().default("flashcard"),
  count: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export const recordCardReviewSchema = z.object({
  reviewId: z.string().uuid("Review ID is missing"),
  cardId: z.string().uuid("Choose a card"),
  rating: z.enum(CARD_RATINGS),
});

export const createQuizAttemptSchema = z.object({
  attemptId: z
    .string()
    .uuid("Attempt ID is missing")
    .transform((value) => value.toLowerCase()),
  answers: z
    .array(
      z.object({
        questionId: z
          .string()
          .uuid("Choose a question")
          .transform((value) => value.toLowerCase()),
        selectedIndex: z
          .number()
          .int()
          .min(0)
          .max(MAX_QUIZ_CHOICES - 1),
      }),
    )
    .min(1)
    .max(MAX_CARDS_PER_SET_LIMIT),
});

export const messagePartSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string().max(MAX_STORED_TEXT_LENGTH),
  }),
  z.object({
    type: z.literal("image"),
    attachmentId: z.string().uuid(),
    mimeType: z.string().max(100),
    filename: z.string().max(255),
  }),
]);

export const messagePartsSchema = z.array(messagePartSchema).max(32);

export const attachmentMetaSchema = z.object({
  id: z.string().uuid(),
  filename: z.string().max(255),
  mimeType: z.string().max(100),
  sizeBytes: z.number().int().nonnegative(),
});

export const pendingUploadsResponseSchema = z.object({
  attachments: z.array(attachmentMetaSchema).max(20),
});

export const chatMessageResponseSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(["user", "assistant"]),
  parts: messagePartsSchema,
  text: z.string().max(MAX_STORED_TEXT_LENGTH),
  citations: messageCitationsSchema.default([]),
  modelLabel: z.string().max(120).nullable(),
  thinkingMode: z.enum(["fast", "deep"]),
  status: z.enum(["streaming", "complete", "stopped", "error"]),
  inputTokens: z.number().int().nullable(),
  outputTokens: z.number().int().nullable(),
  createdAt: z.string(),
  attachments: z.array(attachmentMetaSchema).max(20),
});

export const conversationMessagesResponseSchema = z.object({
  messages: z.array(chatMessageResponseSchema),
});

export const inviteCreateSchema = z.object({
  expiresInDays: z.coerce.number().int().min(1).max(30).optional().default(7),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ChatInput = z.infer<typeof chatSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateFolderInput = z.infer<typeof createFolderSchema>;
export type UpdateFolderInput = z.infer<typeof updateFolderSchema>;
export type UpdateConversationInput = z.infer<typeof updateConversationSchema>;
export type CreateStudySetInput = z.infer<typeof createStudySetSchema>;
export type RecordCardReviewInput = z.infer<typeof recordCardReviewSchema>;
export type CreateQuizAttemptInput = z.infer<typeof createQuizAttemptSchema>;
