import { compileExpression, ExpressionError } from "@/lib/math/expression";
import type { PlotSpec } from "@/lib/math/plot-spec";

/** Largest absolute coordinate a plot may contain before it is treated as off-chart. */
export const MAX_PLOT_ABS_COORDINATE = 1_000_000;

export type PlotPoint = { x: number; y: number };

export type PlotSample = {
  /** Every finite point, in parameter order. */
  points: PlotPoint[];
  /** Connected runs for line plots. Invalid or off-chart points start a new run. */
  segments: PlotPoint[][];
};

type SampleFunction = (parameter: number) => PlotPoint;

function isUsablePoint(point: PlotPoint): boolean {
  return (
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    Math.abs(point.x) <= MAX_PLOT_ABS_COORDINATE &&
    Math.abs(point.y) <= MAX_PLOT_ABS_COORDINATE
  );
}

/** Largest sample count any caller may request, even outside the Zod contract. */
const MAX_SAMPLING_POINTS = 8_000;

function parameterValues(min: number, max: number, samples: number): number[] {
  if (!Number.isInteger(samples) || samples < 2 || samples > MAX_SAMPLING_POINTS) {
    throw new Error("Plot sample count is outside the supported range.");
  }

  const values: number[] = [];
  const span = max - min;
  for (let index = 0; index < samples; index += 1) {
    values.push(min + (span * index) / (samples - 1));
  }
  return values;
}

function collectSegments(
  min: number,
  max: number,
  samples: number,
  evaluate: SampleFunction,
): PlotSample {
  const points: PlotPoint[] = [];
  const segments: PlotPoint[][] = [];
  let current: PlotPoint[] = [];
  let previousParameter: number | null = null;
  let previousPoint: PlotPoint | null = null;

  for (const parameter of parameterValues(min, max, samples)) {
    const point = samplePoint(parameter, evaluate);

    if (!point) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
      previousParameter = null;
      previousPoint = null;
      continue;
    }

    if (
      previousParameter !== null &&
      previousPoint !== null &&
      midpointDiscontinuous(previousParameter, parameter, previousPoint, point, evaluate)
    ) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    }

    points.push(point);
    current.push(point);
    previousParameter = parameter;
    previousPoint = point;
  }

  if (current.length > 0) segments.push(current);
  return { points, segments };
}

/**
 * Reject a segment when refinement cannot explain the midpoint deviation as
 * ordinary curvature. A smooth function's midpoint error shrinks by roughly
 * four when the interval is halved; a pole does not converge. Sample count
 * limits keep the bounded refinement cheap.
 */
function midpointDiscontinuous(
  fromParameter: number,
  toParameter: number,
  from: PlotPoint,
  to: PlotPoint,
  evaluate: SampleFunction,
): boolean {
  return refineDiscontinuity(fromParameter, toParameter, from, to, evaluate, 0);
}

function samplePoint(parameter: number, evaluate: SampleFunction): PlotPoint | null {
  try {
    const candidate = evaluate(parameter);
    return isUsablePoint(candidate) ? candidate : null;
  } catch (error) {
    if (!(error instanceof ExpressionError)) throw error;
    return null;
  }
}

function midpointDeviation(from: PlotPoint, to: PlotPoint, midpoint: PlotPoint): number {
  return Math.hypot(midpoint.x - (from.x + to.x) / 2, midpoint.y - (from.y + to.y) / 2);
}

function crossesWithSpike(from: number, midpoint: number, to: number): boolean {
  if (from === 0 || to === 0 || Math.sign(from) === Math.sign(to)) return false;

  const endpointScale = Math.max(Math.abs(from), Math.abs(to));
  return Math.abs(midpoint) > Math.max(1, endpointScale * 2);
}

/**
 * A pole between two samples often keeps the endpoint values modest while the
 * midpoint spikes far beyond both. Catch that before a shrinking deviation can
 * look like smooth curvature.
 */
function hasPoleSpike(from: PlotPoint, midpoint: PlotPoint, to: PlotPoint): boolean {
  return crossesWithSpike(from.x, midpoint.x, to.x) || crossesWithSpike(from.y, midpoint.y, to.y);
}

function refineDiscontinuity(
  fromParameter: number,
  toParameter: number,
  from: PlotPoint,
  to: PlotPoint,
  evaluate: SampleFunction,
  depth: number,
): boolean {
  const midpointParameter = (fromParameter + toParameter) / 2;
  const midpoint = samplePoint(midpointParameter, evaluate);
  if (!midpoint) return true;

  const gap = Math.hypot(to.x - from.x, to.y - from.y);
  if (gap === 0) return false;

  const coarseDeviation = midpointDeviation(from, to, midpoint);
  if (coarseDeviation <= Math.max(1, gap * 0.5)) return false;
  if (depth >= 2) return true;

  const leftParameter = (fromParameter + midpointParameter) / 2;
  const rightParameter = (midpointParameter + toParameter) / 2;
  const left = samplePoint(leftParameter, evaluate);
  const right = samplePoint(rightParameter, evaluate);
  if (!left || !right) return true;

  const fineDeviation = Math.max(
    midpointDeviation(from, midpoint, left),
    midpointDeviation(midpoint, to, right),
  );

  // A spike needs a stronger contraction before it counts as curvature: a pole
  // can shrink by half and still be a pole. Smooth parabolas contract ~4x.
  if (hasPoleSpike(from, midpoint, to)) {
    return fineDeviation > coarseDeviation * 0.3;
  }

  // Curvature converges quickly under refinement. If it does not, treat the
  // interval as a pole rather than connecting across it.
  if (fineDeviation <= coarseDeviation * 0.75) return false;

  return (
    refineDiscontinuity(fromParameter, midpointParameter, from, midpoint, evaluate, depth + 1) ||
    refineDiscontinuity(midpointParameter, toParameter, midpoint, to, evaluate, depth + 1)
  );
}

function compile(source: string, variable: string) {
  return compileExpression(source, { variables: [variable] });
}

/**
 * Evaluate a plot specification into finite points. Evaluation is bounded by
 * the sample count already stored in the spec, and undefined or non-finite
 * samples split the line instead of ending the whole plot.
 */
export function samplePlot(spec: PlotSpec): PlotSample {
  switch (spec.kind) {
    case "cartesian": {
      const expression = compile(spec.expression, "x");
      return collectSegments(spec.range.min, spec.range.max, spec.samples, (x) => ({
        x,
        y: expression.evaluate({ x }),
      }));
    }

    case "parametric": {
      const xExpression = compile(spec.xExpression, "t");
      const yExpression = compile(spec.yExpression, "t");
      return collectSegments(spec.range.min, spec.range.max, spec.samples, (t) => ({
        x: xExpression.evaluate({ t }),
        y: yExpression.evaluate({ t }),
      }));
    }

    case "polar": {
      const expression = compile(spec.expression, "theta");
      return collectSegments(spec.range.min, spec.range.max, spec.samples, (theta) => {
        const radius = expression.evaluate({ theta });
        return {
          x: radius * Math.cos(theta),
          y: radius * Math.sin(theta),
        };
      });
    }

    case "scatter": {
      const xExpression = compile(spec.xExpression, "t");
      const yExpression = compile(spec.yExpression, "t");
      return collectSegments(spec.range.min, spec.range.max, spec.samples, (t) => ({
        x: xExpression.evaluate({ t }),
        y: yExpression.evaluate({ t }),
      }));
    }
  }
}
