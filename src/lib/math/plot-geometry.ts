import type { PlotSpec } from "@/lib/math/plot-spec";
import type { PlotPoint, PlotSample } from "@/lib/math/plot-sampling";

export const PLOT_VIEWBOX_WIDTH = 640;
export const PLOT_VIEWBOX_HEIGHT = 400;
export const PLOT_VIEWBOX_PADDING = 40;

export type PlotViewport = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

export type PlotGeometry = {
  viewport: PlotViewport;
  xTicks: number[];
  yTicks: number[];
  paths: string[];
  markers: Array<{ cx: number; cy: number }>;
  xAxisY: number | null;
  yAxisX: number | null;
};

function paddedRange(min: number, max: number): { min: number; max: number } {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: -1, max: 1 };

  const span = max - min;
  if (span <= Number.EPSILON * Math.max(1, Math.abs(min), Math.abs(max))) {
    const center = (min + max) / 2;
    return { min: center - 1, max: center + 1 };
  }

  const padding = span * 0.06;
  return { min: min - padding, max: max + padding };
}

function expandToAspect(
  viewport: PlotViewport,
  width: number,
  height: number,
  padding: number,
): PlotViewport {
  const innerWidth = Math.max(1, width - padding * 2);
  const innerHeight = Math.max(1, height - padding * 2);
  const targetRatio = innerWidth / innerHeight;
  const xCenter = (viewport.xMin + viewport.xMax) / 2;
  const yCenter = (viewport.yMin + viewport.yMax) / 2;
  let xSpan = viewport.xMax - viewport.xMin;
  let ySpan = viewport.yMax - viewport.yMin;

  if (xSpan / ySpan > targetRatio) {
    ySpan = xSpan / targetRatio;
  } else {
    xSpan = ySpan * targetRatio;
  }

  return {
    xMin: xCenter - xSpan / 2,
    xMax: xCenter + xSpan / 2,
    yMin: yCenter - ySpan / 2,
    yMax: yCenter + ySpan / 2,
  };
}

function pointBounds(points: PlotPoint[]): {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
} {
  let xMin = Number.POSITIVE_INFINITY;
  let xMax = Number.NEGATIVE_INFINITY;
  let yMin = Number.POSITIVE_INFINITY;
  let yMax = Number.NEGATIVE_INFINITY;

  for (const point of points) {
    if (point.x < xMin) xMin = point.x;
    if (point.x > xMax) xMax = point.x;
    if (point.y < yMin) yMin = point.y;
    if (point.y > yMax) yMax = point.y;
  }

  if (!Number.isFinite(xMin) || !Number.isFinite(yMin)) {
    return { xMin: -1, xMax: 1, yMin: -1, yMax: 1 };
  }

  return { xMin, xMax, yMin, yMax };
}

/**
 * Pick a viewport from the spec and its finite sample. Cartesian plots keep
 * the requested x range and fit y to the data. Parametric, polar, and scatter
 * plots use equal axis scales so circles and angles keep their shape.
 */
export function computePlotViewport(
  spec: PlotSpec,
  sample: PlotSample,
  width = PLOT_VIEWBOX_WIDTH,
  height = PLOT_VIEWBOX_HEIGHT,
  padding = PLOT_VIEWBOX_PADDING,
): PlotViewport {
  const bounds = pointBounds(sample.points);
  const raw =
    spec.kind === "cartesian"
      ? {
          xMin: spec.range.min,
          xMax: spec.range.max,
          yMin: bounds.yMin,
          yMax: bounds.yMax,
        }
      : bounds;

  const xRange = paddedRange(raw.xMin, raw.xMax);
  const yRange = paddedRange(raw.yMin, raw.yMax);
  const viewport = {
    xMin: xRange.min,
    xMax: xRange.max,
    yMin: yRange.min,
    yMax: yRange.max,
  };

  return spec.kind === "cartesian" ? viewport : expandToAspect(viewport, width, height, padding);
}

