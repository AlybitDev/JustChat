import { z } from "zod";

import { compileExpression, ExpressionError } from "@/lib/math/expression";
import { samplePlot } from "@/lib/math/plot-sampling";

export const PLOT_KINDS = ["cartesian", "parametric", "polar", "scatter"] as const;
export type PlotKind = (typeof PLOT_KINDS)[number];

export const PLOT_SPEC_VERSION = 1;
export const MAX_PLOTS_PER_MESSAGE = 4;
export const MAX_PLOT_EXPRESSION_LENGTH = 300;
export const MAX_PLOT_TITLE_LENGTH = 80;
export const MIN_PLOT_SAMPLES = 16;
export const MAX_PLOT_SAMPLES = 800;
export const DEFAULT_PLOT_SAMPLES = 400;
export const MAX_PLOT_RANGE_ABS = 1_000_000;

/** Context budget reserved for plot tool calls, specs, and prompt overhead. */
export const PLOT_TOOL_CONTEXT_RESERVE_TOKENS = 2_500;

/** Do not enable plots below this base context; there is no useful headroom. */
export const PLOT_TOOL_MIN_CONTEXT_TOKENS = 4_000;

/** Keep this much room for the current turn before reserving plot space. */
export const PLOT_TOOL_HISTORY_FLOOR_TOKENS = 2_048;

/**
 * Enable plots only when the model window can spare a useful result budget.
 * Small windows keep their previous admission path instead of losing headroom.
 */
export function getPlotToolBudget(
  baseContextLimit: number,
  otherReserveTokens = 0,
): {
  enabled: boolean;
  reserveTokens: number;
} {
  if (!Number.isFinite(baseContextLimit) || baseContextLimit < PLOT_TOOL_MIN_CONTEXT_TOKENS) {
    return { enabled: false, reserveTokens: 0 };
  }

  const historyHeadroom =
    baseContextLimit -
    (Number.isFinite(otherReserveTokens) ? Math.max(0, otherReserveTokens) : 0) -
    PLOT_TOOL_HISTORY_FLOOR_TOKENS;
  if (historyHeadroom <= 0) {
    return { enabled: false, reserveTokens: 0 };
  }

  return {
    enabled: true,
    reserveTokens: Math.min(PLOT_TOOL_CONTEXT_RESERVE_TOKENS, historyHeadroom),
  };
}

const UNSTORABLE_TEXT_MESSAGE = "Plot title contains an unsupported character.";

function hasStorableUnicode(value: string): boolean {
  if (value.includes("\u0000")) return false;

  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return false;
    }
  }

  return true;
}

const plotTitleTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_PLOT_TITLE_LENGTH)
  .refine(hasStorableUnicode, UNSTORABLE_TEXT_MESSAGE);

const optionalPlotTitleSchema = z
  .string()
  .trim()
  .max(MAX_PLOT_TITLE_LENGTH)
  .refine(hasStorableUnicode, UNSTORABLE_TEXT_MESSAGE)
  .optional();

const DEFAULT_CARTESIAN_RANGE = { min: -10, max: 10 } as const;
const DEFAULT_PARAMETRIC_RANGE = { min: 0, max: 2 * Math.PI } as const;

const plotTitleSchema = plotTitleTextSchema;

const plotRangeSchema = z
  .object({
    min: z.number().finite().min(-MAX_PLOT_RANGE_ABS).max(MAX_PLOT_RANGE_ABS),
    max: z.number().finite().min(-MAX_PLOT_RANGE_ABS).max(MAX_PLOT_RANGE_ABS),
  })
  .strict()
  .refine((range) => range.min < range.max, "Plot range must have min < max");

const plotBaseShape = {
  version: z.literal(PLOT_SPEC_VERSION),
  title: plotTitleSchema.nullable(),
  range: plotRangeSchema,
  samples: z.number().int().min(MIN_PLOT_SAMPLES).max(MAX_PLOT_SAMPLES),
};

export const cartesianPlotSchema = z
  .object({
    ...plotBaseShape,
    kind: z.literal("cartesian"),
    expression: z.string().trim().min(1).max(MAX_PLOT_EXPRESSION_LENGTH),
  })
  .strict();

