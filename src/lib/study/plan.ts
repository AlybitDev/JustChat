import { addDaysToDateKey, daysBetweenDateKeys, todayDateKey } from "@/lib/study/plan-dates";
import type { StudyPlanDaySummary, StudyPlanSession, StudyPlanSessionKind } from "@/types/study";

/** A documented estimate, not a measurement of the learner's reading speed. */
export const MINUTES_PER_MATERIAL_PAGE = 2;
export const MIN_STUDY_PLAN_MINUTES = 5;
export const MAX_STUDY_PLAN_MINUTES = 480;
export const DEFAULT_STUDY_PLAN_MINUTES = 30;
export const DEFAULT_CUSTOM_TASK_MINUTES = 30;

export type StudyPlanMaterialInput = {
  id: string;
  filename: string;
  pageCount: number;
  createdAt: string;
};

export type StudyPlanCustomTaskInput = {
  date: string;
  estimatedMinutes: number;
};

export type GeneratedMaterialSession = {
  kind: Extract<StudyPlanSessionKind, "material">;
  date: string;
  title: string;
  materialId: string;
  materialFilename: string;
  pageStart: number;
  pageEnd: number;
  estimatedMinutes: number;
};

export type StudyPlanGeneration = {
  status: "active" | "expired";
  daysUntilExam: number;
  sessions: GeneratedMaterialSession[];
  totalMaterialPages: number;
  scheduledPages: number;
  unscheduledPages: number;
};

export type StudyPlanSummary = {
  status: "active" | "expired";
  daysUntilExam: number;
  today: StudyPlanDaySummary | null;
  days: StudyPlanDaySummary[];
  totalSessions: number;
  completedSessions: number;
  totalMinutes: number;
  completedMinutes: number;
  overCapacityMinutes: number;
};

function materialPageLabel(pageStart: number, pageEnd: number): string {
  return pageStart === pageEnd ? `p. ${pageStart}` : `pp. ${pageStart}–${pageEnd}`;
}

function customMinutesByDay(tasks: readonly StudyPlanCustomTaskInput[]): Map<string, number> {
  const minutes = new Map<string, number>();
  for (const task of tasks) {
    const value = Number.isFinite(task.estimatedMinutes) ? Math.max(0, task.estimatedMinutes) : 0;
    minutes.set(task.date, (minutes.get(task.date) ?? 0) + value);
  }
  return minutes;
}

/**
 * Pack material pages into the days before the exam. Cards and review load are
 * deliberately absent: this plan is about course content and available time.
 *
 * Custom tasks reserve their minutes on their date. Material pages are split
 * at material boundaries and never exceed the page count of a material.
 */
