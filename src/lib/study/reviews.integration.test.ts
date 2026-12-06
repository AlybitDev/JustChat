import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { countCourseDueCards, getCourseReviewQueue, recordCardReview } from "@/lib/study/reviews";
import {
  closeTestDatabase,
  createTestCards,
  createTestCourse,
  createTestReview,
  createTestStudySet,
  createTestUser,
  deleteTestUsers,
  getTestDatabaseUrl,
  prepareTestDatabase,
  type TestUser,
} from "@/test/db";
import type { CardRating } from "@/types/study";

/**
 * Integration coverage for the course-wide review queries. These exercise the
 * latest-review lateral join and the due predicate against real PostgreSQL;
 * the pure scheduler and UI are covered by unit tests.
 *
 * Run with `pnpm test:integration` and `JUSTCHAT_TEST_DATABASE_URL` pointing at
 * a dedicated database whose name contains "test".
 */
const databaseUrl = getTestDatabaseUrl();
const NOW = new Date("2026-12-06T12:00:00.000Z");
const HOUR_MS = 60 * 60 * 1000;
const createdUserIds: string[] = [];

beforeAll(async () => {
  if (!databaseUrl) return;
  await prepareTestDatabase(databaseUrl);
});

afterAll(async () => {
  if (!databaseUrl) return;
  await deleteTestUsers(createdUserIds);
  await closeTestDatabase();
});

async function seedCourse(
  label: string,
  options: { cards?: number } = {},
): Promise<{
  user: TestUser;
  courseId: string;
  setId: string;
  cards: Array<{ id: string; position: number; front: string }>;
}> {
  const user = await createTestUser(label);
  createdUserIds.push(user.id);
  const courseId = await createTestCourse(user.id, `Course ${label}`);
  const set = await createTestStudySet({ userId: user.id, courseId, title: `Set ${label}` });
  const cards = options.cards
    ? await createTestCards({ studySetId: set.id, count: options.cards })
    : [];

  return { user, courseId, setId: set.id, cards };
}