export const parametricPlotSchema = z
  .object({
    ...plotBaseShape,
    kind: z.literal("parametric"),
    xExpression: z.string().trim().min(1).max(MAX_PLOT_EXPRESSION_LENGTH),
    yExpression: z.string().trim().min(1).max(MAX_PLOT_EXPRESSION_LENGTH),
  })
  .strict();

export const polarPlotSchema = z
  .object({
    ...plotBaseShape,
    kind: z.literal("polar"),
    expression: z.string().trim().min(1).max(MAX_PLOT_EXPRESSION_LENGTH),
  })
  .strict();

export const scatterPlotSchema = z
  .object({
    ...plotBaseShape,
    kind: z.literal("scatter"),
    xExpression: z.string().trim().min(1).max(MAX_PLOT_EXPRESSION_LENGTH),
    yExpression: z.string().trim().min(1).max(MAX_PLOT_EXPRESSION_LENGTH),
  })
  .strict();

export const plotSpecSchema = z.discriminatedUnion("kind", [
  cartesianPlotSchema,
  parametricPlotSchema,
  polarPlotSchema,
  scatterPlotSchema,
]);

export const messagePlotsSchema = z.array(plotSpecSchema).max(MAX_PLOTS_PER_MESSAGE);

export type PlotSpec = z.infer<typeof plotSpecSchema>;
export type CartesianPlotSpec = z.infer<typeof cartesianPlotSchema>;
export type ParametricPlotSpec = z.infer<typeof parametricPlotSchema>;
export type PolarPlotSpec = z.infer<typeof polarPlotSchema>;
export type ScatterPlotSpec = z.infer<typeof scatterPlotSchema>;

export const plotFunctionInputSchema = z.object({
  kind: z
    .enum(PLOT_KINDS)
    .default("cartesian")
    .describe(
      "cartesian: y=f(x); parametric: x(t), y(t); polar: r(theta); scatter: sampled x(t), y(t) points",
    ),
  title: optionalPlotTitleSchema.describe("Short title shown above the plot"),
  expression: z
    .string()
    .trim()
    .min(1)
    .max(MAX_PLOT_EXPRESSION_LENGTH)
    .optional()
    .describe("Expression for cartesian y=f(x) or polar r(theta). Use plain ASCII math."),
  xExpression: z
    .string()
    .trim()
    .min(1)
    .max(MAX_PLOT_EXPRESSION_LENGTH)
    .optional()
    .describe("x(t) for parametric or scatter plots"),
  yExpression: z
    .string()
    .trim()
    .min(1)
    .max(MAX_PLOT_EXPRESSION_LENGTH)
    .optional()
    .describe("y(t) for parametric or scatter plots"),
  rangeMin: z
    .number()
    .finite()
    .min(-MAX_PLOT_RANGE_ABS)
    .max(MAX_PLOT_RANGE_ABS)
    .optional()
    .describe("Start of the x, t, or theta range"),
  rangeMax: z
    .number()
    .finite()
    .min(-MAX_PLOT_RANGE_ABS)
    .max(MAX_PLOT_RANGE_ABS)
    .optional()
    .describe("End of the x, t, or theta range"),
  samples: z
    .number()
    .int()
    .min(MIN_PLOT_SAMPLES)
    .max(MAX_PLOT_SAMPLES)
    .optional()
    .describe("Number of evaluated points; defaults to 400"),
});

export type PlotFunctionInput = z.infer<typeof plotFunctionInputSchema>;

export class PlotSpecError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlotSpecError";
  }
}

function requireExpression(value: string | undefined, field: string, kind: PlotKind): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new PlotSpecError(`${kind} plots need ${field}.`);
  }
  return trimmed;
}

function compilePlotExpression(source: string, variable: string, label: string): string {
  try {
    compileExpression(source, { variables: [variable] });
  } catch (error) {
    if (error instanceof ExpressionError) {
      throw new PlotSpecError(`${label}: ${error.message}`);
    }
    throw error;
  }
  return source;
}

