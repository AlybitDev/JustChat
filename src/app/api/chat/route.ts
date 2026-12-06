import { randomUUID } from "node:crypto";

import { stepCountIs, streamText, type LanguageModelUsage } from "ai";
import { and, eq, inArray, isNull } from "drizzle-orm";

import { buildChatContext } from "@/lib/ai/context";
import { pickAssignedModelId } from "@/lib/ai/model-assignment";
import { listAvailableModels } from "@/lib/ai/models";
import { buildSystemPrompt } from "@/lib/ai/prompts";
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
import { isForeignKeyViolation } from "@/lib/db/errors";
import { attachments, messages, type MessagePart } from "@/lib/db/schema";
import { MAX_EQUATION_CHECKS_PER_MESSAGE, type EquationCheck } from "@/lib/math/equation-check";
import { MAX_PLOTS_PER_MESSAGE, type PlotSpec } from "@/lib/math/plot-spec";
import { MAX_STEP_EXPLANATIONS_PER_MESSAGE, type StepExplanation } from "@/lib/math/step-contract";
import { BASE_MATH_TOOL_MAX_STEPS, getMathToolBudget } from "@/lib/math/tool-budget";
import { MAX_UNIT_RESULTS_PER_MESSAGE, type MathUnitResult } from "@/lib/math/unit-contract";
import { getSettings } from "@/lib/settings";
import { deleteStoredImage } from "@/lib/storage";
import {
  collectMaterialCitations,
  materialCitationKey,
  type RetrievedMaterialCitation,
} from "@/lib/study/citations";
import { getCourse, touchCourse } from "@/lib/study/courses";
import { getMaterialToolResultBudget, MATERIAL_TOOL_MAX_STEPS } from "@/lib/study/material-limits";
import { courseHasMaterials } from "@/lib/study/materials";
import { createCourseMaterialTools, trimToolStepMessages } from "@/lib/study/material-tools";
import { DEFAULT_STUDY_MODE, type StudyMode } from "@/lib/study/modes";
import { createMathPack } from "@/lib/subjects/math/pack";
import { createPhysicsPack } from "@/lib/subjects/physics/pack";
import {
  MAX_PHYSICS_RESULTS_PER_MESSAGE,
  type DimensionCheckResult,
  type VectorResult,
} from "@/lib/subjects/physics/contract";
import { combineSubjectToolPacks, type SubjectToolPack } from "@/lib/subjects/types";
import type { MessageCitation } from "@/types/chat";
import {
  chatSchema,
  MAX_STORED_TEXT_LENGTH,
  studyModeSchema,
  uuidParamSchema,
} from "@/lib/validators";

export const runtime = "nodejs";
export const maxDuration = 300;

