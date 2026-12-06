/**
 * Deterministic physics helpers. Everything here is pure and bounded so a
 * model can never supply a computed answer: it supplies the expression,
 * vector, or operation, and the app computes the result.
 */

import {
  CheckVariableError,
  normalizeCheckVariableName,
  normalizeCheckVariables,
} from "@/lib/math/check-variables";
import {
  DimensionError,
  dimensionOfNode,
  dimensionsEqual,
  formatDimension,
  parseUnitDimension,
  type Dimension,
} from "@/lib/math/dimension";
import { EQUATION_CHECK_TOLERANCE } from "@/lib/math/equation-check";
import {
  evaluateExpressionNode,
  ExpressionError,
  parseExpressionTree,
  type ExpressionNode,
  type ParsedExpression,
} from "@/lib/math/expression";
import {
  MAX_VECTOR_DIMENSION,
  type DimensionAnalysis,
  type DimensionCheckInput,
  type DimensionCheckResult,
  type PhysicsResult,
  type PhysicsVectorInput,
  type VectorMathInput,
  type VectorOperation,
  type VectorResult,
} from "@/lib/subjects/physics/contract";

/**
 * Reuse the numeric equation check's tolerance so two "verified" results in the
 * same answer can never disagree. The model cannot widen it.
 */
export const DIMENSION_CHECK_RELATIVE_TOLERANCE = EQUATION_CHECK_TOLERANCE;

export class PhysicsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PhysicsError";
  }
}

/**
 * Reuse the equation check's variable rule rather than a second copy, so both
 * checks agree on name normalization, the variable cap, and reserved names.
 */
function normalizeAssignments(variables: Readonly<Record<string, number>>): {
  values: Record<string, number>;
  names: string[];
} {
  try {
    const { values, names } = normalizeCheckVariables(variables);
    return { values, names };
  } catch (error) {
    if (error instanceof CheckVariableError) throw new PhysicsError(error.message);
    throw error;
  }
}

const DEGREES_PER_RADIAN = 180 / Math.PI;
const RADIANS_PER_DEGREE = Math.PI / 180;

function assertFinite(value: number, label: string): number {
  if (!Number.isFinite(value)) {
    throw new PhysicsError(`${label} is not a finite number.`);
  }
  return value;
}

/** Normalize an angle to (-180, 180] degrees without changing its direction. */
export function normalizeDegrees(degrees: number): number {
  let normalized = degrees % 360;
  if (normalized > 180) normalized -= 360;
  if (normalized <= -180) normalized += 360;
  // Avoid returning -180 for an angle that normalizes to a half turn.
  if (Object.is(normalized, -180)) return 180;
  return normalized;
}

export function degreesToRadians(degrees: number): number {
  return degrees * RADIANS_PER_DEGREE;
}

export function radiansToDegrees(radians: number): number {
  return radians * DEGREES_PER_RADIAN;
}

function magnitude(components: readonly number[]): number {
  return Math.hypot(...components);
}

/**
 * The angle from the positive first axis toward the second axis, in degrees.
 * In 3D this is the azimuth in the plane of the first two components; the
 * result also carries the magnitude so the vector is fully described.
 */
function angleFromComponents(components: readonly number[]): number {
  const [first, second] = components;
  if (first === undefined || second === undefined) return 0;
  if (first === 0 && second === 0) return 0;
  return normalizeDegrees(radiansToDegrees(Math.atan2(second, first)));
}

export function vectorFromInput(input: PhysicsVectorInput): { components: number[] } {
  if (input.kind === "magnitude_angle") {
    const magnitudeValue = assertFinite(input.magnitude ?? 0, "The magnitude");
    if (magnitudeValue < 0) throw new PhysicsError("The magnitude cannot be negative.");
    const angle = degreesToRadians(assertFinite(input.angleDegrees ?? 0, "The angle"));
    // The angle lies in the plane of the first two axes; 3D input keeps z = 0.
    const components = Array.from({ length: input.dimension }, (_, index) =>
      index === 0
        ? magnitudeValue * Math.cos(angle)
        : index === 1
          ? magnitudeValue * Math.sin(angle)
          : 0,
    );
    return { components };
  }

  const components = (input.components ?? []).map((value) => assertFinite(value, "A component"));
  if (components.length !== input.dimension) {
    throw new PhysicsError(`Give exactly ${input.dimension} components.`);
  }
  return { components };
}

function add(left: readonly number[], right: readonly number[]): number[] {
  return left.map((value, index) => value + (right[index] ?? 0));
}

function subtract(left: readonly number[], right: readonly number[]): number[] {
  return left.map((value, index) => value - (right[index] ?? 0));
}

function scale(components: readonly number[], factor: number): number[] {
  return components.map((value) => value * factor);
}

