/**
 * Shared unit-conversion contract: limits, dimensions, Zod input schemas, and
 * stored result schemas. This module intentionally excludes the unit registry
 * so client-side response validation does not bundle every unit definition.
 */

import { z } from "zod";

export const UNIT_CONVERSION_VERSION = 1;
export const MAX_UNIT_RESULTS_PER_MESSAGE = 4;
export const MAX_UNIT_NAME_LENGTH = 32;
/** Maximum significant figures the app will round to or display at general precision. Counting may report more digits from a long input. */
export const MAX_SIGNIFICANT_FIGURES = 12;
export const MAX_SIGNIFICANT_FIGURES_INPUT_LENGTH = 64;

export const UNIT_DIMENSIONS = [
  "length",
  "mass",
  "time",
  "temperature",
  "area",
  "volume",
  "speed",
  "energy",
  "pressure",
  "force",
  "power",
  "angle",
  "frequency",
] as const;

export type UnitDimension = (typeof UNIT_DIMENSIONS)[number];

export const unitDimensionSchema = z.enum(UNIT_DIMENSIONS);

export const unitConversionInputSchema = z.object({
  value: z.number().finite().describe("The measured value to convert"),
  from: z
    .string()
    .trim()
    .min(1)
    .max(MAX_UNIT_NAME_LENGTH)
    .describe("The unit to convert from, as a name or symbol such as m, kg, or celsius"),
  to: z
    .string()
    .trim()
    .min(1)
    .max(MAX_UNIT_NAME_LENGTH)
    .describe("The unit to convert to, as a name or symbol of the same dimension"),
  significantFigures: z
    .number()
    .int()
    .min(1)
    .max(MAX_SIGNIFICANT_FIGURES)
    .optional()
    .describe(
      "Round the converted value to this many significant figures (1-12). Omit for general precision",
    ),
});

export type UnitConversionInput = z.infer<typeof unitConversionInputSchema>;

export const significantFiguresInputSchema = z.object({
  value: z
    .union([
      z.string().trim().min(1).max(MAX_SIGNIFICANT_FIGURES_INPUT_LENGTH),
      z.number().finite(),
    ])
    .describe(
      'Measured value as a decimal string, for example "0.00450". Pass a string to preserve trailing zeros',
    ),
  roundTo: z
    .number()
    .int()
    .min(1)
    .max(MAX_SIGNIFICANT_FIGURES)
    .optional()
    .describe("Round the value to this many significant figures (1-12). Omit to only count them"),
});

export type SignificantFiguresInput = z.infer<typeof significantFiguresInputSchema>;

export const unitConversionResultSchema = z
  .object({
    kind: z.literal("conversion"),
    version: z.literal(UNIT_CONVERSION_VERSION),
    dimension: unitDimensionSchema,
    from: z.string().min(1).max(MAX_UNIT_NAME_LENGTH),
    to: z.string().min(1).max(MAX_UNIT_NAME_LENGTH),
    inputValue: z.number().finite(),
    outputValue: z.number().finite(),
    factor: z.number().finite().positive().nullable(),
    significantFigures: z.number().int().min(1).max(MAX_SIGNIFICANT_FIGURES).nullable(),
    formatted: z.string().min(1).max(64),
    scientific: z.string().min(1).max(64).nullable(),
  })
  .strict();

export const significantFiguresResultSchema = z
  .object({
    kind: z.literal("significant_figures"),
    version: z.literal(UNIT_CONVERSION_VERSION),
    input: z.string().min(1).max(MAX_SIGNIFICANT_FIGURES_INPUT_LENGTH),
    figures: z.number().int().min(1).max(MAX_SIGNIFICANT_FIGURES_INPUT_LENGTH),
    ambiguous: z.boolean(),
    roundedTo: z.number().int().min(1).max(MAX_SIGNIFICANT_FIGURES).nullable(),
    rounded: z.string().min(1).max(64).nullable(),
    scientific: z.string().min(1).max(64).nullable(),
  })
  .strict();

export const mathUnitResultSchema = z.discriminatedUnion("kind", [
  unitConversionResultSchema,
  significantFiguresResultSchema,
]);

export const messageMathUnitsSchema = z
  .array(mathUnitResultSchema)
  .max(MAX_UNIT_RESULTS_PER_MESSAGE);

export type UnitConversionResult = z.infer<typeof unitConversionResultSchema>;
export type SignificantFiguresResult = z.infer<typeof significantFiguresResultSchema>;
export type MathUnitResult = z.infer<typeof mathUnitResultSchema>;
