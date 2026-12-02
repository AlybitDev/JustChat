import { describe, expect, it } from "vitest";

import { normalizeDisplayMath } from "./math";

describe("normalizeDisplayMath", () => {
  it("splits a one-line display equation into a block", () => {
    expect(normalizeDisplayMath("$$ x^2 + y^2 = 1 $$")).toBe("$$\nx^2 + y^2 = 1\n$$");
  });

  it("preserves indentation", () => {
    expect(normalizeDisplayMath("  $$ x^2 $$")).toBe("  $$\n  x^2\n  $$");
  });

  it("does not touch inline math or fenced code", () => {
    const input = ["Inline $x^2$ stays.", "", "```tex", "$$ x^2 $$", "```"].join("\n");
    expect(normalizeDisplayMath(input)).toBe(input);
  });

  it("uses the opening fence length and character to find the close", () => {
    const input = ["````md", "```tex", "$$ x $$", "```", "````"].join("\n");
    expect(normalizeDisplayMath(input)).toBe(input);
  });

  it("does not treat an inline code span as a fence opener", () => {
    const input = ["```literal```", "", "$$ x $$"].join("\n");
    expect(normalizeDisplayMath(input)).toBe(["```literal```", "", "$$", "x", "$$"].join("\n"));
  });

  it("leaves multiple expressions on one line alone", () => {
    const input = "$$x$$ and $$y$$";
    expect(normalizeDisplayMath(input)).toBe(input);
  });

  it("leaves four-space indented code alone", () => {
    const input = "    $$ x $$";
    expect(normalizeDisplayMath(input)).toBe(input);
  });

  it("leaves already-block display math unchanged", () => {
    const input = ["$$", "x^2", "$$"].join("\n");
    expect(normalizeDisplayMath(input)).toBe(input);
  });
});
