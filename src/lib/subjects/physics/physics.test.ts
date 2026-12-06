import { describe, expect, it } from "vitest";

import { createEquationCheck } from "@/lib/math/equation-check";
import {
  dimensionCheckInputSchema,
  messageSubjectResultsSchema,
} from "@/lib/subjects/physics/contract";
import {
  assertVectorDimension,
  checkDimension,
  computeVectorOperation,
  describeVector,
  DIMENSION_CHECK_RELATIVE_TOLERANCE,
  degreesToRadians,
  normalizeDegrees,
  PhysicsError,
  radiansToDegrees,
} from "@/lib/subjects/physics/physics";

describe("normalizeDegrees", () => {
  it("keeps angles inside (-180, 180]", () => {
    expect(normalizeDegrees(0)).toBe(0);
    expect(normalizeDegrees(45)).toBe(45);
    expect(normalizeDegrees(180)).toBe(180);
    expect(normalizeDegrees(181)).toBe(-179);
    expect(normalizeDegrees(360)).toBe(0);
    expect(normalizeDegrees(540)).toBe(180);
    expect(normalizeDegrees(-180)).toBe(180);
    expect(normalizeDegrees(-270)).toBe(90);
    expect(normalizeDegrees(-450)).toBe(-90);
  });

  it("round-trips degrees and radians", () => {
    for (const degrees of [-179, -90, 0, 30, 179]) {
      expect(radiansToDegrees(degreesToRadians(degrees))).toBeCloseTo(degrees, 10);
    }
  });
});

describe("describeVector", () => {
  it("resolves a magnitude and angle into components", () => {
    const result = describeVector({
      dimension: 2,
      kind: "magnitude_angle",
      magnitude: 5,
      angleDegrees: 0,
    });
    expect(result.components.map((value) => Math.round(value * 1e10) / 1e10)).toEqual([5, 0]);
    expect(result.magnitude).toBeCloseTo(5, 10);
    expect(result.angleDegrees).toBe(0);
    expect(result.operation).toBe("magnitude_angle");
    expect(result.dimension).toBe(2);
  });

  it("resolves the second quadrant and normalizes the angle", () => {
    const result = describeVector({
      dimension: 2,
      kind: "magnitude_angle",
      magnitude: 2,
      angleDegrees: 135,
    });
    expect(result.components[0]).toBeCloseTo(-Math.SQRT2, 10);
    expect(result.components[1]).toBeCloseTo(Math.SQRT2, 10);
    expect(result.angleDegrees).toBe(135);
    expect(result.magnitude).toBeCloseTo(2, 10);
  });

  it("reports components, magnitude, and angle for component input", () => {
    const result = describeVector({ dimension: 2, kind: "components", components: [3, 4] });
    expect(result.components).toEqual([3, 4]);
    expect(result.magnitude).toBe(5);
    expect(result.angleDegrees).toBeCloseTo(53.13010235415598, 10);
  });

  it("keeps a 3D vector's third component and its zero azimuth", () => {
    const result = describeVector({ dimension: 3, kind: "components", components: [0, 0, 2] });
    expect(result.components).toEqual([0, 0, 2]);
    expect(result.magnitude).toBe(2);
    expect(result.angleDegrees).toBe(0);
    expect(result.dimension).toBe(3);
  });

  it("rejects a negative magnitude, a bad dimension count, and non-finite input", () => {
    expect(() =>
      describeVector({ dimension: 2, kind: "magnitude_angle", magnitude: -1, angleDegrees: 0 }),
    ).toThrow(PhysicsError);
    expect(() => describeVector({ dimension: 3, kind: "components", components: [1, 2] })).toThrow(
      PhysicsError,
    );
    expect(() =>
      describeVector({ dimension: 2, kind: "components", components: [1, Number.NaN] }),
    ).toThrow(PhysicsError);
  });

  it("refuses a result that overflows the supported range", () => {
    // A component may be finite or infinite, but the computed magnitude and
    // the stored values must both stay finite.
    expect(() =>
      describeVector({
        dimension: 2,
        kind: "components",
        components: [Number.MAX_VALUE, Number.MAX_VALUE],
      }),
    ).toThrow(/outside the supported range/);
  });
});

