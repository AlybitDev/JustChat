import { describe, expect, it } from "vitest";

import type { MathUnitResult } from "./unit-contract";
import { createUnitTools } from "./unit-tools";

const executeOptions = { toolCallId: "test", messages: [], context: {} };

describe("createUnitTools", () => {
  it("returns a conversion and reports it once", async () => {
    const created: MathUnitResult[] = [];
    const tools = createUnitTools({ onResultCreated: (result) => created.push(result) });

    const result = await tools.convert_units.execute?.(
      { value: 100, from: "celsius", to: "fahrenheit" },
      executeOptions,
    );

    expect(result).toMatchObject({
      result: {
        kind: "conversion",
        dimension: "temperature",
        from: "°C",
        to: "°F",
        inputValue: 100,
        outputValue: 212,
        significantFigures: null,
      },
    });
    expect(created).toHaveLength(1);
  });

  it("returns a significant-figure result and reports it once", async () => {
    const created: MathUnitResult[] = [];
    const tools = createUnitTools({ onResultCreated: (result) => created.push(result) });

    const result = await tools.significant_figures.execute?.(
      { value: "0.00450", roundTo: 2 },
      executeOptions,
    );

    expect(result).toMatchObject({
      result: {
        kind: "significant_figures",
        input: "0.00450",
        figures: 3,
        roundedTo: 2,
        rounded: "0.0045",
        scientific: "4.5 × 10^-3",
      },
    });
    expect(created).toHaveLength(1);
  });

  it("returns safe errors for invalid conversions", async () => {
    const created: MathUnitResult[] = [];
    const tools = createUnitTools({ onResultCreated: (result) => created.push(result) });

    const mismatch = await tools.convert_units.execute?.(
      { value: 1, from: "m", to: "kg" },
      executeOptions,
    );
    const unknown = await tools.convert_units.execute?.(
      { value: 1, from: "m", to: "furlong" },
      executeOptions,
    );

    expect(mismatch).toMatchObject({ error: expect.stringContaining("Cannot convert") });
    expect(unknown).toMatchObject({ error: expect.stringContaining("Unknown to unit") });
    expect(created).toHaveLength(0);
  });

  it("returns safe errors for invalid significant-figure requests", async () => {
    const tools = createUnitTools();

    const result = await tools.significant_figures.execute?.({ value: "1/2" }, executeOptions);

    expect(result).toMatchObject({ error: expect.stringContaining("plain decimal") });
  });

  it("shares one cap across both tools and counts invalid attempts", async () => {
    const created: MathUnitResult[] = [];
    const tools = createUnitTools({ onResultCreated: (result) => created.push(result) });

    const invalid = await tools.convert_units.execute?.(
      { value: 1, from: "m", to: "kg" },
      executeOptions,
    );
    const first = await tools.convert_units.execute?.(
      { value: 1, from: "m", to: "cm" },
      executeOptions,
    );
    const second = await tools.significant_figures.execute?.({ value: "1.23" }, executeOptions);
    const third = await tools.convert_units.execute?.(
      { value: 2, from: "kg", to: "g" },
      executeOptions,
    );
    const fifth = await tools.significant_figures.execute?.({ value: "4.56" }, executeOptions);

    expect(invalid).toMatchObject({ error: expect.any(String) });
    expect(first).toMatchObject({ result: { kind: "conversion" } });
    expect(second).toMatchObject({ result: { kind: "significant_figures" } });
    expect(third).toMatchObject({ result: { kind: "conversion" } });
    expect(fifth).toMatchObject({
      error: expect.stringContaining("At most 4 unit or significant-figure"),
    });
    expect(created).toHaveLength(3);
  });
});
