import { randomUUID } from "node:crypto";

import { streamText, type LanguageModelUsage } from "ai";
import { and, eq, inArray, isNull } from "drizzle-orm";

import { buildChatContext, SYSTEM_PROMPT } from "@/lib/ai/context";
import { buildReasoningProviderOptions, minimumOutputTokensForThinking } from "@/lib/ai/reasoning";
import { resolveModel } from "@/lib/ai/resolve-model";
import {
  estimatePartsTokens,
  estimateTextTokens,
  getContextLimit,
  IMAGE_TOKEN_ESTIMATE,
} from "@/lib/ai/tokens";
import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import {
  addMessage,
  createConversation,
  getConversation,
  loadMessages,
  titleFromMessage,
  touchConversation,
} from "@/lib/chat/service";
import { getDb } from "@/lib/db";
import { attachments, messages, type MessagePart } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { chatSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = await parseJsonBody(request, chatSchema);
    const settings = await getSettings();
    const resolved = await resolveModel(input.modelId);

    if (input.thinkingMode === "deep" && !resolved.model.supportsDeepThinking) {
      throw new ApiError(400, "Deep thinking is not enabled for this model");
    }

    const effectiveMaxOutputTokens = minimumOutputTokensForThinking(
      resolved.provider.type,
      input.thinkingMode,
      resolved.model.supportsDeepThinking,
      resolved.model.deepThinkingEffort,
      resolved.model.maxOutputTokens,
    );
    const effectiveModel = { ...resolved.model, maxOutputTokens: effectiveMaxOutputTokens };
    const preliminaryContextLimit = getContextLimit({
      maxContextTokens: settings.maxContextTokens,
      modelContextWindow: effectiveModel.contextWindow,
      maxOutputTokens: effectiveModel.maxOutputTokens,
    });

    const db = getDb();
    let conversation = input.conversationId
      ? await getConversation(user.id, input.conversationId)
      : null;

    if (input.conversationId && !conversation) {
      throw new ApiError(404, "Conversation not found");
    }

    let userMessageId: string | null = null;
    let latestUserMessageId: string;
    let conversationId: string;

    if (input.regenerate) {
      if (!conversation) throw new ApiError(400, "Open a conversation before regenerating");

      const existingRows = await loadMessages(conversation.id);
      const last = existingRows.at(-1);
      if (!last || last.message.role !== "assistant") {
        throw new ApiError(400, "There is no assistant response to regenerate");
      }

      const lastUser = [...existingRows].reverse().find(({ message }) => message.role === "user");
      if (!lastUser) throw new ApiError(400, "There is no user message to regenerate from");
      if (estimatePartsTokens(lastUser.message.parts, true) > preliminaryContextLimit) {
        throw new ApiError(
          400,
          "The original message is larger than the current context limit. Ask an admin to raise it.",
        );
      }

      await db.delete(messages).where(eq(messages.id, last.message.id));
      conversationId = conversation.id;
      latestUserMessageId = lastUser.message.id;
    } else {
      const content = input.content.trim();
      if (!content && input.attachmentIds.length === 0) {
        throw new ApiError(400, "Enter a message or attach an image");
      }

      if (input.attachmentIds.length > settings.maxImagesPerMessage) {
        throw new ApiError(
          400,
          `This deployment allows at most ${settings.maxImagesPerMessage} images per message`,
        );
      }

      if (input.attachmentIds.length > 0 && !resolved.model.supportsVision) {
        throw new ApiError(400, "This model cannot read images");
      }

      const attachmentRows =
        input.attachmentIds.length > 0
          ? await db
              .select()
              .from(attachments)
              .where(
                and(
                  inArray(attachments.id, input.attachmentIds),
                  eq(attachments.userId, user.id),
                  isNull(attachments.messageId),
                ),
              )
          : [];

      if (attachmentRows.length !== input.attachmentIds.length) {
        throw new ApiError(400, "One or more attachments are no longer available");
      }

      const latestMessageTokens =
        estimateTextTokens(content) + attachmentRows.length * IMAGE_TOKEN_ESTIMATE;
      if (latestMessageTokens > preliminaryContextLimit) {
        throw new ApiError(
          400,
          "This message is larger than the configured context limit. Shorten it or ask an admin to raise the limit.",
        );
      }

      const parts: MessagePart[] = [];
      if (content) parts.push({ type: "text", text: content });
      for (const attachment of attachmentRows) {
        parts.push({
          type: "image",
          attachmentId: attachment.id,
          mimeType: attachment.mimeType,
          filename: attachment.filename,
        });
      }

      if (!conversation) {
        conversation = await createConversation({
          userId: user.id,
          modelId: resolved.model.id,
          title: titleFromMessage(content),
        });
      }

      const saved = await addMessage({
        conversationId: conversation.id,
        role: "user",
        parts,
        text: content,
        modelId: resolved.model.id,
        modelLabel: resolved.model.displayName,
        thinkingMode: input.thinkingMode,
      });

      if (attachmentRows.length > 0) {
        const linked = await db
          .update(attachments)
          .set({ messageId: saved.id })
          .where(
            and(
              inArray(
                attachments.id,
                attachmentRows.map((attachment) => attachment.id),
              ),
              eq(attachments.userId, user.id),
              isNull(attachments.messageId),
            ),
          )
          .returning({ id: attachments.id });

        if (linked.length !== attachmentRows.length) {
          await db.delete(messages).where(eq(messages.id, saved.id));
          throw new ApiError(409, "Some attachments were already used. Please upload them again.");
        }
      }

      userMessageId = saved.id;
      latestUserMessageId = saved.id;
      conversationId = conversation.id;
    }

    await touchConversation(conversationId, resolved.model.id);

    const rows = await loadMessages(conversationId);
    const context = await buildChatContext({
      rows,
      latestUserMessageId,
      maxContextTokens: settings.maxContextTokens,
      model: effectiveModel,
    });

    const providerOptions = buildReasoningProviderOptions({
      providerType: resolved.provider.type,
      thinkingMode: input.thinkingMode,
      supportsDeepThinking: resolved.model.supportsDeepThinking,
      fastThinkingEffort: resolved.model.fastThinkingEffort,
      deepThinkingEffort: resolved.model.deepThinkingEffort,
      maxOutputTokens: effectiveMaxOutputTokens,
    });

    const assistantMessageId = randomUUID();
    const result = streamText({
      model: resolved.languageModel,
      system: SYSTEM_PROMPT,
      messages: context.messages,
      maxOutputTokens: effectiveMaxOutputTokens,
      providerOptions: providerOptions as never,
      abortSignal: request.signal,
    });

    let fullText = "";
    let finalStatus: "complete" | "stopped" | "error" = "complete";
    let usage: LanguageModelUsage | undefined;
    let saved = false;

    const persistAssistant = async () => {
      if (saved) return;
      saved = true;
      await addMessage({
        id: assistantMessageId,
        conversationId,
        role: "assistant",
        parts: [{ type: "text", text: fullText }],
        text: fullText,
        modelId: resolved.model.id,
        modelLabel: resolved.model.displayName,
        thinkingMode: input.thinkingMode,
        status: finalStatus,
        inputTokens: usage?.inputTokens ?? null,
        outputTokens: usage?.outputTokens ?? null,
      });
      await touchConversation(conversationId, resolved.model.id);
    };

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const encoder = new TextEncoder();

        try {
          for await (const chunk of result.textStream) {
            fullText += chunk;
            controller.enqueue(encoder.encode(chunk));
          }

          usage = await result.usage;

          if (!fullText.trim()) {
            finalStatus = "error";
            fullText = "The model returned an empty response. Please try again.";
            controller.enqueue(encoder.encode(fullText));
          }

          await persistAssistant();
          controller.close();
        } catch (error) {
          finalStatus = request.signal.aborted ? "stopped" : "error";

          if (finalStatus === "error") {
            const suffix = fullText
              ? "\n\nThe response was interrupted. Please try again."
              : "The model could not generate a response. Please try again.";
            fullText += suffix;
            try {
              controller.enqueue(encoder.encode(suffix));
            } catch {
              // The client may already be gone.
            }
          }

          console.error(
            "[chat]",
            error instanceof Error ? error.message : "The response stream failed",
          );

          try {
            await persistAssistant();
          } catch (saveError) {
            console.error(
              "[chat] failed to save assistant message",
              saveError instanceof Error ? saveError.message : "unknown error",
            );
          }

          try {
            controller.close();
          } catch {
            // The stream may already be closed.
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
        "X-Conversation-Id": conversationId,
        "X-Assistant-Message-Id": assistantMessageId,
        "X-User-Message-Id": userMessageId ?? "",
        "X-Model-Label": encodeURIComponent(resolved.model.displayName),
        "X-Context-Limit": String(context.contextLimit),
        "X-Context-Tokens": String(context.estimatedTokens),
        "X-Context-Trimmed": context.trimmed ? "true" : "false",
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
