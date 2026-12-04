/**
 * Context budget shared by the deterministic math tools. Plots and numeric
 * equation checks are enabled together because both return small structured
 * results and neither reads private course material.
 */

/** Context budget reserved for math tool calls, results, and prompt overhead. */
export const MATH_TOOL_CONTEXT_RESERVE_TOKENS = 3_000;

/** Do not enable math tools below this base context; there is no useful headroom. */
export const MATH_TOOL_MIN_CONTEXT_TOKENS = 4_000;

/** Keep this much room for the current turn before reserving math tool space. */
export const MATH_TOOL_HISTORY_FLOOR_TOKENS = 2_048;

/**
 * Model steps allowed when both math tools are available: four plots, four
 * numeric checks, a final answer, and one step of headroom.
 */
export const MAX_MATH_TOOL_STEPS = 10;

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
