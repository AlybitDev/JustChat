import { describe, expect, it } from "vitest";

import { getGenerationMaterialCharBudget } from "./generation-limits";

describe("getGenerationMaterialCharBudget", () => {
  it("reserves prompt overhead before converting to characters", () => {
    expect(getGenerationMaterialCharBudget(1_768)).toBe(4_000);
  });

  it("never goes negative", () => {
    expect(getGenerationMaterialCharBudget(100)).toBe(0);
  });
});
