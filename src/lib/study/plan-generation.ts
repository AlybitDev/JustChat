import { z } from "zod";

import {
  MAX_GENERATED_PLAN_ITEMS,
  MAX_PLAN_ITEM_CHAPTER_CHARS,
  MAX_PLAN_ITEM_DESCRIPTION_CHARS,
  MAX_PLAN_ITEM_TITLE_CHARS,
} from "@/lib/study/plan";

export const generatedPlanItemSchema = z.object({
  title: z.string().trim().min(1).max(MAX_PLAN_ITEM_TITLE_CHARS),
  description: z.string().trim().max(MAX_PLAN_ITEM_DESCRIPTION_CHARS).optional().default(""),
  chapter: z.string().trim().max(MAX_PLAN_ITEM_CHAPTER_CHARS).nullish(),
  sourceId: z.string().trim().max(16).nullish(),
  pageStart: z.coerce.number().int().min(1).nullish(),
  pageEnd: z.coerce.number().int().min(1).nullish(),
});

export const generatedPlanSchema = z.object({
  items: z.array(generatedPlanItemSchema).min(1).max(MAX_GENERATED_PLAN_ITEMS),
});

export type GeneratedPlanItem = z.infer<typeof generatedPlanItemSchema>;

/** One course excerpt the model may cite by its `sourceId`. */
export type PlanGenerationSource = {
  materialId: string;
  filename: string;
  pageNumber: number;
  pageCount: number;
};

export type PreparedPlanItem = {
  title: string;
  description: string;
  chapter: string | null;
  materialId: string | null;
  materialFilename: string | null;
  pageStart: number | null;
  pageEnd: number | null;
};

function clampPage(value: number | null | undefined, pageCount: number): number | null {
  if (value == null || !Number.isInteger(value) || value < 1 || value > pageCount) return null;
  return value;
}

/**
 * Turn model output into storable study items. The model chooses *what* to
 * study and may reference one of the excerpts it was shown; the app owns the
 * citation mapping and drops any page range it cannot verify against that
 * excerpt's material.
 */
export function prepareGeneratedPlanItems(
  items: GeneratedPlanItem[],
  sources: ReadonlyMap<string, PlanGenerationSource>,
  limit: number = MAX_GENERATED_PLAN_ITEMS,
): PreparedPlanItem[] {
  const safeLimit = Math.max(0, Math.min(limit, MAX_GENERATED_PLAN_ITEMS));
  const seen = new Set<string>();
  const prepared: PreparedPlanItem[] = [];

  for (const item of items) {
    const title = item.title.trim().slice(0, MAX_PLAN_ITEM_TITLE_CHARS);
    if (!title) continue;

    const key = title.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
    if (seen.has(key)) continue;
    seen.add(key);

    const description = item.description?.trim().slice(0, MAX_PLAN_ITEM_DESCRIPTION_CHARS) ?? "";
    const chapter = item.chapter?.trim().slice(0, MAX_PLAN_ITEM_CHAPTER_CHARS) || null;
    const source = item.sourceId ? sources.get(item.sourceId.trim()) : undefined;

    let pageStart = source ? clampPage(item.pageStart, source.pageCount) : null;
    let pageEnd = source ? clampPage(item.pageEnd, source.pageCount) : null;
    if (pageStart !== null && pageEnd !== null && pageEnd < pageStart) {
      [pageStart, pageEnd] = [pageEnd, pageStart];
    }

    prepared.push({
      title,
      description,
      chapter,
      materialId: source?.materialId ?? null,
      materialFilename: source?.filename ?? null,
      pageStart,
      pageEnd,
    });

    if (prepared.length >= safeLimit) break;
  }

  return prepared;
}
