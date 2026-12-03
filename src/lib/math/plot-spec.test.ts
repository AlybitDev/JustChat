import { describe, expect, it } from "vitest";

import {
  createPlotSpec,
  getPlotToolBudget,
  MAX_PLOTS_PER_MESSAGE,
  MAX_PLOT_SAMPLES,
  messagePlotsSchema,
  MIN_PLOT_SAMPLES,
  PLOT_SPEC_VERSION,
  PLOT_TOOL_CONTEXT_RESERVE_TOKENS,
  PLOT_TOOL_HISTORY_FLOOR_TOKENS,
  PLOT_TOOL_MIN_CONTEXT_TOKENS,
  PlotSpecError,
  plotFunctionInputSchema,
  plotSpecSchema,
} from "./plot-spec";

const cartesian = {
  version: PLOT_SPEC_VERSION,
  kind: "cartesian",
  title: null,
  expression: "x^2",
  range: { min: -2, max: 2 },
  samples: 64,
} as const;

describe("plotSpecSchema", () => {
  const base = {
    version: PLOT_SPEC_VERSION,
    title: null,
    range: { min: -2, max: 2 },
    samples: 64,
  } as const;

  it("accepts each supported plot kind", () => {
    expect(
      plotSpecSchema.safeParse({ ...base, kind: "cartesian", expression: "x^2" }).success,
    ).toBe(true);
    expect(
      plotSpecSchema.safeParse({
        ...base,
        kind: "parametric",
        xExpression: "cos(t)",
        yExpression: "sin(t)",
      }).success,
    ).toBe(true);
    expect(
      plotSpecSchema.safeParse({
        ...base,
        kind: "polar",
        expression: "2cos(theta)",
      }).success,
    ).toBe(true);
    expect(
      plotSpecSchema.safeParse({
        ...base,
        kind: "scatter",
        xExpression: "t",
        yExpression: "t^2",
      }).success,
    ).toBe(true);
  });

  it("rejects malformed stored specs", () => {
    const spec = { ...base, kind: "cartesian", expression: "x^2" } as const;

    expect(plotSpecSchema.safeParse({ ...spec, version: 2 }).success).toBe(false);
    expect(plotSpecSchema.safeParse({ ...spec, range: { min: 2, max: 2 } }).success).toBe(false);
    expect(plotSpecSchema.safeParse({ ...spec, samples: MAX_PLOT_SAMPLES + 1 }).success).toBe(
      false,
    );
    expect(plotSpecSchema.safeParse({ ...spec, expression: "x".repeat(301) }).success).toBe(false);
    expect(
      plotSpecSchema.safeParse({
        ...spec,
        kind: "parametric",
        expression: undefined,
        xExpression: "cos(t)",
      }).success,
    ).toBe(false);
  });

  it("bounds the number of plots stored on one message", () => {
    expect(messagePlotsSchema.safeParse(Array(MAX_PLOTS_PER_MESSAGE).fill(cartesian)).success).toBe(
      true,
    );
    expect(
      messagePlotsSchema.safeParse(Array(MAX_PLOTS_PER_MESSAGE + 1).fill(cartesian)).success,
    ).toBe(false);
  });
});

describe("plotFunctionInputSchema", () => {
  it("defaults to a cartesian plot", () => {
    expect(plotFunctionInputSchema.parse({ expression: "x^2" })).toMatchObject({
      kind: "cartesian",
    });
  });

  it("rejects samples outside the supported bounds", () => {
    expect(
      plotFunctionInputSchema.safeParse({ expression: "x", samples: MIN_PLOT_SAMPLES - 1 }).success,
    ).toBe(false);
    expect(
      plotFunctionInputSchema.safeParse({ expression: "x", samples: MAX_PLOT_SAMPLES + 1 }).success,
    ).toBe(false);
  });
});

