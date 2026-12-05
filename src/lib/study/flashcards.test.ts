import { describe, expect, it } from "vitest";

import {
  generatedCardsSchema,
  normalizeCardKey,
  prepareGeneratedCards,
  prepareGeneratedCourseCards,
} from "./flashcards";

const card = (front: string, back = "answer", sourcePageNumber?: number) => ({
  front,
  back,
  sourcePageNumber,
});

describe("normalizeCardKey", () => {
  it("ignores case, spacing, and terminal punctuation", () => {
    expect(normalizeCardKey("  What   is  x? ")).toBe("what is x");
    expect(normalizeCardKey("what is x")).toBe("what is x");
    expect(normalizeCardKey("WHAT IS X!!")).toBe("what is x");
  });
});

describe("prepareGeneratedCards", () => {
  it("drops duplicates and empty output", () => {
    const result = prepareGeneratedCards(
      [
        card("What is x?", "An unknown"),
        card("what is   x", "A duplicate"),
        card("", "empty front"),
        card("Solve", ""),
        card("What is y?", "Another unknown"),
      ],
      { limit: 10, pageCount: 5 },
    );

    expect(result.cards.map((item) => item.front)).toEqual(["What is x?", "What is y?"]);
    expect(result.duplicates).toBe(1);
    expect(result.dropped).toBe(2);
  });

  it("caps the set and drops extra cards", () => {
    const result = prepareGeneratedCards([card("one"), card("two"), card("three")], {
      limit: 2,
      pageCount: 5,
    });

    expect(result.cards).toHaveLength(2);
    expect(result.dropped).toBe(1);
  });

  it("nulls out a source page outside the material", () => {
    const result = prepareGeneratedCards([card("inside", "ok", 3), card("outside", "ok", 9)], {
      limit: 10,
      pageCount: 4,
    });

    expect(result.cards[0]?.sourcePageNumber).toBe(3);
    expect(result.cards[1]?.sourcePageNumber).toBeNull();
  });

  it("accepts page zero through the schema and nulls it during preparation", () => {
    const parsed = generatedCardsSchema.parse({
      cards: [{ front: "prompt", back: "answer", sourcePageNumber: 0 }],
    });
    const result = prepareGeneratedCards(parsed.cards, { limit: 10, pageCount: 4 });

    expect(result.cards[0]?.sourcePageNumber).toBeNull();
  });

  it("trims text and stores null for an empty topic", () => {
    const result = prepareGeneratedCards(
      [{ front: "  prompt  ", back: "  answer  ", topic: "   " }],
      { limit: 10, pageCount: 1 },
    );

    expect(result.cards[0]).toMatchObject({ front: "prompt", back: "answer", topic: null });
  });
});

describe("prepareGeneratedCourseCards", () => {
  const sources = new Map([
    [
      "S0002",
      {
        materialId: "00000000-0000-4000-8000-000000000010",
        filename: "vectors.pdf",
        pageNumber: 4,
      },
    ],
  ]);

  it("maps a course source id to its material and page", () => {
    const result = prepareGeneratedCourseCards(
      [
        { front: "mapped", back: "answer", sourceId: "S0002", sourcePageNumber: 99 },
        { front: "unknown", back: "answer", sourceId: "S9999", sourcePageNumber: 4 },
      ],
      { limit: 10, sources },
    );

    expect(result.cards[0]).toMatchObject({
      sourceMaterialId: "00000000-0000-4000-8000-000000000010",
      sourceFilename: "vectors.pdf",
      sourcePageNumber: 4,
    });
    expect(result.cards[1]).toMatchObject({
      sourceMaterialId: null,
      sourceFilename: null,
      sourcePageNumber: null,
    });
  });

  it("accepts a lower-case course source id", () => {
    const result = prepareGeneratedCourseCards(
      [{ front: "mapped", back: "answer", sourceId: "s0002" }],
      { limit: 10, sources },
    );

    expect(result.cards[0]?.sourceFilename).toBe("vectors.pdf");
  });

  it("keeps a card without a source id but stores no citation", () => {
    const result = prepareGeneratedCourseCards([{ front: "plain", back: "answer" }], {
      limit: 10,
      sources,
    });

    expect(result.cards[0]).toMatchObject({
      front: "plain",
      sourceFilename: null,
      sourcePageNumber: null,
    });
  });
});
