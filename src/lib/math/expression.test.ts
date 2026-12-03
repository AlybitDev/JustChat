import { describe, expect, it } from "vitest";

import {
  compileExpression,
  ExpressionError,
  MAX_EXPRESSION_DEPTH,
  MAX_EXPRESSION_LENGTH,
  MAX_EXPRESSION_VARIABLES,
  MAX_FUNCTION_ARGUMENTS,
} from "./expression";

function evaluate(source: string, values: Readonly<Record<string, number>> = {}): number {
  return compileExpression(source).evaluate(values);
}

describe("compileExpression arithmetic", () => {
  it("honors operator precedence and parentheses", () => {
    expect(evaluate("1 + 2 * 3")).toBe(7);
    expect(evaluate("(1 + 2) * 3")).toBe(9);
    expect(evaluate("10 - 4 / 2")).toBe(8);
  });

  it("treats exponentiation as right-associative", () => {
    expect(evaluate("2^3^2")).toBe(512);
  });

  it("binds exponentiation tighter than unary minus", () => {
    expect(evaluate("-2^2")).toBe(-4);
    expect(evaluate("(-2)^2")).toBe(4);
    expect(evaluate("2^-2")).toBe(0.25);
    expect(evaluate("2^-3^2")).toBe(2 ** -9);
  });

  it("supports scientific notation and leading decimals", () => {
    expect(evaluate("1.5e2")).toBe(150);
    expect(evaluate(".5")).toBe(0.5);
    expect(evaluate("2e-3")).toBe(0.002);
  });

  it("accepts implicit multiplication", () => {
    expect(evaluate("2x", { x: 3 })).toBe(6);
    expect(evaluate("2(x + 1)", { x: 3 })).toBe(8);
    expect(evaluate("(x + 1)(x - 1)", { x: 3 })).toBe(8);
    expect(evaluate("x(x + 1)", { x: 3 })).toBe(12);
    expect(evaluate("x(100)", { x: 2 })).toBe(200);
    expect(evaluate("2sin(pi/2)")).toBe(2);
    expect(evaluate("sin(x)cos(x)", { x: Math.PI / 4 })).toBeCloseTo(0.5);
    expect(evaluate("2pi")).toBeCloseTo(2 * Math.PI);
  });

  it("reads a lone e after a number as Euler's constant", () => {
    expect(evaluate("2e")).toBeCloseTo(2 * Math.E);
  });

  it("evaluates supported functions and constants", () => {
    expect(evaluate("abs(-3)")).toBe(3);
    expect(evaluate("sqrt(9)")).toBe(3);
    expect(evaluate("cbrt(-8)")).toBe(-2);
    expect(evaluate("ln(e)")).toBe(1);
    expect(evaluate("log10(100)")).toBe(2);
    expect(evaluate("floor(2.9)")).toBe(2);
    expect(evaluate("ceil(2.1)")).toBe(3);
    expect(evaluate("round(2.5)")).toBe(3);
    expect(evaluate("round(-2.5)")).toBe(-3);
    expect(evaluate("round(-0.4)")).toBe(0);
    expect(evaluate("sign(-4)")).toBe(-1);
    expect(evaluate("min(3, -1, 2)")).toBe(-1);
    expect(evaluate("max(3, -1, 2)")).toBe(3);
    expect(evaluate("atan2(1, 1)")).toBeCloseTo(Math.PI / 4);
    expect(evaluate("atan2(1, 0)")).toBeCloseTo(Math.PI / 2);
  });

  it("is case-insensitive for functions, constants, and variables", () => {
    expect(evaluate("SIN(PI / 2)")).toBe(1);
    expect(compileExpression("X + 1", { variables: ["X"] }).evaluate({ x: 2 })).toBe(3);
  });

  it("evaluates constant expressions without variable values", () => {
    expect(compileExpression("1 + 2").evaluate()).toBe(3);
    expect(compileExpression("1 + 2", { variables: [] }).evaluate()).toBe(3);
  });

  it("compiles once and evaluates with different values", () => {
    const expression = compileExpression("x^2 + 1");

    expect(expression.source).toBe("x^2 + 1");
    expect(expression.variables).toEqual(["x"]);
    expect(expression.evaluate({ x: 2 })).toBe(5);
    expect(expression.evaluate({ x: -3 })).toBe(10);
    expect(expression.evaluate({ x: 0.5, ignored: 99 })).toBe(1.25);
  });

  it("supports custom variables", () => {
    const expression = compileExpression("t^2", { variables: ["t"] });

    expect(expression.variables).toEqual(["t"]);
    expect(expression.evaluate({ t: 4 })).toBe(16);
  });
});