function resolveRange(input: PlotFunctionInput, defaults: { min: number; max: number }) {
  const min = input.rangeMin ?? defaults.min;
  const max = input.rangeMax ?? defaults.max;

  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    throw new PlotSpecError("Plot range values must be finite numbers.");
  }
  if (Math.abs(min) > MAX_PLOT_RANGE_ABS || Math.abs(max) > MAX_PLOT_RANGE_ABS) {
    throw new PlotSpecError(`Plot range values must stay within ±${MAX_PLOT_RANGE_ABS}.`);
  }
  if (min >= max) {
    throw new PlotSpecError("Plot range must have a smaller start than end.");
  }

  return { min, max };
}

function resolveSamples(input: PlotFunctionInput): number {
  const samples = input.samples ?? DEFAULT_PLOT_SAMPLES;
  if (!Number.isInteger(samples) || samples < MIN_PLOT_SAMPLES || samples > MAX_PLOT_SAMPLES) {
    throw new PlotSpecError(
      `Use between ${MIN_PLOT_SAMPLES} and ${MAX_PLOT_SAMPLES} plot samples.`,
    );
  }
  return samples;
}

function resolveTitle(input: PlotFunctionInput): string | null {
  const title = input.title?.trim();
  if (!title) return null;
  if (title.length > MAX_PLOT_TITLE_LENGTH) {
    throw new PlotSpecError(`Plot titles can use at most ${MAX_PLOT_TITLE_LENGTH} characters.`);
  }
  if (!hasStorableUnicode(title)) {
    throw new PlotSpecError(UNSTORABLE_TEXT_MESSAGE);
  }
  return title;
}

/**
 * Validate a flat tool request into a stored plot specification. Every
 * expression is compiled with the exact variable for its plot kind, and the
 * spec must yield at least one finite point before it can be shown.
 */
export function createPlotSpec(input: PlotFunctionInput): PlotSpec {
  const title = resolveTitle(input);
  const samples = resolveSamples(input);
  let spec: PlotSpec;

  switch (input.kind) {
    case "cartesian": {
      const expression = compilePlotExpression(
        requireExpression(input.expression, "an expression", input.kind),
        "x",
        "The expression",
      );
      spec = plotSpecSchema.parse({
        version: PLOT_SPEC_VERSION,
        kind: "cartesian",
        title,
        expression,
        range: resolveRange(input, DEFAULT_CARTESIAN_RANGE),
        samples,
      });
      break;
    }

    case "parametric": {
      const xExpression = compilePlotExpression(
        requireExpression(input.xExpression, "xExpression", input.kind),
        "t",
        "The x expression",
      );
      const yExpression = compilePlotExpression(
        requireExpression(input.yExpression, "yExpression", input.kind),
        "t",
        "The y expression",
      );
      spec = plotSpecSchema.parse({
        version: PLOT_SPEC_VERSION,
        kind: "parametric",
        title,
        xExpression,
        yExpression,
        range: resolveRange(input, DEFAULT_PARAMETRIC_RANGE),
        samples,
      });
      break;
    }

    case "polar": {
      const expression = compilePlotExpression(
        requireExpression(input.expression, "an expression", input.kind),
        "theta",
        "The expression",
      );
      spec = plotSpecSchema.parse({
        version: PLOT_SPEC_VERSION,
        kind: "polar",
        title,
        expression,
        range: resolveRange(input, DEFAULT_PARAMETRIC_RANGE),
        samples,
      });
      break;
    }

    case "scatter": {
      const xExpression = compilePlotExpression(
        requireExpression(input.xExpression, "xExpression", input.kind),
        "t",
        "The x expression",
      );
      const yExpression = compilePlotExpression(
        requireExpression(input.yExpression, "yExpression", input.kind),
        "t",
        "The y expression",
      );
      spec = plotSpecSchema.parse({
        version: PLOT_SPEC_VERSION,
        kind: "scatter",
        title,
        xExpression,
        yExpression,
        range: resolveRange(input, DEFAULT_PARAMETRIC_RANGE),
        samples,
      });
      break;
    }
  }

  const sample = samplePlot(spec);
  const minimumPoints = spec.kind === "scatter" ? 1 : 2;
  if (sample.points.length < minimumPoints) {
    throw new PlotSpecError("The expressions produced no finite points in that range.");
  }

  return spec;
}
