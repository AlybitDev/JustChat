/**
 * Deterministic numeric equation checks.
 *
 * The model supplies plain ASCII expressions and finite values to substitute.
 * The app compiles both sides with the restricted expression evaluator and
 * compares the results itself. A verified check covers only the substituted
 * values: it is not a symbolic proof, a uniqueness check, or a CAS.
 */

import { z } from "zod";

import {
  compileExpression,
  ExpressionError,
  MAX_EXPRESSION_VARIABLES,
  type CompiledExpression,
} from "@/lib/math/expression";

export const EQUATION_CHECK_VERSION = 1;
export const MAX_EQUATION_CHECKS_PER_MESSAGE = 4;
export const MAX_EQUATION_EXPRESSION_LENGTH = 300;
export const MAX_EQUATION_VARIABLE_NAME_LENGTH = 32;
export const MAX_EQUATION_VARIABLES = MAX_EXPRESSION_VARIABLES;

/**
 * Fixed relative tolerance. The model cannot widen it to turn a wrong result
 * into a verified one.
 */
export const EQUATION_CHECK_TOLERANCE = 1e-9;

const RESERVED_OBJECT_NAMES = new Set(["__proto__", "constructor", "prototype"]);

export const equationCheckAssignmentSchema = z
  .object({
    name: z.string().min(1).max(MAX_EQUATION_VARIABLE_NAME_LENGTH),
    value: z.number().finite(),
  })
  .strict();

export const equationCheckSchema = z
  .object({
    version: z.literal(EQUATION_CHECK_VERSION),
    left: z.string().min(1).max(MAX_EQUATION_EXPRESSION_LENGTH),
    right: z.string().min(1).max(MAX_EQUATION_EXPRESSION_LENGTH),
    values: z.array(equationCheckAssignmentSchema).max(MAX_EQUATION_VARIABLES),
    leftValue: z.number().finite(),
    rightValue: z.number().finite(),
    difference: z.number().finite(),
    tolerance: z.number().finite().positive(),
    verified: z.boolean(),
  })
  .strict();

export const messageEquationChecksSchema = z
  .array(equationCheckSchema)
  .max(MAX_EQUATION_CHECKS_PER_MESSAGE);

export type EquationCheckAssignment = z.infer<typeof equationCheckAssignmentSchema>;
export type EquationCheck = z.infer<typeof equationCheckSchema>;

export const equationCheckInputSchema = z.object({
  left: z
    .string()
    .trim()
    .min(1)
    .max(MAX_EQUATION_EXPRESSION_LENGTH)
    .describe("Left side of the equation as a plain ASCII expression, not LaTeX"),
  right: z
    .string()
    .trim()
    .min(1)
    .max(MAX_EQUATION_EXPRESSION_LENGTH)
    .describe("Right side of the equation as a plain ASCII expression, not LaTeX"),
  variables: z
    .record(z.string(), z.number().finite())
    .default({})
    .describe(
      'Values to substitute, for example {"x": 2, "y": -1}. Use {} for a constant arithmetic check',
    ),
});

export type EquationCheckInput = z.infer<typeof equationCheckInputSchema>;

export class EquationCheckError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EquationCheckError";
  }
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function normalizeAssignments(
  variables: Readonly<Record<string, number>>,
): EquationCheckAssignment[] {
  const entries = Object.entries(variables);
  if (entries.length > MAX_EQUATION_VARIABLES) {
    throw new EquationCheckError(`At most ${MAX_EQUATION_VARIABLES} variables are supported.`);
  }

  const seen = new Set<string>();
  const assignments: EquationCheckAssignment[] = [];

  for (const [rawName, value] of entries) {
    if (!Number.isFinite(value)) {
      throw new EquationCheckError("Variable values must be finite numbers.");
    }

    const name = rawName.trim().toLowerCase();
    if (name.length > MAX_EQUATION_VARIABLE_NAME_LENGTH) {
      throw new EquationCheckError(
        `Variable names can use at most ${MAX_EQUATION_VARIABLE_NAME_LENGTH} characters.`,
      );
    }
    if (RESERVED_OBJECT_NAMES.has(name)) {
      throw new EquationCheckError(`Variable name "${name}" is reserved.`);
    }
    if (seen.has(name)) {
      throw new EquationCheckError(`Duplicate variable name: ${name}.`);
    }

    seen.add(name);
    assignments.push({ name, value: normalizeZero(value) });
  }

  // Keep stored output independent of object key order.
  assignments.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
  return assignments;
}

function compileSide(
  source: string,
  label: string,
  variables: readonly string[],
): CompiledExpression {
  try {
    return compileExpression(source, { variables });
  } catch (error) {
    if (error instanceof ExpressionError) {
      throw new EquationCheckError(`${label}: ${error.message}`);
    }
    throw error;
  }
}

function evaluateSide(
  expression: CompiledExpression,
  values: Record<string, number>,
  label: string,
) {
  try {
    return expression.evaluate(values);
  } catch (error) {
    if (error instanceof ExpressionError) {
      throw new EquationCheckError(`${label}: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Validate and evaluate one equation at the supplied values. Throws
 * `EquationCheckError` for invalid syntax, missing variables, non-finite
 * results, and limit violations.
 */
export function createEquationCheck(input: EquationCheckInput): EquationCheck {
  const left = input.left.trim();
  const right = input.right.trim();

  if (left.length === 0 || right.length === 0) {
    throw new EquationCheckError("Enter both sides of the equation.");
  }
  if (
    left.length > MAX_EQUATION_EXPRESSION_LENGTH ||
    right.length > MAX_EQUATION_EXPRESSION_LENGTH
  ) {
    throw new EquationCheckError(
      `Each side can use at most ${MAX_EQUATION_EXPRESSION_LENGTH} characters.`,
    );
  }

  const assignments = normalizeAssignments(input.variables ?? {});
  const variableNames = assignments.map((assignment) => assignment.name);
  const values = Object.fromEntries(
    assignments.map((assignment) => [assignment.name, assignment.value]),
  );

  const leftValue = evaluateSide(
    compileSide(left, "The left side", variableNames),
    values,
    "The left side",
  );
  const rightValue = evaluateSide(
    compileSide(right, "The right side", variableNames),
    values,
    "The right side",
  );

  const rawDifference = leftValue - rightValue;
  // True relative tolerance: a zero target accepts only an exact zero result,
  // and small values are not compared with an implicit absolute allowance.
  const scale = Math.max(Math.abs(leftValue), Math.abs(rightValue));
  const verified =
    Number.isFinite(rawDifference) && Math.abs(rawDifference) <= EQUATION_CHECK_TOLERANCE * scale;
  // Finite inputs can still overflow when subtracted, for example 1e308 and
  // -1e308. Clamp the stored difference so the message metadata stays valid.
  const difference = Number.isFinite(rawDifference)
    ? normalizeZero(rawDifference)
    : leftValue > rightValue
      ? Number.MAX_VALUE
      : -Number.MAX_VALUE;

  return equationCheckSchema.parse({
    version: EQUATION_CHECK_VERSION,
    left,
    right,
    values: assignments,
    leftValue: normalizeZero(leftValue),
    rightValue: normalizeZero(rightValue),
    difference,
    tolerance: EQUATION_CHECK_TOLERANCE,
    verified,
  });
}
