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
 * Maximum steps for a math-only plot/check loop: four plots, four numeric
 * checks, a final answer, and one step of headroom. A math-only loop starts at
 * the pre-existing plot budget and earns the difference from successful checks.
 */
export const MAX_MATH_TOOL_STEPS = 10;

/** Pre-existing plot-only step budget: four plots, a final answer, and one buffer. */
export const BASE_MATH_TOOL_MAX_STEPS = 6;

/** Maximum steps for a material + plot + check loop. */
export const MAX_COMBINED_TOOL_STEPS = 17;

/**
 * A successful check can support a follow-up plot or another check. Plots
 * alone never raise the base budget because they had their own budget before
 * numeric checks existed.
 */
export const EXTRA_STEPS_PER_SUCCESSFUL_CHECK = 2;

export type ToolLoopStep = {
  toolResults: ReadonlyArray<{ toolName: string; output: unknown }>;
};

function isSuccessfulCheckResult(result: { toolName: string; output: unknown }): boolean {
  if (result.toolName !== "check_equation") return false;
  if (typeof result.output !== "object" || result.output === null) return false;
  return Object.hasOwn(result.output, "check");
}

function countSuccessfulChecks(steps: readonly ToolLoopStep[]): number {
  return steps.reduce(
    (count, step) => count + step.toolResults.filter(isSuccessfulCheckResult).length,
    0,
  );
}

/**
 * Bound a combined tool loop without granting a large provider allowance up
 * front. Material-only and plot-only replies keep their previous ceilings.
 * Each successful numeric check earns a follow-up step, capped by the relevant
 * tool-family budget. A safe error result never unlocks more.
 */
export function shouldStopToolLoop(
  steps: readonly ToolLoopStep[],
  materialSteps: number,
  mathSteps: number,
): boolean {
  if (materialSteps <= 0 && mathSteps <= 0) return true;

  const successfulChecks = countSuccessfulChecks(steps);
  const earnedExtra = successfulChecks * EXTRA_STEPS_PER_SUCCESSFUL_CHECK;

  if (materialSteps <= 0) {
    const baseSteps = Math.min(BASE_MATH_TOOL_MAX_STEPS, mathSteps);
    const maxExtraSteps = Math.max(0, mathSteps - baseSteps);
    return steps.length >= baseSteps + Math.min(earnedExtra, maxExtraSteps);
  }

  if (mathSteps <= 0) return steps.length >= materialSteps;

  const maxExtraSteps = Math.max(0, MAX_COMBINED_TOOL_STEPS - materialSteps);
  return steps.length >= materialSteps + Math.min(earnedExtra, maxExtraSteps);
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
