/**
 * Deterministic dimensional analysis over the fixed unit registry.
 *
 * The model supplies expressions and, optionally, a unit for each variable.
 * Nothing here trusts model arithmetic: units are resolved against the
 * registry, reduced to base dimensions with exact rational exponents, and
 * compared by the app. Angles are dimensionless in SI, matching the registry,
 * so `rad/s` reduces to `s^-1`.
 *
 * Limits are deliberate. Exponents stay small and rational, and a compound
 * unit string has a bounded token count so untrusted input cannot force
 * unbounded work.
 */

import {
  evaluateExpressionNode,
  ExpressionError,
  type ExpressionNode,
} from "@/lib/math/expression";
import { findUnitDimension, type UnitDimension } from "@/lib/math/units";

export const MAX_UNIT_EXPRESSION_LENGTH = 64;
export const MAX_UNIT_EXPRESSION_TOKENS = 32;
export const MAX_DIMENSION_EXPONENT = 64;

export class DimensionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DimensionError";
  }
}

type Fraction = {
  numerator: number;
  denominator: number;
};

export type BaseDimension = "mass" | "length" | "time" | "temperature";

const BASE_DIMENSIONS: readonly BaseDimension[] = ["mass", "length", "time", "temperature"];
const BASE_SYMBOLS: Readonly<Record<BaseDimension, string>> = {
  mass: "kg",
  length: "m",
  time: "s",
  temperature: "K",
};

function greatestCommonDivisor(left: number, right: number): number {
  let a = Math.abs(left);
  let b = Math.abs(right);
  while (b !== 0) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a === 0 ? 1 : a;
}

function fraction(numerator: number, denominator = 1): Fraction {
  if (!Number.isInteger(numerator) || !Number.isInteger(denominator) || denominator === 0) {
    throw new DimensionError("A dimension exponent is not a valid fraction.");
  }

  const sign = denominator < 0 ? -1 : 1;
  const divisor = greatestCommonDivisor(numerator, denominator);
  const reduced = {
    numerator: (sign * numerator) / divisor,
    denominator: Math.abs(denominator) / divisor,
  };

  // Bound the reduced exponent, so every construction path is covered: a unit
  // term, an exponent fraction, and arithmetic on exponents alike.
  if (
    Math.abs(reduced.numerator) > MAX_DIMENSION_EXPONENT ||
    reduced.denominator > MAX_DIMENSION_EXPONENT
  ) {
    throw new DimensionError(`Dimension exponents are limited to ${MAX_DIMENSION_EXPONENT}.`);
  }

  return reduced;
}

const ZERO = fraction(0);
const ONE = fraction(1);
const TWO = fraction(2);
const THREE = fraction(3);
const HALF = fraction(1, 2);
const THIRD = fraction(1, 3);

function addFractions(left: Fraction, right: Fraction): Fraction {
  return fraction(
    left.numerator * right.denominator + right.numerator * left.denominator,
    left.denominator * right.denominator,
  );
}

function subtractFractions(left: Fraction, right: Fraction): Fraction {
  return fraction(
    left.numerator * right.denominator - right.numerator * left.denominator,
    left.denominator * right.denominator,
  );
}

function multiplyFractions(left: Fraction, right: Fraction): Fraction {
  return fraction(left.numerator * right.numerator, left.denominator * right.denominator);
}

function isZeroFraction(value: Fraction): boolean {
  return value.numerator === 0;
}

function fractionsEqual(left: Fraction, right: Fraction): boolean {
  return left.numerator * right.denominator === right.numerator * left.denominator;
}

export type Dimension = Readonly<Record<BaseDimension, Fraction>>;

function makeDimension(exponents: Partial<Record<BaseDimension, Fraction>>): Dimension {
  return {
    mass: exponents.mass ?? ZERO,
    length: exponents.length ?? ZERO,
    time: exponents.time ?? ZERO,
    temperature: exponents.temperature ?? ZERO,
  };
}

export const DIMENSIONLESS: Dimension = makeDimension({});

