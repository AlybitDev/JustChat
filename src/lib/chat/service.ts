import "server-only";

import { and, asc, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "@/lib/db";
import {
  attachments,
  conversations,
  messages,
  type Attachment,
  type Conversation,
  type Message,
  type ThinkingMode,
} from "@/lib/db/schema";
import { messageEquationChecksSchema, type EquationCheck } from "@/lib/math/equation-check";
import { messagePlotsSchema, type PlotSpec } from "@/lib/math/plot-spec";
import { messageStepExplanationsSchema, type StepExplanation } from "@/lib/math/step-contract";
import { messageMathUnitsSchema, type MathUnitResult } from "@/lib/math/unit-contract";
import { messageSubjectResultsSchema, type PhysicsResult } from "@/lib/subjects/physics/contract";
import type { StudyMode } from "@/lib/study/modes";
import { messageCitationsSchema, messagePartsSchema } from "@/lib/validators";
import type { ChatMessage, ConversationSummary, MessageCitation } from "@/types/chat";

export type MessageWithAttachments = {
  message: Message;
  attachments: Attachment[];
};

export function titleFromMessage(text: string) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return "Image chat";
  return normalized.length > 56 ? `${normalized.slice(0, 56).trimEnd()}…` : normalized;
}

function toConversationSummary(conversation: Conversation): ConversationSummary {
  return {
    id: conversation.id,
    title: conversation.title,
    courseId: conversation.courseId,
    folderId: conversation.folderId,
    mode: conversation.mode,
    modelId: conversation.modelId,
    updatedAt: conversation.updatedAt.toISOString(),
  };
}

export async function listConversations(userId: string): Promise<ConversationSummary[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(conversations)
    .where(eq(conversations.userId, userId))
    .orderBy(desc(conversations.updatedAt))
    .limit(100);

  return rows.map(toConversationSummary);
}

export async function listCourseConversations(
  userId: string,
  courseId: string,
): Promise<ConversationSummary[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.userId, userId), eq(conversations.courseId, courseId)))
    .orderBy(desc(conversations.updatedAt))
    .limit(100);

  return rows.map(toConversationSummary);
}

export async function listFolderConversations(
  userId: string,
  folderId: string,
): Promise<ConversationSummary[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.userId, userId), eq(conversations.folderId, folderId)))
    .orderBy(desc(conversations.updatedAt))
    .limit(100);

  return rows.map(toConversationSummary);
}

export async function getConversation(userId: string, conversationId: string) {
  const db = getDb();
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, conversationId), eq(conversations.userId, userId)))
    .limit(1);
  return conversation ?? null;
}

export async function loadMessages(conversationId: string): Promise<MessageWithAttachments[]> {
  const db = getDb();
  const messageRows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.createdAt), asc(messages.id));

  if (messageRows.length === 0) return [];

  const attachmentRows = await db
    .select()
    .from(attachments)
    .where(
      inArray(
        attachments.messageId,
        messageRows.map((message) => message.id),
      ),
    );

  const byMessage = new Map<string, Attachment[]>();
  for (const attachment of attachmentRows) {
    if (!attachment.messageId) continue;
    const existing = byMessage.get(attachment.messageId) ?? [];
    existing.push(attachment);
    byMessage.set(attachment.messageId, existing);
  }

  return messageRows.map((message) => ({
    message,
    attachments: byMessage.get(message.id) ?? [],
  }));
}

export function toChatMessage({
  message,
  attachments: messageAttachments,
}: MessageWithAttachments): ChatMessage {
  return {
    id: message.id,
    role: message.role === "assistant" ? "assistant" : "user",
    parts: message.parts,
    text: message.text,
    citations: message.citations,
    plots: message.plots,
    mathChecks: message.mathChecks,
    mathUnits: message.mathUnits,
    mathSteps: message.mathSteps,
    subjectResults: message.subjectResults,
    modelLabel: message.modelLabel,
    thinkingMode: message.thinkingMode,
    status: message.status,
    inputTokens: message.inputTokens,
    outputTokens: message.outputTokens,
    createdAt: message.createdAt.toISOString(),
    attachments: messageAttachments.map((attachment) => ({
      id: attachment.id,
      filename: attachment.filename,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
    })),
  };
}

export async function toChatMessages(
  conversationId: string,
): Promise<{ rows: MessageWithAttachments[]; messages: ChatMessage[] }> {
  const rows = await loadMessages(conversationId);
  return { rows, messages: rows.map(toChatMessage) };
}

export async function createConversation(input: {
  userId: string;
  modelId: string | null;
  title: string;
  courseId: string | null;
  mode: StudyMode;
}) {
  const db = getDb();
  const [conversation] = await db
    .insert(conversations)
    .values({
      userId: input.userId,
      modelId: input.modelId,
      title: input.title,
      courseId: input.courseId,
      mode: input.mode,
    })
    .returning();
  if (!conversation) throw new Error("Could not create conversation");
  return conversation;
}

export async function touchConversation(conversationId: string, modelId?: string) {
  const db = getDb();
  await db
    .update(conversations)
    .set({
      updatedAt: new Date(),
      ...(modelId ? { modelId } : {}),
    })
    .where(eq(conversations.id, conversationId));
}

export async function addMessage(input: {
  id?: string;
  conversationId: string;
  role: "user" | "assistant";
  parts: Message["parts"];
  text: string;
  citations?: MessageCitation[];
  plots?: PlotSpec[];
  mathChecks?: EquationCheck[];
  mathUnits?: MathUnitResult[];
  mathSteps?: StepExplanation[];
  subjectResults?: PhysicsResult[];
  /** Delete this prior assistant row in the same transaction as the insert. */
  replaceMessageId?: string;
  modelId: string | null;
  modelLabel: string | null;
  thinkingMode: ThinkingMode;
  status?: Message["status"];
  inputTokens?: number | null;
  outputTokens?: number | null;
}) {
  const db = getDb();
  const parts = messagePartsSchema.parse(input.parts);
  const citations = messageCitationsSchema.parse(input.citations ?? []);
  const plots = messagePlotsSchema.parse(input.plots ?? []);
  const mathChecks = messageEquationChecksSchema.parse(input.mathChecks ?? []);
  const mathUnits = messageMathUnitsSchema.parse(input.mathUnits ?? []);
  const mathSteps = messageStepExplanationsSchema.parse(input.mathSteps ?? []);
  const subjectResults = messageSubjectResultsSchema.parse(input.subjectResults ?? []);
  const values = {
    id: input.id,
    conversationId: input.conversationId,
    role: input.role,
    parts,
    citations,
    plots,
    mathChecks,
    mathUnits,
    mathSteps,
    subjectResults,
    text: input.text,
    modelId: input.modelId,
    modelLabel: input.modelLabel,
    thinkingMode: input.thinkingMode,
    status: input.status ?? "complete",
    inputTokens: input.inputTokens ?? null,
    outputTokens: input.outputTokens ?? null,
  };

  if (input.replaceMessageId) {
    const replaceMessageId = input.replaceMessageId;
    const [message] = await db.transaction(async (tx) => {
      const inserted = await tx.insert(messages).values(values).returning();
      await tx.delete(messages).where(eq(messages.id, replaceMessageId));
      return inserted;
    });
    if (!message) throw new Error("Could not save message");
    return message;
  }

  const [message] = await db.insert(messages).values(values).returning();
  if (!message) throw new Error("Could not save message");
  return message;
}
