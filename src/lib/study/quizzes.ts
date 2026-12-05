import { z } from "zod";

import {
  MAX_CARD_TOPIC_CHARS,
  MAX_CARDS_PER_SET_LIMIT,
  MAX_QUIZ_CHOICE_CHARS,
  MAX_QUIZ_CHOICES,
  MAX_QUIZ_EXPLANATION_CHARS,
  MAX_QUIZ_PROMPT_CHARS,
  MIN_QUIZ_CHOICES,
} from "@/lib/study/generation-limits";
import type { QuizAttemptAnswer, QuizQuestionResult } from "@/types/study";

const noNulCharacter = (value: string) => !value.includes("\u0000");

const generatedText = (max: number) =>
  z.string().trim().min(1).max(max).refine(noNulCharacter, "Contains an invalid character");

export const generatedQuizQuestionSchema = z.object({
  prompt: generatedText(MAX_QUIZ_PROMPT_CHARS),
  choices: z
    .array(generatedText(MAX_QUIZ_CHOICE_CHARS))
    .min(MIN_QUIZ_CHOICES)
    .max(MAX_QUIZ_CHOICES),
  correctAnswer: generatedText(MAX_QUIZ_CHOICE_CHARS),
  explanation: generatedText(MAX_QUIZ_EXPLANATION_CHARS),
  topic: z
    .string()
    .trim()
    .max(MAX_CARD_TOPIC_CHARS)
    .refine(noNulCharacter, "Contains an invalid character")
    .nullish(),
  sourceId: z.string().trim().max(16).nullish(),
  sourcePageNumber: z.coerce.number().int().nullish(),
});

export const generatedQuizSchema = z.object({
  questions: z.array(generatedQuizQuestionSchema).min(1).max(MAX_CARDS_PER_SET_LIMIT),
});

export type GeneratedQuizQuestion = z.infer<typeof generatedQuizQuestionSchema>;

export type PreparedQuestion = {
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  topic: string | null;
  sourceMaterialId: string | null;
  sourceFilename: string | null;
  sourcePageNumber: number | null;
};

export type GeneratedQuestionSource = {
  materialId: string;
  filename: string;
  pageNumber: number;
};

function normalizeComparisonKey(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[\s?!.,;:]+$/u, "")
    .trim();
}

type QuestionCitation = Pick<
  PreparedQuestion,
  "sourceMaterialId" | "sourceFilename" | "sourcePageNumber"
>;

function prepareQuestions(
  questions: GeneratedQuizQuestion[],
  limit: number,
  citationFor: (question: GeneratedQuizQuestion) => QuestionCitation,
): { questions: PreparedQuestion[]; duplicates: number; dropped: number } {
  const safeLimit = Math.max(0, Math.min(limit, MAX_CARDS_PER_SET_LIMIT));
  const seenQuestions = new Set<string>();
  const prepared: PreparedQuestion[] = [];
  let duplicates = 0;
  let dropped = 0;

  for (const question of questions) {
    const prompt = question.prompt.trim().slice(0, MAX_QUIZ_PROMPT_CHARS);
    const explanation = question.explanation.trim().slice(0, MAX_QUIZ_EXPLANATION_CHARS);
    if (!prompt || !explanation) {
      dropped += 1;
      continue;
    }

    // Choices may differ only by case ("M" and "m"), so compare them exactly.
    const seenChoices = new Set<string>();
    const choices: string[] = [];
    for (const rawChoice of question.choices) {
      const choice = rawChoice.trim().slice(0, MAX_QUIZ_CHOICE_CHARS);
      if (!choice || seenChoices.has(choice)) continue;
      seenChoices.add(choice);
      choices.push(choice);
    }
    if (choices.length < MIN_QUIZ_CHOICES) {
      dropped += 1;
      continue;
    }

    const correctAnswer = question.correctAnswer.trim().slice(0, MAX_QUIZ_CHOICE_CHARS);
    let correctIndex = choices.indexOf(correctAnswer);
    if (correctIndex < 0) {
      // Fall back to a normalized match only when it identifies one choice.
      const correctKey = normalizeComparisonKey(correctAnswer);
      const matches = choices.flatMap((choice, index) =>
        normalizeComparisonKey(choice) === correctKey ? [index] : [],
      );
      correctIndex = matches.length === 1 ? matches[0] : -1;
    }
    if (correctIndex < 0) {
      dropped += 1;
      continue;
    }

    const questionKey = normalizeComparisonKey(prompt);
    if (!questionKey || seenQuestions.has(questionKey)) {
      duplicates += 1;
      continue;
    }
    seenQuestions.add(questionKey);

    if (prepared.length >= safeLimit) {
      dropped += 1;
      continue;
    }

    prepared.push({
      prompt,
      choices,
      correctIndex,
      explanation,
      topic: question.topic?.trim().slice(0, MAX_CARD_TOPIC_CHARS) || null,
      ...citationFor(question),
    });
  }

  return { questions: prepared, duplicates, dropped };
}