export function isDimensionless(dimension: Dimension): boolean {
  return BASE_DIMENSIONS.every((base) => isZeroFraction(dimension[base]));
}

function scaleDimension(dimension: Dimension, exponent: Fraction): Dimension {
  return makeDimension({
    mass: multiplyFractions(dimension.mass, exponent),
    length: multiplyFractions(dimension.length, exponent),
    time: multiplyFractions(dimension.time, exponent),
    temperature: multiplyFractions(dimension.temperature, exponent),
  });
}

export function multiplyDimensions(left: Dimension, right: Dimension): Dimension {
  return makeDimension({
    mass: addFractions(left.mass, right.mass),
    length: addFractions(left.length, right.length),
    time: addFractions(left.time, right.time),
    temperature: addFractions(left.temperature, right.temperature),
  });
}

export function divideDimensions(left: Dimension, right: Dimension): Dimension {
  return makeDimension({
    mass: subtractFractions(left.mass, right.mass),
    length: subtractFractions(left.length, right.length),
    time: subtractFractions(left.time, right.time),
    temperature: subtractFractions(left.temperature, right.temperature),
  });
}

export function dimensionsEqual(left: Dimension, right: Dimension): boolean {
  return BASE_DIMENSIONS.every((base) => fractionsEqual(left[base], right[base]));
}

function superscript(value: number): string {
  const digits: Readonly<Record<string, string>> = {
    "0": "⁰",
    "1": "¹",
    "2": "²",
    "3": "³",
    "4": "⁴",
    "5": "⁵",
    "6": "⁶",
    "7": "⁷",
    "8": "⁸",
    "9": "⁹",
    "-": "⁻",
  };
  return String(value)
    .split("")
    .map((character) => digits[character] ?? character)
    .join("");
}

function exponentText(symbol: string, exponent: Fraction): string {
  if (exponent.denominator === 1 && exponent.numerator === 1) return symbol;
  if (exponent.denominator === 1) return `${symbol}${superscript(exponent.numerator)}`;
  return `${symbol}^(${exponent.numerator}/${exponent.denominator})`;
}

/**
 * Human-readable base dimensions such as `kg·m·s⁻²`, or `dimensionless`.
 * This is a display label for stored results, not a unit conversion.
 */
export function formatDimension(dimension: Dimension): string {
  const numerator: string[] = [];
  const denominator: string[] = [];

  for (const base of BASE_DIMENSIONS) {
    const exponent = dimension[base];
    if (isZeroFraction(exponent)) continue;
    const symbol = BASE_SYMBOLS[base];
    if (exponent.numerator > 0) {
      numerator.push(exponentText(symbol, exponent));
    } else {
      denominator.push(
        exponentText(symbol, {
          numerator: -exponent.numerator,
          denominator: exponent.denominator,
        }),
      );
    }
  }

  const top = numerator.length > 0 ? numerator.join("·") : "1";
  if (denominator.length === 0) {
    return numerator.length > 0 ? top : "dimensionless";
  }
  const bottom = denominator.length === 1 ? denominator[0] : `(${denominator.join("·")})`;
  return `${top}/${bottom}`;
}

/**
 * Base-dimension contribution of one registry dimension. The registry labels
 * derived dimensions such as force and energy; this table is the only place
 * that maps them onto base dimensions, so no second unit table can drift.
 */
const DIMENSION_BASES: Readonly<Record<UnitDimension, Dimension>> = {
  length: makeDimension({ length: ONE }),
  mass: makeDimension({ mass: ONE }),
  time: makeDimension({ time: ONE }),
  temperature: makeDimension({ temperature: ONE }),
  area: makeDimension({ length: TWO }),
  volume: makeDimension({ length: THREE }),
  speed: makeDimension({ length: ONE, time: fraction(-1) }),
  energy: makeDimension({ mass: ONE, length: TWO, time: fraction(-2) }),
  pressure: makeDimension({ mass: ONE, length: fraction(-1), time: fraction(-2) }),
  force: makeDimension({ mass: ONE, length: ONE, time: fraction(-2) }),
  power: makeDimension({ mass: ONE, length: TWO, time: fraction(-3) }),
  // Radians are dimensionless in SI, so `rad/s` reduces to `s^-1`.
  angle: DIMENSIONLESS,
  frequency: makeDimension({ time: fraction(-1) }),
};

