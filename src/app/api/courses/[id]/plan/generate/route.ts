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
  buildStudyPlanPrompt,
  formatCourseSourceCitation,
  STUDY_PLAN_SYSTEM_PROMPT,
} from "@/lib/ai/prompts";
import { resolveModel } from "@/lib/ai/resolve-model";
import { getContextLimit } from "@/lib/ai/tokens";
import { ApiError, handleRouteError, parseJsonBody, parseUuidParam } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import {
  filterGenerationSourcesByMaterial,
  selectCourseSourcesForGeneration,
} from "@/lib/study/generation-context";
import { getGenerationMaterialCharBudget } from "@/lib/study/generation-limits";
import {
  createMaterialDataMarker,
  estimateMaterialWrapperOverhead,
} from "@/lib/study/material-tools";
import { MAX_GENERATED_PLAN_ITEMS } from "@/lib/study/plan";
import { daysBetweenDateKeys, todayDateKey } from "@/lib/study/plan-dates";
import { generatedPlanSchema, prepareGeneratedPlanItems } from "@/lib/study/plan-generation";
import { getStudyPlanDetail, replaceGeneratedStudyPlanItems } from "@/lib/study/plans";
import { getCourseGenerationSources } from "@/lib/study/study-sets";
import { failGeneration, reserveGeneration } from "@/lib/study/usage";
import { getSettings } from "@/lib/settings";
import { generateStudyPlanSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const maxDuration = 300;

type RouteContext = {
  params: Promise<{ id: string }>;
};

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

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const courseId = parseUuidParam(rawId, "Course not found");
    const course = await getCourse(user.id, courseId);
    if (!course) throw new ApiError(404, "Course not found");

    const settings = await getSettings();
    if (!settings.generationEnabled) {
      throw new ApiError(
        400,
        "Study generation is disabled. Set generation_enabled = true in justchat.toml and restart.",
      );
    }

    const input = await parseJsonBody(request, generateStudyPlanSchema);
    const plan = await getStudyPlanDetail(user.id, course.id);
    if (!plan) throw new ApiError(400, "Set up a study plan before generating items.");
    if (plan.status === "expired") {
      throw new ApiError(400, "Update the exam date before generating study items.");
    }

    const allSources = await getCourseGenerationSources(user.id, course.id);
    const sources = filterGenerationSourcesByMaterial(allSources, input.materialId ?? null);
    if (sources.length === 0) {
      throw new ApiError(
        400,
        input.materialId
          ? "That material has no usable text, or it no longer belongs to this course."
          : "This course has no usable material text. Upload a PDF or text file first.",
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
    const selected = selectCourseSourcesForGeneration(sources, charBudget, (source, sourceId) =>
      estimateMaterialWrapperOverhead(marker, formatCourseSourceCitation(source, sourceId)),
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
          pageCount: source.pageCount,
        },
      ]),
    );
    const materialCount = new Set(selected.sources.map((source) => source.materialId)).size;
    const daysUntilExam = Math.max(1, daysBetweenDateKeys(todayDateKey(), plan.examDate));
    // Aim for roughly two items per remaining day, bounded so a short plan
    // stays realistic and a long one does not turn into a huge prompt reply.
    const itemCount = Math.max(
      3,
      Math.min(MAX_GENERATED_PLAN_ITEMS, Math.ceil(daysUntilExam * 1.5)),
    );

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
      kind: "plan_generation",
      perUserPerDay: settings.maxGenerationsPerUserPerDay,
      perDeploymentPerDay: settings.maxGenerationsPerDay,
    });

    let generated;
    let inputTokens: number | null = null;
    let outputTokens: number | null = null;
    try {
      const result = await generateObject({
        model: resolved.languageModel,
        schema: generatedPlanSchema,
        schemaName: "study_plan",
        schemaDescription: "A sequenced set of study items grounded in the course materials.",
        system: STUDY_PLAN_SYSTEM_PROMPT,
        prompt: buildStudyPlanPrompt(
          {
            courseName: course.name,
            materialCount,
            itemCount,
            daysUntilExam,
            instructions: input.instructions,
            sources: selected.sources.map((source) => ({
              sourceId: source.sourceId,
              filename: source.filename,
              pageNumber: source.pageNumber,
              section: source.section,
              content: source.content,
            })),
            truncated: selected.truncated,
          },
          marker,
        ),
        maxOutputTokens: resolved.model.maxOutputTokens,
        providerOptions: providerOptions as never,
        abortSignal: request.signal,
      });

      generated = result.object.items;
      inputTokens = result.usage.inputTokens ?? null;
      outputTokens = result.usage.outputTokens ?? null;
    } catch (error) {
      await failGeneration(usageEventId);
      const logFields = generationErrorLogFields(error);
      console.error("[plan-generation]", logFields.name, logFields.status ?? "");
      if (isInvalidGenerationError(error)) {
        throw new ApiError(502, "The model did not return a valid study plan. Try again.");
      }
      if (isProviderFailure(error)) {
        throw new ApiError(502, "The model provider could not generate a study plan. Try again.");
      }
      throw error;
    }

    const items = prepareGeneratedPlanItems(generated, sourceMap, MAX_GENERATED_PLAN_ITEMS);
    if (items.length === 0) {
      await failGeneration(usageEventId);
      throw new ApiError(502, "The model returned no usable study items. Try again.");
    }

    let saved: Awaited<ReturnType<typeof replaceGeneratedStudyPlanItems>>;
    try {
      saved = await replaceGeneratedStudyPlanItems({
        userId: user.id,
        courseId: course.id,
        expectedPlanId: plan.id,
        items,
        usageEventId,
        inputTokens,
        outputTokens,
      });
    } catch (error) {
      await failGeneration(usageEventId);
      throw error;
    }

    return NextResponse.json({ items: saved.length }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
