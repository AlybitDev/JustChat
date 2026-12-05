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
  buildCourseFlashcardPrompt,
  buildCourseQuizPrompt,
  buildFlashcardPrompt,
  buildQuizPrompt,
  COURSE_FLASHCARD_SYSTEM_PROMPT,
  COURSE_QUIZ_SYSTEM_PROMPT,
  FLASHCARD_SYSTEM_PROMPT,
  formatCourseSourceCitation,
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
  prepareGeneratedCourseCards,
  type GeneratedCard,
  type PreparedCard,
} from "@/lib/study/flashcards";
import {
  selectCourseSourcesForGeneration,
  selectMaterialPagesForGeneration,
} from "@/lib/study/generation-context";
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
  prepareGeneratedCourseQuestions,
  prepareGeneratedQuestions,
  type GeneratedQuizQuestion,
  type PreparedQuestion,
} from "@/lib/study/quizzes";
import {
  countCourseStudySets,
  createStudySet,
  getCourseGenerationSources,
  getGenerationMaterial,
  listCourseStudySets,
  toStudySetSummary,
} from "@/lib/study/study-sets";
import { failGeneration, reserveGeneration } from "@/lib/study/usage";
import { getSettings } from "@/lib/settings";
import type { Course } from "@/lib/db/schema";
import { createStudySetSchema, uuidParamSchema } from "@/lib/validators";
import type { StudySetKind, StudySetScope } from "@/types/study";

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

type PreparedCards = {
  cards: PreparedCard[];
  duplicates: number;
  dropped: number;
};

type PreparedQuestions = {
  questions: PreparedQuestion[];
  duplicates: number;
  dropped: number;
};

type PreparedGeneration = {
  scope: StudySetScope;
  materialId: string | null;
  materialFilename: string;
  title: string;
  prompt: string;
  system: string;
  schemaDescription: string;
  prepareCards: (cards: GeneratedCard[]) => PreparedCards;
  prepareQuestions: (questions: GeneratedQuizQuestion[]) => PreparedQuestions;
};

/**
 * Load and shape one generation request. The browser picks only the scope and,
 * for material scope, a material ID; every source is re-scoped here to the
 * authenticated user and course.
 */
