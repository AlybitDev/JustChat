import { tool, type ToolSet } from "ai";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  combineSubjectToolPacks,
  findToolNameCollisions,
  type SubjectToolPack,
} from "@/lib/subjects/types";

function stubTool(name: string) {
  return tool({
    description: `stub ${name}`,
    inputSchema: z.object({}),
    execute: async () => "ok",
  });
}

function pack(
  id: SubjectToolPack["id"],
  names: string[],
  options: { available?: boolean; prompt?: string; maxSteps?: number } = {},
): SubjectToolPack {
  const tools: ToolSet = {};
  for (const name of names) tools[name] = stubTool(name);
  return {
    id,
    isAvailable: options.available ?? true,
    tools,
    prompt: options.prompt ?? `${id} rules`,
    maxSteps: options.maxSteps,
  };
}

describe("combineSubjectToolPacks", () => {
  it("returns an empty combination when no pack is available", () => {
    const combined = combineSubjectToolPacks([
      pack("math", ["plot_function"], { available: false }),
      pack("physics", ["add_vectors"], { available: false }),
    ]);

    expect(combined.tools).toEqual({});
    expect(combined.prompt).toBe("");
    expect(combined.maxSteps).toBeNull();
  });

  it("merges the tools and prompts of every available pack", () => {
    const combined = combineSubjectToolPacks([
      pack("math", ["plot_function"], { prompt: "math rules", maxSteps: 6 }),
      pack("physics", ["add_vectors"], { prompt: "physics rules", maxSteps: 4 }),
    ]);

    expect(Object.keys(combined.tools).sort()).toEqual(["add_vectors", "plot_function"]);
    expect(combined.prompt).toBe("math rules physics rules");
    // Packs share one ceiling, so the largest request wins.
    expect(combined.maxSteps).toBe(6);
  });

  it("drops a disabled pack's tools and prompt", () => {
    const combined = combineSubjectToolPacks([
      pack("math", ["plot_function"], { prompt: "math rules" }),
      pack("physics", ["add_vectors"], { prompt: "physics rules", available: false }),
    ]);

    expect(Object.keys(combined.tools)).toEqual(["plot_function"]);
    expect(combined.prompt).toBe("math rules");
  });

  it("skips blank prompt sections and trims whitespace", () => {
    const combined = combineSubjectToolPacks([
      pack("math", ["plot_function"], { prompt: "  math rules  " }),
      pack("physics", ["add_vectors"], { prompt: "   " }),
    ]);

    expect(combined.prompt).toBe("math rules");
  });

  it("keeps a numeric zero step ceiling rather than treating it as absent", () => {
    const combined = combineSubjectToolPacks([pack("math", ["plot_function"], { maxSteps: 0 })]);
    expect(combined.maxSteps).toBe(0);
  });
});

describe("findToolNameCollisions", () => {
  it("reports a tool name claimed by two available packs", () => {
    expect(
      findToolNameCollisions([
        pack("math", ["plot_function", "shared_tool"]),
        pack("physics", ["add_vectors", "shared_tool"]),
      ]),
    ).toEqual(["shared_tool"]);
  });

  it("ignores a disabled pack and a duplicate within one pack", () => {
    expect(
      findToolNameCollisions([
        pack("math", ["plot_function"]),
        pack("physics", ["plot_function"], { available: false }),
      ]),
    ).toEqual([]);
  });

  it("returns a sorted, de-duplicated list", () => {
    expect(
      findToolNameCollisions([
        pack("math", ["b_tool", "a_tool"]),
        pack("physics", ["a_tool", "a_tool", "b_tool"]),
      ]),
    ).toEqual(["a_tool", "b_tool"]);
  });
});
