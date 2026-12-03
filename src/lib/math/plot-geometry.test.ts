import { describe, expect, it } from "vitest";

import {
  buildPlotGeometry,
  computePlotViewport,
  formatPlotNumber,
  niceTicks,
  PLOT_VIEWBOX_HEIGHT,
  PLOT_VIEWBOX_PADDING,
  PLOT_VIEWBOX_WIDTH,
} from "./plot-geometry";
import { createPlotSpec } from "./plot-spec";
import { samplePlot } from "./plot-sampling";

describe("niceTicks", () => {
  it("uses readable steps for a symmetric range", () => {
    expect(niceTicks(-10, 10, 5)).toEqual([-10, -5, 0, 5, 10]);
  });

  it("uses a coarser step for a unit range", () => {
    expect(niceTicks(0, 1, 5)).toEqual([0, 0.5, 1]);
  });

  it("returns nothing for invalid ranges", () => {
    expect(niceTicks(1, 1)).toEqual([]);
    expect(niceTicks(Number.NaN, 2)).toEqual([]);
  });
});

describe("formatPlotNumber", () => {
  it("formats ordinary and extreme values", () => {
    expect(formatPlotNumber(0)).toBe("0");
    expect(formatPlotNumber(1.23456)).toBe("1.235");
    expect(formatPlotNumber(120_000)).toBe("1.2e5");
    expect(formatPlotNumber(0.0002)).toBe("2.0e-4");
  });
});

describe("computePlotViewport", () => {
  it("keeps the cartesian x range and fits y to the data", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "x^2",
      rangeMin: -2,
      rangeMax: 2,
      samples: 32,
    });
    const viewport = computePlotViewport(plot, samplePlot(plot));

    expect(viewport.xMin).toBeLessThan(-2);
    expect(viewport.xMax).toBeGreaterThan(2);
    expect(viewport.yMin).toBeLessThan(0);
    expect(viewport.yMax).toBeGreaterThan(4);
  });

  it("uses equal axis scales for polar plots", () => {
    const plot = createPlotSpec({
      kind: "polar",
      expression: "2",
      rangeMin: 0,
      rangeMax: 2 * Math.PI,
      samples: 64,
    });
    const viewport = computePlotViewport(plot, samplePlot(plot));
    const xSpan = viewport.xMax - viewport.xMin;
    const ySpan = viewport.yMax - viewport.yMin;
    const innerWidth = PLOT_VIEWBOX_WIDTH - PLOT_VIEWBOX_PADDING * 2;
    const innerHeight = PLOT_VIEWBOX_HEIGHT - PLOT_VIEWBOX_PADDING * 2;

    expect(xSpan / ySpan).toBeCloseTo(innerWidth / innerHeight, 6);
  });
});

describe("buildPlotGeometry", () => {
  it("builds paths and axis positions for a cartesian plot", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "x^2",
      rangeMin: -2,
      rangeMax: 2,
      samples: 32,
    });
    const geometry = buildPlotGeometry(plot, samplePlot(plot));

    expect(geometry.paths).toHaveLength(1);
    expect(geometry.paths[0]).toMatch(/^M/);
    expect(geometry.markers).toHaveLength(0);
    expect(geometry.xAxisY).not.toBeNull();
    expect(geometry.yAxisX).not.toBeNull();
  });

  it("builds markers instead of paths for scatter plots", () => {
    const plot = createPlotSpec({
      kind: "scatter",
      xExpression: "t",
      yExpression: "t^2",
      rangeMin: 0,
      rangeMax: 2,
      samples: 16,
    });
    const geometry = buildPlotGeometry(plot, samplePlot(plot));

    expect(geometry.paths).toHaveLength(0);
    expect(geometry.markers).toHaveLength(16);
    expect(geometry.markers[0]?.cx).toBeGreaterThan(0);
  });

  it("keeps domain gaps as separate subpaths", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "1/x",
      rangeMin: -1,
      rangeMax: 1,
      samples: 17,
    });
    const geometry = buildPlotGeometry(plot, samplePlot(plot));

    expect(geometry.paths).toHaveLength(2);
  });

  it("renders isolated finite points as markers", () => {
    const plot = createPlotSpec({
      kind: "cartesian",
      expression: "sqrt(-(x^2-1)^2)",
      rangeMin: -1,
      rangeMax: 1,
      samples: 17,
    });
    const sample = samplePlot(plot);
    const geometry = buildPlotGeometry(plot, sample);

    expect(sample.points).toHaveLength(2);
    expect(sample.segments).toHaveLength(2);
    expect(geometry.paths).toHaveLength(0);
    expect(geometry.markers).toHaveLength(2);
  });
});
