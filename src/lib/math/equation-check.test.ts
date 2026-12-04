import { describe, expect, it } from "vitest";

import {
  createEquationCheck,
  EQUATION_CHECK_TOLERANCE,
  EQUATION_CHECK_VERSION,
  equationCheckInputSchema,
  equationCheckSchema,
  MAX_EQUATION_CHECKS_PER_MESSAGE,
  MAX_EQUATION_EXPRESSION_LENGTH,
  messageEquationChecksSchema,
} from "./equation-check";
import { formatEquationCheckValue } from "./equation-check-format";

const baseCheck = {
  version: EQUATION_CHECK_VERSION,
  left: "x^2",
  right: "4",
  values: [{ name: "x", value: 2 }],
  leftValue: 4,
  rightValue: 4,
  difference: 0,
  tolerance: EQUATION_CHECK_TOLERANCE,
  verified: true,
} as const;

describe("equationCheckInputSchema", () => {
  it("defaults the variable map to an empty object", () => {
    expect(equationCheckInputSchema.parse({ left: "2 + 2", right: "4" }).variables).toEqual({});
  });

  it("rejects non-finite variable values", () => {
    expect(
      equationCheckInputSchema.safeParse({
        left: "x",
        right: "1",
        variables: { x: Number.POSITIVE_INFINITY },
      }).success,
    ).toBe(false);
  });
});

describe("equationCheckSchema", () => {
  it("accepts a verified check", () => {
    expect(equationCheckSchema.safeParse(baseCheck).success).toBe(true);
  });

  it("rejects malformed stored checks", () => {
    expect(equationCheckSchema.safeParse({ ...baseCheck, version: 2 }).success).toBe(false);
    expect(equationCheckSchema.safeParse({ ...baseCheck, leftValue: Number.NaN }).success).toBe(
      false,
    );
    expect(equationCheckSchema.safeParse({ ...baseCheck, tolerance: 0 }).success).toBe(false);
    expect(
      equationCheckSchema.safeParse({
        ...baseCheck,
        values: Array(5).fill({ name: "x", value: 1 }),
      }).success,
    ).toBe(false);
  });

  it("bounds the number of checks stored on one message", () => {
    expect(
      messageEquationChecksSchema.safeParse(Array(MAX_EQUATION_CHECKS_PER_MESSAGE).fill(baseCheck))
        .success,
    ).toBe(true);
    expect(
      messageEquationChecksSchema.safeParse(
        Array(MAX_EQUATION_CHECKS_PER_MESSAGE + 1).fill(baseCheck),
      ).success,
    ).toBe(false);
  });
});

