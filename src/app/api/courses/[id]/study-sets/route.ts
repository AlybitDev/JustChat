import {
  APICallError,
  generateObject,
  JSONParseError,
  NoObjectGeneratedError,
  RetryError,
  TypeValidationError,
} from "ai";
import { NextResponse } from "next/server";

import { buildReasoningProviderOptions } from "@/lib/ai/reasoning";
import { listAvailableModels } from "@/lib/ai/models";
import {
  buildFlashcardPrompt,
  buildQuizPrompt,
  FLASHCARD_SYSTEM_PROMPT,
  QUIZ_SYSTEM_PROMPT,
} from "@/lib/ai/prompts";
import { resolveModel } from "@/lib/ai/resolve-model";
import { getContextLimit } from "@/lib/ai/tokens";
import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import {
  generatedCardsSchema,
  prepareGeneratedCards,
  type PreparedCard,
} from "@/lib/study/flashcards";
import { selectMaterialPagesForGeneration } from "@/lib/study/generation-context";
import {
  getGenerationMaterialCharBudget,
  MAX_STUDY_SETS_PER_COURSE,
} from "@/lib/study/generation-limits";
import {
  createMaterialDataMarker,
  estimateMaterialWrapperOverhead,
} from "@/lib/study/material-tools";
import { formatMaterialCitation } from "@/lib/study/citations";
import {
  generatedQuizSchema,
  prepareGeneratedQuestions,
  type PreparedQuestion,
} from "@/lib/study/quizzes";
import {
  countCourseStudySets,
  createStudySet,
  getGenerationMaterial,
  listCourseStudySets,
  toStudySetSummary,
} from "@/lib/study/study-sets";
import { failGeneration, reserveGeneration } from "@/lib/study/usage";
import { getSettings } from "@/lib/settings";
import { createStudySetSchema, uuidParamSchema } from "@/lib/validators";
import type { StudySetKind } from "@/types/study";

export const runtime = "nodejs";
export const maxDuration = 300;

type RouteContext = {
  params: Promise<{ id: string }>;
};

type GeneratedStudySet =
  | {
      kind: "flashcard";
      cards: PreparedCard[];
      duplicatesRemoved: number;
      inputTokens: number | null;
      outputTokens: number | null;
    }
  | {
      kind: "quiz";
      questions: PreparedQuestion[];
      duplicatesRemoved: number;
      inputTokens: number | null;
      outputTokens: number | null;
    };

async function requireCourse(userId: string, rawId: string) {
  const parsedId = uuidParamSchema.safeParse(rawId);
  if (!parsedId.success) throw new ApiError(404, "Course not found");

  const course = await getCourse(userId, parsedId.data);
  if (!course) throw new ApiError(404, "Course not found");
  return course;
}

/** Provider output that parsed but did not satisfy the generation schema. */
function isInvalidGenerationError(error: unknown): boolean {
  if (
    NoObjectGeneratedError.isInstance(error) ||
    TypeValidationError.isInstance(error) ||
    JSONParseError.isInstance(error)
  ) {
    return true;
  }

  return RetryError.isInstance(error) && isInvalidGenerationError(error.lastError);
}

function isProviderFailure(error: unknown): boolean {
  if (APICallError.isInstance(error)) return true;
  return RetryError.isInstance(error) && isProviderFailure(error.lastError);
}

function generationErrorLogFields(error: unknown): { name: string; status: number | null } {
  let cursor: unknown = error;
  while (RetryError.isInstance(cursor)) cursor = cursor.lastError;

  return {
    name: error instanceof Error ? error.name : "unknown",
    status: APICallError.isInstance(cursor) ? (cursor.statusCode ?? null) : null,
  };
}

