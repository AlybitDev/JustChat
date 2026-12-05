import { describe, expect, it } from "vitest";

import {
  generatedQuizSchema,
  gradeQuizAnswers,
  prepareGeneratedCourseQuestions,
  prepareGeneratedQuestions,
  type GradableQuestion,
} from "./quizzes";

const question = (
  overrides: Partial<Parameters<typeof prepareGeneratedQuestions>[0][number]> = {},
) => ({
  prompt: "What is $2 + 2$?",
  choices: ["3", "4", "5"],
  correctAnswer: "4",
  explanation: "Two plus two is four.",
  topic: "Arithmetic",
  sourcePageNumber: 2,
  ...overrides,
});

const gradable = (overrides: Partial<GradableQuestion> = {}): GradableQuestion => ({
  id: "00000000-0000-4000-8000-000000000001",
  position: 0,
  prompt: "What is $2 + 2$?",
  choices: ["3", "4", "5"],
  correctIndex: 1,
  explanation: "Two plus two is four.",
  topic: "Arithmetic",
  sourceFilename: null,
  sourcePageNumber: 2,
  ...overrides,
});

describe("generatedQuizSchema", () => {
  it("accepts a valid question", () => {
    const result = generatedQuizSchema.safeParse({ questions: [question()] });
    expect(result.success).toBe(true);
  });

  it("rejects a question with fewer than two choices", () => {
    const result = generatedQuizSchema.safeParse({
      questions: [question({ choices: ["4"] })],
    });
    expect(result.success).toBe(false);
  });

  it("rejects generated text containing a NUL character", () => {
    const result = generatedQuizSchema.safeParse({
      questions: [question({ choices: ["4\u0000", "5"] })],
    });
    expect(result.success).toBe(false);
  });
});

describe("prepareGeneratedQuestions", () => {
  const allPages = new Set([1, 2, 3, 4, 5]);

  it("maps the correct answer to its choice index", () => {
    const result = prepareGeneratedQuestions([question()], {
      limit: 10,
      pageNumbers: allPages,
    });

    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]).toMatchObject({
      prompt: "What is $2 + 2$?",
      choices: ["3", "4", "5"],
      correctIndex: 1,
      topic: "Arithmetic",
      sourcePageNumber: 2,
    });
  });

  it("deduplicates exact repeated choices", () => {
    const result = prepareGeneratedQuestions(
      [question({ choices: ["4", " 4 ", "5"], correctAnswer: " 4 " })],
      { limit: 10, pageNumbers: allPages },
    );

    expect(result.questions[0]?.choices).toEqual(["4", "5"]);
    expect(result.questions[0]?.correctIndex).toBe(0);
  });

  it("keeps case-distinct choices and maps the exact correct answer", () => {
    const result = prepareGeneratedQuestions(
      [question({ choices: ["M", "m", "k"], correctAnswer: "m" })],
      { limit: 10, pageNumbers: allPages },
    );

    expect(result.questions[0]?.choices).toEqual(["M", "m", "k"]);
    expect(result.questions[0]?.correctIndex).toBe(1);
  });

  it("drops a question whose answer is not among the choices", () => {
    const result = prepareGeneratedQuestions([question({ correctAnswer: "6" })], {
      limit: 10,
      pageNumbers: allPages,
    });

    expect(result.questions).toHaveLength(0);
    expect(result.dropped).toBe(1);
  });

  it("drops duplicate prompts and caps the set", () => {
    const result = prepareGeneratedQuestions(
      [
        question(),
        question({ prompt: "  WHAT IS $2 + 2$? " }),
        question({ prompt: "What is $3 + 3$?", choices: ["5", "6"], correctAnswer: "6" }),
      ],
      { limit: 1, pageNumbers: allPages },
    );

    expect(result.questions).toHaveLength(1);
    expect(result.duplicates).toBe(1);
    expect(result.dropped).toBe(1);
  });

  it("keeps only citations to pages that were sent to the model", () => {
    const result = prepareGeneratedQuestions(
      [
        question({ prompt: "included", sourcePageNumber: 2 }),
        question({ prompt: "not sent", sourcePageNumber: 9 }),
      ],
      { limit: 10, pageNumbers: new Set([1, 2, 3]) },
    );

    expect(result.questions[0]?.sourcePageNumber).toBe(2);
    expect(result.questions[1]?.sourcePageNumber).toBeNull();
  });

  it("maps a course source id to its material and page", () => {
    const result = prepareGeneratedCourseQuestions(
      [
        question({ prompt: "mapped", sourceId: "S0002", sourcePageNumber: 99 }),
        question({ prompt: "unknown", sourceId: "S9999", sourcePageNumber: 2 }),
      ],
      {
        limit: 10,
        sources: new Map([
          [
            "S0002",
            {
              materialId: "00000000-0000-4000-8000-000000000010",
              filename: "vectors.pdf",
              pageNumber: 4,
            },
          ],
        ]),
      },
    );

    expect(result.questions[0]).toMatchObject({
      sourceMaterialId: "00000000-0000-4000-8000-000000000010",
      sourceFilename: "vectors.pdf",
      sourcePageNumber: 4,
    });
    expect(result.questions[1]).toMatchObject({
      sourceMaterialId: null,
      sourceFilename: null,
      sourcePageNumber: null,
    });
  });

  it("accepts a lower-case course source id", () => {
    const result = prepareGeneratedCourseQuestions([question({ sourceId: "s0001" })], {
      limit: 10,
      sources: new Map([
        [
          "S0001",
          {
            materialId: "00000000-0000-4000-8000-000000000010",
            filename: "vectors.pdf",
            pageNumber: 1,
          },
        ],
      ]),
    });

    expect(result.questions[0]?.sourceFilename).toBe("vectors.pdf");
  });
});