function resolveStudyMode(value: string | undefined): StudyMode {
  if (value === undefined) return DEFAULT_STUDY_MODE;
  const parsed = studyModeSchema.safeParse(value);
  if (!parsed.success) throw new ApiError(400, "Unknown study mode");
  return parsed.data;
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = await parseJsonBody(request, chatSchema);
    const settings = await getSettings();
    const db = getDb();

    let conversation = input.conversationId
      ? await getConversation(user.id, input.conversationId)
      : null;

    if (input.conversationId && !conversation) {
      throw new ApiError(404, "Conversation not found");
    }

    const mode = conversation?.mode ?? resolveStudyMode(input.mode);
    let courseId = conversation?.courseId ?? null;
    if (!conversation && input.courseId) {
      const parsedCourseId = uuidParamSchema.safeParse(input.courseId);
      if (!parsedCourseId.success) throw new ApiError(400, "Invalid course");
      const course = await getCourse(user.id, parsedCourseId.data);
      if (!course) throw new ApiError(404, "Course not found");
      courseId = course.id;
    }

    const { models: availableModels, defaultModelId } = await listAvailableModels();
    const assignedModelId = pickAssignedModelId({
      availableModelIds: availableModels.map((model) => model.id),
      hasConversation: Boolean(conversation),
      conversationModelId: conversation?.modelId ?? null,
      defaultModelId,
    });
    if (!assignedModelId) {
      throw new ApiError(
        400,
        conversation
          ? "This conversation's model is no longer available. Start a new chat or update justchat.toml."
          : "No model is available. Check justchat.toml and restart the app.",
      );
    }

    const resolved = await resolveModel(assignedModelId);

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
    // Material tool results are added inside the model loop, so leave room for
    // them before trimming the persisted conversation history.
    const baseContextLimit = getContextLimit({
      maxContextTokens: settings.maxContextTokens,
      modelContextWindow: effectiveModel.contextWindow,
      maxOutputTokens: effectiveModel.maxOutputTokens,
    });
    const materialToolsAvailable =
      Boolean(courseId) && settings.materialToolsEnabled && resolved.model.supportsTools;
    const hasMaterials =
      materialToolsAvailable && courseId ? await courseHasMaterials(user.id, courseId) : false;
    const materialBudget =
      materialToolsAvailable && hasMaterials ? getMaterialToolResultBudget(baseContextLimit) : null;
    const useMaterialTools = materialBudget !== null;
    const contextReserveTokens = materialBudget?.reserveTokens ?? 0;
    const materialResultChars = materialBudget?.maxResultChars ?? 0;
    const preliminaryContextLimit = Math.max(1024, baseContextLimit - contextReserveTokens);

    let userMessageId: string | null = null;
    let latestUserMessageId: string;
    let conversationId: string;
    let previousAssistantId: string | null = null;
    let previousAssistantCitations: MessageCitation[] = [];

    if (input.regenerate) {
      if (!conversation) throw new ApiError(400, "Open a conversation before regenerating");

      const existingRows = await loadMessages(conversation.id);
      const last = existingRows.at(-1);
      if (!last || last.message.role !== "assistant") {
        throw new ApiError(400, "There is no assistant response to regenerate");
      }

      const lastUser = [...existingRows].reverse().find(({ message }) => message.role === "user");
      if (!lastUser) throw new ApiError(400, "There is no user message to regenerate from");
      const hasImages = lastUser.message.parts.some((part) => part.type === "image");
      if (hasImages && !resolved.model.supportsVision) {
        throw new ApiError(400, "This model cannot read images");
      }
      if (estimatePartsTokens(lastUser.message.parts, true) > preliminaryContextLimit) {
        throw new ApiError(
          400,
          "The original message is larger than the current context limit. Raise it in justchat.toml.",
        );
      }

      previousAssistantId = last.message.id;
      previousAssistantCitations = last.message.citations;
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
          "This message is larger than the configured context limit. Shorten it or raise the limit in justchat.toml.",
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
        try {
          conversation = await createConversation({
            userId: user.id,
            modelId: resolved.model.id,
            title: titleFromMessage(content),
            courseId,
            mode,
          });
        } catch (error) {
          if (courseId && isForeignKeyViolation(error, "conversations_course_id_courses_id_fk")) {
            throw new ApiError(404, "Course not found");
          }
          throw error;
        }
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
          const linkedIds = new Set(linked.map((attachment) => attachment.id));
          await db.delete(messages).where(eq(messages.id, saved.id));
          await Promise.all(
            attachmentRows
              .filter((attachment) => linkedIds.has(attachment.id))
              .map((attachment) => deleteStoredImage(attachment.storageKey)),
          );
          throw new ApiError(409, "Some attachments were already used. Please upload them again.");
        }
      }

      userMessageId = saved.id;
      latestUserMessageId = saved.id;
      conversationId = conversation.id;
    }

    await touchConversation(conversationId, resolved.model.id);
    if (courseId) {
      try {
        await touchCourse(user.id, courseId);
      } catch (touchError) {
        console.error(
          "[chat] failed to touch course",
          touchError instanceof Error ? touchError.name : "unknown error",
        );
      }
    }

    const rows = (await loadMessages(conversationId)).filter(
      (row) => !previousAssistantId || row.message.id !== previousAssistantId,
    );
    // A follow-up may legitimately reuse a page that an earlier answer already
    // cited. Treat those verified pages as retrieved for this conversation, but
    // never trust unverified citations. Ambiguous labels stay ambiguous for the
    // rest of the conversation because the label cannot identify the material.
    const earlierCitations: RetrievedMaterialCitation[] = [];
    const earlierAmbiguousKeys = new Set<string>();
    const provenanceCitations = [
      ...rows.flatMap(({ message }) => (message.role === "assistant" ? message.citations : [])),
      // The answer being regenerated is excluded from context and will be
      // deleted on success, but its provenance still belongs to this turn.
      ...previousAssistantCitations,
    ];
    for (const citation of provenanceCitations) {
      if (citation.ambiguous) {
        earlierAmbiguousKeys.add(materialCitationKey(citation.filename, citation.pageNumber));
      }
      if (citation.status === "verified" && citation.materialId) {
        earlierCitations.push({
          materialId: citation.materialId,
          filename: citation.filename,
          pageNumber: citation.pageNumber,
          label: citation.label,
        });
      }
    }
    const retrievedCitations = new Map<string, RetrievedMaterialCitation>();
    const createdPlots: PlotSpec[] = [];
    const createdChecks: EquationCheck[] = [];
    const createdUnits: MathUnitResult[] = [];
    const createdSteps: StepExplanation[] = [];
    const createdPhysics: Array<VectorResult | DimensionCheckResult> = [];
    const latestUserRow = rows.find(({ message }) => message.id === latestUserMessageId);
    const latestTurnTokens = latestUserRow
      ? estimatePartsTokens(latestUserRow.message.parts, true)
      : 0;
    // Keep the existing admission path for the current turn. Math tools only
    // get a reserve when material history, the latest turn, and the history
    // floor still leave room.
    const mathBudget = getMathToolBudget(baseContextLimit, contextReserveTokens + latestTurnTokens);
    const mathToolsEnabled = resolved.model.supportsTools && mathBudget.enabled;
    const mathReserveTokens = mathToolsEnabled ? mathBudget.reserveTokens : 0;
    const context = await buildChatContext({
      rows,
      latestUserMessageId,
      maxContextTokens: settings.maxContextTokens,
      model: effectiveModel,
      reserveTokens: contextReserveTokens + mathReserveTokens,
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
    const materialTools =
      useMaterialTools && courseId
        ? createCourseMaterialTools(
            { userId: user.id, courseId },
            {
              maxResultChars: materialResultChars,
              onPageRetrieved: (citation) => {
                retrievedCitations.set(
                  `${citation.materialId}\u0000${citation.pageNumber}`,
                  citation,
                );
              },
            },
          )
        : null;
    // Each subject pack owns its tools and prompt rules. Packs are additive;
    // the math pack needs only model tool support and the shared context
    // budget because it reads no private material.
    const subjectPacks: SubjectToolPack[] = [
      createMathPack(
        {
          onPlotCreated: (plot) => {
            if (createdPlots.length < MAX_PLOTS_PER_MESSAGE) createdPlots.push(plot);
          },
          onCheckCreated: (check) => {
            if (createdChecks.length < MAX_EQUATION_CHECKS_PER_MESSAGE) createdChecks.push(check);
          },
          onUnitCreated: (result) => {
            if (createdUnits.length < MAX_UNIT_RESULTS_PER_MESSAGE) createdUnits.push(result);
          },
          onStepCreated: (explanation) => {
            if (createdSteps.length < MAX_STEP_EXPLANATIONS_PER_MESSAGE) {
              createdSteps.push(explanation);
            }
          },
        },
        mathToolsEnabled,
      ),
      createPhysicsPack(
        {
          onVectorCreated: (result) => {
            if (createdPhysics.length < MAX_PHYSICS_RESULTS_PER_MESSAGE)
              createdPhysics.push(result);
          },
          onCheckCreated: (result) => {
            if (createdPhysics.length < MAX_PHYSICS_RESULTS_PER_MESSAGE)
              createdPhysics.push(result);
          },
        },
        // The physics pack needs model tool support, the deployment gate, and
        // the same shared context reserve the math tools use.
        mathToolsEnabled && settings.physicsPackEnabled,
      ),
    ];
    const combined = combineSubjectToolPacks(subjectPacks);
    const tools = { ...(materialTools ?? {}), ...combined.tools };
    const hasTools = Object.keys(tools).length > 0;
    // Material access gets its own larger ceiling; otherwise packs share the
    // ceiling they requested. Per-tool call caps still bound the work.
    const toolMaxSteps = materialTools
      ? MATERIAL_TOOL_MAX_STEPS
      : (combined.maxSteps ?? BASE_MATH_TOOL_MAX_STEPS);
    const result = streamText({
      model: resolved.languageModel,
      system: buildSystemPrompt(mode, {
        courseMaterials: useMaterialTools,
        subjectPrompts: subjectPacks.filter((pack) => pack.isAvailable).map((pack) => pack.prompt),
      }),
      messages: context.messages,
      maxOutputTokens: effectiveMaxOutputTokens,
      providerOptions: providerOptions as never,
      abortSignal: request.signal,
      ...(hasTools
        ? {
            tools,
            stopWhen: stepCountIs(toolMaxSteps),
            prepareStep: ({ messages }) => ({
              messages: trimToolStepMessages(
                messages,
                Math.min(
                  baseContextLimit,
                  context.contextLimit + (materialBudget?.resultTokens ?? 0) + mathReserveTokens,
                ),
              ),
            }),
          }
        : {}),
    });

    let fullText = "";
    let finalStatus: "complete" | "stopped" | "error" = "complete";
    let usage: LanguageModelUsage | undefined;
    let saved = false;

    const persistAssistant = async () => {
      if (saved) return;

      // Keep the prior answer unless a regeneration completed. A failed or
      // stopped attempt should not replace it or become model history.
      if (previousAssistantId && finalStatus !== "complete") {
        saved = true;
        return;
      }

      const truncated = fullText.length > MAX_STORED_TEXT_LENGTH;
      const storedText = truncated
        ? `${fullText.slice(0, MAX_STORED_TEXT_LENGTH - 60)}\n\n[Response truncated at the storage limit.]`
        : fullText;
      const storedStatus = truncated ? "stopped" : finalStatus;
      // Keep citations in course chats even if material tools are disabled now;
      // earlier verified citations still identify retrieved pages.
      const citations = courseId
        ? collectMaterialCitations(
            storedText,
            [...earlierCitations, ...retrievedCitations.values()],
            earlierAmbiguousKeys,
          )
        : [];
      const plots = createdPlots.slice(0, MAX_PLOTS_PER_MESSAGE);
      const mathChecks = createdChecks.slice(0, MAX_EQUATION_CHECKS_PER_MESSAGE);
      const mathUnits = createdUnits.slice(0, MAX_UNIT_RESULTS_PER_MESSAGE);
      const mathSteps = createdSteps.slice(0, MAX_STEP_EXPLANATIONS_PER_MESSAGE);
      const subjectResults = createdPhysics.slice(0, MAX_PHYSICS_RESULTS_PER_MESSAGE);

      await addMessage({
        id: assistantMessageId,
        conversationId,
        role: "assistant",
        parts: [{ type: "text", text: storedText }],
        text: storedText,
        citations,
        plots,
        mathChecks,
        mathUnits,
        mathSteps,
        subjectResults,
        replaceMessageId: previousAssistantId ?? undefined,
        modelId: resolved.model.id,
        modelLabel: resolved.model.displayName,
        thinkingMode: input.thinkingMode,
        status: storedStatus,
        inputTokens: usage?.inputTokens ?? null,
        outputTokens: usage?.outputTokens ?? null,
      });
      saved = true;

      try {
        await touchConversation(conversationId, resolved.model.id);
      } catch (touchError) {
        console.error(
          "[chat] failed to touch conversation",
          touchError instanceof Error ? touchError.name : "unknown error",
        );
      }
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
          const finishReason = await result.finishReason;
          const stoppedBy = await result.stoppedBy;
          const finalStepText = (await result.finalStep).text;

          if (request.signal.aborted) {
            finalStatus = "stopped";
          } else if (finishReason === "tool-calls" || stoppedBy === "stop-condition") {
            finalStatus = "error";
            const notice = fullText.trim()
              ? "\n\nThe tool call stopped before a final answer. Please try again."
              : "The tool call stopped before a final answer. Please try again.";
            fullText += notice;
            controller.enqueue(encoder.encode(notice));
          } else if (!finalStepText.trim()) {
            finalStatus = "error";
            const notice = fullText.trim()
              ? "\n\nThe model did not produce a final answer. Please try again."
              : "The model returned an empty response. Please try again.";
            fullText += notice;
            controller.enqueue(encoder.encode(notice));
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
            error instanceof Error ? error.name : "The response stream failed",
          );

          try {
            await persistAssistant();
          } catch (saveError) {
            console.error(
              "[chat] failed to save assistant message",
              saveError instanceof Error ? saveError.name : "unknown error",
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
        "X-Course-Id": courseId ?? "",
        "X-Mode": mode,
        "X-Assistant-Message-Id": assistantMessageId,
        "X-User-Message-Id": userMessageId ?? "",
        "X-Model-Id": resolved.model.id,
        "X-Model-Label": encodeURIComponent(resolved.model.displayName),
        "X-Math-Tools": mathToolsEnabled ? "true" : "false",
        // Keep the old header during upgrades so already-open tabs still
        // refresh persisted plots after the server deploys.
        "X-Plot-Tools": mathToolsEnabled ? "true" : "false",
        "X-Context-Limit": String(context.contextLimit),
        "X-Context-Tokens": String(context.estimatedTokens),
        "X-Context-Trimmed": context.trimmed ? "true" : "false",
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
