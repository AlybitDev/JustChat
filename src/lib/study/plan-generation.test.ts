import { describe, expect, it } from "vitest";

import { prepareGeneratedPlanItems, type PlanGenerationSource } from "@/lib/study/plan-generation";
import type { GeneratedPlanItem } from "@/lib/study/plan-generation";

const sources = new Map<string, PlanGenerationSource>([
  ["S0001", { materialId: "material-a", filename: "notes.pdf", pageNumber: 4, pageCount: 12 }],
  ["S0002", { materialId: "material-b", filename: "slides.txt", pageNumber: 1, pageCount: 3 }],
]);

function generated(overrides: Partial<GeneratedPlanItem> = {}): GeneratedPlanItem {
  return {
    title: "  Read the chain rule  ",
    description: " Work through the worked example. ",
    chapter: "  Differentiation ",
    sourceId: "S0001",
    pageStart: 3,
    pageEnd: 5,
    ...overrides,
  };
}

describe("prepareGeneratedPlanItems", () => {
  it("maps a source label back to the material and keeps a valid page range", () => {
    const [item] = prepareGeneratedPlanItems([generated()], sources);
    expect(item).toEqual({
      title: "Read the chain rule",
      description: "Work through the worked example.",
      chapter: "Differentiation",
      materialId: "material-a",
      materialFilename: "notes.pdf",
      pageStart: 3,
      pageEnd: 5,
    });
  });

  it("drops pages outside the cited material instead of keeping a bad link", () => {
    const [item] = prepareGeneratedPlanItems([generated({ pageStart: 11, pageEnd: 40 })], sources);
    expect(item?.materialId).toBe("material-a");
    expect(item?.pageStart).toBe(11);
    expect(item?.pageEnd).toBeNull();
  });

  it("keeps an item without a source but removes any page range", () => {
    const [item] = prepareGeneratedPlanItems(
      [generated({ sourceId: undefined, pageStart: 2, pageEnd: 4 })],
      sources,
    );
    expect(item).toMatchObject({
      materialId: null,
      materialFilename: null,
      pageStart: null,
      pageEnd: null,
    });
  });

  it("treats an unknown source label as no citation", () => {
    const [item] = prepareGeneratedPlanItems([generated({ sourceId: "S9999" })], sources);
    expect(item?.materialId).toBeNull();
  });

  it("removes empty titles, duplicate titles, and extra items above the limit", () => {
    const items = prepareGeneratedPlanItems(
      [
        generated({ title: "   " }),
        generated({ title: "Read this" }),
        generated({ title: "  read THIS " }),
        generated({ title: "Second" }),
        generated({ title: "Third" }),
      ],
      sources,
      2,
    );
    expect(items.map((item) => item.title)).toEqual(["Read this", "Second"]);
  });

  it("swaps a reversed page range", () => {
    const [item] = prepareGeneratedPlanItems([generated({ pageStart: 6, pageEnd: 4 })], sources);
    expect(item).toMatchObject({ pageStart: 4, pageEnd: 6 });
  });
});