function dimensionOfRegistryUnit(raw: string): Dimension | null {
  const label = findUnitDimension(raw);
  if (!label) return null;
  return DIMENSION_BASES[label];
}

type UnitToken =
  | { type: "name"; name: string }
  | { type: "number"; value: number }
  | { type: "operator"; operator: "*" | "/" | "^" | "-" }
  | { type: "left-paren" }
  | { type: "right-paren" }
  | { type: "end" };

const END: UnitToken = { type: "end" };

/**
 * Symbols that the registry does not support but that look like supported ones.
 * `C`, `c`, `F`, and `f` are SI coulomb and farad, not degrees Celsius or
 * Fahrenheit, and the registry folds case.
 */
const UNSUPPORTED_UNIT_SYMBOLS: ReadonlyMap<string, { symbol: string; name: string }> = new Map([
  ["c", { symbol: "C", name: "coulomb" }],
  ["f", { symbol: "F", name: "farad" }],
]);

function isUnitNameStart(character: string): boolean {
  return (
    (character >= "a" && character <= "z") ||
    (character >= "A" && character <= "Z") ||
    character === "µ" ||
    character === "μ" ||
    character === "°"
  );
}

function isUnitNamePart(character: string): boolean {
  return isUnitNameStart(character) || (character >= "0" && character <= "9") || character === "_";
}

/**
 * Tokenize a compound unit string. Whole multi-word registry names must be
 * resolved before this runs; spaces are separators here.
 */
function tokenizeUnitExpression(source: string): UnitToken[] {
  // Common typographic forms the model may emit.
  const normalized = source
    .replace(/[·⋅×]/g, "*")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/⁻¹/g, "^-1")
    .replace(/⁻²/g, "^-2")
    .replace(/⁻³/g, "^-3");

  const tokens: UnitToken[] = [];
  let index = 0;

  while (index < normalized.length) {
    const character = normalized[index];

    if (character === undefined) break;
    if (character === " " || character === "\t") {
      index += 1;
      continue;
    }
    if (character === "*" || character === "/" || character === "-") {
      tokens.push({ type: "operator", operator: character });
      index += 1;
      continue;
    }
    if (character === "^") {
      tokens.push({ type: "operator", operator: "^" });
      index += 1;
      continue;
    }
    if (character === "(") {
      tokens.push({ type: "left-paren" });
      index += 1;
      continue;
    }
    if (character === ")") {
      tokens.push({ type: "right-paren" });
      index += 1;
      continue;
    }
    if (character >= "0" && character <= "9") {
      let digits = "";
      while (index < normalized.length) {
        const digit = normalized[index];
        if (digit === undefined || digit < "0" || digit > "9") break;
        digits += digit;
        index += 1;
      }
      tokens.push({ type: "number", value: Number(digits) });
      continue;
    }
    if (isUnitNameStart(character)) {
      let name = "";
      while (index < normalized.length) {
        const part = normalized[index];
        if (part === undefined || !isUnitNamePart(part)) break;
        name += part;
        index += 1;
      }
      tokens.push({ type: "name", name });
      continue;
    }

    throw new DimensionError(`Unexpected character "${character}" in a unit.`);
  }

  if (tokens.length > MAX_UNIT_EXPRESSION_TOKENS) {
    throw new DimensionError(
      `A unit expression can use at most ${MAX_UNIT_EXPRESSION_TOKENS} tokens.`,
    );
  }

  tokens.push(END);
  return tokens;
}

type UnitParseState = {
  tokens: UnitToken[];
  index: number;
};

function peekUnit(state: UnitParseState): UnitToken {
  return state.tokens[state.index] ?? END;
}

