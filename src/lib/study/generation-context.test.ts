import { describe, expect, it } from "vitest";

import {
  formatGenerationSourceId,
  sampledSourceRowCount,
  selectCourseSourcesForGeneration,
  selectMaterialPagesForGeneration,
  type CourseGenerationSource,
} from "./generation-context";

const source = (
  materialId: string,
  pageNumber: number,
  content: string,
): CourseGenerationSource => ({
  materialId,
  filename: `${materialId}.txt`,
  pageNumber,
  pageCount: 10,
  section: null,
  content,
});

describe("selectMaterialPagesForGeneration", () => {
  it("keeps pages in order while they fit", () => {
    const selected = selectMaterialPagesForGeneration(
      [
        { pageNumber: 1, content: "alpha" },
        { pageNumber: 2, content: "beta" },
      ],
      100,
    );

    expect(selected.pages.map((page) => page.pageNumber)).toEqual([1, 2]);
    expect(selected.truncated).toBe(false);
  });

  it("truncates a page that crosses the budget and stops", () => {
    const selected = selectMaterialPagesForGeneration(
      [
        { pageNumber: 1, content: "alpha" },
        { pageNumber: 2, content: "beta beta beta" },
        { pageNumber: 3, content: "gamma" },
      ],
      18,
    );

    expect(selected.pages).toEqual([
      { pageNumber: 1, content: "alpha", truncated: false },
      { pageNumber: 2, content: "beta beta", truncated: true },
    ]);
    expect(selected.truncated).toBe(true);
  });

  it("charges the wrapper overhead against the budget", () => {
    const selected = selectMaterialPagesForGeneration(
      [
        { pageNumber: 1, content: "alpha" },
        { pageNumber: 2, content: "beta" },
      ],
      20,
      10,
    );

    expect(selected.pages).toEqual([{ pageNumber: 1, content: "alpha", truncated: false }]);
    expect(selected.truncated).toBe(true);
  });

  it("reports truncation when later pages do not fit", () => {
    const selected = selectMaterialPagesForGeneration(
      [
        { pageNumber: 1, content: "alpha" },
        { pageNumber: 2, content: "beta" },
      ],
      7,
    );

    expect(selected.pages).toHaveLength(1);
    expect(selected.truncated).toBe(true);
  });

  it("preserves line breaks and indentation", () => {
    const code = "if ready:\n    start()\nfinish()";
    const selected = selectMaterialPagesForGeneration([{ pageNumber: 1, content: code }], 100);

    expect(selected.pages[0]?.content).toBe(code);
  });

  it("normalizes CRLF and keeps indentation", () => {
    const selected = selectMaterialPagesForGeneration(
      [{ pageNumber: 1, content: "if ready:\r\n\tstart()\r\n" }],
      100,
    );

    expect(selected.pages[0]?.content).toBe("if ready:\n\tstart()");
  });

  it("skips blank pages and handles a zero budget", () => {
    const blank = selectMaterialPagesForGeneration([{ pageNumber: 1, content: "   " }], 10);
    expect(blank.pages).toEqual([]);

    const zero = selectMaterialPagesForGeneration([{ pageNumber: 1, content: "alpha" }], 0);
    expect(zero.pages).toEqual([]);
    expect(zero.truncated).toBe(true);
  });
});

describe("sampledSourceRowCount", () => {
  it("keeps every row up to the per-material limit", () => {
    expect(sampledSourceRowCount(24, 24)).toBe(24);
    expect(sampledSourceRowCount(3, 24)).toBe(3);
  });

  it("never exceeds the limit at an exact stride multiple", () => {
    expect(sampledSourceRowCount(48, 24)).toBe(24);
    expect(sampledSourceRowCount(25, 24)).toBe(13);
    expect(sampledSourceRowCount(100, 24)).toBe(20);
  });

  it("handles empty and invalid limits", () => {
    expect(sampledSourceRowCount(0, 24)).toBe(0);
    expect(sampledSourceRowCount(10, 0)).toBe(0);
  });
});

describe("selectCourseSourcesForGeneration", () => {
  it("round-robins sources across materials", () => {
    const selected = selectCourseSourcesForGeneration(
      [
        source("a", 1, "a1"),
        source("a", 2, "a2"),
        source("a", 3, "a3"),
        source("b", 1, "b1"),
        source("b", 2, "b2"),
      ],
      1_000,
      () => 0,
    );

    expect(selected.sources.map((item) => item.content)).toEqual(["a1", "b1", "a2", "b2", "a3"]);
    expect(selected.sources.map((item) => item.sourceId)).toEqual([
      "S0001",
      "S0002",
      "S0003",
      "S0004",
      "S0005",
    ]);
    expect(selected.truncated).toBe(false);
  });

  it("keeps the caller's material order and assigns stable ids", () => {
    const selected = selectCourseSourcesForGeneration(
      [source("z", 1, "z1"), source("a", 1, "a1")],
      1_000,
      () => 0,
    );

    expect(selected.sources.map((item) => item.materialId)).toEqual(["z", "a"]);
    expect(formatGenerationSourceId(0)).toBe("S0001");
  });

  it("charges source overhead and truncates the boundary source", () => {
    const selected = selectCourseSourcesForGeneration(
      [source("a", 1, "alpha"), source("b", 1, "bravo")],
      20,
      () => 5,
    );

    expect(selected.sources).toEqual([
      expect.objectContaining({ materialId: "a", content: "alpha", truncated: false }),
      expect.objectContaining({ materialId: "b", content: "bra", truncated: true }),
    ]);
    expect(selected.truncated).toBe(true);
  });

  it("skips whitespace-only sources without changing later ids", () => {
    const selected = selectCourseSourcesForGeneration(
      [source("a", 1, "   "), source("b", 1, "bravo")],
      1_000,
      () => 0,
    );

    expect(selected.sources).toEqual([
      expect.objectContaining({ materialId: "b", sourceId: "S0002", content: "bravo" }),
    ]);
  });

  it("normalizes CRLF, trims, and preserves indentation", () => {
    const selected = selectCourseSourcesForGeneration(
      [source("a", 1, "if ready:\r\n\tstart()\r\n")],
      100,
      () => 0,
    );

    expect(selected.sources[0]?.content).toBe("if ready:\n\tstart()");
  });

  it("stops at a zero budget", () => {
    const selected = selectCourseSourcesForGeneration([source("a", 1, "alpha")], 0, () => 0);
    expect(selected.sources).toEqual([]);
    expect(selected.truncated).toBe(true);
  });
});
