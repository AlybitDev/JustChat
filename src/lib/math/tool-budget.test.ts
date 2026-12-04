import { describe, expect, it } from "vitest";

import {
  getMathToolBudget,
  MATH_TOOL_CONTEXT_RESERVE_TOKENS,
  MATH_TOOL_HISTORY_FLOOR_TOKENS,
  MATH_TOOL_MIN_CONTEXT_TOKENS,
  MAX_MATH_TOOL_STEPS,
} from "./tool-budget";

describe("getMathToolBudget", () => {
  it("disables math tools when the context has no useful headroom", () => {
    expect(getMathToolBudget(MATH_TOOL_MIN_CONTEXT_TOKENS - 1)).toEqual({
      enabled: false,
      reserveTokens: 0,
    });
  });

  it("keeps the history floor on a small window", () => {
    expect(getMathToolBudget(MATH_TOOL_MIN_CONTEXT_TOKENS)).toEqual({
      enabled: true,
      reserveTokens: MATH_TOOL_MIN_CONTEXT_TOKENS - MATH_TOOL_HISTORY_FLOOR_TOKENS,
    });
  });

  it("caps the reserve on a large window", () => {
    expect(getMathToolBudget(100_000)).toEqual({
      enabled: true,
      reserveTokens: MATH_TOOL_CONTEXT_RESERVE_TOKENS,
    });
  });

  it("yields to an existing material reserve and keeps the history floor", () => {
    expect(getMathToolBudget(MATH_TOOL_MIN_CONTEXT_TOKENS, 2_000)).toEqual({
      enabled: false,
      reserveTokens: 0,
    });
    expect(getMathToolBudget(8_000, 2_000)).toEqual({
      enabled: true,
      reserveTokens: MATH_TOOL_CONTEXT_RESERVE_TOKENS,
    });
  });

  it("leaves room for four plots, four checks, and a final answer", () => {
    expect(MAX_MATH_TOOL_STEPS).toBeGreaterThan(8);
  });
});