describe.skipIf(!databaseUrl)("course review queries", () => {
  it("counts a card with no review as due", async () => {
    const { user, courseId } = await seedCourse("new-card", { cards: 2 });

    const due = await countCourseDueCards(user.id, courseId, NOW);
    expect(due).toBe(2);

    const queue = await getCourseReviewQueue({ userId: user.id, courseId, now: NOW });
    expect(queue.dueCount).toBe(2);
    expect(queue.cards.map((card) => card.review)).toEqual([null, null]);
  });

  it("uses the latest review rather than an older one", async () => {
    const { user, courseId, cards } = await seedCourse("latest-review", { cards: 1 });
    const [card] = cards;
    if (!card) throw new Error("Missing seeded card");

    // The older review is long overdue; the newer one pushes the card out.
    await createTestReview({
      cardId: card.id,
      userId: user.id,
      reviewedAt: new Date(NOW.getTime() - 48 * HOUR_MS),
      dueAt: new Date(NOW.getTime() - 24 * HOUR_MS),
    });
    await createTestReview({
      cardId: card.id,
      userId: user.id,
      reviewedAt: new Date(NOW.getTime() - HOUR_MS),
      dueAt: new Date(NOW.getTime() + 5 * HOUR_MS),
    });

    expect(await countCourseDueCards(user.id, courseId, NOW)).toBe(0);
    const queue = await getCourseReviewQueue({ userId: user.id, courseId, now: NOW });
    expect(queue.cards).toEqual([]);
    expect(queue.dueCount).toBe(0);
  });

  it("treats a card as due when the latest due time equals now, not one millisecond later", async () => {
    const { user, courseId, cards } = await seedCourse("due-boundary", { cards: 2 });
    const [exactlyDue, justAfter] = cards;
    if (!exactlyDue || !justAfter) throw new Error("Missing seeded cards");

    await createTestReview({
      cardId: exactlyDue.id,
      userId: user.id,
      reviewedAt: new Date(NOW.getTime() - HOUR_MS),
      dueAt: NOW,
    });
    await createTestReview({
      cardId: justAfter.id,
      userId: user.id,
      reviewedAt: new Date(NOW.getTime() - HOUR_MS),
      dueAt: new Date(NOW.getTime() + 1),
    });

    expect(await countCourseDueCards(user.id, courseId, NOW)).toBe(1);
    const queue = await getCourseReviewQueue({ userId: user.id, courseId, now: NOW });
    expect(queue.cards.map((card) => card.id)).toEqual([exactlyDue.id]);
    expect(queue.cards[0]?.review?.dueAt).toBe(NOW.toISOString());
  });

  it("isolates the queue by user and course", async () => {
    const mine = await seedCourse("isolation-mine", { cards: 2 });
    const other = await seedCourse("isolation-other", { cards: 3 });

    expect(await countCourseDueCards(mine.user.id, mine.courseId, NOW)).toBe(2);
    const queue = await getCourseReviewQueue({
      userId: mine.user.id,
      courseId: mine.courseId,
      now: NOW,
    });
    expect(queue.dueCount).toBe(2);
    expect(new Set(queue.cards.map((card) => card.id))).toEqual(
      new Set(mine.cards.map((card) => card.id)),
    );

    // Passing another user's course ID with your own user ID must not read
    // their cards, and passing another user's own ID is not possible.
    expect(await countCourseDueCards(other.user.id, mine.courseId, NOW)).toBe(0);
    expect(await countCourseDueCards(mine.user.id, other.courseId, NOW)).toBe(0);
    expect(await countCourseDueCards(other.user.id, other.courseId, NOW)).toBe(3);
  });

  it("counts only flashcard sets, not quizzes", async () => {
    const { user, courseId, setId } = await seedCourse("kinds", { cards: 1 });
    const quizSet = await createTestStudySet({
      userId: user.id,
      courseId,
      kind: "quiz",
      title: "Quiz set",
    });
    await createTestCards({ studySetId: quizSet.id, count: 3 });

    expect(await countCourseDueCards(user.id, courseId, NOW)).toBe(1);
    const queue = await getCourseReviewQueue({ userId: user.id, courseId, now: NOW });
    expect(queue.cards.every((card) => card.studySetId === setId)).toBe(true);
  });

  it("bounds the batch at 100 cards while reporting the full due count", async () => {
    const { user, courseId } = await seedCourse("batch-cap", { cards: 120 });

    const queue = await getCourseReviewQueue({ userId: user.id, courseId, now: NOW });
    expect(queue.dueCount).toBe(120);
    expect(queue.cards).toHaveLength(100);
    expect(queue.limit).toBe(100);

    // The explicit limit is clamped, so a client cannot request the world.
    const oversized = await getCourseReviewQueue({
      userId: user.id,
      courseId,
      now: NOW,
      limit: 500,
    });
    expect(oversized.cards).toHaveLength(100);

    const small = await getCourseReviewQueue({ userId: user.id, courseId, now: NOW, limit: 5 });
    expect(small.cards).toHaveLength(5);
    expect(small.dueCount).toBe(120);
  });

  it("orders new cards first, then the oldest due cards", async () => {
    const { user, courseId, cards } = await seedCourse("ordering", { cards: 3 });
    const [oldestDue, newestDue, unreviewed] = cards;
    if (!oldestDue || !newestDue || !unreviewed) throw new Error("Missing seeded cards");

    await createTestReview({
      cardId: newestDue.id,
      userId: user.id,
      reviewedAt: new Date(NOW.getTime() - 2 * HOUR_MS),
      dueAt: new Date(NOW.getTime() - HOUR_MS),
    });
    await createTestReview({
      cardId: oldestDue.id,
      userId: user.id,
      reviewedAt: new Date(NOW.getTime() - 3 * HOUR_MS),
      dueAt: new Date(NOW.getTime() - 2 * HOUR_MS),
    });

    const queue = await getCourseReviewQueue({ userId: user.id, courseId, now: NOW });
    expect(queue.cards.map((card) => card.id)).toEqual([unreviewed.id, oldestDue.id, newestDue.id]);
  });

  it("drops a card from the due queue after the per-set review write path", async () => {
    const { user, courseId, setId, cards } = await seedCourse("write-path", { cards: 2 });
    const [ratingCard] = cards;
    if (!ratingCard) throw new Error("Missing seeded card");

    expect(await countCourseDueCards(user.id, courseId, NOW)).toBe(2);

    const review = await recordCardReview({
      userId: user.id,
      courseId,
      studySetId: setId,
      cardId: ratingCard.id,
      reviewId: crypto.randomUUID(),
      rating: "good" satisfies CardRating,
      now: NOW,
    });
    expect(review).not.toBeNull();
    expect(review?.dueAt).toBe(new Date(NOW.getTime() + 24 * HOUR_MS).toISOString());

    // The queue is evaluated after the write, so the rated card is scheduled.
    const later = new Date(NOW.getTime() + HOUR_MS);
    expect(await countCourseDueCards(user.id, courseId, later)).toBe(1);
    const queue = await getCourseReviewQueue({ userId: user.id, courseId, now: later });
    expect(queue.cards.map((card) => card.id)).not.toContain(ratingCard.id);
    expect(queue.cards).toHaveLength(1);

    // An "again" rating makes it due again after the short relearning interval.
    const again = await recordCardReview({
      userId: user.id,
      courseId,
      studySetId: setId,
      cardId: ratingCard.id,
      reviewId: crypto.randomUUID(),
      rating: "again",
      now: later,
    });
    expect(again).not.toBeNull();
    const relearningDue = new Date(again?.dueAt ?? 0);
    expect(relearningDue.getTime()).toBeGreaterThan(later.getTime());
    expect(relearningDue.getTime()).toBeLessThan(later.getTime() + HOUR_MS);
    expect(await countCourseDueCards(user.id, courseId, relearningDue)).toBe(2);
  });

  it("refuses review writes for another user's card or a different course", async () => {
    const mine = await seedCourse("write-ownership", { cards: 1 });
    const other = await seedCourse("write-ownership-other", { cards: 1 });
    const [myCard] = mine.cards;
    const [otherCard] = other.cards;
    if (!myCard || !otherCard) throw new Error("Missing seeded cards");

    const foreign = await recordCardReview({
      userId: mine.user.id,
      courseId: mine.courseId,
      studySetId: other.setId,
      cardId: otherCard.id,
      reviewId: crypto.randomUUID(),
      rating: "easy",
      now: NOW,
    });
    expect(foreign).toBeNull();

    const wrongCourse = await recordCardReview({
      userId: mine.user.id,
      courseId: other.courseId,
      studySetId: mine.setId,
      cardId: myCard.id,
      reviewId: crypto.randomUUID(),
      rating: "easy",
      now: NOW,
    });
    expect(wrongCourse).toBeNull();

    expect(await countCourseDueCards(mine.user.id, mine.courseId, NOW)).toBe(1);
    expect(await countCourseDueCards(other.user.id, other.courseId, NOW)).toBe(1);
  });

  it("returns the original review when the same review ID is retried", async () => {
    const { user, courseId, setId, cards } = await seedCourse("retry", { cards: 1 });
    const [card] = cards;
    if (!card) throw new Error("Missing seeded card");
    const reviewId = crypto.randomUUID();

    const first = await recordCardReview({
      userId: user.id,
      courseId,
      studySetId: setId,
      cardId: card.id,
      reviewId,
      rating: "hard",
      now: NOW,
    });
    const retry = await recordCardReview({
      userId: user.id,
      courseId,
      studySetId: setId,
      cardId: card.id,
      reviewId,
      rating: "hard",
      now: new Date(NOW.getTime() + HOUR_MS),
    });

    expect(retry).toEqual(first);
  });
});
