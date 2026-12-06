/**
 * Shared variable normalization for deterministic checks.
 *
 * Both the numeric equation check and the physics dimension check accept a
 * record of finite substitutions. They must apply exactly one rule for names,
 * limits, and duplicate handling, or two "verified" results in the same answer
 * could disagree about which values were actually substituted.
 */

import { isReservedVariableName, MAX_EXPRESSION_VARIABLES } from "@/lib/math/expression";

export const MAX_CHECK_VARIABLE_NAME_LENGTH = 32;
export const MAX_CHECK_VARIABLES = MAX_EXPRESSION_VARIABLES;

const RESERVED_OBJECT_NAMES = new Set(["__proto__", "constructor", "prototype"]);

export class CheckVariableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CheckVariableError";
  }
}

export type NormalizedAssignment = { name: string; value: number };

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

/**
 * Normalize one variable name and reject every name the checks cannot use.
 * Exported so the physics unit map is keyed by exactly the same rule as the
 * substituted values instead of a second copy of this logic.
 */
export function normalizeCheckVariableName(rawName: string): string {
  const name = rawName.trim().toLowerCase();
  if (name.length === 0) {
    throw new CheckVariableError("Variable names cannot be empty.");
  }
  if (name.length > MAX_CHECK_VARIABLE_NAME_LENGTH) {
    throw new CheckVariableError(
      `Variable names can use at most ${MAX_CHECK_VARIABLE_NAME_LENGTH} characters.`,
    );
  }
  if (RESERVED_OBJECT_NAMES.has(name)) {
    throw new CheckVariableError(`Variable name "${name}" is reserved.`);
  }
  if (isReservedVariableName(name)) {
    throw new CheckVariableError(
      `Variable name "${name}" is reserved by a function or constant. Use a different name.`,
    );
  }
  return name;
}

/**
 * Normalize a variable record into sorted assignments. Names are trimmed,
 * lowercased, reserved names rejected, duplicates rejected, and the count and
 * length limits enforced. Returns `name -> value` in the same order so callers
 * can build an evaluation record directly.
 */
export function normalizeCheckVariables(variables: Readonly<Record<string, number>>): {
  assignments: NormalizedAssignment[];
  values: Record<string, number>;
  names: string[];
} {
  const entries = Object.entries(variables);
  if (entries.length > MAX_CHECK_VARIABLES) {
    throw new CheckVariableError(`At most ${MAX_CHECK_VARIABLES} variables are supported.`);
  }

  const seen = new Set<string>();
  const assignments: NormalizedAssignment[] = [];

  for (const [rawName, value] of entries) {
    if (!Number.isFinite(value)) {
      throw new CheckVariableError("Variable values must be finite numbers.");
    }

    const name = normalizeCheckVariableName(rawName);
    if (seen.has(name)) {
      throw new CheckVariableError(`Duplicate variable name: ${name}.`);
    }

    seen.add(name);
    assignments.push({ name, value: normalizeZero(value) });
  }

  // Keep stored output independent of object key order.
  assignments.sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));

  const names = assignments.map((assignment) => assignment.name);
  const values = Object.fromEntries(
    assignments.map((assignment) => [assignment.name, assignment.value]),
  );
  return { assignments, values, names };
}