async function prepareGeneration(input: {
  userId: string;
  course: Course;
  scope: StudySetScope;
  materialId: string | null;
  kind: StudySetKind;
  count: number;
  charBudget: number;
  marker: string;
}): Promise<PreparedGeneration> {
  if (input.scope === "course") {
    const sources = await getCourseGenerationSources(input.userId, input.course.id);
    if (sources.length === 0) {
      throw new ApiError(
        400,
        "This course has no usable material text. Upload a PDF or text file first.",
      );
    }

    const selected = selectCourseSourcesForGeneration(
      sources,
      input.charBudget,
      (source, sourceId) =>
        estimateMaterialWrapperOverhead(input.marker, formatCourseSourceCitation(source, sourceId)),
    );
    if (selected.sources.length === 0) {
      throw new ApiError(
        400,
        "The course material has no usable text, or the configured context limit is too small.",
      );
    }

    const sourceMap = new Map(
      selected.sources.map((source) => [
        source.sourceId,
        {
          materialId: source.materialId,
          filename: source.filename,
          pageNumber: source.pageNumber,
        },
      ]),
    );
    const materialCount = new Set(selected.sources.map((source) => source.materialId)).size;
    const materialFilename = `${materialCount} course ${
      materialCount === 1 ? "material" : "materials"
    }`;
    const promptInput = {
      courseName: input.course.name,
      materialCount,
      count: input.count,
      sources: selected.sources.map((source) => ({
        sourceId: source.sourceId,
        filename: source.filename,
        pageNumber: source.pageNumber,
        section: source.section,
        content: source.content,
      })),
      truncated: selected.truncated,
    };
    const isQuiz = input.kind === "quiz";

    return {
      scope: "course",
      materialId: null,
      materialFilename,
      title: `${materialFilename} · ${isQuiz ? "quiz" : "flashcards"}`.slice(0, 120),
      prompt: isQuiz
        ? buildCourseQuizPrompt(promptInput, input.marker)
        : buildCourseFlashcardPrompt(promptInput, input.marker),
      system: isQuiz ? COURSE_QUIZ_SYSTEM_PROMPT : COURSE_FLASHCARD_SYSTEM_PROMPT,
      schemaDescription: isQuiz
        ? "A set of grounded multiple-choice questions drawn from the course's materials."
        : "A set of grounded flashcards drawn from the course's materials.",
      prepareCards: (cards) =>
        prepareGeneratedCourseCards(cards, { limit: input.count, sources: sourceMap }),
      prepareQuestions: (questions) =>
        prepareGeneratedCourseQuestions(questions, { limit: input.count, sources: sourceMap }),
    };
  }

  if (!input.materialId) throw new ApiError(400, "Choose a material");

  const source = await getGenerationMaterial(input.userId, input.course.id, input.materialId);
  if (!source) throw new ApiError(404, "Material not found");

  const worstCitation = formatMaterialCitation(source.material.filename, source.material.pageCount);
  const pageOverheadChars = estimateMaterialWrapperOverhead(input.marker, worstCitation);
  const selected = selectMaterialPagesForGeneration(
    source.pages,
    input.charBudget,
    pageOverheadChars,
  );
  if (selected.pages.length === 0) {
    throw new ApiError(
      400,
      "This material has no usable text, or the configured context limit is too small.",
    );
  }

  const promptInput = {
    courseName: input.course.name,
    materialFilename: source.material.filename,
    pageCount: source.material.pageCount,
    count: input.count,
    pages: selected.pages,
    truncated: selected.truncated,
  };
  const isQuiz = input.kind === "quiz";

  return {
    scope: "material",
    materialId: source.material.id,
    materialFilename: source.material.filename,
    title: `${source.material.filename} · ${isQuiz ? "quiz" : "flashcards"}`.slice(0, 120),
    prompt: isQuiz
      ? buildQuizPrompt(promptInput, input.marker)
      : buildFlashcardPrompt(promptInput, input.marker),
    system: isQuiz ? QUIZ_SYSTEM_PROMPT : FLASHCARD_SYSTEM_PROMPT,
    schemaDescription: isQuiz
      ? "A set of grounded multiple-choice questions for one course material."
      : "A set of grounded flashcards for one course material.",
    prepareCards: (cards) =>
      prepareGeneratedCards(cards, {
        limit: input.count,
        pageCount: source.material.pageCount,
      }),
    prepareQuestions: (questions) =>
      prepareGeneratedQuestions(questions, {
        limit: input.count,
        pageNumbers: new Set(selected.pages.map((page) => page.pageNumber)),
      }),
  };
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
    const generation = await prepareGeneration({
      userId: user.id,
      course,
      scope: input.scope,
      materialId: input.materialId ?? null,
      kind,
      count,
      charBudget,
      marker,
    });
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
          schemaDescription: generation.schemaDescription,
          system: generation.system,
          prompt: generation.prompt,
          maxOutputTokens: resolved.model.maxOutputTokens,
          providerOptions: providerOptions as never,
          abortSignal: request.signal,
        });

        const prepared = generation.prepareQuestions(result.object.questions);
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
          schemaDescription: generation.schemaDescription,
          system: generation.system,
          prompt: generation.prompt,
          maxOutputTokens: resolved.model.maxOutputTokens,
          providerOptions: providerOptions as never,
          abortSignal: request.signal,
        });

        const prepared = generation.prepareCards(result.object.cards);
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

    try {
      const studySet =
        generated.kind === "quiz"
          ? await createStudySet({
              userId: user.id,
              courseId: course.id,
              scope: generation.scope,
              materialId: generation.materialId,
              materialFilename: generation.materialFilename,
              title: generation.title,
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
              scope: generation.scope,
              materialId: generation.materialId,
              materialFilename: generation.materialFilename,
              title: generation.title,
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
