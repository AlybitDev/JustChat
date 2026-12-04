/**
 * Context budget shared by the deterministic math tools. Plots, numeric
 * equation checks, unit conversions, significant-figure helpers, and step
 * explanations are enabled together because they return small structured
 * results and none of them reads private course material.
 */

/** Context budget reserved for math tool calls, results, and prompt overhead. */
export const MATH_TOOL_CONTEXT_RESERVE_TOKENS = 3_000;

/** Do not enable math tools below this base context; there is no useful headroom. */
export const MATH_TOOL_MIN_CONTEXT_TOKENS = 4_000;

/** Keep this much room for the current turn before reserving math tool space. */
export const MATH_TOOL_HISTORY_FLOOR_TOKENS = 2_048;

/**
 * Step ceiling for a math-only tool loop. This is the pre-existing six-step
 * bound: a small number of tool calls plus the final answer and one buffer.
 * Numeric-check, unit-conversion, and step-explanation calls are separately
 * capped by their tools, so adding them does not raise the provider-step
 * ceiling.
 *
 * Do not add an earned-step allowance here: math tools intentionally share the
 * existing plot/material ceiling, and the per-tool call caps are the only
 * allowance that a successful check may consume.
 */
export const BASE_MATH_TOOL_MAX_STEPS = 6;

/**
 * Enable math tools only when the model window can spare a useful result
 * budget. Small windows keep their previous admission path instead of losing
 * headroom.
 */
export function getMathToolBudget(
  baseContextLimit: number,
  otherReserveTokens = 0,
): {
  enabled: boolean;
  reserveTokens: number;
} {
  if (!Number.isFinite(baseContextLimit) || baseContextLimit < MATH_TOOL_MIN_CONTEXT_TOKENS) {
    return { enabled: false, reserveTokens: 0 };
  }

  const historyHeadroom =
    baseContextLimit -
    (Number.isFinite(otherReserveTokens) ? Math.max(0, otherReserveTokens) : 0) -
    MATH_TOOL_HISTORY_FLOOR_TOKENS;
  if (historyHeadroom <= 0) {
    return { enabled: false, reserveTokens: 0 };
  }

  return {
    enabled: true,
    reserveTokens: Math.min(MATH_TOOL_CONTEXT_RESERVE_TOKENS, historyHeadroom),
  };
}
