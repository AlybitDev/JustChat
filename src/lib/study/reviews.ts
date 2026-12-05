import "server-only";

import { and, asc, count, desc, eq, isNull, lte, or, sql } from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import { cardReviews, cards, courses, studySets, type CardReview } from "@/lib/db/schema";
import { summarizeDueReviews, type DueReviewSummary } from "@/lib/study/progress";
import { scheduleReview } from "@/lib/study/scheduler";
import { summarizeReviewActivity, type ReviewActivitySummary } from "@/lib/study/streaks";
import type { CardRating, CourseDueCard, StudyCardReview } from "@/types/study";

/** Bound one course review session; the page reports any remaining cards. */
export const COURSE_REVIEW_QUEUE_LIMIT = 100;

function toStudyCardReview(review: CardReview): StudyCardReview {
  return {
    rating: review.rating,
    reviewedAt: review.reviewedAt.toISOString(),
    dueAt: review.dueAt.toISOString(),
    intervalDays: review.intervalDays,
    ease: review.ease,
  };
}

type ReviewFields = {
  rating: CardRating | null;
  reviewedAt: Date | null;
  dueAt: Date | null;
  intervalDays: number | null;
  ease: number | null;
};

function toOptionalStudyCardReview(review: ReviewFields): StudyCardReview | null {
  if (
    review.reviewedAt === null ||
    review.dueAt === null ||
    review.intervalDays === null ||
    review.ease === null ||
    review.rating === null
  ) {
    return null;
  }

  return {
    rating: review.rating,
    reviewedAt: review.reviewedAt.toISOString(),
    dueAt: review.dueAt.toISOString(),
    intervalDays: review.intervalDays,
    ease: review.ease,
  };
}

function latestReviewSubquery(userId: string) {
  const db = getDb();
  return db
    .select({
      rating: cardReviews.rating,
      reviewedAt: cardReviews.reviewedAt,
      dueAt: cardReviews.dueAt,
      intervalDays: cardReviews.intervalDays,
      ease: cardReviews.ease,
    })
    .from(cardReviews)
    .where(and(eq(cardReviews.cardId, cards.id), eq(cardReviews.userId, userId)))
    .orderBy(desc(cardReviews.reviewedAt), desc(cardReviews.id))
    .limit(1)
    .as("latest_review");
}

/**
 * Load the latest review for every card in one set. The set is scoped to the
 * authenticated user so a valid card ID from another user's set cannot be read.
 */
export async function listLatestCardReviews(
  userId: string,
  studySetId: string,
): Promise<Map<string, StudyCardReview>> {
  const db = getDb();
  const latestReview = latestReviewSubquery(userId);

  const rows = await db
    .select({
      cardId: cards.id,
      rating: latestReview.rating,
      reviewedAt: latestReview.reviewedAt,
      dueAt: latestReview.dueAt,
      intervalDays: latestReview.intervalDays,
      ease: latestReview.ease,
    })
    .from(cards)
    .innerJoin(studySets, eq(cards.studySetId, studySets.id))
    .leftJoinLateral(latestReview, sql`true`)
    .where(and(eq(cards.studySetId, studySetId), eq(studySets.userId, userId)));

  const reviews = new Map<string, StudyCardReview>();
  for (const row of rows) {
    const review = toOptionalStudyCardReview(row);
    if (review) reviews.set(row.cardId, review);
  }
  return reviews;
}

/** Due across every flashcard set in the course, including new cards. */
export async function countCourseDueCards(
  userId: string,
  courseId: string,
  now: Date = new Date(),
): Promise<number> {
  const db = getDb();
  const latestReview = latestReviewSubquery(userId);
  const [row] = await db
    .select({ value: count() })
    .from(cards)
    .innerJoin(studySets, eq(cards.studySetId, studySets.id))
    .leftJoinLateral(latestReview, sql`true`)
    .where(
      and(
        eq(studySets.userId, userId),
        eq(studySets.courseId, courseId),
        eq(studySets.kind, "flashcard"),
        or(isNull(latestReview.dueAt), lte(latestReview.dueAt, now)),
      ),
    );

  return Number(row?.value ?? 0);
}

/**
 * Due across every flashcard set the user owns, grouped by course. The
 * dashboard links each course to its existing due review page.
 */
