import { describe, expect, it } from "vitest";

import { buildSystemPrompt } from "./prompts";

describe("buildSystemPrompt", () => {
  it("includes the shared study rules for every mode", () => {
    for (const mode of ["tutor", "explain", "quiz", "summarize"] as const) {
      const prompt = buildSystemPrompt(mode);
      expect(prompt).toContain("JustChat");
      expect(prompt).toContain("LaTeX");
      expect(prompt).toContain("never invent a citation");
    }
  });

  it("uses a distinct instruction for each mode", () => {
    const prompts = new Set(
      (["tutor", "explain", "quiz", "summarize"] as const).map((mode) => buildSystemPrompt(mode)),
    );
    expect(prompts.size).toBe(4);
  });

  it("keeps quiz answers hidden until the learner responds", () => {
    expect(buildSystemPrompt("quiz")).toContain("Do not reveal the answer");
  });
});
