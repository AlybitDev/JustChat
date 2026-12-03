import "server-only";

import { and, desc, eq } from "drizzle-orm";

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
  const rows = await db
    .selectDistinctOn([cardReviews.cardId], {
      cardId: cardReviews.cardId,
      rating: cardReviews.rating,
      reviewedAt: cardReviews.reviewedAt,
      dueAt: cardReviews.dueAt,
      intervalDays: cardReviews.intervalDays,
      ease: cardReviews.ease,
    })
    .from(cardReviews)
    .innerJoin(cards, eq(cardReviews.cardId, cards.id))
    .innerJoin(studySets, eq(cards.studySetId, studySets.id))
    .where(
      and(
        eq(cardReviews.userId, userId),
        eq(cards.studySetId, studySetId),
        eq(studySets.userId, userId),
      ),
    )
    .orderBy(cardReviews.cardId, desc(cardReviews.reviewedAt));

  return new Map(
    rows.map((row) => [
      row.cardId,
      {
        rating: row.rating,
        reviewedAt: row.reviewedAt.toISOString(),
        dueAt: row.dueAt.toISOString(),
        intervalDays: row.intervalDays,
        ease: row.ease,
      },
    ]),
  );
}

export type RecordCardReviewInput = {
  userId: string;
  courseId: string;
  studySetId: string;
  cardId: string;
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

    // Capture the clock after the lock so the newest reviewedAt always
    // matches the last serialized transition.
    const now = input.now ?? new Date();

    const [latest] = await tx
      .select({ intervalDays: cardReviews.intervalDays, ease: cardReviews.ease })
      .from(cardReviews)
      .where(and(eq(cardReviews.cardId, input.cardId), eq(cardReviews.userId, input.userId)))
      .orderBy(desc(cardReviews.reviewedAt))
      .limit(1);

    const schedule = scheduleReview(
      latest ? { intervalDays: latest.intervalDays, ease: latest.ease } : null,
      input.rating,
      now,
    );

    const [review] = await tx
      .insert(cardReviews)
      .values({
        cardId: input.cardId,
        userId: input.userId,
        rating: input.rating,
        reviewedAt: now,
        dueAt: schedule.dueAt,
        intervalDays: schedule.intervalDays,
        ease: schedule.ease,
      })
      .returning();
    if (!review) throw new Error("Could not save the review");

    return toStudyCardReview(review);
  });
}
