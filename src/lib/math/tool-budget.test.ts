import { describe, expect, it } from "vitest";

import {
  getMathToolBudget,
  MATH_TOOL_CONTEXT_RESERVE_TOKENS,
  MATH_TOOL_HISTORY_FLOOR_TOKENS,
  MATH_TOOL_MIN_CONTEXT_TOKENS,
  MAX_MATH_TOOL_STEPS,
  shouldStopToolLoop,
} from "./tool-budget";

describe("getMathToolBudget", () => {
  it("disables math tools when the context has no useful headroom", () => {
    expect(getMathToolBudget(MATH_TOOL_MIN_CONTEXT_TOKENS - 1)).toEqual({
      enabled: false,
      reserveTokens: 0,
    });
  });

  it("keeps the history floor on a small window", () => {
    expect(getMathToolBudget(MATH_TOOL_MIN_CONTEXT_TOKENS)).toEqual({
      enabled: true,
      reserveTokens: MATH_TOOL_MIN_CONTEXT_TOKENS - MATH_TOOL_HISTORY_FLOOR_TOKENS,
    });
  });

  it("caps the reserve on a large window", () => {
    expect(getMathToolBudget(100_000)).toEqual({
      enabled: true,
      reserveTokens: MATH_TOOL_CONTEXT_RESERVE_TOKENS,
    });
  });

  it("yields to an existing material reserve and keeps the history floor", () => {
    expect(getMathToolBudget(MATH_TOOL_MIN_CONTEXT_TOKENS, 2_000)).toEqual({
      enabled: false,
      reserveTokens: 0,
    });
    expect(getMathToolBudget(8_000, 2_000)).toEqual({
      enabled: true,
      reserveTokens: MATH_TOOL_CONTEXT_RESERVE_TOKENS,
    });
  });

  it("leaves room for four plots, four checks, and a final answer", () => {
    expect(MAX_MATH_TOOL_STEPS).toBeGreaterThan(8);
  });
});

describe("shouldStopToolLoop", () => {
  const step = (...toolNames: string[]) => ({
    toolResults: toolNames.map((toolName) => ({
      toolName,
      output:
        toolName === "plot_function"
          ? { plot: { kind: "cartesian" } }
          : toolName === "check_equation"
            ? { check: { verified: true } }
            : { ok: true },
    })),
  });

  it("keeps material-only replies at the material step limit", () => {
    const materialOnly = Array.from({ length: 8 }, () => step("list_course_materials"));

    expect(shouldStopToolLoop(materialOnly.slice(0, 7), 8, 10)).toBe(false);
    expect(shouldStopToolLoop(materialOnly, 8, 10)).toBe(true);
  });

  it("keeps plot-only replies at the pre-existing math step limit", () => {
    const plotOnly = Array.from({ length: 6 }, () => step("plot_function"));

    expect(shouldStopToolLoop(plotOnly.slice(0, 5), 0, 10)).toBe(false);
    expect(shouldStopToolLoop(plotOnly, 0, 10)).toBe(true);
    expect(
      shouldStopToolLoop(
        [step("plot_function"), ...Array.from({ length: 7 }, () => step("read_material_page"))],
        8,
        10,
      ),
    ).toBe(true);
  });

  it("earns extra steps only from successful numeric checks", () => {
    const oneCheck = [
      step("check_equation"),
      ...Array.from({ length: 7 }, () => step("read_material_page")),
    ];
    const oneCheckPlusOne = [...oneCheck, step("read_material_page")];
    const oneCheckPlusTwo = [...oneCheck, step("read_material_page"), step("read_material_page")];

    expect(shouldStopToolLoop(oneCheck, 8, 10)).toBe(false);
    expect(shouldStopToolLoop(oneCheckPlusOne, 8, 10)).toBe(false);
    expect(shouldStopToolLoop(oneCheckPlusTwo, 8, 10)).toBe(true);
  });

  it("caps earned steps at the combined material and math budget", () => {
    const fourChecks = [
      step("check_equation", "check_equation", "check_equation", "check_equation"),
      ...Array.from({ length: 15 }, () => step("read_material_page")),
    ];

    expect(shouldStopToolLoop(fourChecks.slice(0, 15), 8, 10)).toBe(false);
    expect(shouldStopToolLoop(fourChecks.slice(0, 16), 8, 10)).toBe(true);
  });

  it("uses only the math limit when material tools are unavailable", () => {
    const oneCheck = [
      step("check_equation"),
      ...Array.from({ length: 7 }, () => step("plot_function")),
    ];
    const fourChecks = Array.from({ length: 10 }, () => step("check_equation"));

    expect(shouldStopToolLoop(oneCheck.slice(0, 7), 0, 10)).toBe(false);
    expect(shouldStopToolLoop(oneCheck.slice(0, 8), 0, 10)).toBe(true);
    expect(shouldStopToolLoop(fourChecks.slice(0, 9), 0, 10)).toBe(false);
    expect(shouldStopToolLoop(fourChecks, 0, 10)).toBe(true);
  });

  it("uses only the material limit when math tools are unavailable", () => {
    const materialOnly = Array.from({ length: 8 }, () => step("search_course_materials"));

    expect(shouldStopToolLoop(materialOnly.slice(0, 7), 8, 0)).toBe(false);
    expect(shouldStopToolLoop(materialOnly, 8, 0)).toBe(true);
  });

  it("does not earn steps from errored math results", () => {
    const erroredMath = {
      toolResults: [
        { toolName: "check_equation", output: { error: "Unknown variable: x." } },
        { toolName: "plot_function", output: { error: "Invalid expression." } },
      ],
    };
    const materialOnly = [
      erroredMath,
      ...Array.from({ length: 7 }, () => step("read_material_page")),
    ];
    const mathOnly = Array.from({ length: 6 }, () => erroredMath);

    expect(shouldStopToolLoop(materialOnly, 8, 10)).toBe(true);
    expect(shouldStopToolLoop(mathOnly, 0, 10)).toBe(true);
  });
});