describe("createPlotSpec", () => {
  it("creates a cartesian spec with defaults", () => {
    const plot = createPlotSpec({ kind: "cartesian", expression: "x^2", title: "  Parabola  " });

    expect(plot).toEqual({
      version: PLOT_SPEC_VERSION,
      kind: "cartesian",
      title: "Parabola",
      expression: "x^2",
      range: { min: -10, max: 10 },
      samples: 400,
    });
  });

  it("creates parametric, polar, and scatter specs", () => {
    const parametric = createPlotSpec({
      kind: "parametric",
      xExpression: "cos(t)",
      yExpression: "sin(t)",
      rangeMin: 0,
      rangeMax: 2 * Math.PI,
      samples: 64,
    });
    expect(parametric).toMatchObject({ kind: "parametric", samples: 64 });

    const polar = createPlotSpec({ kind: "polar", expression: "2cos(theta)" });
    expect(polar).toMatchObject({
      kind: "polar",
      range: { min: 0, max: 2 * Math.PI },
    });

    const scatter = createPlotSpec({
      kind: "scatter",
      xExpression: "t",
      yExpression: "t^2",
      rangeMin: -2,
      rangeMax: 2,
    });
    expect(scatter).toMatchObject({ kind: "scatter", samples: 400 });
  });

  it("requires the expressions for each plot kind", () => {
    expect(() => createPlotSpec({ kind: "cartesian" })).toThrow(PlotSpecError);
    expect(() => createPlotSpec({ kind: "parametric", xExpression: "t" })).toThrow(
      /need yExpression/,
    );
    expect(() => createPlotSpec({ kind: "polar" })).toThrow(/need an expression/);
    expect(() => createPlotSpec({ kind: "scatter", yExpression: "t" })).toThrow(/need xExpression/);
  });

  it("rejects invalid expressions with the variable for the plot kind", () => {
    expect(() => createPlotSpec({ kind: "cartesian", expression: "y^2" })).toThrow(
      /The expression: Unknown variable: y/,
    );
    expect(() => createPlotSpec({ kind: "polar", expression: "cos(x)" })).toThrow(
      /The expression: Unknown variable: x/,
    );
    expect(() =>
      createPlotSpec({
        kind: "parametric",
        xExpression: "cos(t)",
        yExpression: "t + z",
      }),
    ).toThrow(/The y expression: Unknown variable: z/);
  });

  it("rejects invalid ranges and sample counts", () => {
    expect(() =>
      createPlotSpec({ kind: "cartesian", expression: "x", rangeMin: 2, rangeMax: 2 }),
    ).toThrow(/smaller start than end/);
    expect(() =>
      createPlotSpec({ kind: "cartesian", expression: "x", rangeMin: -1, rangeMax: 1, samples: 2 }),
    ).toThrow(/between 16 and 800/);
  });

  it("rejects plots with no finite points", () => {
    expect(() => createPlotSpec({ kind: "cartesian", expression: "sqrt(-1)" })).toThrow(
      /no finite points/,
    );
    expect(() =>
      createPlotSpec({
        kind: "scatter",
        xExpression: "sqrt(-1)",
        yExpression: "t",
      }),
    ).toThrow(/no finite points/);
  });

  it("rejects an overlong title", () => {
    expect(() =>
      createPlotSpec({ kind: "cartesian", expression: "x", title: "a".repeat(81) }),
    ).toThrow(/at most 80 characters/);
  });

  it("rejects titles PostgreSQL cannot store", () => {
    expect(() =>
      createPlotSpec({ kind: "cartesian", expression: "x", title: "bad\u0000title" }),
    ).toThrow(/unsupported character/);
    expect(() => createPlotSpec({ kind: "cartesian", expression: "x", title: "\ud800" })).toThrow(
      /unsupported character/,
    );
    expect(
      plotSpecSchema.safeParse({
        version: PLOT_SPEC_VERSION,
        kind: "cartesian",
        title: "\udc00",
        expression: "x",
        range: { min: -1, max: 1 },
        samples: 16,
      }),
    ).toMatchObject({ success: false });
  });

  it("accepts ordinary Unicode and valid surrogate pairs in a title", () => {
    expect(createPlotSpec({ kind: "cartesian", expression: "x", title: "Parabola 😀" }).title).toBe(
      "Parabola 😀",
    );
  });
});

describe("getPlotToolBudget", () => {
  it("disables plots when the context has no useful headroom", () => {
    expect(getPlotToolBudget(PLOT_TOOL_MIN_CONTEXT_TOKENS - 1)).toEqual({
      enabled: false,
      reserveTokens: 0,
    });
  });

  it("keeps the history floor on a small window", () => {
    expect(getPlotToolBudget(PLOT_TOOL_MIN_CONTEXT_TOKENS)).toEqual({
      enabled: true,
      reserveTokens: PLOT_TOOL_MIN_CONTEXT_TOKENS - PLOT_TOOL_HISTORY_FLOOR_TOKENS,
    });
  });

  it("caps the reserve on a large window", () => {
    expect(getPlotToolBudget(100_000)).toEqual({
      enabled: true,
      reserveTokens: PLOT_TOOL_CONTEXT_RESERVE_TOKENS,
    });
  });

  it("yields to an existing material reserve and keeps the history floor", () => {
    expect(getPlotToolBudget(PLOT_TOOL_MIN_CONTEXT_TOKENS, 2_000)).toEqual({
      enabled: false,
      reserveTokens: 0,
    });
    expect(getPlotToolBudget(8_000, 2_000)).toEqual({
      enabled: true,
      reserveTokens: PLOT_TOOL_CONTEXT_RESERVE_TOKENS,
    });
  });
});
