import { describe, expect, it } from "vitest";

import { selectMaterialPagesForGeneration } from "./generation-context";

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
      16,
    );

    expect(selected.pages).toEqual([
      { pageNumber: 1, content: "alpha", truncated: false },
      { pageNumber: 2, content: "beta beta", truncated: true },
    ]);
    expect(selected.truncated).toBe(true);
  });

  it("reports truncation when later pages do not fit", () => {
    const selected = selectMaterialPagesForGeneration(
      [
        { pageNumber: 1, content: "alpha" },
        { pageNumber: 2, content: "beta" },
      ],
      5,
    );

    expect(selected.pages).toHaveLength(1);
    expect(selected.truncated).toBe(true);
  });

  it("skips blank pages and handles a zero budget", () => {
    const blank = selectMaterialPagesForGeneration([{ pageNumber: 1, content: "   " }], 10);
    expect(blank.pages).toEqual([]);

    const zero = selectMaterialPagesForGeneration([{ pageNumber: 1, content: "alpha" }], 0);
    expect(zero.pages).toEqual([]);
    expect(zero.truncated).toBe(true);
  });
});