function advanceUnit(state: UnitParseState): UnitToken {
  const token = peekUnit(state);
  if (token.type !== "end") state.index += 1;
  return token;
}

function parseUnitAtom(state: UnitParseState): Dimension {
  const token = advanceUnit(state);

  if (token.type === "left-paren") {
    const dimension = parseUnitMultiplyDivide(state);
    const closing = advanceUnit(state);
    if (closing.type !== "right-paren") {
      throw new DimensionError("Expected ')' in a unit expression.");
    }
    return dimension;
  }

  if (token.type === "number") {
    // A bare `1` is a dimensionless atom, so `1/s*m` is `m/s` by normal
    // left-to-right operator order. Any other leading number is not a unit.
    if (token.value === 1) return DIMENSIONLESS;
    throw new DimensionError("A unit expression cannot start with a number.");
  }

  if (token.type === "name") {
    const unsupported = UNSUPPORTED_UNIT_SYMBOLS.get(token.name.toLowerCase());
    if (unsupported) {
      throw new DimensionError(
        `"${unsupported.symbol}" means ${unsupported.name}, which this app does not model. Write "°C" or "°F" for temperature.`,
      );
    }
    const dimension = dimensionOfRegistryUnit(token.name);
    if (!dimension) {
      throw new DimensionError(
        `Unknown unit "${token.name}". Use a unit symbol or name from the supported unit list.`,
      );
    }
    return dimension;
  }

  throw new DimensionError("Expected a unit name in a unit expression.");
}

function parseUnitTerm(state: UnitParseState): Dimension {
  const base = parseUnitAtom(state);

  const next = peekUnit(state);
  if (next.type !== "operator" || next.operator !== "^") return base;
  advanceUnit(state);

  const token = advanceUnit(state);

  if (token.type === "number") {
    return scaleDimension(base, fraction(token.value));
  }

  if (token.type === "operator" && token.operator === "-") {
    const afterSign = advanceUnit(state);
    if (afterSign.type !== "number") {
      throw new DimensionError("Expected a number after '-' in a unit exponent.");
    }
    return scaleDimension(base, fraction(-afterSign.value));
  }

  if (token.type === "left-paren") {
    const exponent = parseUnitExponent(state);
    const closing = advanceUnit(state);
    if (closing.type !== "right-paren") {
      throw new DimensionError("Expected ')' after a unit exponent.");
    }
    return scaleDimension(base, exponent);
  }

  throw new DimensionError("Expected a number after '^' in a unit expression.");
}

function parseUnitExponent(state: UnitParseState): Fraction {
  let sign = 1;
  let token = advanceUnit(state);

  if (token.type === "operator" && token.operator === "-") {
    sign = -1;
    token = advanceUnit(state);
  }

  if (token.type !== "number" || !Number.isInteger(token.value)) {
    throw new DimensionError("Unit exponents must be whole numbers or simple fractions.");
  }

  const numerator = token.value;
  let denominator = 1;

  const next = peekUnit(state);
  if (next.type === "operator" && next.operator === "/") {
    advanceUnit(state);
    const denominatorToken = advanceUnit(state);
    if (denominatorToken.type !== "number" || denominatorToken.value === 0) {
      throw new DimensionError("A unit exponent fraction needs a non-zero denominator.");
    }
    denominator = denominatorToken.value;
  }

  if (Math.abs(numerator) > MAX_DIMENSION_EXPONENT) {
    throw new DimensionError(`Unit exponents are limited to ${MAX_DIMENSION_EXPONENT}.`);
  }

  return fraction(sign * numerator, denominator);
}

function startsUnitAtom(token: UnitToken): boolean {
  return token.type === "name" || token.type === "left-paren" || token.type === "number";
}

