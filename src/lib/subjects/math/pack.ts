import type { ToolSet } from "ai";

import {
  createEquationCheckTools,
  type EquationCheckToolOptions,
} from "@/lib/math/equation-check-tools";
import { createPlotTools, type PlotToolOptions } from "@/lib/math/plot-tools";
import { createStepExplanationTools, type StepExplanationToolOptions } from "@/lib/math/step-tools";
import { BASE_MATH_TOOL_MAX_STEPS } from "@/lib/math/tool-budget";
import { createUnitTools, type UnitToolOptions } from "@/lib/math/unit-tools";
import type { SubjectToolPack } from "@/lib/subjects/types";

const PLOT_RULES = [
  "When a graph would help, call plot_function instead of drawing ASCII art or listing coordinates.",
  "Use plain ASCII math in tool arguments, not LaTeX. Supported kinds: cartesian y=f(x) with x, parametric x(t),y(t) with t, polar r(theta) with theta in radians, and scatter of sampled x(t),y(t) points.",
  "Choose a range that shows the relevant behavior. Call plot_function once per plot and at most four times per answer.",
  "Never invent data points or claim a plot is more precise than its range and sample count.",
].join(" ");

const EQUATION_CHECK_RULES = [
  "When a numeric result matters, call check_equation before telling the learner it is correct.",
  'Pass both sides as plain ASCII expressions, not LaTeX, and substitute finite values, for example {"x": 2}.',
  "Use it for arithmetic, proposed solutions, and substitutions.",
  "A verified check covers only the values substituted. It does not prove an identity, that a solution is unique, or that your derivation is valid.",
  "Never call a result verified unless check_equation returned verified true. Explain a failed check instead of hiding it.",
].join(" ");

const UNIT_CONVERSION_RULES = [
  "When a measured value must be converted, call convert_units instead of doing the arithmetic yourself.",
  "Use unit names or symbols of the same dimension, for example m, km, cm, in, ft, mi, kg, g, lb, s, min, h, K, celsius, fahrenheit, L, mL, m/s, km/h, mph, J, cal, kWh, Pa, atm, psi, N, W, Hz, rad, and deg.",
  "Values below absolute zero are rejected. Do not switch dimensions or invent a unit.",
  "When significant figures matter, pass significantFigures to convert_units, or call significant_figures to count or round a measured value. Pass measured values as strings to preserve trailing zeros.",
  "Use at most four unit or significant-figure tools per answer in total.",
  "Present the app's converted result rather than restating different arithmetic, and do not claim more precision than the significant figures support.",
].join(" ");

const STEP_EXPLANATION_RULES = [
  "When a derivation has several algebraic rewrites, call explain_steps once with the ordered steps instead of only describing them in prose.",
  'Each step has a short label and a before/after expression. Use plain ASCII, not LaTeX, and finite values such as {"x": 2} for the substitution that checks the rewrite.',
  "The app checks that before and after agree at the substituted values. It does not prove the rewrite for every value or the rest of the derivation.",
  "Use explain_steps for rewrites such as factoring, expanding, or simplifying. Use check_equation for a proposed solution or a numeric result.",
  "If a step comes back unverified, leave it visible as unverified and explain the issue in prose. Never describe a failed step as verified.",
  "Call explain_steps once per answer with up to eight steps. A malformed call can be retried once.",
].join(" ");

export const MATH_PACK_PROMPT = [
  PLOT_RULES,
  EQUATION_CHECK_RULES,
  UNIT_CONVERSION_RULES,
  STEP_EXPLANATION_RULES,
].join(" ");

export type MathPackOptions = {
  onPlotCreated?: PlotToolOptions["onPlotCreated"];
  onCheckCreated?: EquationCheckToolOptions["onCheckCreated"];
  onUnitCreated?: UnitToolOptions["onResultCreated"];
  onStepCreated?: StepExplanationToolOptions["onExplanationCreated"];
};

/**
 * The math pack: deterministic plots, numeric equation checks, unit
 * conversion, significant figures, and step explanations. It reads no private
 * course material, so it depends only on the model's tool support and the
 * shared context budget, not on material tools.
 */
export function createMathPack(options: MathPackOptions = {}, isAvailable = true): SubjectToolPack {
  const tools: ToolSet = {
    ...createPlotTools({ onPlotCreated: options.onPlotCreated }),
    ...createEquationCheckTools({ onCheckCreated: options.onCheckCreated }),
    ...createUnitTools({ onResultCreated: options.onUnitCreated }),
    ...createStepExplanationTools({ onExplanationCreated: options.onStepCreated }),
  };

  return {
    id: "math",
    isAvailable,
    tools,
    prompt: MATH_PACK_PROMPT,
    maxSteps: BASE_MATH_TOOL_MAX_STEPS,
  };
}