function generationNoun(kind: StudySetKind) {
  return kind === "quiz" ? "quiz questions" : "flashcards";
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const course = await requireCourse(user.id, rawId);
    const studySets = await listCourseStudySets(user.id, course.id);

    return NextResponse.json({ studySets });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const course = await requireCourse(user.id, rawId);
    const settings = await getSettings();

    if (!settings.generationEnabled) {
      throw new ApiError(
        400,
        "Study generation is disabled. Set generation_enabled = true in justchat.toml and restart.",
      );
    }

    const input = await parseJsonBody(request, createStudySetSchema);
    const kind = input.kind;
    const noun = generationNoun(kind);
    const count = Math.min(input.count, settings.maxCardsPerSet);

    const source = await getGenerationMaterial(user.id, course.id, input.materialId);
    if (!source) throw new ApiError(404, "Material not found");

    const setCount = await countCourseStudySets(user.id, course.id);
    if (setCount >= MAX_STUDY_SETS_PER_COURSE) {
      throw new ApiError(
        400,
        `A course can hold at most ${MAX_STUDY_SETS_PER_COURSE} study sets. Delete one first.`,
      );
    }

    const { models, defaultModelId } = await listAvailableModels();
    const modelId = defaultModelId ?? models[0]?.id ?? null;
    if (!modelId) {
      throw new ApiError(400, "No model is available. Check justchat.toml and restart the app.");
    }

    const resolved = await resolveModel(modelId);
    const contextLimit = getContextLimit({
      maxContextTokens: settings.maxContextTokens,
      modelContextWindow: resolved.model.contextWindow,
      maxOutputTokens: resolved.model.maxOutputTokens,
    });
    const charBudget = getGenerationMaterialCharBudget(contextLimit);
    const marker = createMaterialDataMarker();
    const worstCitation = formatMaterialCitation(
      source.material.filename,
      source.material.pageCount,
    );
    const pageOverheadChars = estimateMaterialWrapperOverhead(marker, worstCitation);
    const selected = selectMaterialPagesForGeneration(source.pages, charBudget, pageOverheadChars);
    if (selected.pages.length === 0) {
      throw new ApiError(
        400,
        "This material has no usable text, or the configured context limit is too small.",
      );
    }

    const promptInput = {
      courseName: course.name,
      materialFilename: source.material.filename,
      pageCount: source.material.pageCount,
      count,
      pages: selected.pages,
      truncated: selected.truncated,
    };
    const prompt =
      kind === "quiz"
        ? buildQuizPrompt(promptInput, marker)
        : buildFlashcardPrompt(promptInput, marker);
    const system = kind === "quiz" ? QUIZ_SYSTEM_PROMPT : FLASHCARD_SYSTEM_PROMPT;
    const providerOptions = buildReasoningProviderOptions({
      providerType: resolved.provider.type,
      thinkingMode: "fast",
      supportsDeepThinking: resolved.model.supportsDeepThinking,
      fastThinkingEffort: resolved.model.fastThinkingEffort,
      deepThinkingEffort: resolved.model.deepThinkingEffort,
      maxOutputTokens: resolved.model.maxOutputTokens,
    });

    const usageEventId = await reserveGeneration({
      userId: user.id,
      courseId: course.id,
      modelId: resolved.model.id,
      kind: kind === "quiz" ? "quiz_generation" : "flashcard_generation",
      perUserPerDay: settings.maxGenerationsPerUserPerDay,
      perDeploymentPerDay: settings.maxGenerationsPerDay,
    });

    let generated: GeneratedStudySet;
    try {
      if (kind === "quiz") {
        const result = await generateObject({
          model: resolved.languageModel,
          schema: generatedQuizSchema,
          schemaName: "quiz",
          schemaDescription: "A set of grounded multiple-choice questions for one course material.",
          system,
          prompt,
          maxOutputTokens: resolved.model.maxOutputTokens,
          providerOptions: providerOptions as never,
          abortSignal: request.signal,
        });

        const prepared = prepareGeneratedQuestions(result.object.questions, {
          limit: count,
          pageNumbers: new Set(selected.pages.map((page) => page.pageNumber)),
        });
        if (prepared.questions.length === 0) {
          throw new ApiError(502, "The model returned no usable quiz questions. Try again.");
        }

        generated = {
          kind: "quiz",
          questions: prepared.questions,
          duplicatesRemoved: prepared.duplicates,
          inputTokens: result.usage.inputTokens ?? null,
          outputTokens: result.usage.outputTokens ?? null,
        };
      } else {
        const result = await generateObject({
          model: resolved.languageModel,
          schema: generatedCardsSchema,
          schemaName: "flashcards",
          schemaDescription: "A set of grounded flashcards for one course material.",
          system,
          prompt,
          maxOutputTokens: resolved.model.maxOutputTokens,
          providerOptions: providerOptions as never,
          abortSignal: request.signal,
        });

        const prepared = prepareGeneratedCards(result.object.cards, {
          limit: count,
          pageCount: source.material.pageCount,
        });
        if (prepared.cards.length === 0) {
          throw new ApiError(502, "The model returned no usable flashcards. Try again.");
        }

        generated = {
          kind: "flashcard",
          cards: prepared.cards,
          duplicatesRemoved: prepared.duplicates,
          inputTokens: result.usage.inputTokens ?? null,
          outputTokens: result.usage.outputTokens ?? null,
        };
      }
    } catch (error) {
      await failGeneration(usageEventId);
      const logFields = generationErrorLogFields(error);
      console.error("[generation]", logFields.name, logFields.status ?? "");
      if (isInvalidGenerationError(error)) {
        throw new ApiError(502, `The model did not return valid ${noun}. Try again.`);
      }
      if (isProviderFailure(error)) {
        throw new ApiError(502, `The model provider could not generate ${noun}. Try again.`);
      }
      throw error;
    }

    const title = `${source.material.filename} · ${kind === "quiz" ? "quiz" : "flashcards"}`.slice(
      0,
      120,
    );

    try {
      const studySet =
        generated.kind === "quiz"
          ? await createStudySet({
              userId: user.id,
              courseId: course.id,
              materialId: source.material.id,
              materialFilename: source.material.filename,
              title,
              modelId: resolved.model.id,
              modelLabel: resolved.model.displayName,
              kind: "quiz",
              questions: generated.questions,
              usageEventId,
              inputTokens: generated.inputTokens,
              outputTokens: generated.outputTokens,
            })
          : await createStudySet({
              userId: user.id,
              courseId: course.id,
              materialId: source.material.id,
              materialFilename: source.material.filename,
              title,
              modelId: resolved.model.id,
              modelLabel: resolved.model.displayName,
              kind: "flashcard",
              cards: generated.cards,
              usageEventId,
              inputTokens: generated.inputTokens,
              outputTokens: generated.outputTokens,
            });

      return NextResponse.json(
        {
          studySet: toStudySetSummary(studySet),
          duplicatesRemoved: generated.duplicatesRemoved,
        },
        { status: 201 },
      );
    } catch (error) {
      await failGeneration(usageEventId);
      throw error;
    }
  } catch (error) {
    return handleRouteError(error);
  }
}