describe("computeVectorOperation", () => {
  const a = { dimension: 2 as const, kind: "components" as const, components: [3, 4] };
  const b = { dimension: 2 as const, kind: "components" as const, components: [1, 2] };

  it("adds and subtracts component-wise", () => {
    expect(computeVectorOperation({ operation: "add", a, b }).components).toEqual([4, 6]);
    expect(computeVectorOperation({ operation: "subtract", a, b }).components).toEqual([2, 2]);
  });

  it("scales a vector and records the scalar", () => {
    const result = computeVectorOperation({ operation: "scale", a, scalar: -2 });
    expect(result.components).toEqual([-6, -8]);
    expect(result.scalar).toBe(-2);
    expect(result.magnitude).toBe(10);
    expect(result.operation).toBe("scale");
  });

  it("computes the dot product as a stored scalar", () => {
    const result = computeVectorOperation({ operation: "dot", a, b });
    expect(result.dot).toBe(11);
    expect(result.componentsA).toEqual([3, 4]);
    expect(result.componentsB).toEqual([1, 2]);
  });

  it("computes a 3D cross product", () => {
    const result = computeVectorOperation({
      operation: "cross",
      a: { dimension: 3, kind: "components", components: [1, 0, 0] },
      b: { dimension: 3, kind: "components", components: [0, 1, 0] },
    });
    expect(result.cross).toEqual([0, 0, 1]);
    expect(result.components).toEqual([0, 0, 1]);
    expect(result.dimension).toBe(3);
  });

  it("accepts a magnitude-angle operand", () => {
    const result = computeVectorOperation({
      operation: "add",
      a: { dimension: 2, kind: "magnitude_angle", magnitude: 1, angleDegrees: 90 },
      b: { dimension: 2, kind: "components", components: [1, 0] },
    });
    expect(result.components[0]).toBeCloseTo(1, 10);
    expect(result.components[1]).toBeCloseTo(1, 10);
  });

  it("rejects mismatched dimensions and a 2D cross product", () => {
    expect(() =>
      computeVectorOperation({
        operation: "add",
        a,
        b: { dimension: 3, kind: "components", components: [1, 2, 3] },
      }),
    ).toThrow(/same dimension/);
    expect(() => computeVectorOperation({ operation: "cross", a, b })).toThrow(/3D vectors/);
  });
});

