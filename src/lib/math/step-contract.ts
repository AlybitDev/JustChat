/**
 * Shared step-explanation contract: limits, input schemas, and stored result
 * schemas. This module intentionally has no evaluator dependency so client
 * code can validate persisted results without bundling the math parser.
 */

import { z } from "zod";

import { hasStorableUnicode } from "@/lib/storable-text";

const UNSTORABLE_STEP_TEXT_MESSAGE = "Step text contains an unsupported character.";

export const STEP_EXPLANATION_VERSION = 1;

/** One saved explanation per answer keeps the card focused and bounded. */
export const MAX_STEP_EXPLANATIONS_PER_MESSAGE = 1;

/** A malformed call can be corrected once without allowing retry loops. */
export const MAX_STEP_ATTEMPTS = 2;

export const MAX_STEPS_PER_EXPLANATION = 8;
export const MAX_STEP_TITLE_LENGTH = 120;
export const MAX_STEP_LABEL_LENGTH = 120;
export const MAX_STEP_EXPRESSION_LENGTH = 300;
export const MAX_STEP_VARIABLES = 4;
export const MAX_STEP_VARIABLE_NAME_LENGTH = 32;

export const stepVariableAssignmentSchema = z
  .object({
    name: z
      .string()
      .min(1)
      .max(MAX_STEP_VARIABLE_NAME_LENGTH)
      .refine(hasStorableUnicode, "Variable name contains an unsupported character"),
    value: z.number().finite(),
  })
  .strict();

export const stepRewriteInputSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1)
    .max(MAX_STEP_LABEL_LENGTH)
    .refine(hasStorableUnicode, UNSTORABLE_STEP_TEXT_MESSAGE)
    .describe("Short description of the rewrite, for example 'Factor the quadratic'"),
  before: z
    .string()
    .trim()
    .min(1)
    .max(MAX_STEP_EXPRESSION_LENGTH)
    .refine(hasStorableUnicode, UNSTORABLE_STEP_TEXT_MESSAGE)
    .describe("The expression before this step as plain ASCII, not LaTeX"),
  after: z
    .string()
    .trim()
    .min(1)
    .max(MAX_STEP_EXPRESSION_LENGTH)
    .refine(hasStorableUnicode, UNSTORABLE_STEP_TEXT_MESSAGE)
    .describe("The equivalent expression after this step as plain ASCII, not LaTeX"),
  variables: z
    .record(z.string(), z.number().finite())
    .default({})
    .describe('Finite values to substitute, for example {"x": 2}. Use {} for constant arithmetic'),
});

export const stepExplanationInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1)
      .max(MAX_STEP_TITLE_LENGTH)
      .refine(hasStorableUnicode, UNSTORABLE_STEP_TEXT_MESSAGE)
      .describe("Short title for the whole explanation, for example 'Solve the quadratic'"),
    steps: z.array(stepRewriteInputSchema).min(1).max(MAX_STEPS_PER_EXPLANATION),
  })
  .superRefine((explanation, context) => {
    explanation.steps.forEach((step, index) => {
      for (const name of Object.keys(step.variables)) {
        if (name.trim().length === 0) {
          context.addIssue({
            code: "custom",
            path: ["steps", index, "variables"],
            message: "Variable names cannot be empty.",
          });
        } else if (!hasStorableUnicode(name)) {
          context.addIssue({
            code: "custom",
            path: ["steps", index, "variables"],
            message: "Variable names contain an unsupported character.",
          });
        }
      }
    });
  });

export const stepCheckSchema = z
  .object({
    version: z.literal(STEP_EXPLANATION_VERSION),
    label: z
      .string()
      .min(1)
      .max(MAX_STEP_LABEL_LENGTH)
      .refine(hasStorableUnicode, UNSTORABLE_STEP_TEXT_MESSAGE),
    before: z
      .string()
      .min(1)
      .max(MAX_STEP_EXPRESSION_LENGTH)
      .refine(hasStorableUnicode, UNSTORABLE_STEP_TEXT_MESSAGE),
    after: z
      .string()
      .min(1)
      .max(MAX_STEP_EXPRESSION_LENGTH)
      .refine(hasStorableUnicode, UNSTORABLE_STEP_TEXT_MESSAGE),
    values: z.array(stepVariableAssignmentSchema).max(MAX_STEP_VARIABLES),
    beforeValue: z.number().finite(),
    afterValue: z.number().finite(),
    difference: z.number().finite(),
    tolerance: z.number().finite().positive(),
    verified: z.boolean(),
  })
  .strict();

export const stepExplanationSchema = z
  .object({
    version: z.literal(STEP_EXPLANATION_VERSION),
    title: z
      .string()
      .min(1)
      .max(MAX_STEP_TITLE_LENGTH)
      .refine(hasStorableUnicode, UNSTORABLE_STEP_TEXT_MESSAGE),
    steps: z.array(stepCheckSchema).min(1).max(MAX_STEPS_PER_EXPLANATION),
  })
  .strict();

export const messageStepExplanationsSchema = z
  .array(stepExplanationSchema)
  .max(MAX_STEP_EXPLANATIONS_PER_MESSAGE);

export type StepRewriteInput = z.infer<typeof stepRewriteInputSchema>;
export type StepExplanationInput = z.infer<typeof stepExplanationInputSchema>;
export type StepCheck = z.infer<typeof stepCheckSchema>;
export type StepExplanation = z.infer<typeof stepExplanationSchema>;
