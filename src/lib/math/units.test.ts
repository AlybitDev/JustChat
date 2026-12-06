import { describe, expect, it } from "vitest";

import { createSignificantFiguresResult, createUnitConversion, UnitMathError } from "./units";

describe("createUnitConversion", () => {
  it("converts length within the metric system", () => {
    const conversion = createUnitConversion({
      value: 1.5,
      from: "m",
      to: "cm",
    });

    expect(conversion).toMatchObject({
      kind: "conversion",
      dimension: "length",
      from: "m",
      to: "cm",
      inputValue: 1.5,
      outputValue: 150,
      factor: 100,
      significantFigures: null,
      formatted: "150",
      scientific: null,
    });
  });

  it("converts imperial length using exact definitions", () => {
    const conversion = createUnitConversion({ value: 1, from: "mi", to: "km" });

    expect(conversion.outputValue).toBeCloseTo(1.609344, 12);
    expect(conversion.formatted).toBe("1.609344");
    expect(conversion.factor).toBeCloseTo(1.609344, 12);
  });

  it("converts mass", () => {
    const conversion = createUnitConversion({ value: 1, from: "lb", to: "kg" });

    expect(conversion.dimension).toBe("mass");
    expect(conversion.outputValue).toBeCloseTo(0.45359237, 12);
  });

  it("converts volume, speed, energy, pressure, force, power, angle, and frequency", () => {
    expect(createUnitConversion({ value: 1, from: "L", to: "mL" }).outputValue).toBe(1000);
    expect(createUnitConversion({ value: 36, from: "km/h", to: "m/s" }).outputValue).toBe(10);
    expect(createUnitConversion({ value: 1, from: "kcal", to: "J" }).outputValue).toBe(4184);
    expect(createUnitConversion({ value: 1, from: "atm", to: "Pa" }).outputValue).toBe(101_325);
    expect(createUnitConversion({ value: 1, from: "lbf", to: "N" }).outputValue).toBe(
      4.448_221_615_260_5,
    );
    expect(createUnitConversion({ value: 1, from: "hp", to: "W" }).outputValue).toBeCloseTo(
      745.699_871_582_270_2,
      9,
    );
    expect(createUnitConversion({ value: 180, from: "deg", to: "rad" }).outputValue).toBeCloseTo(
      Math.PI,
      12,
    );
    expect(createUnitConversion({ value: 1, from: "kHz", to: "Hz" }).outputValue).toBe(1000);
  });

  it("does not treat bare C and F as temperature units", () => {
    // C and F are coulomb and farad. Folding them to Celsius and Fahrenheit
    // would let a conversion or a dimension check pass on the wrong unit.
    for (const unit of ["C", "c", "F", "f"]) {
      expect(() => createUnitConversion({ value: 0, from: unit, to: "K" })).toThrow(
        /Unknown from unit/,
      );
    }
    expect(createUnitConversion({ value: 0, from: "°C", to: "K" }).outputValue).toBe(273.15);
  });

  it("handles affine temperature conversions", () => {
    const boiling = createUnitConversion({ value: 100, from: "celsius", to: "fahrenheit" });
    const freezing = createUnitConversion({ value: 32, from: "°F", to: "°C" });
    const room = createUnitConversion({ value: 293.15, from: "kelvin", to: "celsius" });

    expect(boiling.outputValue).toBe(212);
    expect(boiling.factor).toBeNull();
    expect(freezing.outputValue).toBe(0);
    expect(room.outputValue).toBeCloseTo(20, 12);
  });

  it("accepts exact absolute zero and rejects values below it", () => {
    expect(
      createUnitConversion({ value: -273.15, from: "celsius", to: "kelvin" }).outputValue,
    ).toBe(0);
    expect(
      createUnitConversion({ value: -459.67, from: "fahrenheit", to: "kelvin" }).outputValue,
    ).toBe(0);

    expect(() => createUnitConversion({ value: -274, from: "celsius", to: "kelvin" })).toThrow(
      "below absolute zero",
    );
    expect(() => createUnitConversion({ value: -460, from: "fahrenheit", to: "kelvin" })).toThrow(
      "below absolute zero",
    );
  });

  it("preserves exact temperature boundaries", () => {
    const conversion = createUnitConversion({
      value: 274.155,
      from: "kelvin",
      to: "celsius",
      significantFigures: 3,
    });

    expect(conversion.formatted).toBe("1.01");
    expect(conversion.scientific).toBe("1.01 × 10^0");
  });

  it("composes Fahrenheit conversions without truncating the intermediate", () => {
    const conversion = createUnitConversion({
      value: 33.5,
      from: "fahrenheit",
      to: "°F",
      significantFigures: 2,
    });

    expect(conversion.formatted).toBe("34");
    expect(conversion.scientific).toBe("3.4 × 10^1");
  });

  it("rounds general precision from the decimal value", () => {
    const conversion = createUnitConversion({
      value: 1.234567890125,
      from: "m",
      to: "m",
    });

    expect(conversion.formatted).toBe("1.23456789013");
  });

  it("uses exact speed factors at rounding boundaries", () => {
    const conversion = createUnitConversion({
      value: 1.25,
      from: "m/s",
      to: "km/h",
      significantFigures: 1,
    });

    expect(conversion.formatted).toBe("5");
    expect(conversion.scientific).toBe("5 × 10^0");
  });

  it("rejects mismatched dimensions and unknown units", () => {
    expect(() => createUnitConversion({ value: 1, from: "m", to: "kg" })).toThrow(
      "Cannot convert length to mass",
    );
    expect(() => createUnitConversion({ value: 1, from: "m", to: "furlong" })).toThrow(
      "Unknown to unit",
    );
    expect(() => createUnitConversion({ value: 1, from: "furlong", to: "m" })).toThrow(
      "Unknown from unit",
    );
  });

  it("normalizes aliases, case, whitespace, and plural names", () => {
    const conversion = createUnitConversion({
      value: 2,
      from: "  METERS ",
      to: "Feet",
    });

    expect(conversion.from).toBe("m");
    expect(conversion.to).toBe("ft");
    expect(conversion.outputValue).toBeCloseTo(6.561_679_790_026_247, 9);

    expect(createUnitConversion({ value: 1, from: "m^2", to: "cm2" }).outputValue).toBe(10_000);
    expect(createUnitConversion({ value: 1, from: "°C", to: "K" }).outputValue).toBe(274.15);
  });

  it("rounds the converted value to significant figures", () => {
    const conversion = createUnitConversion({
      value: 1,
      from: "in",
      to: "cm",
      significantFigures: 3,
    });

    expect(conversion.outputValue).toBe(2.54);
    expect(conversion.formatted).toBe("2.54");
    expect(conversion.scientific).toBe("2.54 × 10^0");
    expect(conversion.significantFigures).toBe(3);

    const padded = createUnitConversion({
      value: 1,
      from: "m",
      to: "cm",
      significantFigures: 2,
    });

    expect(padded.formatted).toBe("100");
    expect(padded.scientific).toBe("1.0 × 10^2");

    const small = createUnitConversion({
      value: 1,
      from: "mm",
      to: "m",
      significantFigures: 3,
    });

    expect(small.formatted).toBe("0.00100");
    expect(small.scientific).toBe("1.00 × 10^-3");
  });

  it("keeps zero and normalizes negative zero", () => {
    expect(createUnitConversion({ value: 0, from: "m", to: "cm" })).toMatchObject({
      inputValue: 0,
      outputValue: 0,
      formatted: "0",
    });
    expect(createUnitConversion({ value: -0, from: "m", to: "cm" }).inputValue).toBe(0);
    expect(createUnitConversion({ value: 0, from: "celsius", to: "fahrenheit" }).outputValue).toBe(
      32,
    );
  });

  it("preserves identity conversions at the edges of the number range", () => {
    expect(createUnitConversion({ value: 1e308, from: "km", to: "km" }).outputValue).toBe(1e308);
    expect(createUnitConversion({ value: 1e-310, from: "eV", to: "eV" }).outputValue).toBe(1e-310);
  });

  it("rejects results that overflow or underflow the number range", () => {
    expect(() => createUnitConversion({ value: 1e308, from: "km", to: "m" })).toThrow(
      "outside the supported range",
    );
    expect(() => createUnitConversion({ value: 1e-310, from: "eV", to: "J" })).toThrow("too small");
  });

  it("rounds the raw value before applying general display precision", () => {
    const conversion = createUnitConversion({
      value: 1.249999999999,
      from: "m",
      to: "m",
      significantFigures: 2,
    });

    expect(conversion.formatted).toBe("1.2");
    expect(conversion.scientific).toBe("1.2 × 10^0");
  });

  it("preserves exact decimal boundaries through common factor ratios", () => {
    const centimeters = createUnitConversion({
      value: 1.005,
      from: "m",
      to: "cm",
      significantFigures: 3,
    });
    const millimeters = createUnitConversion({
      value: 1.005,
      from: "m",
      to: "mm",
      significantFigures: 3,
    });

    expect(centimeters.formatted).toBe("101");
    expect(centimeters.scientific).toBe("1.01 × 10^2");
    expect(millimeters.formatted).toBe("1010");
    expect(millimeters.scientific).toBe("1.01 × 10^3");
  });

  it("divides decimal factors before rounding the quotient", () => {
    const conversion = createUnitConversion({
      value: 0.381,
      from: "m",
      to: "ft",
      significantFigures: 2,
    });

    expect(conversion.formatted).toBe("1.3");
    expect(conversion.scientific).toBe("1.3 × 10^0");
  });

  it("rejects non-finite values and invalid significant-figure counts", () => {
    expect(() => createUnitConversion({ value: Number.NaN, from: "m", to: "cm" })).toThrow(
      UnitMathError,
    );
    expect(() =>
      createUnitConversion({ value: Number.POSITIVE_INFINITY, from: "m", to: "cm" }),
    ).toThrow(UnitMathError);
    expect(() =>
      createUnitConversion({ value: 1, from: "m", to: "cm", significantFigures: 0 }),
    ).toThrow("between 1 and 12");
    expect(() =>
      createUnitConversion({ value: 1, from: "m", to: "cm", significantFigures: 13 }),
    ).toThrow("between 1 and 12");
  });
});

