import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import { quizAttempts, quizQuestions, studySets } from "@/lib/db/schema";
import { gradeQuizAnswers } from "@/lib/study/quizzes";
import type { QuizAttemptAnswer, QuizAttemptSummary, QuizQuestionResult } from "@/types/study";

export type CreatedQuizAttempt = {
  attempt: QuizAttemptSummary;
  results: QuizQuestionResult[];
};

function answersMatch(stored: QuizAttemptAnswer[], next: QuizAttemptAnswer[]) {
  if (stored.length !== next.length) return false;
  const storedByQuestion = new Map(
    stored.map((answer) => [answer.questionId, answer.selectedIndex]),
  );
  return next.every((answer) => storedByQuestion.get(answer.questionId) === answer.selectedIndex);
}

/**
 * Grade and save one complete attempt for a quiz owned by the user. The client
 * never supplies the score or the correct answers.
 */
export async function createQuizAttempt(input: {
  userId: string;
  courseId: string;
  studySetId: string;
  attemptId: string;
  answers: QuizAttemptAnswer[];
}): Promise<CreatedQuizAttempt | null> {
  const db = getDb();

  const [set] = await db
    .select({ id: studySets.id })
    .from(studySets)
    .where(
      and(
        eq(studySets.id, input.studySetId),
        eq(studySets.userId, input.userId),
        eq(studySets.courseId, input.courseId),
        eq(studySets.kind, "quiz"),
      ),
    )
    .limit(1);
  if (!set) return null;

  const questions = await db
    .select({
      id: quizQuestions.id,
      position: quizQuestions.position,
      prompt: quizQuestions.prompt,
      choices: quizQuestions.choices,
      correctIndex: quizQuestions.correctIndex,
      explanation: quizQuestions.explanation,
      topic: quizQuestions.topic,
      sourceFilename: quizQuestions.sourceFilename,
      sourcePageNumber: quizQuestions.sourcePageNumber,
    })
    .from(quizQuestions)
    .where(eq(quizQuestions.studySetId, set.id))
    .orderBy(asc(quizQuestions.position));

  const graded = gradeQuizAnswers(questions, input.answers);
  if (!graded.ok) throw new ApiError(400, graded.error);

  const [attempt] = await db
    .insert(quizAttempts)
    .values({
      id: input.attemptId,
      studySetId: set.id,
      userId: input.userId,
      score: graded.score,
      total: graded.total,
      answers: graded.answers,
    })
    .onConflictDoNothing({ target: quizAttempts.id })
    .returning({
      id: quizAttempts.id,
      score: quizAttempts.score,
      total: quizAttempts.total,
      createdAt: quizAttempts.createdAt,
    });

  if (attempt) {
    return {
      attempt: {
        id: attempt.id,
        score: attempt.score,
        total: attempt.total,
        createdAt: attempt.createdAt.toISOString(),
      },
      results: graded.results,
    };
  }

  // A retry may follow a committed attempt whose response was lost.
  const [existing] = await db
    .select({
      id: quizAttempts.id,
      studySetId: quizAttempts.studySetId,
      userId: quizAttempts.userId,
      score: quizAttempts.score,
      total: quizAttempts.total,
      answers: quizAttempts.answers,
      createdAt: quizAttempts.createdAt,
    })
    .from(quizAttempts)
    .where(
      and(
        eq(quizAttempts.id, input.attemptId),
        eq(quizAttempts.studySetId, set.id),
        eq(quizAttempts.userId, input.userId),
      ),
    )
    .limit(1);

  if (!existing || !answersMatch(existing.answers, graded.answers)) {
    throw new ApiError(409, "This attempt could not be saved. Try again.");
  }

  return {
    attempt: {
      id: existing.id,
      score: existing.score,
      total: existing.total,
      createdAt: existing.createdAt.toISOString(),
    },
    results: graded.results,
  };
}
