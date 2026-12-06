import "server-only";

import { tool } from "ai";

import {
  MAX_UNIT_RESULTS_PER_MESSAGE,
  significantFiguresInputSchema,
  unitConversionInputSchema,
  type MathUnitResult,
} from "@/lib/math/unit-contract";
import {
  createSignificantFiguresResult,
  createUnitConversion,
  UnitMathError,
} from "@/lib/math/units";

const CONVERT_UNITS_DESCRIPTION = [
  "Convert a measured value between units of the same dimension using the app's fixed unit registry.",
  "Use this instead of doing the conversion arithmetic yourself.",
  "Unit names and symbols are case-insensitive, for example m, km, cm, mm, in, ft, mi, kg, g, lb, s, min, h, K, celsius, fahrenheit, L, mL, m/s, km/h, mph, J, cal, kWh, Pa, atm, psi, N, W, Hz, rad, and deg. Write °C or °F for temperature; bare C and F mean coulomb and farad and are not supported.",
  "Temperature conversions handle offsets. Values below absolute zero are rejected.",
  "Set significantFigures to round the result for display. Omit it for general precision.",
  `Call at most ${MAX_UNIT_RESULTS_PER_MESSAGE} unit or significant-figure tools per answer in total.`,
].join(" ");

const SIGNIFICANT_FIGURES_DESCRIPTION = [
  "Count significant figures in a measured decimal value and optionally round it.",
  'Pass value as a string to preserve trailing zeros, for example "0.00450".',
  "Set roundTo to round to that many significant figures. The app rejects a roundTo larger than the counted figures because that would invent precision.",
  "Use this before presenting a final measured value or when checking a learner's significant figures.",
  `Call at most ${MAX_UNIT_RESULTS_PER_MESSAGE} unit or significant-figure tools per answer in total.`,
].join(" ");

export type UnitToolOptions = {
  onResultCreated?: (result: MathUnitResult) => void;
};

/**
 * Create the deterministic unit-conversion and significant-figure tools.
 * Every attempt, including an invalid one, counts toward the per-answer cap so
 * the model cannot retry bad calls and still spend the full allowance.
 */
export function createUnitTools(options: UnitToolOptions = {}) {
  let attempted = 0;

  function createResult(factory: () => MathUnitResult) {
    if (attempted >= MAX_UNIT_RESULTS_PER_MESSAGE) {
      return {
        error: `At most ${MAX_UNIT_RESULTS_PER_MESSAGE} unit or significant-figure results can be produced in one answer.`,
      };
    }

    attempted += 1;

    try {
      const result = factory();
      options.onResultCreated?.(result);
      return { result };
    } catch (error) {
      if (error instanceof UnitMathError) {
        return { error: error.message };
      }

      console.error(
        "[math] failed to compute unit result",
        error instanceof Error ? error.name : "unknown error",
      );
      return {
        error: "The unit calculation failed. Check the unit names and value.",
      };
    }
  }

  return {
    convert_units: tool({
      description: CONVERT_UNITS_DESCRIPTION,
      inputSchema: unitConversionInputSchema,
      execute: async (input) => createResult(() => createUnitConversion(input)),
    }),
    significant_figures: tool({
      description: SIGNIFICANT_FIGURES_DESCRIPTION,
      inputSchema: significantFiguresInputSchema,
      execute: async (input) => createResult(() => createSignificantFiguresResult(input)),
    }),
  };
}
