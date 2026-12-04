import { describe, expect, it } from "vitest";

import type { EquationCheck } from "./equation-check";
import { createEquationCheckTools } from "./equation-check-tools";

const executeOptions = { toolCallId: "test", messages: [], context: {} };

describe("createEquationCheckTools", () => {
  it("returns a check and reports it once", async () => {
    const created: EquationCheck[] = [];
    const tools = createEquationCheckTools({ onCheckCreated: (check) => created.push(check) });

    const result = await tools.check_equation.execute?.(
      { left: "x^2", right: "4", variables: { x: 2 } },
      executeOptions,
    );

    expect(result).toMatchObject({
      check: {
        left: "x^2",
        right: "4",
        values: [{ name: "x", value: 2 }],
        leftValue: 4,
        rightValue: 4,
        difference: 0,
        verified: true,
      },
    });
    expect(created).toHaveLength(1);
    expect(created[0]?.verified).toBe(true);
  });

  it("returns a failed check as a normal tool result", async () => {
    const tools = createEquationCheckTools();

    const result = await tools.check_equation.execute?.(
      { left: "x^2", right: "4", variables: { x: 3 } },
      executeOptions,
    );

    expect(result).toMatchObject({
      check: { verified: false, leftValue: 9, rightValue: 4 },
    });
  });

  it("returns a safe error for an invalid expression", async () => {
    const created: EquationCheck[] = [];
    const tools = createEquationCheckTools({ onCheckCreated: (check) => created.push(check) });

    const result = await tools.check_equation.execute?.(
      { left: "x = 1", right: "1", variables: { x: 1 } },
      executeOptions,
    );

    expect(result).toMatchObject({ error: expect.stringContaining("Unexpected character") });
    expect(created).toHaveLength(0);
  });

  it("returns a safe error when a variable value is missing", async () => {
    const tools = createEquationCheckTools();

    const result = await tools.check_equation.execute?.(
      { left: "x^2", right: "4", variables: {} },
      executeOptions,
    );

    expect(result).toMatchObject({
      error: expect.stringContaining("Unknown variable: x"),
    });
  });

  it("caps the number of checks per answer", async () => {
    const created: EquationCheck[] = [];
    const tools = createEquationCheckTools({ onCheckCreated: (check) => created.push(check) });
    const request = { left: "2 + 2", right: "4", variables: {} };

    const results = [];
    for (let index = 0; index <= 4; index += 1) {
      results.push(await tools.check_equation.execute?.(request, executeOptions));
    }

    expect(results.slice(0, 4).every((result) => result && "check" in result)).toBe(true);
    expect(results[4]).toMatchObject({
      error: expect.stringContaining("At most 4 numeric checks"),
    });
    expect(created).toHaveLength(4);
  });

  it("counts invalid attempts toward the per-answer cap", async () => {
    const created: EquationCheck[] = [];
    const tools = createEquationCheckTools({ onCheckCreated: (check) => created.push(check) });
    const invalid = { left: "x = 1", right: "1", variables: { x: 1 } };
    const valid = { left: "2 + 2", right: "4", variables: {} };

    const invalidResults = [];
    for (let index = 0; index < 4; index += 1) {
      invalidResults.push(await tools.check_equation.execute?.(invalid, executeOptions));
    }
    const fifth = await tools.check_equation.execute?.(valid, executeOptions);

    expect(invalidResults.every((result) => result && "error" in result)).toBe(true);
    expect(fifth).toMatchObject({
      error: expect.stringContaining("At most 4 numeric checks"),
    });
    expect(created).toHaveLength(0);
  });
});