export async function getUserDueReviewSummary(
  userId: string,
  now: Date = new Date(),
): Promise<DueReviewSummary> {
  const db = getDb();
  const latestReview = latestReviewSubquery(userId);

  const rows = await db
    .select({
      courseId: courses.id,
      courseName: courses.name,
      count: count(),
    })
    .from(cards)
    .innerJoin(studySets, eq(cards.studySetId, studySets.id))
    .innerJoin(courses, eq(studySets.courseId, courses.id))
    .leftJoinLateral(latestReview, sql`true`)
    .where(
      and(
        eq(studySets.userId, userId),
        eq(courses.userId, userId),
        eq(studySets.kind, "flashcard"),
        or(isNull(latestReview.dueAt), lte(latestReview.dueAt, now)),
      ),
    )
    .groupBy(courses.id, courses.name);

  return summarizeDueReviews(rows);
}

/**
 * Reviews grouped by UTC day. Passing a course ID scopes the result to that
 * course; omitting it aggregates every course the user owns.
 */
async function loadReviewActivity(
  userId: string,
  courseId: string | null,
  now: Date,
): Promise<ReviewActivitySummary> {
  const db = getDb();
  const day = sql<string>`to_char(${cardReviews.reviewedAt} at time zone 'UTC', 'YYYY-MM-DD')`;

  const rows = await db
    .select({ day, count: count() })
    .from(cardReviews)
    .innerJoin(cards, eq(cardReviews.cardId, cards.id))
    .innerJoin(studySets, eq(cards.studySetId, studySets.id))
    .where(
      and(
        eq(cardReviews.userId, userId),
        eq(studySets.userId, userId),
        courseId ? eq(studySets.courseId, courseId) : undefined,
      ),
    )
    .groupBy(day)
    .orderBy(desc(day));

  return summarizeReviewActivity(
    rows.map((row) => ({ day: row.day, count: Number(row.count) })),
    now,
  );
}

/**
 * Review activity for one course. Reviews are grouped by UTC day; the pure
 * helper fills the seven-day window and computes the current streak.
 */
export async function getCourseReviewActivity(
  userId: string,
  courseId: string,
  now: Date = new Date(),
): Promise<ReviewActivitySummary> {
  return loadReviewActivity(userId, courseId, now);
}

/** Review activity across every course the user owns. */
export async function getUserReviewActivity(
  userId: string,
  now: Date = new Date(),
): Promise<ReviewActivitySummary> {
  return loadReviewActivity(userId, null, now);
}

/**
 * Load one bounded due-review batch across the course. Cards with no review
 * come first, then the oldest due cards. The total count is returned separately
 * so the page can report cards left beyond the batch.
 */
export async function getCourseReviewQueue(input: {
  userId: string;
  courseId: string;
  now?: Date;
  limit?: number;
}): Promise<{ cards: CourseDueCard[]; dueCount: number; limit: number }> {
  const db = getDb();
  const now = input.now ?? new Date();
  const limit = Math.max(
    1,
    Math.min(input.limit ?? COURSE_REVIEW_QUEUE_LIMIT, COURSE_REVIEW_QUEUE_LIMIT),
  );
  const latestReview = latestReviewSubquery(input.userId);
  const dueFilter = and(
    eq(studySets.userId, input.userId),
    eq(studySets.courseId, input.courseId),
    eq(studySets.kind, "flashcard"),
    or(isNull(latestReview.dueAt), lte(latestReview.dueAt, now)),
  );

  const rows = await db
    .select({
      id: cards.id,
      position: cards.position,
      front: cards.front,
      back: cards.back,
      topic: cards.topic,
      sourceFilename: cards.sourceFilename,
      sourcePageNumber: cards.sourcePageNumber,
      studySetId: studySets.id,
      studySetTitle: studySets.title,
      materialFilename: studySets.materialFilename,
      rating: latestReview.rating,
      reviewedAt: latestReview.reviewedAt,
      dueAt: latestReview.dueAt,
      intervalDays: latestReview.intervalDays,
      ease: latestReview.ease,
      // One statement keeps the total and the batch on the same snapshot.
      dueCount: sql<number>`count(*) over()`.as("due_count"),
    })
    .from(cards)
    .innerJoin(studySets, eq(cards.studySetId, studySets.id))
    .leftJoinLateral(latestReview, sql`true`)
    .where(dueFilter)
    .orderBy(
      sql`${latestReview.dueAt} asc nulls first`,
      asc(studySets.createdAt),
      asc(cards.position),
      asc(cards.id),
    )
    .limit(limit);

  return {
    dueCount: Number(rows[0]?.dueCount ?? 0),
    limit,
    cards: rows.map((row) => ({
      id: row.id,
      position: row.position,
      front: row.front,
      back: row.back,
      topic: row.topic,
      sourceFilename: row.sourceFilename,
      sourcePageNumber: row.sourcePageNumber,
      review: toOptionalStudyCardReview(row),
      studySetId: row.studySetId,
      studySetTitle: row.studySetTitle,
      materialFilename: row.materialFilename,
    })),
  };
}

