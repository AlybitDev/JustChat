import { describe, expect, it } from "vitest";

import { MAX_EQUATION_EXPRESSION_LENGTH } from "./equation-check";
import { MAX_EXPRESSION_VARIABLES } from "./expression";
import {
  MAX_STEPS_PER_EXPLANATION,
  MAX_STEP_EXPLANATIONS_PER_MESSAGE,
  MAX_STEP_EXPRESSION_LENGTH,
  MAX_STEP_VARIABLES,
  messageStepExplanationsSchema,
  STEP_EXPLANATION_VERSION,
  stepExplanationInputSchema,
  stepExplanationSchema,
} from "./step-contract";
import { createStepExplanation, StepExplanationError } from "./steps";

describe("step limits", () => {
  it("stays aligned with the restricted evaluator", () => {
    expect(MAX_STEP_VARIABLES).toBe(MAX_EXPRESSION_VARIABLES);
    expect(MAX_STEP_EXPRESSION_LENGTH).toBe(MAX_EQUATION_EXPRESSION_LENGTH);
  });
});

describe("stepExplanationInputSchema", () => {
  it("defaults substitution values and trims text", () => {
    const parsed = stepExplanationInputSchema.parse({
      title: "  Solve the linear equation  ",
      steps: [{ label: "  Combine like terms ", before: " 2*x + 2*x ", after: " 4*x " }],
    });

    expect(parsed).toEqual({
      title: "Solve the linear equation",
      steps: [{ label: "Combine like terms", before: "2*x + 2*x", after: "4*x", variables: {} }],
    });
  });

  it("requires at least one step and caps the sequence", () => {
    expect(stepExplanationInputSchema.safeParse({ title: "Empty", steps: [] }).success).toBe(false);

    const step = { label: "Identity", before: "x", after: "x", variables: { x: 1 } };
    expect(
      stepExplanationInputSchema.safeParse({
        title: "Too long",
        steps: Array(MAX_STEPS_PER_EXPLANATION + 1).fill(step),
      }).success,
    ).toBe(false);
  });

  it("rejects non-finite substituted values", () => {
    expect(
      stepExplanationInputSchema.safeParse({
        title: "Invalid value",
        steps: [
          {
            label: "Substitute",
            before: "x",
            after: "1",
            variables: { x: Number.POSITIVE_INFINITY },
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects unstorable Unicode that PostgreSQL JSONB cannot hold", () => {
    const baseStep = { label: "Identity", before: "x", after: "x", variables: { x: 1 } };

    expect(
      stepExplanationInputSchema.safeParse({
        title: "Bad\u0000title",
        steps: [baseStep],
      }).success,
    ).toBe(false);
    expect(
      stepExplanationInputSchema.safeParse({
        title: "Bad label",
        steps: [{ ...baseStep, label: "Bad\u0000label" }],
      }).success,
    ).toBe(false);
    expect(
      stepExplanationInputSchema.safeParse({
        title: "Bad variable",
        steps: [{ ...baseStep, variables: { "x\u0000": 1 } }],
      }).success,
    ).toBe(false);
    expect(
      stepExplanationInputSchema.safeParse({
        title: "Empty variable",
        steps: [{ ...baseStep, variables: { "  ": 1 } }],
      }).success,
    ).toBe(false);
    expect(
      stepExplanationInputSchema.safeParse({
        title: "Lone surrogate \uD800",
        steps: [baseStep],
      }).success,
    ).toBe(false);
  });
});

describe("stepExplanationSchema", () => {
  const explanation = createStepExplanation({
    title: "Factor the quadratic",
    steps: [
      {
        label: "Factor",
        before: "x^2 + 2*x + 1",
        after: "(x + 1)^2",
        variables: { x: 3 },
      },
    ],
  });

  it("accepts a checked explanation", () => {
    expect(stepExplanationSchema.safeParse(explanation).success).toBe(true);
    expect(explanation).toMatchObject({
      version: STEP_EXPLANATION_VERSION,
      title: "Factor the quadratic",
      steps: [
        {
          label: "Factor",
          values: [{ name: "x", value: 3 }],
          beforeValue: 16,
          afterValue: 16,
          verified: true,
        },
      ],
    });
  });

  it("rejects malformed stored steps", () => {
    expect(
      stepExplanationSchema.safeParse({
        ...explanation,
        steps: [{ ...explanation.steps[0], version: 2 }],
      }).success,
    ).toBe(false);
    expect(
      stepExplanationSchema.safeParse({
        ...explanation,
        steps: [{ ...explanation.steps[0], beforeValue: Number.NaN }],
      }).success,
    ).toBe(false);
    expect(
      stepExplanationSchema.safeParse({
        ...explanation,
        steps: [{ ...explanation.steps[0], tolerance: 0 }],
      }).success,
    ).toBe(false);
    expect(
      stepExplanationSchema.safeParse({
        ...explanation,
        title: "Bad\u0000title",
      }).success,
    ).toBe(false);
    expect(
      stepExplanationSchema.safeParse({
        ...explanation,
        steps: [{ ...explanation.steps[0], label: "Bad\u0000label" }],
      }).success,
    ).toBe(false);
    expect(
      stepExplanationSchema.safeParse({
        ...explanation,
        steps: [
          {
            ...explanation.steps[0],
            values: [{ name: "x\u0000", value: 3 }],
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("bounds saved explanations per message", () => {
    expect(
      messageStepExplanationsSchema.safeParse(
        Array(MAX_STEP_EXPLANATIONS_PER_MESSAGE).fill(explanation),
      ).success,
    ).toBe(true);
    expect(
      messageStepExplanationsSchema.safeParse(
        Array(MAX_STEP_EXPLANATIONS_PER_MESSAGE + 1).fill(explanation),
      ).success,
    ).toBe(false);
  });
});

describe("createStepExplanation", () => {
  it("checks ordered rewrites at the substituted values", () => {
    const explanation = createStepExplanation({
      title: "Simplify and factor",
      steps: [
        {
          label: "Combine like terms",
          before: "2*x + 2*x + 1",
          after: "4*x + 1",
          variables: { x: 2 },
        },
        {
          label: "Check constant arithmetic",
          before: "2 + 2",
          after: "4",
          variables: {},
        },
      ],
    });

    expect(explanation.steps).toHaveLength(2);
    expect(explanation.steps.map((step) => step.label)).toEqual([
      "Combine like terms",
      "Check constant arithmetic",
    ]);
    expect(explanation.steps[0]).toMatchObject({
      before: "2*x + 2*x + 1",
      after: "4*x + 1",
      values: [{ name: "x", value: 2 }],
      beforeValue: 9,
      afterValue: 9,
      verified: true,
    });
    expect(explanation.steps[1]).toMatchObject({
      values: [],
      beforeValue: 4,
      afterValue: 4,
      verified: true,
    });
  });

  it("keeps a disagreeing rewrite as an unverified step", () => {
    const explanation = createStepExplanation({
      title: "Check a mistake",
      steps: [
        {
          label: "Cancel incorrectly",
          before: "x^2",
          after: "x",
          variables: { x: 2 },
        },
      ],
    });

    expect(explanation.steps[0]).toMatchObject({
      beforeValue: 4,
      afterValue: 2,
      difference: 2,
      verified: false,
    });
  });

  it("sorts substituted values independently of object order", () => {
    const explanation = createStepExplanation({
      title: "Two variables",
      steps: [
        {
          label: "Expand",
          before: "(x + y)^2",
          after: "x^2 + 2*x*y + y^2",
          variables: { y: 3, x: 2 },
        },
      ],
    });

    expect(explanation.steps[0]?.values).toEqual([
      { name: "x", value: 2 },
      { name: "y", value: 3 },
    ]);
    expect(explanation.steps[0]?.verified).toBe(true);
  });

  it("identifies the failing step and keeps tool errors safe", () => {
    expect(() =>
      createStepExplanation({
        title: "Broken",
        steps: [
          { label: "Valid", before: "x", after: "x", variables: { x: 1 } },
          { label: "Broken", before: "x^", after: "x", variables: { x: 1 } },
        ],
      }),
    ).toThrow(/^Step 2:/);

    expect(() =>
      createStepExplanation({
        title: "Missing variable",
        steps: [{ label: "Substitute", before: "x + y", after: "3", variables: { x: 1 } }],
      }),
    ).toThrow(/^Step 1: .*Unknown variable: y/);
  });

  it("rejects duplicate variable names after normalization", () => {
    const duplicate = () =>
      createStepExplanation({
        title: "Duplicate",
        steps: [
          {
            label: "Bad substitution",
            before: "x",
            after: "1",
            variables: { x: 1, X: 2 },
          },
        ],
      });

    expect(duplicate).toThrow(StepExplanationError);
    expect(duplicate).toThrow(/Duplicate variable name/);
  });
});
