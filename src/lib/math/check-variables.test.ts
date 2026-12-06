import { describe, expect, it } from "vitest";

import {
  CheckVariableError,
  MAX_CHECK_VARIABLES,
  normalizeCheckVariables,
} from "@/lib/math/check-variables";

describe("normalizeCheckVariables", () => {
  it("trims, lowercases, and sorts assignments", () => {
    const { assignments, values, names } = normalizeCheckVariables({ M: 2, g: 9.81 });
    expect(assignments).toEqual([
      { name: "g", value: 9.81 },
      { name: "m", value: 2 },
    ]);
    expect(values).toEqual({ g: 9.81, m: 2 });
    expect(names).toEqual(["g", "m"]);
  });

  it("normalizes negative zero", () => {
    const { values } = normalizeCheckVariables({ x: -0 });
    expect(Object.is(values.x, 0)).toBe(true);
  });

  it("rejects a non-finite value", () => {
    expect(() => normalizeCheckVariables({ x: Number.NaN })).toThrow(CheckVariableError);
    expect(() => normalizeCheckVariables({ x: Number.POSITIVE_INFINITY })).toThrow(
      CheckVariableError,
    );
  });

  it("rejects a name that is too long", () => {
    expect(() => normalizeCheckVariables({ ["a".repeat(33)]: 1 })).toThrow(/at most 32/);
  });

  it("rejects names reserved by a constant or function before evaluation", () => {
    // `E` is a natural name for energy, but `e` is Euler's number. Rejecting it
    // here gives a clear error instead of a failed evaluation later.
    for (const name of ["e", "E", "pi", "tau", "log", "sin", "min", "round"]) {
      expect(() => normalizeCheckVariables({ [name]: 1 })).toThrow(/reserved/);
    }
    expect(() => normalizeCheckVariables({ energy: 1, force: 2 })).not.toThrow();
  });

  it("rejects reserved object names", () => {
    for (const name of ["__proto__", "constructor", "prototype"]) {
      expect(() => normalizeCheckVariables({ [name]: 1 })).toThrow(/reserved/);
    }
  });

  it("rejects a duplicate name that differs only by case or spaces", () => {
    expect(() => normalizeCheckVariables({ x: 1, " X ": 2 })).toThrow(/Duplicate variable name/);
  });

  it("rejects more variables than the expression parser accepts", () => {
    const variables = Object.fromEntries(
      Array.from({ length: MAX_CHECK_VARIABLES + 1 }, (_, index) => [`v${index}`, index]),
    );
    expect(() => normalizeCheckVariables(variables)).toThrow(
      `At most ${MAX_CHECK_VARIABLES} variables`,
    );
  });
});
