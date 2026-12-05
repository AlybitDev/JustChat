import "server-only";

import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getDb } from "@/lib/db";
import { cardReviews, cards, quizAttempts, quizQuestions, studySets } from "@/lib/db/schema";
import {
  summarizeTopicMastery,
  type CourseTopicMastery,
  type TopicMasteryCardSignal,
  type TopicMasteryQuizSignal,
} from "@/lib/study/mastery";

const latestAnswerRowSchema = z.object({
  questionId: z.string().uuid(),
  selectedIndex: z.coerce.number().int().nonnegative(),
});

/**
 * Load the latest answer for every quiz question the learner has answered in
 * this course. `distinct on` keeps one row per question, newest attempt first.
 * Only attempts owned by the user and attached to a quiz set in the course
 * contribute.
 */
async function listLatestQuizAnswers(userId: string, courseId: string) {
  const db = getDb();
  const rows = await db.execute<{ questionId: string; selectedIndex: number }>(sql`
    select distinct on (answer ->> 'questionId')
      answer ->> 'questionId' as "questionId",
      (answer ->> 'selectedIndex')::int as "selectedIndex"
    from ${quizAttempts}
    inner join ${studySets} on ${studySets.id} = ${quizAttempts.studySetId}
    cross join lateral jsonb_array_elements(${quizAttempts.answers}) as answer
    where ${quizAttempts.userId} = ${userId}
      and ${studySets.userId} = ${userId}
      and ${studySets.courseId} = ${courseId}
      and ${studySets.kind} = 'quiz'
    order by answer ->> 'questionId', ${quizAttempts.createdAt} desc, ${quizAttempts.id} desc
  `);

  const answers = new Map<string, number>();
  for (const row of latestAnswerRowSchema.array().parse(rows)) {
    answers.set(row.questionId, row.selectedIndex);
  }
  return answers;
}

/**
 * Build course topic mastery from the latest review per reviewed card and the
 * latest answer per answered quiz question. Every query filters on the
 * authenticated user and the course.
 */
export async function getCourseTopicMastery(
  userId: string,
  courseId: string,
): Promise<CourseTopicMastery> {
  const db = getDb();
  const latestReview = db
    .select({ rating: cardReviews.rating })
    .from(cardReviews)
    .where(and(eq(cardReviews.cardId, cards.id), eq(cardReviews.userId, userId)))
    .orderBy(desc(cardReviews.reviewedAt), desc(cardReviews.id))
    .limit(1)
    .as("latest_review");

  const [cardRows, questionRows, latestAnswers] = await Promise.all([
    db
      .select({ topic: cards.topic, rating: latestReview.rating })
      .from(cards)
      .innerJoin(studySets, eq(cards.studySetId, studySets.id))
      .innerJoinLateral(latestReview, sql`true`)
      .where(
        and(
          eq(studySets.userId, userId),
          eq(studySets.courseId, courseId),
          eq(studySets.kind, "flashcard"),
          isNotNull(cards.topic),
        ),
      ),
    db
      .select({
        id: quizQuestions.id,
        topic: quizQuestions.topic,
        correctIndex: quizQuestions.correctIndex,
      })
      .from(quizQuestions)
      .innerJoin(studySets, eq(quizQuestions.studySetId, studySets.id))
      .where(
        and(
          eq(studySets.userId, userId),
          eq(studySets.courseId, courseId),
          eq(studySets.kind, "quiz"),
          isNotNull(quizQuestions.topic),
        ),
      ),
    listLatestQuizAnswers(userId, courseId),
  ]);

  const cardSignals: TopicMasteryCardSignal[] = cardRows.flatMap((row) =>
    row.topic && row.rating ? [{ topic: row.topic, rating: row.rating }] : [],
  );
  const quizSignals: TopicMasteryQuizSignal[] = questionRows.flatMap((question) => {
    const selectedIndex = latestAnswers.get(question.id);
    if (!question.topic || selectedIndex === undefined) return [];
    return [{ topic: question.topic, correct: selectedIndex === question.correctIndex }];
  });

  return summarizeTopicMastery({ cards: cardSignals, quizzes: quizSignals });
}
