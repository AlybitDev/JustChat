import "server-only";

import { tool } from "ai";

import {
  MAX_STEP_ATTEMPTS,
  MAX_STEPS_PER_EXPLANATION,
  stepExplanationInputSchema,
  type StepExplanation,
} from "@/lib/math/step-contract";
import { createStepExplanation, StepExplanationError } from "@/lib/math/steps";

const STEP_EXPLANATION_TOOL_DESCRIPTION = [
  "Create an app-checked step-by-step explanation for a math derivation.",
  "Pass every step at once, in order. Each step has a short label and a before/after algebraic rewrite.",
  "The app substitutes the supplied finite values and checks that the before and after expressions agree.",
  'Use plain ASCII expressions, not LaTeX, and variables such as {"x": 2}. Use {} for constant arithmetic.',
  `A step is verified only at those values; it is not a symbolic proof for every value or of the whole derivation.`,
  "If a step fails, leave it visible as unverified and explain the issue in prose instead of presenting it as verified.",
  `Call at most once per answer with up to ${MAX_STEPS_PER_EXPLANATION} steps. A malformed call can be retried once.`,
].join(" ");

export type StepExplanationToolOptions = {
  onExplanationCreated?: (explanation: StepExplanation) => void;
};

/**
 * Create the deterministic step-explanation tool. Invalid expressions become
 * safe tool results. The app allows one saved explanation and one retry so a
 * malformed call cannot consume the whole answer or produce duplicate cards.
 */
export function createStepExplanationTools(options: StepExplanationToolOptions = {}) {
  let attempts = 0;
  let created = false;

  return {
    explain_steps: tool({
      description: STEP_EXPLANATION_TOOL_DESCRIPTION,
      inputSchema: stepExplanationInputSchema,
      execute: async (input) => {
        if (created) {
          return {
            error:
              "A step explanation is already saved for this answer. Do not call explain_steps again; refer to the saved card instead.",
          };
        }

        if (attempts >= MAX_STEP_ATTEMPTS) {
          return {
            error: `At most ${MAX_STEP_ATTEMPTS} step-explanation attempts are allowed in one answer.`,
          };
        }

        // Count malformed attempts so a model cannot retry bad expressions
        // indefinitely. One retry is available for a corrected call.
        attempts += 1;

        try {
          const explanation = createStepExplanation(input);
          created = true;
          options.onExplanationCreated?.(explanation);
          return { explanation };
        } catch (error) {
          if (error instanceof StepExplanationError) {
            return { error: error.message };
          }

          console.error(
            "[math] failed to check step explanation",
            error instanceof Error ? error.name : "unknown error",
          );
          return {
            error:
              "The steps could not be checked. Use plain ASCII expressions and finite substituted values.",
          };
        }
      },
    }),
  };
}
