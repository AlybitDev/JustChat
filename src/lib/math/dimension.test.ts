import { describe, expect, it } from "vitest";

import {
  DimensionError,
  dimensionOfNode,
  dimensionsEqual,
  DIMENSIONLESS,
  formatDimension,
  isDimensionless,
  MAX_DIMENSION_EXPONENT,
  MAX_UNIT_EXPRESSION_LENGTH,
  MAX_UNIT_EXPRESSION_TOKENS,
  multiplyDimensions,
  parseUnitDimension,
} from "@/lib/math/dimension";
import { parseExpressionTree } from "@/lib/math/expression";

function reduce(unit: string): string {
  return formatDimension(parseUnitDimension(unit));
}

describe("parseUnitDimension", () => {
  it("resolves registry symbols and aliases", () => {
    expect(reduce("m")).toBe("m");
    expect(reduce("meters")).toBe("m");
    expect(reduce("kg")).toBe("kg");
    expect(reduce("s")).toBe("s");
    expect(reduce("K")).toBe("K");
  });

  it("reduces derived registry dimensions to base dimensions", () => {
    expect(reduce("N")).toBe("kg·m/s²");
    expect(reduce("J")).toBe("kg·m²/s²");
    expect(reduce("W")).toBe("kg·m²/s³");
    expect(reduce("Pa")).toBe("kg/(m·s²)");
    expect(reduce("Hz")).toBe("1/s");
    expect(reduce("m²")).toBe("m²");
    expect(reduce("L")).toBe("m³");
  });

  it("parses compound unit strings", () => {
    expect(reduce("m/s^2")).toBe("m/s²");
    expect(reduce("kg*m/s^2")).toBe("kg·m/s²");
    expect(reduce("kg·m/s²")).toBe("kg·m/s²");
    expect(reduce("J/(kg*K)")).toBe("m²/(s²·K)");
    expect(reduce("(kg*m)/(s^2)")).toBe("kg·m/s²");
    expect(reduce("m/s/s")).toBe("m/s²");
    expect(reduce("m^-2")).toBe("1/m²");
    expect(reduce("1/s")).toBe("1/s");
  });

  it("treats a leading 1 as a dimensionless atom with normal operator order", () => {
    expect(reduce("1/s")).toBe("1/s");
    expect(reduce("1 / s")).toBe("1/s");
    expect(reduce("(1/s)")).toBe("1/s");
    expect(reduce("1")).toBe("dimensionless");
    // Left to right, so this is m/s rather than 1/(s*m).
    expect(reduce("1/s*m")).toBe("m/s");
    expect(dimensionsEqual(parseUnitDimension("1/s*m"), parseUnitDimension("m/s"))).toBe(true);
    // Parentheses still invert the whole product.
    expect(reduce("1/(s*m)")).toBe("1/(m·s)");
    expect(reduce("1/s^2")).toBe("1/s²");
  });

  it("rejects a leading number other than 1", () => {
    expect(() => parseUnitDimension("2/s")).toThrow(/cannot start with a number/);
  });

  it("treats radians and degrees as dimensionless", () => {
    expect(reduce("rad")).toBe("dimensionless");
    expect(reduce("deg")).toBe("dimensionless");
    expect(reduce("deg/s")).toBe("1/s");
    expect(reduce("rad/s")).toBe("1/s");
  });

  it("accepts superscript and multiplication-sign input", () => {
    expect(reduce("m×s")).toBe("m·s");
    expect(reduce("m·s")).toBe("m·s");
  });

  it("rejects bare C and F because they are coulomb and farad", () => {
    // The registry folds case, so allowing `c` and `f` as temperature aliases
    // would report C = F as a dimension match.
    for (const symbol of ["C", "c", "F", "f"]) {
      expect(() => parseUnitDimension(symbol)).toThrow(/coulomb|farad/);
    }
    expect(() => parseUnitDimension("C/s")).toThrow(/coulomb/);
    expect(() => parseUnitDimension("J/F")).toThrow(/farad/);
  });

  it("still accepts explicit Celsius and Fahrenheit forms", () => {
    for (const unit of ["°C", "°F", "celsius", "fahrenheit", "degc", "degf"]) {
      expect(reduce(unit)).toBe("K");
    }
  });

  it("rejects unknown units", () => {
    expect(() => parseUnitDimension("furlong")).toThrow(DimensionError);
    expect(() => parseUnitDimension("m/s^2/")).toThrow(DimensionError);
    expect(() => parseUnitDimension("")).toThrow(/Enter a unit/);
  });

  it("rejects overlong unit strings and excessive exponents", () => {
    expect(() => parseUnitDimension("m".repeat(MAX_UNIT_EXPRESSION_LENGTH + 1))).toThrow(/at most/);
    expect(() => parseUnitDimension(`m^${MAX_DIMENSION_EXPONENT + 1}`)).toThrow(/limited to/);
  });

  it("rejects a unit string with too many tokens", () => {
    // Each term and each `*` separator is a token, so 17 one-character terms
    // are 33 characters and 33 tokens. Keeping it under the 64-character limit
    // is what proves the token guard itself rejects it.
    const terms = 17;
    const unit = Array.from({ length: terms }, () => "m").join("*");
    expect(unit.length).toBe(2 * terms - 1);
    expect(unit.length).toBeLessThanOrEqual(MAX_UNIT_EXPRESSION_LENGTH);
    expect(2 * terms - 1).toBeGreaterThan(MAX_UNIT_EXPRESSION_TOKENS);
    expect(() => parseUnitDimension(unit)).toThrow(`at most ${MAX_UNIT_EXPRESSION_TOKENS} tokens`);
  });

  it("rejects a unit string that is too long before tokenizing", () => {
    const unit = "m".repeat(MAX_UNIT_EXPRESSION_LENGTH + 1);
    expect(() => parseUnitDimension(unit)).toThrow(/characters/);
  });

  it("rejects a fractional exponent with a zero denominator", () => {
    expect(() => parseUnitDimension("m^(1/0)")).toThrow(/non-zero denominator/);
  });

  it("reports the same dimension for equivalent strings", () => {
    expect(dimensionsEqual(parseUnitDimension("N"), parseUnitDimension("kg*m/s^2"))).toBe(true);
    expect(dimensionsEqual(parseUnitDimension("J"), parseUnitDimension("N*m"))).toBe(true);
    expect(dimensionsEqual(parseUnitDimension("W"), parseUnitDimension("J/s"))).toBe(true);
    expect(dimensionsEqual(parseUnitDimension("Pa"), parseUnitDimension("N/m^2"))).toBe(true);
    expect(dimensionsEqual(parseUnitDimension("km"), parseUnitDimension("mi"))).toBe(true);
  });

  it("distinguishes different dimensions", () => {
    expect(dimensionsEqual(parseUnitDimension("m"), parseUnitDimension("s"))).toBe(false);
    expect(dimensionsEqual(parseUnitDimension("N"), parseUnitDimension("J"))).toBe(false);
  });

  it("multiplies dimensions and identifies dimensionless results", () => {
    const product = multiplyDimensions(parseUnitDimension("m"), parseUnitDimension("1/m"));
    expect(isDimensionless(product)).toBe(true);
    expect(isDimensionless(DIMENSIONLESS)).toBe(true);
    expect(formatDimension(DIMENSIONLESS)).toBe("dimensionless");
  });
});

