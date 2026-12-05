const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Plans are bounded so a typo cannot create a decade-long calendar. */
export const MAX_STUDY_PLAN_DAYS = 365;

/** A strict `YYYY-MM-DD` key that rejects normalized dates such as 2026-02-31. */
export function isDateKey(value: string): boolean {
  if (!DATE_KEY_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function dateKeyToUtcDate(value: string): Date {
  if (!isDateKey(value)) throw new Error(`Invalid date key: ${value}`);
  return new Date(`${value}T00:00:00.000Z`);
}

export function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayDateKey(now: Date = new Date()): string {
  return utcDayKey(now);
}

export function addDaysToDateKey(value: string, days: number): string {
  const date = dateKeyToUtcDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Whole calendar days from `from` to `to`; negative when `to` is earlier. */
export function daysBetweenDateKeys(from: string, to: string): number {
  return Math.round((dateKeyToUtcDate(to).getTime() - dateKeyToUtcDate(from).getTime()) / DAY_MS);
}

export function formatStudyPlanDate(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(dateKeyToUtcDate(value));
}

export function formatStudyPlanMonth(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dateKeyToUtcDate(value));
}

export function studyPlanDateLimits(now: Date = new Date()): { min: string; max: string } {
  const today = todayDateKey(now);
  // The exam must be in the future, so today is not a valid minimum.
  return { min: addDaysToDateKey(today, 1), max: addDaysToDateKey(today, MAX_STUDY_PLAN_DAYS) };
}

/** The exam must be in the future and within the planning horizon. */
export function validateExamDate(examDate: string, now: Date = new Date()): string | null {
  if (!isDateKey(examDate)) return "Choose a valid exam date";
  const daysUntilExam = daysBetweenDateKeys(todayDateKey(now), examDate);
  if (daysUntilExam <= 0) return "Choose an exam date in the future";
  if (daysUntilExam > MAX_STUDY_PLAN_DAYS) return "Choose an exam date within the next year";
  return null;
}

/** A study item must fall on a day between today and the day before the exam. */
export function validatePlanItemDate(
  date: string,
  examDate: string,
  now: Date = new Date(),
): string | null {
  if (!isDateKey(date)) return "Choose a valid study date";
  const today = todayDateKey(now);
  if (daysBetweenDateKeys(today, date) < 0) return "Choose today or a later study date";
  if (daysBetweenDateKeys(date, examDate) <= 0) return "Choose a study date before the exam";
  return null;
}
