import { addDaysToDateKey, daysBetweenDateKeys, todayDateKey } from "@/lib/study/plan-dates";
import type { StudyPlanDaySummary, StudyPlanItem } from "@/types/study";

/** A plan with this many items is already far beyond one exam's reading load. */
export const MAX_STUDY_PLAN_ITEMS = 200;

/** Upper bound for one AI-assisted generation. */
export const MAX_GENERATED_PLAN_ITEMS = 24;

export const MAX_PLAN_ITEM_TITLE_CHARS = 160;
export const MAX_PLAN_ITEM_DESCRIPTION_CHARS = 2_000;
export const MAX_PLAN_ITEM_CHAPTER_CHARS = 80;

export type StudyPlanSummary = {
  status: "active" | "expired";
  daysUntilExam: number;
  today: StudyPlanDaySummary | null;
  days: StudyPlanDaySummary[];
  totalItems: number;
  completedItems: number;
};

/**
 * Spread ordered study items across the days before the exam, preferring days
 * that already hold fewer items. The planner decides when to study; the learner
 * (or an explicit AI-assisted request) decides what to study.
 *
 * Each item starts from an evenly spaced ideal day, then takes the least-loaded
 * day within reach. Existing counts come from learner-owned items, so an AI
 * batch fills gaps instead of piling onto days the learner already planned.
 * Ties prefer the date nearest the ideal position, then the earlier date, so
 * the result is deterministic.
 *
 * `now` and `examDate` are UTC date keys, matching the rest of the plan.
 */
export function assignStudyItemDates(input: {
  now: Date;
  examDate: string;
  itemCount: number;
  existingItemCounts?: ReadonlyMap<string, number>;
}): string[] {
  const today = todayDateKey(input.now);
  const daysUntilExam = daysBetweenDateKeys(today, input.examDate);
  const count = Math.max(0, Math.min(input.itemCount, MAX_STUDY_PLAN_ITEMS));
  if (daysUntilExam <= 0 || count === 0) return [];

  const days = Array.from({ length: daysUntilExam }, (_, index) => addDaysToDateKey(today, index));
  const loads = new Map<string, number>();
  for (const day of days) loads.set(day, Math.max(0, input.existingItemCounts?.get(day) ?? 0));

  return Array.from({ length: count }, (_, index) => {
    const idealIndex = Math.min(
      daysUntilExam - 1,
      Math.floor(((index + 0.5) * daysUntilExam) / count),
    );

    let chosen = days[idealIndex]!;
    let chosenDistance = Number.POSITIVE_INFINITY;
    let chosenLoad = Number.POSITIVE_INFINITY;

    for (let dayIndex = 0; dayIndex < days.length; dayIndex += 1) {
      const day = days[dayIndex]!;
      const load = loads.get(day) ?? 0;
      const distance = Math.abs(dayIndex - idealIndex);
      const better =
        load < chosenLoad ||
        (load === chosenLoad &&
          (distance < chosenDistance ||
            (distance === chosenDistance && day.localeCompare(chosen) < 0)));
      if (better) {
        chosen = day;
        chosenDistance = distance;
        chosenLoad = load;
      }
    }

    loads.set(chosen, chosenLoad + 1);
    return chosen;
  });
}

/**
 * Group stored items by date and count completion. An item without a
 * `completedAt` timestamp is simply not done; completion is optional and never
 * gates another day.
 */
export function summarizeStudyPlan(input: {
  items: readonly StudyPlanItem[];
  examDate: string;
  now: Date;
}): StudyPlanSummary {
  const daysUntilExam = daysBetweenDateKeys(todayDateKey(input.now), input.examDate);
  const byDate = new Map<string, StudyPlanItem[]>();

  for (const item of input.items) {
    const items = byDate.get(item.date) ?? [];
    items.push(item);
    byDate.set(item.date, items);
  }

  const days: StudyPlanDaySummary[] = [...byDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, items]) => {
      const ordered = [...items].sort(
        (left, right) => left.position - right.position || left.id.localeCompare(right.id),
      );
      return {
        date,
        items: ordered,
        completedItems: ordered.filter((item) => item.completedAt !== null).length,
      };
    });

  return {
    status: daysUntilExam > 0 ? "active" : "expired",
    daysUntilExam,
    today: days.find((day) => day.date === todayDateKey(input.now)) ?? null,
    days,
    totalItems: input.items.length,
    completedItems: input.items.filter((item) => item.completedAt !== null).length,
  };
}
