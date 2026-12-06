import { describe, expect, it } from "vitest";

import { buildSystemPrompt } from "@/lib/ai/prompts";
import { createMathPack, MATH_PACK_PROMPT } from "@/lib/subjects/math/pack";
import { findToolNameCollisions } from "@/lib/subjects/types";

const MATH_TOOL_NAMES = [
  "plot_function",
  "check_equation",
  "convert_units",
  "significant_figures",
  "explain_steps",
];

describe("createMathPack", () => {
  it("registers exactly the five deterministic math tools", () => {
    const pack = createMathPack();
    expect(Object.keys(pack.tools).sort()).toEqual([...MATH_TOOL_NAMES].sort());
    expect(pack.id).toBe("math");
    expect(pack.isAvailable).toBe(true);
  });

  it("omits every tool and the caller still gets an honest availability flag", () => {
    const pack = createMathPack({}, false);
    expect(pack.isAvailable).toBe(false);
    // The pack still describes its tools; the combiner drops them.
    expect(Object.keys(pack.tools).sort()).toEqual([...MATH_TOOL_NAMES].sort());
  });

  it("carries one prompt section that names every math tool", () => {
    const pack = createMathPack();
    expect(pack.prompt).toBe(MATH_PACK_PROMPT);
    for (const name of MATH_TOOL_NAMES) {
      expect(pack.prompt).toContain(name);
    }
    expect(pack.prompt).toContain("does not prove an identity");
    expect(pack.prompt).toContain("at most four unit");
    expect(pack.prompt).toContain("before and after agree at the substituted values");
  });

  it("keeps the math loop ceiling it shipped with", () => {
    expect(createMathPack().maxSteps).toBe(6);
  });

  it("does not claim to verify more than the substituted values", () => {
    const prompt = createMathPack().prompt;
    expect(prompt).toContain("covers only the values substituted");
    expect(prompt).toContain("Never invent data points");
  });

  it("has no tool-name collision with itself and composes into one prompt", () => {
    const pack = createMathPack();
    expect(findToolNameCollisions([pack])).toEqual([]);

    const prompt = buildSystemPrompt("tutor", { subjectPrompts: [pack.prompt] });
    expect(prompt).toContain("You are JustChat");
    expect(prompt).toContain("plot_function");
  });
});