function parseUnitMultiplyDivide(state: UnitParseState): Dimension {
  let left = parseUnitTerm(state);

  for (;;) {
    const token = peekUnit(state);

    // Adjacent atoms mean multiplication: `kg m / s^2`.
    if (startsUnitAtom(token)) {
      left = multiplyDimensions(left, parseUnitTerm(state));
      continue;
    }

    if (token.type === "operator" && (token.operator === "*" || token.operator === "/")) {
      advanceUnit(state);
      const right = parseUnitTerm(state);
      left =
        token.operator === "*" ? multiplyDimensions(left, right) : divideDimensions(left, right);
      continue;
    }

    return left;
  }
}

/**
 * Parse one unit string such as `N`, `m/s^2`, `kg·m/s²`, or `J/(kg·K)` into
 * base dimensions. A registry name containing spaces is resolved whole before
 * the compound parser runs.
 */
export function parseUnitDimension(raw: string): Dimension {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new DimensionError("Enter a unit.");
  }
  if (trimmed.length > MAX_UNIT_EXPRESSION_LENGTH) {
    throw new DimensionError(`A unit can use at most ${MAX_UNIT_EXPRESSION_LENGTH} characters.`);
  }

  const registryDimension = dimensionOfRegistryUnit(trimmed);
  if (registryDimension) return registryDimension;

  return parseUnitDimensionWithoutReciprocal(trimmed);
}

function parseUnitDimensionWithoutReciprocal(trimmed: string): Dimension {
  const state: UnitParseState = { tokens: tokenizeUnitExpression(trimmed), index: 0 };
  const dimension = parseUnitMultiplyDivide(state);
  if (peekUnit(state).type !== "end") {
    throw new DimensionError(`Unexpected text in unit "${trimmed}".`);
  }
  return dimension;
}

/** Variable names referenced by an exponent, so a variable exponent is rejected. */
function collectExpressionVariables(node: ExpressionNode): Set<string> {
  const names = new Set<string>();

  function walk(current: ExpressionNode): void {
    switch (current.type) {
      case "number":
        return;
      case "variable":
        names.add(current.name);
        return;
      case "unary":
        walk(current.operand);
        return;
      case "binary":
        walk(current.left);
        walk(current.right);
        return;
      case "call":
        for (const argument of current.args) walk(argument);
        return;
    }
  }

  walk(node);
  return names;
}

function sameDimensionError(operation: string, left: Dimension, right: Dimension): DimensionError {
  return new DimensionError(
    `${operation} needs matching dimensions, but the operands are ${formatDimension(left)} and ${formatDimension(right)}.`,
  );
}

/**
 * Reduce one parsed expression to base dimensions. Throws `DimensionError`
 * when the expression is not dimensionally valid, for example adding metres to
 * seconds or taking `sin` of a length.
 */