describe("createSignificantFiguresResult", () => {
  it("counts significant figures in decimal measurements", () => {
    expect(createSignificantFiguresResult({ value: "0.00450" })).toMatchObject({
      input: "0.00450",
      figures: 3,
      ambiguous: false,
      rounded: null,
    });
    expect(createSignificantFiguresResult({ value: "100.0" }).figures).toBe(4);
    expect(createSignificantFiguresResult({ value: "1.500e3" }).figures).toBe(4);
    expect(createSignificantFiguresResult({ value: "0.00" }).figures).toBe(2);
  });

  it("marks ambiguous trailing zeros in whole numbers", () => {
    expect(createSignificantFiguresResult({ value: "1500" })).toMatchObject({
      figures: 2,
      ambiguous: true,
    });
    expect(createSignificantFiguresResult({ value: "1500." })).toMatchObject({
      figures: 4,
      ambiguous: false,
    });
  });

  it("treats a bare zero as ambiguous", () => {
    expect(createSignificantFiguresResult({ value: "0" })).toMatchObject({
      figures: 1,
      ambiguous: true,
    });
  });

  it("rounds to fewer significant figures and reports scientific notation", () => {
    expect(createSignificantFiguresResult({ value: "0.004567", roundTo: 2 })).toMatchObject({
      figures: 4,
      roundedTo: 2,
      rounded: "0.0046",
      scientific: "4.6 × 10^-3",
    });

    expect(createSignificantFiguresResult({ value: "9.99", roundTo: 2 })).toMatchObject({
      rounded: "10",
      scientific: "1.0 × 10^1",
    });

    expect(createSignificantFiguresResult({ value: "-0.004567", roundTo: 2 }).rounded).toBe(
      "-0.0046",
    );
    expect(createSignificantFiguresResult({ value: "12345", roundTo: 3 }).rounded).toBe("12300");
  });

  it("pads rounded zeros when the requested precision calls for it", () => {
    expect(createSignificantFiguresResult({ value: "0.100", roundTo: 2 }).rounded).toBe("0.10");
    expect(createSignificantFiguresResult({ value: "0.00", roundTo: 2 }).rounded).toBe("0.00");
    expect(createSignificantFiguresResult({ value: "0", roundTo: 1 }).rounded).toBe("0");
  });

  it("accepts numeric values but loses their trailing-zero notation", () => {
    expect(createSignificantFiguresResult({ value: 1.5 })).toMatchObject({
      input: "1.5",
      figures: 2,
    });
    expect(createSignificantFiguresResult({ value: 100 })).toMatchObject({
      figures: 1,
      ambiguous: true,
    });
  });

  it("rejects rounding requests that would invent precision", () => {
    expect(() => createSignificantFiguresResult({ value: "1.2", roundTo: 3 })).toThrow(
      "would invent precision",
    );
    expect(() => createSignificantFiguresResult({ value: "0.001", roundTo: 2 })).toThrow(
      "would invent precision",
    );
  });

  it("rejects unsupported notation and out-of-range values", () => {
    expect(() => createSignificantFiguresResult({ value: "1/2" })).toThrow("plain decimal");
    expect(() => createSignificantFiguresResult({ value: "1,000" })).toThrow("plain decimal");
    expect(() => createSignificantFiguresResult({ value: "1e400" })).toThrow(
      "outside the supported range",
    );
    expect(() => createSignificantFiguresResult({ value: "1e-400" })).toThrow("too small");
  });

  it("rejects invalid roundTo values passed directly", () => {
    expect(() => createSignificantFiguresResult({ value: "1.234", roundTo: 0 })).toThrow(
      "between 1 and 12",
    );
    expect(() => createSignificantFiguresResult({ value: "1.234", roundTo: 13 })).toThrow(
      "between 1 and 12",
    );
  });
});