describe("dimensionOfNode", () => {
  // The expression parser accepts at most four variables per expression, so
  // each case declares exactly the names it uses.
  const units = new Map([
    ["m", parseUnitDimension("kg")],
    ["a", parseUnitDimension("m/s^2")],
    ["x", parseUnitDimension("m")],
    ["y", parseUnitDimension("s")],
  ]);

  function dimensionOf(source: string, names: string[] = [...units.keys()]): string {
    return formatDimension(
      dimensionOfNode(parseExpressionTree(source, { variables: names }).root, units),
    );
  }

  it("reduces products, quotients, and powers", () => {
    expect(dimensionOf("m*a", ["m", "a"])).toBe("kg·m/s²");
    expect(dimensionOf("m*a^2", ["m", "a"])).toBe("kg·m²/s⁴");
    expect(dimensionOf("m/a", ["m", "a"])).toBe("kg·s²/m");
    expect(dimensionOf("x/y", ["x", "y"])).toBe("m/s");
    expect(dimensionOf("x^2", ["x"])).toBe("m²");
  });

  it("accepts addition and subtraction only for matching dimensions", () => {
    expect(dimensionOf("x + x", ["x"])).toBe("m");
    expect(dimensionOf("x - x", ["x"])).toBe("m");
    expect(() => dimensionOf("x + y", ["x", "y"])).toThrow(/matching dimensions/);
  });

  it("requires dimensionless arguments for transcendental functions", () => {
    expect(dimensionOf("sin(x/x)", ["x"])).toBe("dimensionless");
    expect(() => dimensionOf("sin(x)", ["x"])).toThrow(/dimensionless argument/);
    expect(() => dimensionOf("exp(y)", ["y"])).toThrow(/dimensionless argument/);
  });

  it("halves and thirds dimensions for roots", () => {
    expect(dimensionOf("sqrt(x^2)", ["x"])).toBe("m");
    expect(dimensionOf("cbrt(x^3)", ["x"])).toBe("m");
  });

  it("keeps the dimension of an absolute value", () => {
    expect(dimensionOf("abs(x)", ["x"])).toBe("m");
  });

  it("requires matching dimensions for min, max, and atan2", () => {
    expect(dimensionOf("min(x, x)", ["x"])).toBe("m");
    expect(() => dimensionOf("max(x, y)", ["x", "y"])).toThrow(/matching dimensions/);
    expect(dimensionOf("atan2(x, x)", ["x"])).toBe("dimensionless");
    expect(() => dimensionOf("atan2(x, y)", ["x", "y"])).toThrow(/matching dimensions/);
  });

  it("requires a unit for every referenced variable", () => {
    expect(() => dimensionOf("q")).toThrow(/Unknown variable/);
    const parsed = parseExpressionTree("z", { variables: ["z"] });
    expect(() => dimensionOfNode(parsed.root, units)).toThrow(/No unit was supplied/);
    expect(parsed.root.type).toBe("variable");
  });

  it("rejects a variable dimension exponent", () => {
    expect(() => dimensionOf("x^m", ["x", "m"])).toThrow(/constant/);
  });

  it("never rounds a nonzero exponent down to zero", () => {
    // x^1e-12 = 1 passes numerically for x = 1, but reducing the exponent to
    // zero would claim both sides are dimensionless.
    expect(() => dimensionOf("x^1e-12", ["x"])).toThrow(/whole-number or simple fractional/);
    expect(() => dimensionOf("x^0.0000001", ["x"])).toThrow(/whole-number or simple fractional/);
  });

  it("rejects a fractional exponent that is not simple", () => {
    expect(() => dimensionOf("x^0.1234567", ["x"])).toThrow(/whole-number or simple fractional/);
  });

  it("accepts a numeric constant as an exponent", () => {
    expect(dimensionOf("x^0", ["x"])).toBe("dimensionless");
    expect(dimensionOf("x^(1/2)", ["x"])).toBe("m^(1/2)");
  });
});
