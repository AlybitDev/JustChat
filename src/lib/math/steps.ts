/**
 * Deterministic step-by-step explanation checks.
 *
 * Each step is an algebraic rewrite (`before` -> `after`). The app compiles
 * both expressions with the restricted evaluator and compares their values at
 * the substitutions supplied by the model. A passing step covers only those
 * values: it is not a symbolic proof that the rewrite is valid for every
 * value, and it does not verify the rest of the derivation.
 */

import { createEquationCheck, EquationCheckError } from "@/lib/math/equation-check";
import {
  STEP_EXPLANATION_VERSION,
  stepExplanationInputSchema,
  stepExplanationSchema,
  type StepCheck,
  type StepExplanation,
  type StepExplanationInput,
  type StepRewriteInput,
} from "@/lib/math/step-contract";

export class StepExplanationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StepExplanationError";
  }
}

function createStepCheck(step: StepRewriteInput, index: number): StepCheck {
  try {
    const check = createEquationCheck({
      left: step.before,
      right: step.after,
      variables: step.variables,
    });

    return {
      version: STEP_EXPLANATION_VERSION,
      label: step.label,
      before: check.left,
      after: check.right,
      values: check.values,
      beforeValue: check.leftValue,
      afterValue: check.rightValue,
      difference: check.difference,
      tolerance: check.tolerance,
      verified: check.verified,
    };
  } catch (error) {
    if (error instanceof EquationCheckError) {
      throw new StepExplanationError(`Step ${index + 1}: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Validate and check one ordered explanation. Throws `StepExplanationError`
 * for invalid input or an invalid expression. A numerically disagreeing step
 * is a normal result with `verified: false`, not an error.
 */
export function createStepExplanation(input: StepExplanationInput): StepExplanation {
  const parsed = stepExplanationInputSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new StepExplanationError(issue?.message ?? "Check the explanation steps.");
  }

  const steps = parsed.data.steps.map(createStepCheck);

  return stepExplanationSchema.parse({
    version: STEP_EXPLANATION_VERSION,
    title: parsed.data.title,
    steps,
  });
}
