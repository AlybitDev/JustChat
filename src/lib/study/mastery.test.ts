import { describe, expect, it } from "vitest";

import {
  CARD_RATING_MASTERY,
  normalizeTopicLabel,
  summarizeTopicMastery,
  TOPIC_MASTERY_MIN_EVIDENCE,
  type TopicMasteryCardSignal,
} from "./mastery";

describe("normalizeTopicLabel", () => {
  it("collapses whitespace and trims", () => {
    expect(normalizeTopicLabel("  Linear \t  algebra \n")).toBe("Linear algebra");
  });

  it("normalizes compatibility characters", () => {
    expect(normalizeTopicLabel("Ｖectors")).toBe("Vectors");
  });
});

describe("summarizeTopicMastery", () => {
  it("returns an empty estimate without evidence", () => {
    const result = summarizeTopicMastery({ cards: [], quizzes: [] });

    expect(result).toEqual({
      topics: [],
      weakTopics: [],
      overallMastery: null,
      evidenceCount: 0,
    });
  });

  it("ignores missing and blank topics", () => {
    const result = summarizeTopicMastery({
      cards: [
        { topic: null, rating: "again" },
        { topic: "   ", rating: "again" },
        { topic: "Vectors", rating: "easy" },
      ],
      quizzes: [{ topic: null, correct: false }],
    });

    expect(result.topics).toHaveLength(1);
    expect(result.topics[0]).toMatchObject({ topic: "Vectors", evidenceCount: 1 });
    expect(result.evidenceCount).toBe(1);
  });

  it("groups topics case- and whitespace-insensitively", () => {
    const result = summarizeTopicMastery({
      cards: [
        { topic: "Linear algebra", rating: "good" },
        { topic: " linear   ALGEBRA ", rating: "easy" },
      ],
      quizzes: [{ topic: "LINEAR ALGEBRA", correct: true }],
    });

    expect(result.topics).toHaveLength(1);
    expect(result.topics[0]).toMatchObject({
      topic: "Linear algebra",
      cardCount: 2,
      quizQuestionCount: 1,
      evidenceCount: 3,
    });
  });

  it("maps ratings and quiz answers onto one mastery score", () => {
    expect(CARD_RATING_MASTERY).toEqual({
      again: 0,
      hard: 1 / 3,
      good: 2 / 3,
      easy: 1,
    });

    const result = summarizeTopicMastery({
      cards: [
        { topic: "Limits", rating: "easy" },
        { topic: "Limits", rating: "good" },
      ],
      quizzes: [
        { topic: "Limits", correct: true },
        { topic: "Limits", correct: false },
      ],
    });

    expect(result.topics[0]).toMatchObject({
      topic: "Limits",
      mastery: 0.667,
      band: "developing",
      evidenceCount: 4,
    });
    expect(result.overallMastery).toBe(0.667);
  });

  it("shows one signal as limited data", () => {
    const result = summarizeTopicMastery({
      cards: [{ topic: "Limits", rating: "again" }],
      quizzes: [],
    });

    expect(TOPIC_MASTERY_MIN_EVIDENCE).toBe(2);
    expect(result.topics[0]).toMatchObject({ mastery: 0, band: "limited" });
    expect(result.weakTopics).toEqual([]);
  });

  it("labels a weak topic once it has enough evidence", () => {
    const result = summarizeTopicMastery({
      cards: [{ topic: "Limits", rating: "again" }],
      quizzes: [{ topic: "Limits", correct: false }],
    });

    expect(result.topics[0]).toMatchObject({ mastery: 0, band: "weak" });
    expect(result.weakTopics).toHaveLength(1);
  });

  it("labels strong mastery above the threshold", () => {
    const result = summarizeTopicMastery({
      cards: [
        { topic: "Vectors", rating: "easy" },
        { topic: "Vectors", rating: "good" },
      ],
      quizzes: [{ topic: "Vectors", correct: true }],
    });

    expect(result.topics[0]?.mastery).toBe(0.889);
    expect(result.topics[0]?.band).toBe("strong");
  });

  it("orders weak topics first, then by score and evidence", () => {
    const result = summarizeTopicMastery({
      cards: [
        { topic: "Zero", rating: "again" },
        { topic: "Zero", rating: "again" },
        { topic: "Low", rating: "again" },
        { topic: "Low", rating: "hard" },
        { topic: "Middle", rating: "good" },
        { topic: "Middle", rating: "good" },
        { topic: "Single", rating: "again" },
      ],
      quizzes: [],
    });

    expect(result.topics.map((topic) => topic.topic)).toEqual(["Zero", "Low", "Middle", "Single"]);
    expect(result.weakTopics.map((topic) => topic.band)).toEqual(["weak", "weak"]);
  });

  it("classifies the unrounded mean at the weak boundary", () => {
    const cards: TopicMasteryCardSignal[] = [
      ...Array.from({ length: 80 }, () => ({ topic: "Boundary", rating: "easy" as const })),
      { topic: "Boundary", rating: "hard" },
      ...Array.from({ length: 53 }, () => ({ topic: "Boundary", rating: "again" as const })),
    ];

    const result = summarizeTopicMastery({ cards, quizzes: [] });

    expect(result.topics[0]?.mastery).toBe(0.6);
    expect(result.topics[0]?.band).toBe("weak");
    expect(result.weakTopics).toHaveLength(1);
  });

  it("keeps exact threshold values in their bands", () => {
    const developing = summarizeTopicMastery({
      cards: [
        { topic: "Developing", rating: "hard" },
        ...Array.from({ length: 4 }, () => ({ topic: "Developing", rating: "good" as const })),
      ],
      quizzes: [],
    });
    expect(developing.topics[0]).toMatchObject({ mastery: 0.6, band: "developing" });

    const strong = summarizeTopicMastery({
      cards: [
        ...Array.from({ length: 4 }, () => ({ topic: "Strong", rating: "easy" as const })),
        { topic: "Strong", rating: "again" },
      ],
      quizzes: [],
    });
    expect(strong.topics[0]).toMatchObject({ mastery: 0.8, band: "strong" });
  });

  it("keeps a stable display label for tied spellings", () => {
    const first = summarizeTopicMastery({
      cards: [
        { topic: "vectors", rating: "good" },
        { topic: "Vectors", rating: "good" },
      ],
      quizzes: [],
    });
    const second = summarizeTopicMastery({
      cards: [
        { topic: "Vectors", rating: "good" },
        { topic: "vectors", rating: "good" },
      ],
      quizzes: [],
    });

    expect(first.topics[0]?.topic).toBe("Vectors");
    expect(second.topics[0]?.topic).toBe("Vectors");
  });
});
