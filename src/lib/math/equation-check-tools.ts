import "server-only";

import { tool } from "ai";

import {
  createEquationCheck,
  equationCheckInputSchema,
  EquationCheckError,
  MAX_EQUATION_CHECKS_PER_MESSAGE,
  type EquationCheck,
} from "@/lib/math/equation-check";

const EQUATION_CHECK_TOOL_DESCRIPTION = [
  "Numerically check an equation by substituting finite values for its variables.",
  'Set left and right to plain ASCII expressions, not LaTeX, and variables to an object such as {"x": 2}.',
  "Use an empty object for a constant arithmetic check.",
  "Use this before telling the learner that a calculation or proposed solution is correct.",
  "A verified result means the two sides were equal at those values only; it does not prove an identity, that a solution is unique, or that a derivation is valid.",
  "If the check fails, correct the result instead of presenting it as correct. Call at most four times per answer.",
].join(" ");

export type EquationCheckToolOptions = {
  onCheckCreated?: (check: EquationCheck) => void;
};

/**
 * Create the numeric equation-check tool. The app evaluates both sides with the
 * restricted expression parser, never with `eval` or model arithmetic. Failures
 * become safe tool results so a bad expression cannot break the stream.
 */
export function createEquationCheckTools(options: EquationCheckToolOptions = {}) {
  let attempted = 0;

  return {
    check_equation: tool({
      description: EQUATION_CHECK_TOOL_DESCRIPTION,
      inputSchema: equationCheckInputSchema,
      execute: async (input) => {
        if (attempted >= MAX_EQUATION_CHECKS_PER_MESSAGE) {
          return {
            error: `At most ${MAX_EQUATION_CHECKS_PER_MESSAGE} numeric checks can be attempted in one answer.`,
          };
        }

        // Count every attempt, including invalid expressions. Otherwise a model
        // could keep retrying bad calls and still spend the full successful
        // check allowance afterwards.
        attempted += 1;

        try {
          const check = createEquationCheck(input);
          options.onCheckCreated?.(check);
          return { check };
        } catch (error) {
          if (error instanceof EquationCheckError) {
            return { error: error.message };
          }

          console.error(
            "[math] failed to check equation",
            error instanceof Error ? error.name : "unknown error",
          );
          return {
            error:
              "The equation could not be checked. Use plain ASCII expressions and finite values.",
          };
        }
      },
    }),
  };
}