export type RecordCardReviewInput = {
  userId: string;
  courseId: string;
  studySetId: string;
  cardId: string;
  reviewId: string;
  rating: CardRating;
  now?: Date;
};

/**
 * Persist one rating for a card in the user's own set. Returns null when the
 * card does not belong to that set, course, and user.
 */
export async function recordCardReview(
  input: RecordCardReviewInput,
): Promise<StudyCardReview | null> {
  const db = getDb();

  return db.transaction(async (tx) => {
    // Do not let a long-running lock holder pin a shared connection forever.
    await tx.execute(sql`set local lock_timeout = '5s'`);

    // Serialize one user's review writes without making them wait behind a
    // card lock. A second concurrent request fails fast instead of queueing.
    const lockRows = await tx.execute(
      sql`select pg_try_advisory_xact_lock(hashtextextended(${`justchat-review:${input.userId}`}, 0)) as acquired`,
    );
    if (lockRows[0]?.acquired !== true) {
      throw new ApiError(409, "Another review is being saved. Try again.");
    }

    // Lock the card row so concurrent reviews of the same card schedule
    // sequentially, including when the card has no prior review.
    const [card] = await tx
      .select({ id: cards.id })
      .from(cards)
      .innerJoin(studySets, eq(cards.studySetId, studySets.id))
      .where(
        and(
          eq(cards.id, input.cardId),
          eq(cards.studySetId, input.studySetId),
          eq(studySets.courseId, input.courseId),
          eq(studySets.userId, input.userId),
        ),
      )
      .limit(1)
      .for("update", { of: cards });
    if (!card) return null;

    const [latest] = await tx
      .select({
        intervalDays: cardReviews.intervalDays,
        ease: cardReviews.ease,
        reviewedAt: cardReviews.reviewedAt,
      })
      .from(cardReviews)
      .where(and(eq(cardReviews.cardId, input.cardId), eq(cardReviews.userId, input.userId)))
      .orderBy(desc(cardReviews.reviewedAt), desc(cardReviews.id))
      .limit(1);

    // Capture the clock after the lock and keep reviewedAt strictly increasing
    // per card, even if the system clock moves backward or two writes tie.
    const wallClock = input.now ?? new Date();
    const now =
      latest && latest.reviewedAt.getTime() >= wallClock.getTime()
        ? new Date(latest.reviewedAt.getTime() + 1)
        : wallClock;

    const schedule = scheduleReview(
      latest ? { intervalDays: latest.intervalDays, ease: latest.ease } : null,
      input.rating,
      now,
    );

    const [review] = await tx
      .insert(cardReviews)
      .values({
        id: input.reviewId,
        cardId: input.cardId,
        userId: input.userId,
        rating: input.rating,
        reviewedAt: now,
        dueAt: schedule.dueAt,
        intervalDays: schedule.intervalDays,
        ease: schedule.ease,
      })
      .onConflictDoNothing({ target: cardReviews.id })
      .returning();

    if (review) return toStudyCardReview(review);

    // A retry may follow a committed save whose response was lost. Return the
    // original row only when the operation ID matches the same card and user.
    const [existing] = await tx
      .select()
      .from(cardReviews)
      .where(
        and(
          eq(cardReviews.id, input.reviewId),
          eq(cardReviews.cardId, input.cardId),
          eq(cardReviews.userId, input.userId),
        ),
      )
      .limit(1);
    if (!existing) throw new ApiError(409, "This review could not be saved. Try again.");

    return toStudyCardReview(existing);
  });
}