/**
 * Round tick spacing to 1, 2, or 5 times a power of ten so labels stay
 * readable without a charting dependency.
 */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max || count < 2) {
    return [];
  }

  const roughStep = (max - min) / (count - 1);
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const residual = roughStep / magnitude;
  const multiplier = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10;
  const step = multiplier * magnitude;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];

  for (let value = start; value <= max + step * 1e-9; value += step) {
    const rounded = Number((Math.round(value / step) * step).toPrecision(12));
    if (ticks.length === 0 || rounded !== ticks[ticks.length - 1]) ticks.push(rounded);
    if (ticks.length > 100) break;
  }

  return ticks.length >= 2 ? ticks : [min, max];
}

export function formatPlotNumber(value: number): string {
  if (value === 0) return "0";

  const absolute = Math.abs(value);
  if (absolute >= 100_000 || absolute < 0.001) {
    return value.toExponential(1).replace("e+", "e");
  }

  return Number(value.toPrecision(4)).toString();
}

function project(
  point: PlotPoint,
  viewport: PlotViewport,
  width: number,
  height: number,
  padding: number,
): { cx: number; cy: number } {
  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;
  const xRatio = (point.x - viewport.xMin) / (viewport.xMax - viewport.xMin);
  const yRatio = (viewport.yMax - point.y) / (viewport.yMax - viewport.yMin);

  return {
    cx: padding + xRatio * innerWidth,
    cy: padding + yRatio * innerHeight,
  };
}

function coordinate(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function segmentPath(
  segment: PlotPoint[],
  viewport: PlotViewport,
  width: number,
  height: number,
  padding: number,
): string | null {
  if (segment.length < 2) return null;

  return segment
    .map((point, index) => {
      const projected = project(point, viewport, width, height, padding);
      return `${index === 0 ? "M" : "L"}${coordinate(projected.cx)} ${coordinate(projected.cy)}`;
    })
    .join(" ");
}

/**
 * Project a sample into SVG coordinates. Paths use one subpath per connected
 * run, so domain gaps do not become vertical connectors. Scatter plots expose
 * markers instead of paths.
 */
export function buildPlotGeometry(
  spec: PlotSpec,
  sample: PlotSample,
  width = PLOT_VIEWBOX_WIDTH,
  height = PLOT_VIEWBOX_HEIGHT,
  padding = PLOT_VIEWBOX_PADDING,
): PlotGeometry {
  const viewport = computePlotViewport(spec, sample, width, height, padding);
  const paths =
    spec.kind === "scatter"
      ? []
      : sample.segments
          .map((segment) => segmentPath(segment, viewport, width, height, padding))
          .filter((path): path is string => Boolean(path));

  // A domain that is only defined at isolated samples still gets visible dots.
  const markerPoints =
    spec.kind === "scatter"
      ? sample.points
      : sample.segments.filter((segment) => segment.length === 1).flat();
  const markers = markerPoints.map((point) => project(point, viewport, width, height, padding));

  const xAxisY =
    viewport.yMin <= 0 && viewport.yMax >= 0
      ? project({ x: 0, y: 0 }, viewport, width, height, padding).cy
      : null;
  const yAxisX =
    viewport.xMin <= 0 && viewport.xMax >= 0
      ? project({ x: 0, y: 0 }, viewport, width, height, padding).cx
      : null;

  return {
    viewport,
    xTicks: niceTicks(viewport.xMin, viewport.xMax),
    yTicks: niceTicks(viewport.yMin, viewport.yMax),
    paths,
    markers,
    xAxisY,
    yAxisX,
  };
}

/**
 * Map a tick value to the same SVG coordinates used by paths. Exported for the
 * chart renderer.
 */
export function projectTick(
  axis: "x" | "y",
  value: number,
  viewport: PlotViewport,
  width = PLOT_VIEWBOX_WIDTH,
  height = PLOT_VIEWBOX_HEIGHT,
  padding = PLOT_VIEWBOX_PADDING,
): number {
  const projected = project(
    axis === "x" ? { x: value, y: 0 } : { x: 0, y: value },
    viewport,
    width,
    height,
    padding,
  );
  return axis === "x" ? projected.cx : projected.cy;
}
