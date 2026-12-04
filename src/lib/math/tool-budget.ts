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

const MATH_TOOL_RESULT_KEYS: Readonly<Record<string, string>> = {
  plot_function: "plot",
  check_equation: "check",
};

export type ToolLoopStep = {
  toolResults: ReadonlyArray<{ toolName: string; output: unknown }>;
};

function isSuccessfulMathResult(result: { toolName: string; output: unknown }): boolean {
  const resultKey = MATH_TOOL_RESULT_KEYS[result.toolName];
  if (!resultKey || typeof result.output !== "object" || result.output === null) {
    return false;
  }
  return Object.hasOwn(result.output, resultKey);
}

/**
 * Bound a combined material/math tool loop without granting the larger math
 * budget to a reply that never completes a math tool call. Material-only work
 * stops at the material limit; once a math result succeeds, the combined
 * allowance opens. A safe error result does not unlock it.
 */
export function shouldStopToolLoop(
  steps: readonly ToolLoopStep[],
  materialSteps: number,
  mathSteps: number,
): boolean {
  if (materialSteps <= 0 && mathSteps <= 0) return true;
  if (materialSteps <= 0) return steps.length >= mathSteps;
  if (mathSteps <= 0) return steps.length >= materialSteps;

  const usedMath = steps.some((step) => step.toolResults.some(isSuccessfulMathResult));
  return steps.length >= (usedMath ? materialSteps + mathSteps - 1 : materialSteps);
}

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