describe("compileExpression errors", () => {
  it("rejects empty, malformed, and trailing input", () => {
    expect(() => compileExpression("   ")).toThrow(/Enter a mathematical expression/);
    expect(() => compileExpression("1..2")).toThrow(/Invalid number/);
    expect(() => compileExpression("x = 1")).toThrow(/Unexpected character/);
    expect(() => compileExpression("x +")).toThrow(/Unexpected end/);
    expect(() => compileExpression("x)")).toThrow(/Unexpected token after expression/);
    expect(() => compileExpression("1 2")).toThrow(/Unexpected token after expression/);
  });

  it("rejects unknown identifiers", () => {
    expect(() => compileExpression("y + 1")).toThrow(/Unknown variable: y/);
    expect(() => compileExpression("sine(1)")).toThrow(/Unknown function: sine/);
    expect(() => compileExpression("log(100)")).toThrow(/Unknown function: log/);
    expect(() => compileExpression("sin x")).toThrow(/sin needs parentheses/);
  });

  it("rejects the wrong number of function arguments", () => {
    expect(() => compileExpression("sin()")).toThrow(/sin expects 1 argument/);
    expect(() => compileExpression("sin(1, 2)")).toThrow(/sin expects 1 argument/);
    expect(() => compileExpression("min(1)")).toThrow(/min expects between 2 and/);
    expect(() =>
      compileExpression(`max(${Array.from({ length: 9 }, () => "1").join(",")})`),
    ).toThrow(new RegExp(`at most ${MAX_FUNCTION_ARGUMENTS} arguments`));
  });

  it("rejects unbalanced parentheses", () => {
    expect(() => compileExpression("(x + 1")).toThrow(/Expected '\)' after expression/);
    expect(() => compileExpression("sin(x")).toThrow(/Expected '\)' after function arguments/);
  });

  it("rejects division by zero and non-finite results", () => {
    expect(() => compileExpression("1 / 0").evaluate()).toThrow(/Division by zero/);
    expect(() => compileExpression("sqrt(-1)").evaluate()).toThrow(/not a finite number/);
    expect(() => compileExpression("ln(0)").evaluate()).toThrow(/not a finite number/);
    expect(() => compileExpression("0^-1").evaluate()).toThrow(/not a finite number/);
    expect(() => compileExpression("1e308 * 10").evaluate()).toThrow(/not a finite number/);
  });

  it("rejects missing or invalid variable values", () => {
    const expression = compileExpression("x + 1");

    expect(() => expression.evaluate()).toThrow(/Missing or invalid value for variable x/);
    expect(() => expression.evaluate({ x: Number.NaN })).toThrow(/Missing or invalid value/);
    expect(() => expression.evaluate({ x: Number.POSITIVE_INFINITY })).toThrow(
      /Missing or invalid value/,
    );
  });

  it("rejects unsupported variable declarations", () => {
    expect(() => compileExpression("pi", { variables: ["pi"] })).toThrow(/reserved/);
    expect(() => compileExpression("sin", { variables: ["sin"] })).toThrow(/reserved/);
    expect(() => compileExpression("log(100)", { variables: ["log"] })).toThrow(/reserved/);
    expect(() => compileExpression("x", { variables: ["x y"] })).toThrow(/Invalid variable name/);
    expect(() => compileExpression("x", { variables: ["\u212A"] })).toThrow(
      /Invalid variable name/,
    );
    expect(() => compileExpression("x", { variables: ["x", "x"] })).toThrow(
      /Duplicate variable name/,
    );
    expect(() =>
      compileExpression("x", {
        variables: Array.from({ length: MAX_EXPRESSION_VARIABLES + 1 }, (_, index) =>
          String.fromCharCode(97 + index),
        ),
      }),
    ).toThrow(/At most 4 variables/);
  });

  it("does not evaluate arbitrary code", () => {
    expect(() => compileExpression("process()")).toThrow(/Unknown function/);
    expect(() => compileExpression("eval()")).toThrow(/Unknown function/);
    expect(() => compileExpression("constructor.constructor")).toThrow(/Unexpected character/);
    expect(() => compileExpression("this")).toThrow(/Unknown variable/);
  });

  it("reports ExpressionError instances", () => {
    try {
      compileExpression("y");
      expect.unreachable("compileExpression should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(ExpressionError);
      expect(error).toBeInstanceOf(Error);
    }
  });
});

describe("compileExpression limits", () => {
  it("caps the source length before trimming", () => {
    const source = `${"1+".repeat(MAX_EXPRESSION_LENGTH / 2)}1`;
    const padded = ` ${" ".repeat(MAX_EXPRESSION_LENGTH)}1`;

    expect(source.length).toBeGreaterThan(MAX_EXPRESSION_LENGTH);
    expect(padded.trim().length).toBeLessThanOrEqual(MAX_EXPRESSION_LENGTH);
    expect(() => compileExpression(source)).toThrow(/too long/);
    expect(() => compileExpression(padded)).toThrow(/too long/);
  });

  it("accepts exactly the token limit", () => {
    const source = `+${"1+".repeat(255)}1`;

    expect(compileExpression(source).evaluate()).toBe(256);
  });

  it("caps the token count", () => {
    expect(() => compileExpression(`${"1+".repeat(300)}1`)).toThrow(/too complex/);
  });

  it("caps nesting depth", () => {
    const depth = MAX_EXPRESSION_DEPTH + 1;
    const source = `${"(".repeat(depth)}1${")".repeat(depth)}`;

    expect(() => compileExpression(source)).toThrow(/nested too deeply/);
  });

  it("rejects numbers outside the supported range", () => {
    expect(() => compileExpression("1e999")).toThrow(/outside the supported range/);
  });
});
