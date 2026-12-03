import { describe, expect, it } from "vitest";

import type { PlotSpec } from "./plot-spec";
import { createPlotTools, PLOT_TOOL_MAX_STEPS } from "./plot-tools";

const executeOptions = { toolCallId: "test", messages: [], context: {} };

describe("createPlotTools", () => {
  it("returns a spec and reports it once", async () => {
    const created: PlotSpec[] = [];
    const tools = createPlotTools({ onPlotCreated: (plot) => created.push(plot) });

    const result = await tools.plot_function.execute?.(
      {
        kind: "cartesian",
        expression: "x^2",
        title: "Parabola",
        rangeMin: -2,
        rangeMax: 2,
        samples: 64,
      },
      executeOptions,
    );

    expect(result).toMatchObject({
      plot: {
        kind: "cartesian",
        title: "Parabola",
        expression: "x^2",
        range: { min: -2, max: 2 },
        samples: 64,
      },
    });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ kind: "cartesian" });
  });

  it("supports parametric, polar, and scatter specs", async () => {
    const tools = createPlotTools();

    const parametric = await tools.plot_function.execute?.(
      { kind: "parametric", xExpression: "cos(t)", yExpression: "sin(t)" },
      executeOptions,
    );
    const polar = await tools.plot_function.execute?.(
      { kind: "polar", expression: "2cos(theta)" },
      executeOptions,
    );
    const scatter = await tools.plot_function.execute?.(
      { kind: "scatter", xExpression: "t", yExpression: "t^2" },
      executeOptions,
    );

    expect(parametric).toMatchObject({ plot: { kind: "parametric" } });
    expect(polar).toMatchObject({ plot: { kind: "polar" } });
    expect(scatter).toMatchObject({ plot: { kind: "scatter" } });
  });

  it("returns a safe error for an invalid expression", async () => {
    const created: PlotSpec[] = [];
    const tools = createPlotTools({ onPlotCreated: (plot) => created.push(plot) });

    const result = await tools.plot_function.execute?.(
      { kind: "cartesian", expression: "x = 1" },
      executeOptions,
    );

    expect(result).toMatchObject({ error: expect.stringContaining("Unexpected character") });
    expect(created).toHaveLength(0);
  });

  it("returns a safe error when the range produces no finite points", async () => {
    const tools = createPlotTools();

    const result = await tools.plot_function.execute?.(
      { kind: "cartesian", expression: "sqrt(-1)" },
      executeOptions,
    );

    expect(result).toMatchObject({ error: expect.stringContaining("no finite points") });
  });

  it("caps the number of plots per answer", async () => {
    const created: PlotSpec[] = [];
    const tools = createPlotTools({ onPlotCreated: (plot) => created.push(plot) });
    const request = { kind: "cartesian" as const, expression: "x", samples: 16 };

    const results = [];
    for (let index = 0; index <= 4; index += 1) {
      results.push(await tools.plot_function.execute?.(request, executeOptions));
    }

    expect(results.slice(0, 4).every((result) => result && "plot" in result)).toBe(true);
    expect(results[4]).toMatchObject({ error: expect.stringContaining("At most 4 plots") });
    expect(created).toHaveLength(4);
  });

  it("keeps the loop bound generous enough for four plots and an answer", () => {
    expect(PLOT_TOOL_MAX_STEPS).toBeGreaterThan(4);
  });
});
