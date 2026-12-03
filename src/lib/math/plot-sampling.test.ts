import { describe, expect, it } from "vitest";

import { createPlotSpec } from "./plot-spec";
import { MAX_PLOT_ABS_COORDINATE, samplePlot } from "./plot-sampling";

describe("samplePlot", () => {
  it("samples a cartesian function across its requested range", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "x^2",
      rangeMin: -1,
      rangeMax: 1,
      samples: 17,
    });
    const sample = samplePlot(plot);

    expect(sample.points).toHaveLength(17);
    expect(sample.segments).toHaveLength(1);
    expect(sample.points[0]).toMatchObject({ x: -1, y: 1 });
    expect(sample.points[8]).toMatchObject({ x: 0, y: 0 });
    expect(sample.points[16]).toMatchObject({ x: 1, y: 1 });
  });

  it("splits a line at an undefined sample instead of connecting across it", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "1/x",
      rangeMin: -1,
      rangeMax: 1,
      samples: 17,
    });
    const sample = samplePlot(plot);

    expect(sample.points).toHaveLength(16);
    expect(sample.segments).toHaveLength(2);
    expect(sample.segments.map((segment) => segment.length)).toEqual([8, 8]);
  });

  it("detects a pole even when no sample lands exactly on it", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "1/x",
      rangeMin: -1,
      rangeMax: 1,
      samples: 16,
    });
    const sample = samplePlot(plot);

    expect(sample.points).toHaveLength(16);
    expect(sample.segments).toHaveLength(2);
  });

  it("does not split a steep but continuous parabola at its vertex", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "1000*x^2",
      rangeMin: -1,
      rangeMax: 1,
      samples: 16,
    });
    const sample = samplePlot(plot);

    expect(sample.points).toHaveLength(16);
    expect(sample.segments).toHaveLength(1);
  });

  it("keeps a continuous curve with an off-center spike connected", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "1000*x^2+x-4.44",
      rangeMin: -1,
      rangeMax: 1,
      samples: 16,
    });
    const sample = samplePlot(plot);

    expect(sample.points).toHaveLength(16);
    expect(sample.segments).toHaveLength(1);
  });

  it("detects a pole that is not centered between samples", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "1/(x-0.005)",
      rangeMin: -1,
      rangeMax: 1,
      samples: 16,
    });
    const sample = samplePlot(plot);

    expect(sample.points).toHaveLength(16);
    expect(sample.segments).toHaveLength(2);
  });

  it("keeps a partial domain as one segment", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "sqrt(x)",
      rangeMin: -1,
      rangeMax: 1,
      samples: 17,
    });
    const sample = samplePlot(plot);

    expect(sample.points).toHaveLength(9);
    expect(sample.points[0]).toMatchObject({ x: 0, y: 0 });
    expect(sample.points[8]).toMatchObject({ x: 1, y: 1 });
    expect(sample.segments).toHaveLength(1);
  });

  it("converts polar coordinates to cartesian points", () => {
    const plot = createPlotSpec({
      kind: "polar",
      expression: "2",
      rangeMin: 0,
      rangeMax: 2 * Math.PI,
      samples: 17,
    });
    const sample = samplePlot(plot);

    expect(sample.points).toHaveLength(17);
    expect(sample.points[0]).toMatchObject({ x: expect.closeTo(2, 6), y: expect.closeTo(0, 6) });
    expect(sample.points[4]).toMatchObject({ x: expect.closeTo(0, 6), y: expect.closeTo(2, 6) });
    expect(sample.points[8]).toMatchObject({ x: expect.closeTo(-2, 6), y: expect.closeTo(0, 6) });
  });

  it("samples parametric curves and scatter points from expressions", () => {
    const parametric = samplePlot(
      createPlotSpec({
        kind: "parametric",
        xExpression: "cos(t)",
        yExpression: "sin(t)",
        rangeMin: 0,
        rangeMax: Math.PI,
        samples: 17,
      }),
    );
    expect(parametric.points).toHaveLength(17);
    expect(parametric.points[0]).toMatchObject({
      x: expect.closeTo(1, 6),
      y: expect.closeTo(0, 6),
    });
    expect(parametric.points[8]).toMatchObject({
      x: expect.closeTo(0, 6),
      y: expect.closeTo(1, 6),
    });

    const scatter = samplePlot(
      createPlotSpec({
        kind: "scatter",
        xExpression: "t",
        yExpression: "t^2",
        rangeMin: 0,
        rangeMax: 2,
        samples: 17,
      }),
    );
    expect(scatter.points).toHaveLength(17);
    expect(scatter.points[0]).toEqual({ x: 0, y: 0 });
    expect(scatter.points[8]).toEqual({ x: 1, y: 1 });
    expect(scatter.points[16]).toEqual({ x: 2, y: 4 });
  });

  it("drops coordinates beyond the chart safety limit", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "1e5/x",
      rangeMin: 0.01,
      rangeMax: 1,
      samples: 17,
    });
    const sample = samplePlot(plot);

    expect(sample.points.length).toBeGreaterThan(0);
    expect(
      sample.points.every(
        (point) =>
          Math.abs(point.x) <= MAX_PLOT_ABS_COORDINATE &&
          Math.abs(point.y) <= MAX_PLOT_ABS_COORDINATE,
      ),
    ).toBe(true);
  });

  it("propagates an invalid expression instead of returning an empty plot", () => {
    expect(() =>
      samplePlot({
        version: 1,
        kind: "cartesian",
        title: null,
        expression: "log(10)",
        range: { min: -1, max: 1 },
        samples: 16,
      }),
    ).toThrow(/Unknown function: log/);
  });

  it("rejects a sample count outside the hard sampling backstop", () => {
    expect(() =>
      samplePlot({
        version: 1,
        kind: "cartesian",
        title: null,
        expression: "x",
        range: { min: -1, max: 1 },
        samples: 10_000,
      }),
    ).toThrow(/outside the supported range/);
  });
});