describe("createEquationCheck", () => {
  it("verifies a proposed solution at the substituted value", () => {
    const check = createEquationCheck({
      left: "x^2",
      right: "4",
      variables: { x: 2 },
    });

    expect(check).toMatchObject({
      version: EQUATION_CHECK_VERSION,
      left: "x^2",
      right: "4",
      values: [{ name: "x", value: 2 }],
      leftValue: 4,
      rightValue: 4,
      difference: 0,
      verified: true,
    });
  });

  it("checks negative and multiple variable substitutions", () => {
    const negative = createEquationCheck({
      left: "x^2",
      right: "4",
      variables: { x: -2 },
    });
    const multiple = createEquationCheck({
      left: "x + y",
      right: "5",
      variables: { y: 3, x: 2 },
    });

    expect(negative.verified).toBe(true);
    expect(multiple).toMatchObject({
      values: [
        { name: "x", value: 2 },
        { name: "y", value: 3 },
      ],
      verified: true,
    });
  });

  it("reports a value that does not satisfy the equation", () => {
    const check = createEquationCheck({
      left: "x^2",
      right: "4",
      variables: { x: 3 },
    });

    expect(check).toMatchObject({
      leftValue: 9,
      rightValue: 4,
      difference: 5,
      verified: false,
    });
  });

  it("uses a fixed relative tolerance for floating point equality", () => {
    const check = createEquationCheck({
      left: "0.1 + 0.2",
      right: "0.3",
      variables: {},
    });

    expect(check.difference).toBeGreaterThan(0);
    expect(check.verified).toBe(true);
    expect(check.tolerance).toBe(EQUATION_CHECK_TOLERANCE);
  });

  it("does not accept a materially different decimal result", () => {
    const check = createEquationCheck({
      left: "1 / 3",
      right: "0.3333",
      variables: {},
    });

    expect(check.verified).toBe(false);
  });

  it("uses a relative tolerance near zero instead of an absolute one", () => {
    const check = createEquationCheck({
      left: "1e-10",
      right: "0",
      variables: {},
    });

    expect(check.verified).toBe(false);
  });

  it("checks plain constant arithmetic", () => {
    expect(createEquationCheck({ left: "2 + 2", right: "4", variables: {} }).verified).toBe(true);
    expect(createEquationCheck({ left: "2 + 2", right: "5", variables: {} }).verified).toBe(false);
  });

  it("requires a value for each variable in the expressions", () => {
    expect(() => createEquationCheck({ left: "x^2", right: "4", variables: {} })).toThrow(
      /Unknown variable: x/,
    );
    expect(() => createEquationCheck({ left: "x + y", right: "4", variables: { x: 1 } })).toThrow(
      /Unknown variable: y/,
    );
  });

  it("rejects unknown variables and non-ASCII equation syntax", () => {
    expect(() => createEquationCheck({ left: "x^2 + z", right: "4", variables: { x: 2 } })).toThrow(
      /Unknown variable: z/,
    );
    expect(() => createEquationCheck({ left: "x^2 = 4", right: "4", variables: { x: 2 } })).toThrow(
      /Unexpected character/,
    );
    expect(() =>
      createEquationCheck({ left: "x", right: "4", variables: { x: 2, y: 1 } }),
    ).not.toThrow();
  });

  it("rejects reserved and duplicate variable names", () => {
    expect(() => createEquationCheck({ left: "pi", right: "3", variables: { pi: 3 } })).toThrow(
      /reserved/,
    );
    expect(() =>
      createEquationCheck({
        left: "x",
        right: "1",
        variables: Object.fromEntries([["__proto__", 1]]),
      }),
    ).toThrow(/reserved/);
    expect(() => createEquationCheck({ left: "x", right: "1", variables: { X: 1 } })).not.toThrow();
    expect(() => createEquationCheck({ left: "x", right: "1", variables: { x: 1, X: 2 } })).toThrow(
      /Duplicate variable name/,
    );
  });

  it("rejects too many variables", () => {
    expect(() =>
      createEquationCheck({
        left: "a + b + c + d + e",
        right: "15",
        variables: { a: 1, b: 2, c: 3, d: 4, e: 5 },
      }),
    ).toThrow(/At most 4 variables/);
  });

  it("rejects non-finite variable values and non-finite results", () => {
    expect(() =>
      createEquationCheck({ left: "x", right: "1", variables: { x: Number.NaN } }),
    ).toThrow(/finite/);
    expect(() => createEquationCheck({ left: "1 / 0", right: "1", variables: {} })).toThrow(
      /Division by zero/,
    );
    expect(() => createEquationCheck({ left: "sqrt(-1)", right: "1", variables: {} })).toThrow(
      /not a finite number/,
    );
  });

  it("rejects empty and overlong expressions", () => {
    expect(() => createEquationCheck({ left: " ", right: "1", variables: {} })).toThrow(
      /both sides/,
    );
    expect(() =>
      createEquationCheck({
        left: "1".repeat(MAX_EQUATION_EXPRESSION_LENGTH + 1),
        right: "1",
        variables: {},
      }),
    ).toThrow(/at most 300 characters/);
  });

  it("clamps an overflowing difference while keeping the check unverified", () => {
    const check = createEquationCheck({
      left: "1e308",
      right: "-1e308",
      variables: {},
    });

    expect(check.verified).toBe(false);
    expect(Number.isFinite(check.difference)).toBe(true);
    expect(check.difference).toBe(Number.MAX_VALUE);
  });

  it("normalizes negative zero", () => {
    const check = createEquationCheck({ left: "-0", right: "0", variables: {} });

    expect(Object.is(check.leftValue, 0)).toBe(true);
    expect(Object.is(check.difference, 0)).toBe(true);
  });
});

describe("formatEquationCheckValue", () => {
  it("preserves the exact checked value", () => {
    expect(formatEquationCheckValue(4)).toBe("4");
    expect(formatEquationCheckValue(-0)).toBe("0");
    expect(formatEquationCheckValue(1000000000.25)).toBe("1000000000.25");
    expect(formatEquationCheckValue(5.551115123125783e-17)).toBe("5.551115123125783e-17");
    expect(formatEquationCheckValue(1e-7)).toBe("1e-7");
  });
});