function dot(left: readonly number[], right: readonly number[]): number {
  return left.reduce((total, value, index) => total + value * (right[index] ?? 0), 0);
}

function cross(left: readonly number[], right: readonly number[]): number[] {
  if (left.length !== 3 || right.length !== 3) {
    throw new PhysicsError("The cross product needs two 3D vectors.");
  }
  const [ax, ay, az] = left as [number, number, number];
  const [bx, by, bz] = right as [number, number, number];
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function toResult(
  operation: VectorResult["operation"],
  components: number[],
  extras: Partial<
    Omit<
      VectorResult,
      "kind" | "version" | "operation" | "components" | "magnitude" | "angleDegrees" | "dimension"
    >
  > = {},
): VectorResult {
  assertVectorFinite(components);
  return {
    kind: "vector",
    version: 1,
    operation,
    dimension: components.length === 3 ? 3 : 2,
    components,
    magnitude: magnitude(components),
    angleDegrees: angleFromComponents(components),
    ...extras,
  };
}

function assertVectorFinite(components: readonly number[]): void {
  if (
    !Number.isFinite(magnitude(components)) ||
    components.some((value) => !Number.isFinite(value))
  ) {
    throw new PhysicsError("The vector result is outside the supported range.");
  }
}

/** Resolve a magnitude-angle or components input into one stored vector result. */
export function describeVector(input: PhysicsVectorInput): VectorResult {
  const { components } = vectorFromInput(input);
  return toResult("magnitude_angle", components);
}

function requireSecondVector(input: VectorMathInput): number[] {
  if (!input.b) throw new PhysicsError(`${input.operation} needs a second vector.`);
  const { components } = vectorFromInput(input.b);
  const { components: first } = vectorFromInput(input.a);
  if (first.length !== components.length) {
    throw new PhysicsError("Both vectors must have the same dimension.");
  }
  return components;
}

/**
 * Apply one vector operation and return the stored result. `dot` reports a
 * scalar alongside the two inputs; `cross` reports both the inputs and the
 * product. Every operation is computed here, never by the model.
 */
export function computeVectorOperation(input: VectorMathInput): VectorResult {
  const { components: a } = vectorFromInput(input.a);

  if (input.operation === "scale") {
    const result = scale(a, assertFinite(input.scalar ?? 0, "The scalar"));
    return toResult("scale", result, { componentsA: a, scalar: input.scalar });
  }

  const b = requireSecondVector(input);

  switch (input.operation) {
    case "add":
      return toResult("add", add(a, b), { componentsA: a, componentsB: b });
    case "subtract":
      return toResult("subtract", subtract(a, b), { componentsA: a, componentsB: b });
    case "dot": {
      const product = dot(a, b);
      assertFinite(product, "The dot product");
      // Keep the inputs visible but store the scalar as the result of record.
      const base = toResult("dot", a, { componentsA: a, componentsB: b, dot: product });
      return base;
    }
    case "cross": {
      if (a.length !== 3) throw new PhysicsError("The cross product needs two 3D vectors.");
      const product = cross(a, b);
      return toResult("cross", product, { componentsA: a, componentsB: b, cross: product });
    }
    default:
      throw new PhysicsError("Unsupported vector operation.");
  }
}

/**
 * Check that two expressions are numerically equal at the substituted values.
 * This mirrors the numeric equation check: it never proves a symbolic
 * identity or a dimensional analysis, only the equality at those values.
 */
export function checkDimension(input: DimensionCheckInput): DimensionCheckResult {
  const { values, names } = normalizeAssignments(input.variables);

  // Parse once, then evaluate both the numeric values and the dimensions from
  // the same trees. Two parses could disagree if the input were reinterpreted.
  const left = parsePhysicsExpression(input.left, names);
  const right = parsePhysicsExpression(input.right, names);
  const leftValue = evaluatePhysicsExpression(left, values, "The left side");
  const rightValue = evaluatePhysicsExpression(right, values, "The right side");

  const rawDifference = leftValue - rightValue;
  // True relative tolerance with no implicit absolute allowance, matching the
  // numeric equation check. A zero target accepts only an exact zero result.
  const scale = Math.max(Math.abs(leftValue), Math.abs(rightValue));
  // Same predicate as the numeric equation check: zero against zero passes,
  // and a non-finite difference or scale fails closed.
  const verified =
    Number.isFinite(rawDifference) &&
    Number.isFinite(scale) &&
    Math.abs(rawDifference) <= DIMENSION_CHECK_RELATIVE_TOLERANCE * scale;
  const relativeDifference =
    scale === 0
      ? rawDifference === 0
        ? 0
        : Number.MAX_VALUE
      : Math.min(Math.abs(rawDifference) / scale, Number.MAX_VALUE);

  return {
    kind: "dimension_check",
    version: 1,
    left: left.source,
    right: right.source,
    leftValue: Object.is(leftValue, -0) ? 0 : leftValue,
    rightValue: Object.is(rightValue, -0) ? 0 : rightValue,
    relativeDifference: Object.is(relativeDifference, -0) ? 0 : relativeDifference,
    variables: values,
    verified,
    dimensionAnalysis: analyzeDimensions(input, values, left.root, right.root),
  };
}

/**
 * Reduce both sides to base dimensions when the caller supplied a unit for
 * every variable. Returns null for a numeric-only check so the stored result
 * never claims a dimensional verdict it did not compute.
 *
 * A unit mismatch is not an error: the caller asked whether the relation holds,
 * and "the sides have different dimensions" is a useful answer. Unknown units
 * and malformed unit strings are errors, because guessing would be dishonest.
 */
function analyzeDimensions(
  input: DimensionCheckInput,
  values: Readonly<Record<string, number>>,
  leftRoot: ExpressionNode,
  rightRoot: ExpressionNode,
): DimensionAnalysis | null {
  if (Object.keys(input.units).length === 0) return null;

  const resolvedUnits: Record<string, string> = {};
  const variableDimensions = new Map<string, Dimension>();
  const seen = new Set<string>();

  for (const [rawName, rawUnit] of Object.entries(input.units)) {
    let name: string;
    try {
      name = normalizeCheckVariableName(rawName);
    } catch (error) {
      if (error instanceof CheckVariableError) throw new PhysicsError(error.message);
      throw error;
    }
    if (seen.has(name)) {
      throw new PhysicsError(`Two units were supplied for ${name}.`);
    }
    seen.add(name);

    try {
      resolvedUnits[name] = rawUnit.trim();
      variableDimensions.set(name, parseUnitDimension(rawUnit));
    } catch (error) {
      if (error instanceof DimensionError) {
        throw new PhysicsError(`The unit for ${name}: ${error.message}`);
      }
      throw error;
    }
  }

  // A partial map would compare only the terms that happen to have units, so
  // require a unit for every substituted value. The tool schema enforces this
  // too, but direct callers do not pass through it.
  const missing = Object.keys(values).filter((name) => !variableDimensions.has(name));
  if (missing.length > 0) {
    throw new PhysicsError(
      `Supply a unit for every variable; missing ${missing.join(", ")}. Omit units entirely for a numeric-only check.`,
    );
  }

  let leftDimension: Dimension;
  let rightDimension: Dimension;
  try {
    leftDimension = dimensionOfNode(leftRoot, variableDimensions);
    rightDimension = dimensionOfNode(rightRoot, variableDimensions);
  } catch (error) {
    if (error instanceof DimensionError) {
      throw new PhysicsError(`The dimensions could not be checked: ${error.message}`);
    }
    throw error;
  }

  return {
    left: formatDimension(leftDimension),
    right: formatDimension(rightDimension),
    consistent: dimensionsEqual(leftDimension, rightDimension),
    units: resolvedUnits,
  };
}

type ParsedPhysicsExpression = ParsedExpression & {
  evaluate: (values: Readonly<Record<string, number>>) => number;
};

function parsePhysicsExpression(
  source: string,
  variables: readonly string[],
): ParsedPhysicsExpression {
  try {
    // Declare the substituted names, falling back to `x` for a constant check.
    const parsed = parseExpressionTree(source, {
      variables: variables.length > 0 ? variables : ["x"],
    });
    return {
      ...parsed,
      evaluate: (values) => evaluateExpressionNode(parsed.root, values),
    };
  } catch (error) {
    if (error instanceof ExpressionError) {
      throw new PhysicsError(`The expression could not be evaluated: ${error.message}`);
    }
    throw error;
  }
}

function evaluatePhysicsExpression(
  expression: ParsedPhysicsExpression,
  values: Readonly<Record<string, number>>,
  label: string,
): number {
  try {
    return assertFinite(expression.evaluate(values), label);
  } catch (error) {
    if (error instanceof ExpressionError) {
      throw new PhysicsError(`${label}: ${error.message}`);
    }
    throw error;
  }
}

/** Convenience for tests and callers that need the stored result union. */
export function toPhysicsResult(result: VectorResult | DimensionCheckResult): PhysicsResult {
  return result;
}

export function assertVectorDimension(value: number): void {
  if (!Number.isInteger(value) || value < 2 || value > MAX_VECTOR_DIMENSION) {
    throw new PhysicsError(`Vectors must have 2 to ${MAX_VECTOR_DIMENSION} dimensions.`);
  }
}

export type { VectorOperation };