describe("checkDimension", () => {
  it("verifies a substituted relation", () => {
    const result = checkDimension({
      left: "m*g",
      right: "F",
      variables: { m: 2, g: 9.81, F: 19.62 },
      units: { m: "kg", g: "m/s^2", F: "N" },
    });

    expect(result.verified).toBe(true);
    expect(result.leftValue).toBeCloseTo(19.62, 10);
    expect(result.rightValue).toBe(19.62);
    expect(result.relativeDifference).toBeLessThanOrEqual(DIMENSION_CHECK_RELATIVE_TOLERANCE);
    // Variable names are normalized to lowercase, as the equation check does.
    expect(result.variables).toEqual({ f: 19.62, g: 9.81, m: 2 });
    expect(result.dimensionAnalysis).toEqual({
      left: "kg·m/s²",
      right: "kg·m/s²",
      consistent: true,
      units: { f: "N", g: "m/s^2", m: "kg" },
    });
  });

  it("keeps a numeric-only check free of any dimensional claim", () => {
    const result = checkDimension({
      left: "m*g",
      right: "F",
      variables: { m: 2, g: 9.81, F: 19.62 },
      units: {},
    });
    expect(result.dimensionAnalysis).toBeNull();
  });

  it("reports a dimension mismatch even when the numbers agree at these values", () => {
    // 2 m/s^2 happens to equal 2 m at these substituted numbers, so the numeric
    // check passes while the relation cannot hold in general. This is exactly
    // the case a numeric-only check would wrongly bless.
    const result = checkDimension({
      left: "a",
      right: "x",
      variables: { a: 2, x: 2 },
      units: { a: "m/s^2", x: "m" },
    });

    expect(result.verified).toBe(true);
    expect(result.dimensionAnalysis?.consistent).toBe(false);
    expect(result.dimensionAnalysis?.left).toBe("m/s²");
    expect(result.dimensionAnalysis?.right).toBe("m");
  });

  it("reduces derived units on both sides", () => {
    const result = checkDimension({
      left: "F*x",
      right: "W*t",
      variables: { F: 4, x: 3, W: 12, t: 1 },
      units: { F: "N", x: "m", W: "W", t: "s" },
    });

    // N*m and W*s are both kg·m²/s², so the relation is dimensionally sound.
    expect(result.verified).toBe(true);
    expect(result.dimensionAnalysis).toMatchObject({
      left: "kg·m²/s²",
      right: "kg·m²/s²",
      consistent: true,
    });
  });

  it("normalizes unit keys the same way it normalizes variable names", () => {
    const result = checkDimension({
      left: "M*G",
      right: "F",
      variables: { M: 2, G: 9.81, F: 19.62 },
      units: { M: "kg", G: "m/s^2", F: "N" },
    });
    expect(result.dimensionAnalysis?.units).toEqual({ f: "N", g: "m/s^2", m: "kg" });
    expect(result.dimensionAnalysis?.consistent).toBe(true);
  });

  it("rejects a variable name reserved by a constant", () => {
    // `E` for energy collides with Euler's number; the error must name the
    // variable rather than failing later during evaluation.
    expect(() =>
      checkDimension({
        left: "F",
        right: "E",
        variables: { F: 10, E: 10 },
        units: { F: "N", E: "J" },
      }),
    ).toThrow(/reserved/);
  });

  it("rejects a partial unit map when called directly, not only through the schema", () => {
    // y is substituted but never referenced, so without this guard the check
    // would report a dimension verdict computed from x alone.
    expect(() =>
      checkDimension({
        left: "x",
        right: "x",
        variables: { x: 2, y: 3 },
        units: { x: "m" },
      }),
    ).toThrow(/Supply a unit for every variable; missing y/);
  });

  it("rejects two unit keys that normalize to the same variable", () => {
    expect(() =>
      checkDimension({
        left: "x",
        right: "x",
        variables: { x: 2 },
        units: { x: "m", X: "s" },
      }),
    ).toThrow(/Two units were supplied for x/);
  });

  it("rejects bare C and F as temperature units", () => {
    expect(() =>
      checkDimension({
        left: "a",
        right: "b",
        variables: { a: 1, b: 1 },
        units: { a: "C", b: "F" },
      }),
    ).toThrow(/coulomb|farad/);
  });

  it("rejects an unknown unit instead of guessing", () => {
    expect(() =>
      checkDimension({
        left: "d",
        right: "d",
        variables: { d: 1 },
        units: { d: "furlong" },
      }),
    ).toThrow(/Unknown unit "furlong"/);
  });

  it("rejects an expression whose own units do not add up", () => {
    expect(() =>
      checkDimension({
        left: "x + y",
        right: "x",
        variables: { x: 1, y: 1 },
        units: { x: "m", y: "s" },
      }),
    ).toThrow(/matching dimensions/);
  });

  it("rejects a dimensionally invalid function argument", () => {
    expect(() =>
      checkDimension({
        left: "sin(x)",
        right: "1",
        variables: { x: 1 },
        units: { x: "m" },
      }),
    ).toThrow(/dimensionless argument/);
  });

  it("fails a relation that disagrees at the substituted values", () => {
    const result = checkDimension({
      left: "m*g",
      right: "F",
      variables: { m: 2, g: 9.81, F: 20 },
      units: {},
    });
    expect(result.verified).toBe(false);
    expect(result.relativeDifference).toBeGreaterThan(DIMENSION_CHECK_RELATIVE_TOLERANCE);
  });

  it("uses a true relative tolerance and accepts a zero target only when exact", () => {
    // Around zero there is no implicit absolute allowance.
    expect(
      checkDimension({ left: "x", right: "y", variables: { x: 0, y: 1e-7 }, units: {} }).verified,
    ).toBe(false);
    expect(
      checkDimension({ left: "x", right: "y", variables: { x: 0, y: 0 }, units: {} }).verified,
    ).toBe(true);

    // Exact equality always passes, even at large magnitudes.
    expect(
      checkDimension({
        left: "x",
        right: "y",
        variables: { x: 1_000_000, y: 1_000_000 },
        units: {},
      }).verified,
    ).toBe(true);
  });

  it("matches the numeric equation check on the same substituted values", () => {
    // The two verified badges must never disagree. A difference of one part in
    // a million passes the old 1e-6 threshold but not the equation check.
    const variables = { x: 1_000_000, y: 1_000_001 };
    const equation = createEquationCheck({ left: "x", right: "y", variables });
    const dimension = checkDimension({ left: "x", right: "y", variables, units: {} });
    expect(dimension.verified).toBe(equation.verified);

    const exact = { x: 1_000_000, y: 1_000_000 };
    expect(createEquationCheck({ left: "x", right: "y", variables: exact }).verified).toBe(true);
    expect(checkDimension({ left: "x", right: "y", variables: exact, units: {} }).verified).toBe(
      true,
    );
  });

  it("rejects the same variable sets the numeric equation check rejects", () => {
    // Both checks share one normalizer, so these must agree exactly.
    const cases: Array<Record<string, number>> = [
      { x: 1, " X ": 2 },
      { __proto__: 1 },
      Object.fromEntries(Array.from({ length: 6 }, (_, index) => [`v${index}`, index])),
      { x: Number.NaN },
    ];
    for (const variables of cases) {
      const equationRejected = (() => {
        try {
          createEquationCheck({ left: "1", right: "1", variables });
          return false;
        } catch {
          return true;
        }
      })();
      const dimensionRejected = (() => {
        try {
          checkDimension({ left: "1", right: "1", variables, units: {} });
          return false;
        } catch {
          return true;
        }
      })();
      expect(dimensionRejected).toBe(equationRejected);
    }
  });

  it("accepts a numeric-only check with no units at all", () => {
    // The tool schema is the boundary every model call passes through, so an
    // omitted or empty unit map must stay valid for a numeric-only check.
    expect(
      dimensionCheckInputSchema.safeParse({
        left: "x",
        right: "x",
        variables: { x: 2 },
      }).success,
    ).toBe(true);
    expect(
      dimensionCheckInputSchema.safeParse({
        left: "x",
        right: "x",
        variables: { x: 2 },
        units: {},
      }).success,
    ).toBe(true);
    expect(dimensionCheckInputSchema.safeParse({ left: "2+2", right: "4" }).success).toBe(true);
  });

  it("requires a unit for every substituted variable when any unit is given", () => {
    expect(
      dimensionCheckInputSchema.safeParse({
        left: "m*a",
        right: "F",
        variables: { m: 1, a: 1, F: 1 },
        units: { m: "kg", a: "m/s^2" },
      }).success,
    ).toBe(false);
    expect(
      dimensionCheckInputSchema.safeParse({
        left: "m",
        right: "m",
        variables: { m: 1 },
        units: { m: "kg", z: "m" },
      }).success,
    ).toBe(false);
  });

  it("matches unit keys by normalized variable name", () => {
    // `X` and `x` are the same variable during evaluation, so the unit map
    // must be matched the same way rather than reporting a false mismatch.
    expect(
      dimensionCheckInputSchema.safeParse({
        left: "X",
        right: "X",
        variables: { X: 2 },
        units: { x: "m" },
      }).success,
    ).toBe(true);

    // Two unit keys that normalize to one name would silently overwrite.
    expect(
      dimensionCheckInputSchema.safeParse({
        left: "x",
        right: "x",
        variables: { x: 2 },
        units: { x: "m", X: "s" },
      }).success,
    ).toBe(false);
  });

  it("reports a reserved name on the key that has it, not as a coverage error", () => {
    // The record key schema checks characters only, so a reserved name such as
    // `log` must be rejected here instead of later by the evaluator.
    const reservedVariable = dimensionCheckInputSchema.safeParse({
      left: "x",
      right: "x",
      variables: { x: 1, log: 2 },
      units: { x: "m" },
    });
    expect(reservedVariable.success).toBe(false);
    if (!reservedVariable.success) {
      expect(reservedVariable.error.issues).toEqual([
        expect.objectContaining({
          path: ["variables", "log"],
          message: expect.stringMatching(/reserved/),
        }),
      ]);
    }

    const reservedUnit = dimensionCheckInputSchema.safeParse({
      left: "x",
      right: "x",
      variables: { x: 1 },
      units: { x: "m", log: "s" },
    });
    expect(reservedUnit.success).toBe(false);
    if (!reservedUnit.success) {
      // The old code reported this as two unit keys resolving to one name,
      // which was wrong: neither key is a duplicate.
      expect(reservedUnit.error.issues).toEqual([
        expect.objectContaining({
          path: ["units", "log"],
          message: expect.stringMatching(/reserved/),
        }),
      ]);
    }
  });

  it("rejects padded variable keys instead of silently dropping a value", () => {
    expect(
      dimensionCheckInputSchema.safeParse({
        left: "x",
        right: "y",
        variables: { x: 1, " x ": 2 },
        units: {},
      }).success,
    ).toBe(false);
  });

  it("rejects unsupported syntax and unknown names", () => {
    expect(() =>
      checkDimension({ left: "process.exit(1)", right: "x", variables: { x: 1 }, units: {} }),
    ).toThrow(PhysicsError);
    expect(() => checkDimension({ left: "q", right: "x", variables: { x: 1 }, units: {} })).toThrow(
      PhysicsError,
    );
  });

  it("trims the source expressions into the stored result", () => {
    const result = checkDimension({ left: "  2+2  ", right: " 4 ", variables: {}, units: {} });
    expect(result.left).toBe("2+2");
    expect(result.right).toBe("4");
    expect(result.verified).toBe(true);
    expect(result.variables).toEqual({});
  });

  it("rejects a non-finite evaluation such as division by zero", () => {
    expect(() =>
      checkDimension({ left: "1/x", right: "0", variables: { x: 0 }, units: {} }),
    ).toThrow(PhysicsError);
  });
});

describe("assertVectorDimension", () => {
  it("accepts 2 to 6 dimensions and rejects anything else", () => {
    for (const value of [2, 3, 4, 5, 6]) assertVectorDimension(value);
    for (const value of [1, 7, 2.5, Number.NaN]) {
      expect(() => assertVectorDimension(value)).toThrow(PhysicsError);
    }
  });
});

describe("stored dimension-check results", () => {
  it("parses a result stored before dimensional analysis existed", () => {
    // Older rows in messages.subject_results have no dimensionAnalysis field.
    // They must keep parsing as numeric-only rather than breaking the readback.
    const parsed = messageSubjectResultsSchema.parse([
      {
        kind: "dimension_check",
        version: 1,
        left: "m*g",
        right: "F",
        leftValue: 19.62,
        rightValue: 19.62,
        relativeDifference: 0,
        variables: { f: 19.62, g: 9.81, m: 2 },
        verified: true,
      },
    ]);

    expect(parsed).toEqual([
      expect.objectContaining({ kind: "dimension_check", dimensionAnalysis: null }),
    ]);
  });
});
