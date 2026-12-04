import { describe, expect, it } from "vitest";

import { MAX_STEP_ATTEMPTS } from "./step-contract";
import type { StepExplanation } from "./step-contract";
import { createStepExplanationTools } from "./step-tools";

const executeOptions = { toolCallId: "test", messages: [], context: {} };

describe("createStepExplanationTools", () => {
  it("returns a checked explanation and reports it once", async () => {
    const created: StepExplanation[] = [];
    const tools = createStepExplanationTools({
      onExplanationCreated: (explanation) => created.push(explanation),
    });

    const result = await tools.explain_steps.execute?.(
      {
        title: "Solve the quadratic",
        steps: [
          {
            label: "Factor",
            before: "x^2 - 5*x + 6",
            after: "(x - 2)*(x - 3)",
            variables: { x: 4 },
          },
          {
            label: "Evaluate",
            before: "2 + 2",
            after: "4",
            variables: {},
          },
        ],
      },
      executeOptions,
    );

    expect(result).toMatchObject({
      explanation: {
        title: "Solve the quadratic",
        steps: [
          {
            label: "Factor",
            beforeValue: 2,
            afterValue: 2,
            verified: true,
          },
          {
            values: [],
            beforeValue: 4,
            afterValue: 4,
            verified: true,
          },
        ],
      },
    });
    expect(created).toHaveLength(1);
  });

  it("returns a failed step as a normal tool result", async () => {
    const tools = createStepExplanationTools();

    const result = await tools.explain_steps.execute?.(
      {
        title: "Check a mistaken step",
        steps: [
          {
            label: "Cancel incorrectly",
            before: "x^2",
            after: "x",
            variables: { x: 2 },
          },
        ],
      },
      executeOptions,
    );

    expect(result).toMatchObject({
      explanation: {
        steps: [{ beforeValue: 4, afterValue: 2, verified: false }],
      },
    });
  });

  it("returns a safe error for an invalid expression", async () => {
    const created: StepExplanation[] = [];
    const tools = createStepExplanationTools({
      onExplanationCreated: (explanation) => created.push(explanation),
    });

    const result = await tools.explain_steps.execute?.(
      {
        title: "Broken",
        steps: [{ label: "Bad syntax", before: "x^", after: "x", variables: { x: 1 } }],
      },
      executeOptions,
    );

    expect(result).toMatchObject({ error: expect.stringContaining("Step 1:") });
    expect(created).toHaveLength(0);
  });

  it("allows one corrected retry after a malformed call", async () => {
    const tools = createStepExplanationTools();

    const malformed = await tools.explain_steps.execute?.(
      {
        title: "Broken",
        steps: [{ label: "Bad syntax", before: "x^", after: "x", variables: { x: 1 } }],
      },
      executeOptions,
    );
    const corrected = await tools.explain_steps.execute?.(
      {
        title: "Corrected",
        steps: [{ label: "Identity", before: "x", after: "x", variables: { x: 1 } }],
      },
      executeOptions,
    );
    const duplicate = await tools.explain_steps.execute?.(
      {
        title: "Duplicate",
        steps: [{ label: "Identity", before: "x", after: "x", variables: { x: 1 } }],
      },
      executeOptions,
    );

    expect(malformed).toMatchObject({ error: expect.stringContaining("Step 1:") });
    expect(corrected).toMatchObject({
      explanation: { steps: [{ verified: true }] },
    });
    expect(duplicate).toMatchObject({
      error: expect.stringContaining("already saved"),
    });
  });

  it("stops after the attempt cap when calls keep failing", async () => {
    const tools = createStepExplanationTools();
    const malformed = {
      title: "Broken",
      steps: [{ label: "Bad syntax", before: "x^", after: "x", variables: { x: 1 } }],
    };

    const first = await tools.explain_steps.execute?.(malformed, executeOptions);
    const second = await tools.explain_steps.execute?.(malformed, executeOptions);
    const third = await tools.explain_steps.execute?.(malformed, executeOptions);

    expect(first).toMatchObject({ error: expect.stringContaining("Step 1:") });
    expect(second).toMatchObject({ error: expect.stringContaining("Step 1:") });
    expect(third).toMatchObject({
      error: expect.stringContaining(`At most ${MAX_STEP_ATTEMPTS}`),
    });
  });
});