/**
 * Drop malformed questions, deduplicate repeated choices and prompts, cap the
 * set, and turn out-of-range source pages into null instead of keeping a bad
 * citation. The correct answer is stored as a 0-based choice index.
 */
export function prepareGeneratedQuestions(
  questions: GeneratedQuizQuestion[],
  options: { limit: number; pageNumbers: ReadonlySet<number> },
): { questions: PreparedQuestion[]; duplicates: number; dropped: number } {
  return prepareQuestions(questions, options.limit, (question) => {
    const page = question.sourcePageNumber;
    return {
      sourceMaterialId: null,
      sourceFilename: null,
      sourcePageNumber:
        page != null && Number.isInteger(page) && options.pageNumbers.has(page) ? page : null,
    };
  });
}

/**
 * Resolve each question's `sourceId` against the excerpts that were actually
 * sent to the model. An unknown or missing ID becomes a null citation; the
 * question is kept because its content may still be usable.
 */
export function prepareGeneratedCourseQuestions(
  questions: GeneratedQuizQuestion[],
  options: { limit: number; sources: ReadonlyMap<string, GeneratedQuestionSource> },
): { questions: PreparedQuestion[]; duplicates: number; dropped: number } {
  return prepareQuestions(questions, options.limit, (question) => {
    const source = question.sourceId
      ? options.sources.get(question.sourceId.trim().toUpperCase())
      : undefined;

    return {
      sourceMaterialId: source?.materialId ?? null,
      sourceFilename: source?.filename ?? null,
      sourcePageNumber: source?.pageNumber ?? null,
    };
  });
}

export type GradableQuestion = {
  id: string;
  position: number;
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  topic: string | null;
  sourceFilename: string | null;
  sourcePageNumber: number | null;
};

export type QuizGradingResult =
  | {
      ok: true;
      score: number;
      total: number;
      answers: QuizAttemptAnswer[];
      results: QuizQuestionResult[];
    }
  | { ok: false; error: string };

/**
 * Grade a complete attempt on the server. It rejects missing, duplicate,
 * unknown, and out-of-range answers, then returns results in question order so
 * the persisted JSONB is deterministic.
 */
export function gradeQuizAnswers(
  questions: GradableQuestion[],
  submitted: QuizAttemptAnswer[],
): QuizGradingResult {
  if (questions.length === 0) {
    return { ok: false, error: "This quiz has no questions." };
  }
  if (submitted.length !== questions.length) {
    return { ok: false, error: "Answer every question before submitting." };
  }

  const questionById = new Map(questions.map((question) => [question.id, question]));
  const answerByQuestion = new Map<string, QuizAttemptAnswer>();

  for (const answer of submitted) {
    if (!questionById.has(answer.questionId)) {
      return { ok: false, error: "One or more answers do not belong to this quiz." };
    }
    if (answerByQuestion.has(answer.questionId)) {
      return { ok: false, error: "Each question can only be answered once." };
    }
    answerByQuestion.set(answer.questionId, answer);
  }

  if (answerByQuestion.size !== questions.length) {
    return { ok: false, error: "Answer every question before submitting." };
  }

  const results: QuizQuestionResult[] = [];
  const answers: QuizAttemptAnswer[] = [];

  for (const question of questions) {
    const answer = answerByQuestion.get(question.id);
    if (!answer) {
      return { ok: false, error: "Answer every question before submitting." };
    }
    if (
      !Number.isInteger(question.correctIndex) ||
      question.correctIndex < 0 ||
      question.correctIndex >= question.choices.length
    ) {
      return { ok: false, error: "This quiz has an invalid answer key." };
    }
    if (
      !Number.isInteger(answer.selectedIndex) ||
      answer.selectedIndex < 0 ||
      answer.selectedIndex >= question.choices.length
    ) {
      return { ok: false, error: "One or more selected answers are invalid." };
    }

    answers.push({ questionId: question.id, selectedIndex: answer.selectedIndex });
    results.push({
      ...question,
      selectedIndex: answer.selectedIndex,
      correct: answer.selectedIndex === question.correctIndex,
    });
  }

  return {
    ok: true,
    score: results.filter((result) => result.correct).length,
    total: questions.length,
    answers,
    results,
  };
}
