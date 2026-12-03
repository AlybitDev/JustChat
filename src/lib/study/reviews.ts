import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import { cardReviews, cards, studySets, type CardReview } from "@/lib/db/schema";
import { scheduleReview } from "@/lib/study/scheduler";
import type { CardRating, StudyCardReview } from "@/types/study";

function toStudyCardReview(review: CardReview): StudyCardReview {
  return {
    rating: review.rating,
    reviewedAt: review.reviewedAt.toISOString(),
    dueAt: review.dueAt.toISOString(),
    intervalDays: review.intervalDays,
    ease: review.ease,
  };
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
  const latestReview = db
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
    if (
      row.reviewedAt === null ||
      row.dueAt === null ||
      row.intervalDays === null ||
      row.ease === null ||
      row.rating === null
    ) {
      continue;
    }

    reviews.set(row.cardId, {
      rating: row.rating,
      reviewedAt: row.reviewedAt.toISOString(),
      dueAt: row.dueAt.toISOString(),
      intervalDays: row.intervalDays,
      ease: row.ease,
    });
  }
  return reviews;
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
