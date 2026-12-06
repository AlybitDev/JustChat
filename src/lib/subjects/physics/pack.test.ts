import { describe, expect, it } from "vitest";

import { createMathPack } from "@/lib/subjects/math/pack";
import { createPhysicsPack, PHYSICS_PACK_PROMPT } from "@/lib/subjects/physics/pack";
import { MAX_PHYSICS_RESULTS_PER_MESSAGE } from "@/lib/subjects/physics/contract";
import {
  combineSubjectToolPacks,
  findToolNameCollisions,
  type SubjectToolPack,
} from "@/lib/subjects/types";

type ToolOutput = { result?: unknown; error?: string };

async function call(tools: SubjectToolPack["tools"], name: string, input: unknown) {
  const entry = tools[name] as unknown as {
    execute: (input: unknown, options: unknown) => Promise<ToolOutput>;
  };
  return entry.execute(input, { toolCallId: "test", messages: [] });
}

describe("createPhysicsPack", () => {
  it("registers exactly the three deterministic physics tools", () => {
    const pack = createPhysicsPack();
    expect(Object.keys(pack.tools).sort()).toEqual([
      "check_dimension",
      "describe_vector",
      "vector_math",
    ]);
    expect(pack.id).toBe("physics");
    expect(pack.isAvailable).toBe(true);
  });

  it("has no tool-name collision with the math pack", () => {
    expect(findToolNameCollisions([createMathPack(), createPhysicsPack()])).toEqual([]);
  });

  it("carries prompt rules that keep the check scope honest", () => {
    const prompt = createPhysicsPack().prompt;
    expect(prompt).toBe(PHYSICS_PACK_PROMPT);
    expect(prompt).toContain("describe_vector");
    expect(prompt).toContain("vector_math");
    expect(prompt).toContain("check_dimension");
    expect(prompt).toContain("does not prove a symbolic identity");
    expect(prompt).toContain("never invent a vector");
  });

  it("returns a stored vector result and reports it to the caller", async () => {
    const created: unknown[] = [];
    const pack = createPhysicsPack({ onVectorCreated: (result) => created.push(result) });

    const output = await call(pack.tools, "describe_vector", {
      dimension: 2,
      kind: "components",
      components: [3, 4],
    });

    expect(output.error).toBeUndefined();
    expect(created).toHaveLength(1);
    expect(output.result).toMatchObject({ kind: "vector", magnitude: 5, dimension: 2 });
  });

  it("returns a stored dimension check and reports it separately", async () => {
    const vectors: unknown[] = [];
    const checks: unknown[] = [];
    const pack = createPhysicsPack({
      onVectorCreated: (result) => vectors.push(result),
      onCheckCreated: (result) => checks.push(result),
    });

    const output = await call(pack.tools, "check_dimension", {
      left: "m*g",
      right: "F",
      variables: { m: 2, g: 9.81, F: 19.62 },
      units: {},
    });

    expect(output.error).toBeUndefined();
    expect(checks).toHaveLength(1);
    expect(vectors).toHaveLength(0);
    expect(output.result).toMatchObject({ kind: "dimension_check", verified: true });
  });

  it("reports a dimension mismatch through the tool without failing the call", async () => {
    const checks: unknown[] = [];
    const pack = createPhysicsPack({ onCheckCreated: (result) => checks.push(result) });

    const output = await call(pack.tools, "check_dimension", {
      left: "a",
      right: "x",
      variables: { a: 2, x: 2 },
      units: { a: "m/s^2", x: "m" },
    });

    expect(output.error).toBeUndefined();
    expect(output.result).toMatchObject({
      kind: "dimension_check",
      verified: true,
      dimensionAnalysis: { consistent: false },
    });
    expect(checks).toHaveLength(1);
  });

  it("turns an unknown unit into a safe tool error", async () => {
    const pack = createPhysicsPack();
    const output = await call(pack.tools, "check_dimension", {
      left: "d",
      right: "d",
      variables: { d: 1 },
      units: { d: "furlong" },
    });

    expect(output.result).toBeUndefined();
    expect(output.error).toMatch(/Unknown unit/);
  });

  it("turns a bad expression into a safe tool error instead of throwing", async () => {
    const pack = createPhysicsPack();
    const output = await call(pack.tools, "check_dimension", {
      left: "process.exit(1)",
      right: "x",
      variables: { x: 1 },
      units: {},
    });

    expect(output.result).toBeUndefined();
    expect(output.error).toMatch(/could not be evaluated/);
  });

  it("counts every attempt, including a failed one, against the per-answer cap", async () => {
    const created: unknown[] = [];
    const pack = createPhysicsPack({ onVectorCreated: (result) => created.push(result) });

    // The first attempt fails, but it still consumes allowance.
    const failed = await call(pack.tools, "vector_math", {
      operation: "cross",
      a: { dimension: 2, kind: "components", components: [1, 0] },
      b: { dimension: 2, kind: "components", components: [0, 1] },
    });
    expect(failed.error).toMatch(/3D vectors/);

    for (let attempt = 1; attempt < MAX_PHYSICS_RESULTS_PER_MESSAGE; attempt += 1) {
      const ok = await call(pack.tools, "describe_vector", {
        dimension: 2,
        kind: "components",
        components: [attempt, 0],
      });
      expect(ok.error).toBeUndefined();
    }

    const overLimit = await call(pack.tools, "describe_vector", {
      dimension: 2,
      kind: "components",
      components: [1, 1],
    });
    expect(overLimit.error).toMatch(/At most 4 physics results/);
    expect(created).toHaveLength(MAX_PHYSICS_RESULTS_PER_MESSAGE - 1);
  });

  it("adds its prompt and a step ceiling to a combined chat", () => {
    const combined = combineSubjectToolPacks([createMathPack(), createPhysicsPack()]);
    expect(Object.keys(combined.tools).sort()).toEqual([
      "check_dimension",
      "check_equation",
      "convert_units",
      "describe_vector",
      "explain_steps",
      "plot_function",
      "significant_figures",
      "vector_math",
    ]);
    expect(combined.prompt).toContain("plot_function");
    expect(combined.prompt).toContain("describe_vector");
    expect(combined.maxSteps).toBe(6);
  });

  it("adds nothing when the deployment gate is off", () => {
    const combined = combineSubjectToolPacks([
      createMathPack({}, true),
      createPhysicsPack({}, false),
    ]);
    expect(Object.keys(combined.tools)).not.toContain("describe_vector");
    expect(combined.prompt).not.toContain("describe_vector");
  });
});
