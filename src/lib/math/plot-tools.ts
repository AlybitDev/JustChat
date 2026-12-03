import "server-only";

import { tool } from "ai";

import {
  createPlotSpec,
  MAX_PLOTS_PER_MESSAGE,
  PlotSpecError,
  plotFunctionInputSchema,
  type PlotSpec,
} from "@/lib/math/plot-spec";

/** Model steps allowed for a plot-only tool loop: four plots plus a final answer. */
export const PLOT_TOOL_MAX_STEPS = 6;

const PLOT_TOOL_DESCRIPTION = [
  "Create a 2D mathematical plot from a validated expression specification.",
  "Call this when a graph would help the learner understand a function, curve, or set of points.",
  "Use plain ASCII math, not LaTeX. Supported kinds:",
  "cartesian: y = f(x), set expression with x;",
  "parametric: x(t), y(t), set xExpression and yExpression with t;",
  "polar: r(theta), set expression with theta in radians;",
  "scatter: sampled x(t), y(t) points, set xExpression and yExpression with t.",
  "Choose a range and sample count that show the relevant behavior. Call once per plot, at most four times per answer.",
  "Never invent coordinates or draw an ASCII graph yourself.",
].join(" ");

export type PlotToolOptions = {
  onPlotCreated?: (plot: PlotSpec) => void;
};

/**
 * Create the math plotting tool. The tool returns a stored plot specification,
 * never an image or model-authored coordinates. Failures become safe tool
 * results so a bad expression cannot break the stream.
 */
export function createPlotTools(options: PlotToolOptions = {}) {
  let created = 0;

  return {
    plot_function: tool({
      description: PLOT_TOOL_DESCRIPTION,
      inputSchema: plotFunctionInputSchema,
      execute: async (input) => {
        if (created >= MAX_PLOTS_PER_MESSAGE) {
          return { error: `At most ${MAX_PLOTS_PER_MESSAGE} plots can be added to one answer.` };
        }

        try {
          const plot = createPlotSpec(input);
          created += 1;
          options.onPlotCreated?.(plot);
          return { plot };
        } catch (error) {
          if (error instanceof PlotSpecError) {
            return { error: error.message };
          }

          console.error(
            "[math] failed to create plot",
            error instanceof Error ? error.name : "unknown error",
          );
          return { error: "The plot could not be created. Check the expressions and range." };
        }
      },
    }),
  };
}
