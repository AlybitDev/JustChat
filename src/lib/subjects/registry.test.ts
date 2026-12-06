import { describe, expect, it } from "vitest";

import { createSubjectPacks } from "@/lib/subjects/registry";
import { findToolNameCollisions } from "@/lib/subjects/types";

/**
 * Guards the real pack list the chat route uses. A hand-written pair would let
 * a future pack collide without any test noticing; this walks the registry.
 */
describe("subject pack registry", () => {
  it("registers every pack without a tool-name collision", () => {
    const packs = createSubjectPacks({
      math: { available: true },
      physics: { available: true },
    });

    expect(packs.map((pack) => pack.id)).toEqual(["math", "physics"]);
    expect(findToolNameCollisions(packs)).toEqual([]);
  });

  it("keeps the registry collision-free when every gate is off", () => {
    const packs = createSubjectPacks({
      math: { available: false },
      physics: { available: false },
    });
    expect(findToolNameCollisions(packs)).toEqual([]);
  });

  it("collects every enabled pack's prompt once", () => {
    const packs = createSubjectPacks({
      math: { available: true },
      physics: { available: true },
    });
    const prompts = packs.filter((pack) => pack.isAvailable).map((pack) => pack.prompt);
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).not.toBe(prompts[1]);
  });

  it("passes callbacks through to the owning pack", async () => {
    const created: unknown[] = [];
    const [math] = createSubjectPacks({
      math: {
        available: true,
        options: {
          onUnitCreated: (result) => created.push(result),
        },
      },
      physics: { available: false },
    });
    if (!math) throw new Error("Missing math pack");

    const convert = math.tools.convert_units as unknown as {
      execute: (input: unknown, options: unknown) => Promise<{ result?: unknown }>;
    };
    await convert.execute({ value: 1, from: "m", to: "cm" }, { toolCallId: "t", messages: [] });
    expect(created).toHaveLength(1);
  });
});