describe("gradeQuizAnswers", () => {
  it("scores a complete attempt and keeps question order", () => {
    const first = gradable();
    const second = gradable({
      id: "00000000-0000-4000-8000-000000000002",
      position: 1,
      prompt: "What is $3 + 3$?",
      choices: ["5", "6"],
      correctIndex: 1,
    });

    const result = gradeQuizAnswers(
      [first, second],
      [
        { questionId: second.id, selectedIndex: 0 },
        { questionId: first.id, selectedIndex: 1 },
      ],
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.score).toBe(1);
    expect(result.total).toBe(2);
    expect(result.answers.map((answer) => answer.questionId)).toEqual([first.id, second.id]);
    expect(result.results.map((item) => item.correct)).toEqual([true, false]);
  });

  it("rejects missing, duplicate, unknown, and out-of-range answers", () => {
    const item = gradable();
    const second = gradable({
      id: "00000000-0000-4000-8000-000000000002",
      position: 1,
      prompt: "What is $3 + 3$?",
      choices: ["5", "6"],
      correctIndex: 1,
    });
    const id = item.id;

    expect(gradeQuizAnswers([item], [])).toMatchObject({
      ok: false,
      error: "Answer every question before submitting.",
    });
    expect(
      gradeQuizAnswers(
        [item, second],
        [
          { questionId: id, selectedIndex: 0 },
          { questionId: id, selectedIndex: 1 },
        ],
      ),
    ).toMatchObject({ ok: false, error: "Each question can only be answered once." });
    expect(
      gradeQuizAnswers(
        [item],
        [{ questionId: "00000000-0000-4000-8000-000000000099", selectedIndex: 0 }],
      ),
    ).toMatchObject({ ok: false, error: "One or more answers do not belong to this quiz." });
    expect(gradeQuizAnswers([item], [{ questionId: id, selectedIndex: 9 }])).toMatchObject({
      ok: false,
      error: "One or more selected answers are invalid.",
    });
  });

  it("rejects an invalid stored answer key", () => {
    const result = gradeQuizAnswers(
      [gradable({ correctIndex: 9 })],
      [{ questionId: "00000000-0000-4000-8000-000000000001", selectedIndex: 0 }],
    );

    expect(result).toMatchObject({ ok: false, error: "This quiz has an invalid answer key." });
  });
});