export function generateStudyPlan(input: {
  now: Date;
  examDate: string;
  minutesPerDay: number;
  materials: readonly StudyPlanMaterialInput[];
  customTasks: readonly StudyPlanCustomTaskInput[];
}): StudyPlanGeneration {
  if (
    !Number.isFinite(input.minutesPerDay) ||
    input.minutesPerDay < MIN_STUDY_PLAN_MINUTES ||
    input.minutesPerDay > MAX_STUDY_PLAN_MINUTES
  ) {
    throw new Error("Daily study minutes are outside the supported range");
  }

  const today = todayDateKey(input.now);
  const daysUntilExam = daysBetweenDateKeys(today, input.examDate);
  const totalMaterialPages = input.materials.reduce(
    (total, material) => total + Math.max(0, material.pageCount),
    0,
  );

  if (daysUntilExam <= 0) {
    return {
      status: "expired",
      daysUntilExam,
      sessions: [],
      totalMaterialPages,
      scheduledPages: 0,
      unscheduledPages: totalMaterialPages,
    };
  }

  const materials = [...input.materials]
    .filter((material) => material.pageCount > 0)
    .sort(
      (left, right) =>
        left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
    )
    .map((material) => ({
      ...material,
      nextPage: 1,
    }));
  const customMinutes = customMinutesByDay(input.customTasks);
  const sessions: GeneratedMaterialSession[] = [];
  let materialIndex = 0;
  let scheduledPages = 0;

  for (let offset = 0; offset < daysUntilExam; offset += 1) {
    const date = addDaysToDateKey(today, offset);
    let budget = input.minutesPerDay - (customMinutes.get(date) ?? 0);

    while (budget >= MINUTES_PER_MATERIAL_PAGE && materialIndex < materials.length) {
      const material = materials[materialIndex];
      if (!material) break;

      const remainingPages = material.pageCount - material.nextPage + 1;
      if (remainingPages <= 0) {
        materialIndex += 1;
        continue;
      }

      const pages = Math.min(remainingPages, Math.floor(budget / MINUTES_PER_MATERIAL_PAGE));
      if (pages <= 0) break;

      const pageStart = material.nextPage;
      const pageEnd = pageStart + pages - 1;
      sessions.push({
        kind: "material",
        date,
        title: `${material.filename} · ${materialPageLabel(pageStart, pageEnd)}`,
        materialId: material.id,
        materialFilename: material.filename,
        pageStart,
        pageEnd,
        estimatedMinutes: pages * MINUTES_PER_MATERIAL_PAGE,
      });
      scheduledPages += pages;
      material.nextPage = pageEnd + 1;
      budget -= pages * MINUTES_PER_MATERIAL_PAGE;

      if (material.nextPage > material.pageCount) {
        materialIndex += 1;
      } else {
        break;
      }
    }

    if (materialIndex >= materials.length) break;
  }

  return {
    status: "active",
    daysUntilExam,
    sessions,
    totalMaterialPages,
    scheduledPages,
    unscheduledPages: totalMaterialPages - scheduledPages,
  };
}

/**
 * Group stored sessions by date, total their minutes, and flag days that exceed
 * the learner's daily budget. Completion is optional; completed sessions are
 * counted only when a timestamp exists.
 */
export function summarizeStudyPlan(input: {
  sessions: readonly StudyPlanSession[];
  examDate: string;
  minutesPerDay: number;
  now: Date;
}): StudyPlanSummary {
  const daysUntilExam = daysBetweenDateKeys(todayDateKey(input.now), input.examDate);
  const byDate = new Map<string, StudyPlanSession[]>();

  for (const session of input.sessions) {
    const sessions = byDate.get(session.date) ?? [];
    sessions.push(session);
    byDate.set(session.date, sessions);
  }

  const days: StudyPlanDaySummary[] = [...byDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, sessions]) => {
      const ordered = [...sessions].sort(
        (left, right) => left.position - right.position || left.id.localeCompare(right.id),
      );
      const totalMinutes = ordered.reduce((total, session) => total + session.estimatedMinutes, 0);
      const completed = ordered.filter((session) => session.completedAt !== null);
      return {
        date,
        sessions: ordered,
        totalMinutes,
        completedMinutes: completed.reduce((total, session) => total + session.estimatedMinutes, 0),
        completedSessions: completed.length,
        overCapacityMinutes: Math.max(0, totalMinutes - input.minutesPerDay),
      };
    });

  const totalMinutes = days.reduce((total, day) => total + day.totalMinutes, 0);
  const completedMinutes = days.reduce((total, day) => total + day.completedMinutes, 0);
  const totalSessions = input.sessions.length;
  const completedSessions = input.sessions.filter((session) => session.completedAt !== null).length;

  return {
    status: daysUntilExam > 0 ? "active" : "expired",
    daysUntilExam,
    today: days.find((day) => day.date === todayDateKey(input.now)) ?? null,
    days,
    totalSessions,
    completedSessions,
    totalMinutes,
    completedMinutes,
    overCapacityMinutes: days.reduce((total, day) => total + day.overCapacityMinutes, 0),
  };
}