export function dimensionOfNode(
  node: ExpressionNode,
  variableDimensions: ReadonlyMap<string, Dimension>,
): Dimension {
  switch (node.type) {
    case "number":
      return DIMENSIONLESS;

    case "variable": {
      const dimension = variableDimensions.get(node.name);
      if (!dimension) {
        throw new DimensionError(`No unit was supplied for ${node.name}.`);
      }
      return dimension;
    }

    case "unary":
      return dimensionOfNode(node.operand, variableDimensions);

    case "binary": {
      const left = dimensionOfNode(node.left, variableDimensions);
      const right = dimensionOfNode(node.right, variableDimensions);

      switch (node.operator) {
        case "+":
        case "-":
          if (!dimensionsEqual(left, right)) {
            throw sameDimensionError(
              node.operator === "+" ? "Addition" : "Subtraction",
              left,
              right,
            );
          }
          return left;
        case "*":
          return multiplyDimensions(left, right);
        case "/":
          return divideDimensions(left, right);
        case "^": {
          if (collectExpressionVariables(node.right).size > 0) {
            throw new DimensionError("A dimension exponent must be a constant, not a variable.");
          }
          if (!isDimensionless(right)) {
            throw new DimensionError("A dimension exponent cannot itself have a unit.");
          }
          const value = evaluateConstant(node.right);
          if (!Number.isFinite(value)) {
            throw new DimensionError("The dimension exponent is not a finite number.");
          }
          return scaleDimension(left, exponentToFraction(value));
        }
      }
    }

    case "call": {
      switch (node.name) {
        case "sin":
        case "cos":
        case "tan":
        case "sinh":
        case "cosh":
        case "tanh":
        case "exp":
        case "ln":
        case "log10":
        case "floor":
        case "ceil":
        case "round":
        case "sign": {
          const [argument] = node.args;
          if (!argument) throw new DimensionError(`${node.name} needs one argument.`);
          requireDimensionlessWith(argument, variableDimensions, node.name);
          return DIMENSIONLESS;
        }

        case "asin":
        case "acos":
        case "atan": {
          const [argument] = node.args;
          if (!argument) throw new DimensionError(`${node.name} needs one argument.`);
          requireDimensionlessWith(argument, variableDimensions, node.name);
          return DIMENSIONLESS;
        }

        case "sqrt":
        case "cbrt": {
          const [argument] = node.args;
          if (!argument) throw new DimensionError(`${node.name} needs one argument.`);
          const inner = dimensionOfNode(argument, variableDimensions);
          return scaleDimension(inner, node.name === "sqrt" ? HALF : THIRD);
        }

        case "abs": {
          const [argument] = node.args;
          if (!argument) throw new DimensionError("abs needs one argument.");
          return dimensionOfNode(argument, variableDimensions);
        }

        case "atan2": {
          const [first, second] = node.args;
          if (!first || !second) throw new DimensionError("atan2 needs two arguments.");
          const left = dimensionOfNode(first, variableDimensions);
          const right = dimensionOfNode(second, variableDimensions);
          if (!dimensionsEqual(left, right)) {
            throw new DimensionError(
              `atan2 needs matching dimensions, but the arguments are ${formatDimension(left)} and ${formatDimension(right)}.`,
            );
          }
          return DIMENSIONLESS;
        }

        case "min":
        case "max": {
          let result: Dimension | null = null;
          for (const argument of node.args) {
            const dimension = dimensionOfNode(argument, variableDimensions);
            if (result === null) {
              result = dimension;
              continue;
            }
            if (!dimensionsEqual(result, dimension)) {
              throw new DimensionError(
                `${node.name} needs matching dimensions, but the arguments are ${formatDimension(result)} and ${formatDimension(dimension)}.`,
              );
            }
          }
          return result ?? DIMENSIONLESS;
        }

        default:
          throw new DimensionError(`Unknown function in a dimension expression: ${node.name}.`);
      }
    }
  }
}

function requireDimensionlessWith(
  node: ExpressionNode,
  variableDimensions: ReadonlyMap<string, Dimension>,
  label: string,
): void {
  const dimension = dimensionOfNode(node, variableDimensions);
  if (!isDimensionless(dimension)) {
    throw new DimensionError(
      `${label} needs a dimensionless argument, but it has dimension ${formatDimension(dimension)}.`,
    );
  }
}

/** Evaluate an exponent that contains no variables. */
function evaluateConstant(node: ExpressionNode): number {
  try {
    return evaluateExpressionNode(node, {});
  } catch (error) {
    if (error instanceof ExpressionError) {
      throw new DimensionError(`The dimension exponent could not be evaluated: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Convert a numeric exponent to a small rational. School physics uses whole
 * numbers and simple roots; anything else is rejected rather than approximated.
 */
function exponentToFraction(value: number): Fraction {
  // Exact zero is the only way to reach a zero exponent; a tiny nonzero value
  // must never round to zero and silently change the dimension.
  if (value === 0) return ZERO;
  if (Number.isInteger(value)) return fraction(value);

  for (let denominator = 2; denominator <= 12; denominator += 1) {
    const numerator = value * denominator;
    const rounded = Math.round(numerator);
    if (rounded !== 0 && Math.abs(numerator - rounded) < 1e-9) {
      return fraction(rounded, denominator);
    }
  }

  throw new DimensionError(
    "Use a whole-number or simple fractional exponent such as 1/2 in a dimension expression.",
  );
}
