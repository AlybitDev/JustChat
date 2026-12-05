export type ReviewDayCount = {
  date: string;
  count: number;
};

export type ReviewActivitySummary = {
  currentStreak: number;
  reviewsLast7Days: number;
  activeDays: number;
  days: ReviewDayCount[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
const REVIEW_WINDOW_DAYS = 7;

function utcDayStart(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/** `YYYY-MM-DD` for one UTC day. */
export function utcDayKey(date: Date): string {
  return new Date(utcDayStart(date)).toISOString().slice(0, 10);
}

function dayKeyAtOffset(now: Date, offsetDays: number): string {
  return new Date(utcDayStart(now) + offsetDays * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Count consecutive active UTC days ending today, or ending yesterday when the
 * learner has not reviewed yet today. Multiple reviews on one day count once.
 */
export function calculateCurrentStreak(activeDays: Iterable<string>, now: Date): number {
  const days = new Set(activeDays);
  let cursor = utcDayStart(now);

  if (!days.has(utcDayKey(new Date(cursor)))) {
    cursor -= DAY_MS;
    if (!days.has(utcDayKey(new Date(cursor)))) return 0;
  }

  let streak = 0;
  while (days.has(utcDayKey(new Date(cursor)))) {
    streak += 1;
    cursor -= DAY_MS;
  }
  return streak;
}

/**
 * Build a zero-filled seven-day window ending today. Days are ordered oldest
 * to newest and use UTC so the result does not depend on the server timezone.
 */
export function buildSevenDayActivity(
  countsByDay: ReadonlyMap<string, number>,
  now: Date,
): ReviewDayCount[] {
  const days: ReviewDayCount[] = [];
  for (let offset = REVIEW_WINDOW_DAYS - 1; offset >= 0; offset -= 1) {
    const date = dayKeyAtOffset(now, -offset);
    const count = countsByDay.get(date) ?? 0;
    days.push({ date, count: Number.isFinite(count) ? Math.max(0, count) : 0 });
  }
  return days;
}

/** Combine grouped SQL rows into the course activity card values. */
export function summarizeReviewActivity(
  rows: ReadonlyArray<{ day: string; count: number }>,
  now: Date,
): ReviewActivitySummary {
  const countsByDay = new Map<string, number>();
  for (const row of rows) {
    const count = Number(row.count);
    if (!Number.isFinite(count) || count <= 0) continue;
    countsByDay.set(row.day, (countsByDay.get(row.day) ?? 0) + count);
  }

  const days = buildSevenDayActivity(countsByDay, now);
  return {
    currentStreak: calculateCurrentStreak(countsByDay.keys(), now),
    reviewsLast7Days: days.reduce((total, day) => total + day.count, 0),
    activeDays: days.filter((day) => day.count > 0).length,
    days,
  };
}
