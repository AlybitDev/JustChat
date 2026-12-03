import type { CardRating } from "@/types/study";

export const DEFAULT_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_EASE = 2.8;
export const MAX_INTERVAL_DAYS = 365;
export const AGAIN_INTERVAL_DAYS = 10 / (24 * 60);

const DAY_MS = 24 * 60 * 60 * 1000;

export type ReviewScheduleState = {
  intervalDays: number;
  ease: number;
};

export type ReviewSchedule = ReviewScheduleState & {
  dueAt: Date;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * A deterministic SM-2-style scheduler. It uses only the last review's
 * interval and ease, which are the scheduling fields stored on `card_reviews`,
 * so the same input always produces the same due date for a given clock.
 */
export function scheduleReview(
  previous: ReviewScheduleState | null,
  rating: CardRating,
  now: Date = new Date(),
): ReviewSchedule {
  const previousInterval = previous?.intervalDays ?? 0;
  const previousEase = previous?.ease ?? DEFAULT_EASE;
  const isLearning = previousInterval < 1;

  let ease = previousEase;
  let intervalDays: number;

  switch (rating) {
    case "again":
      ease = clamp(previousEase - 0.2, MIN_EASE, MAX_EASE);
      intervalDays = AGAIN_INTERVAL_DAYS;
      break;
    case "hard":
      ease = clamp(previousEase - 0.15, MIN_EASE, MAX_EASE);
      intervalDays = isLearning ? 1 : previousInterval * 1.2;
      break;
    case "good":
      intervalDays = isLearning ? 1 : previousInterval * previousEase;
      break;
    case "easy":
      ease = clamp(previousEase + 0.15, MIN_EASE, MAX_EASE);
      intervalDays = isLearning ? 4 : previousInterval * previousEase * 1.3;
      break;
  }

  intervalDays = clamp(intervalDays, AGAIN_INTERVAL_DAYS, MAX_INTERVAL_DAYS);

  return {
    intervalDays,
    ease,
    dueAt: new Date(now.getTime() + intervalDays * DAY_MS),
  };
}

/** A card without a review is new and therefore due. */
export function isCardDue(
  dueAt: string | Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!dueAt) return true;
  const due = typeof dueAt === "string" ? new Date(dueAt) : dueAt;
  return due.getTime() <= now.getTime();
}
