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
    let point: PlotPoint | null = null;
    try {
      const candidate = evaluate(parameter);
      if (isUsablePoint(candidate)) point = candidate;
    } catch (error) {
      if (!(error instanceof ExpressionError)) throw error;
    }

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
 * Reject a segment when the midpoint of two samples is nowhere near their
 * average. This catches poles such as 1/x and tan without treating ordinary
 * curvature as a gap. Sample count limits keep the extra evaluations bounded.
 */
function midpointDiscontinuous(
  fromParameter: number,
  toParameter: number,
  from: PlotPoint,
  to: PlotPoint,
  evaluate: SampleFunction,
): boolean {
  let midpoint: PlotPoint | null = null;
  try {
    const candidate = evaluate((fromParameter + toParameter) / 2);
    if (isUsablePoint(candidate)) midpoint = candidate;
  } catch (error) {
    if (!(error instanceof ExpressionError)) throw error;
  }

  if (!midpoint) return true;

  const gap = Math.hypot(to.x - from.x, to.y - from.y);
  if (gap === 0) return false;

  const deviation = Math.hypot(midpoint.x - (from.x + to.x) / 2, midpoint.y - (from.y + to.y) / 2);
  return deviation > Math.max(1, gap * 0.5);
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
