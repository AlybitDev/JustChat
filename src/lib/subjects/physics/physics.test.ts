import { describe, expect, it } from "vitest";

import { createEquationCheck } from "@/lib/math/equation-check";
import { dimensionCheckInputSchema } from "@/lib/subjects/physics/contract";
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
