/**
 * Deterministic unit conversion and significant-figure helpers.
 *
 * Model output is untrusted. Unit names are resolved against a fixed registry,
 * conversion factors live in this module, and rounding uses decimal strings
 * instead of the model's arithmetic. Temperature conversions are the only
 * affine conversions; every other unit is a scale factor from its base unit.
 */

import {
  MAX_SIGNIFICANT_FIGURES,
  MAX_SIGNIFICANT_FIGURES_INPUT_LENGTH,
  MAX_UNIT_NAME_LENGTH,
  UNIT_CONVERSION_VERSION,
  significantFiguresResultSchema,
  unitConversionResultSchema,
  type SignificantFiguresInput,
  type SignificantFiguresResult,
  type UnitConversionInput,
  type UnitConversionResult,
  type UnitDimension,
} from "@/lib/math/unit-contract";

export * from "@/lib/math/unit-contract";

type DecimalValue = {
  sign: 1 | -1;
  digits: string;
  decimalPosition: number;
};

type LinearUnitDefinition = {
  symbol: string;
  dimension: Exclude<UnitDimension, "temperature">;
  factor: number;
  aliases: readonly string[];
};

type TemperatureUnitDefinition = {
  symbol: string;
  dimension: "temperature";
  /** Kelvin = (numerator * value + offset) / denominator. */
  numerator: bigint;
  offset: bigint;
  denominator: bigint;
  aliases: readonly string[];
};

type UnitDefinition = LinearUnitDefinition | TemperatureUnitDefinition;

function linear(
  symbol: string,
  dimension: LinearUnitDefinition["dimension"],
  factor: number,
  aliases: readonly string[] = [],
): LinearUnitDefinition {
  return { symbol, dimension, factor, aliases };
}

function temperature(
  symbol: string,
  numerator: bigint,
  offset: bigint,
  denominator: bigint,
  aliases: readonly string[] = [],
): TemperatureUnitDefinition {
  return { symbol, dimension: "temperature", numerator, offset, denominator, aliases };
}

const UNIT_DEFINITIONS: readonly UnitDefinition[] = [
  // Length
  linear("m", "length", 1, ["meter", "meters", "metre", "metres"]),
  linear("km", "length", 1_000, ["kilometer", "kilometers", "kilometre", "kilometres"]),
  linear("cm", "length", 0.01, ["centimeter", "centimeters", "centimetre", "centimetres"]),
  linear("mm", "length", 0.001, ["millimeter", "millimeters", "millimetre", "millimetres"]),
  linear("um", "length", 1e-6, [
    "micrometer",
    "micrometers",
    "micrometre",
    "micrometres",
    "μm",
    "µm",
  ]),
  linear("nm", "length", 1e-9, ["nanometer", "nanometers", "nanometre", "nanometres"]),
  linear("in", "length", 0.0254, ["inch", "inches"]),
  linear("ft", "length", 0.3048, ["foot", "feet"]),
  linear("yd", "length", 0.9144, ["yard", "yards"]),
  linear("mi", "length", 1_609.344, ["mile", "miles"]),
  linear("nmi", "length", 1_852, ["nautical mile", "nautical miles"]),

  // Mass
  linear("kg", "mass", 1, ["kilogram", "kilograms"]),
  linear("g", "mass", 0.001, ["gram", "grams"]),
  linear("mg", "mass", 1e-6, ["milligram", "milligrams"]),
  linear("ug", "mass", 1e-9, ["microgram", "micrograms", "μg", "µg"]),
  linear("t", "mass", 1_000, ["tonne", "tonnes", "metric ton", "metric tons"]),
  linear("lb", "mass", 0.453_592_37, ["pound", "pounds", "lbs"]),
  linear("oz", "mass", 0.028_349_523_125, ["ounce", "ounces"]),
  linear("st", "mass", 6.350_293_18, ["stone", "stones"]),

  // Time
  linear("s", "time", 1, ["sec", "second", "seconds"]),
  linear("ms", "time", 0.001, ["millisecond", "milliseconds"]),
  linear("min", "time", 60, ["minute", "minutes"]),
  linear("h", "time", 3_600, ["hr", "hour", "hours"]),
  linear("day", "time", 86_400, ["d", "days"]),

  // Temperature. Kelvin is (numerator * value + offset) / denominator.
  temperature("K", 1n, 0n, 1n, ["kelvin", "kelvins", "k"]),
  temperature("°C", 100n, 27_315n, 100n, [
    "celsius",
    "degree celsius",
    "degrees celsius",
    "degc",
    "c",
  ]),
  temperature("°F", 500n, 229_835n, 900n, [
    "fahrenheit",
    "degree fahrenheit",
    "degrees fahrenheit",
    "degf",
    "f",
  ]),

  // Area
  linear("m²", "area", 1, [
    "m2",
    "m^2",
    "sq m",
    "square meter",
    "square meters",
    "square metre",
    "square metres",
  ]),
  linear("cm²", "area", 1e-4, [
    "cm2",
    "cm^2",
    "square centimeter",
    "square centimeters",
    "square centimetre",
    "square centimetres",
  ]),
  linear("mm²", "area", 1e-6, [
    "mm2",
    "mm^2",
    "square millimeter",
    "square millimeters",
    "square millimetre",
    "square millimetres",
  ]),
  linear("km²", "area", 1e6, [
    "km2",
    "km^2",
    "square kilometer",
    "square kilometers",
    "square kilometre",
    "square kilometres",
  ]),
  linear("ha", "area", 10_000, ["hectare", "hectares"]),
  linear("acre", "area", 4_046.856_422_4, ["acres"]),
  linear("ft²", "area", 0.092_903_04, ["ft2", "ft^2", "square foot", "square feet"]),
  linear("in²", "area", 0.000_645_16, ["in2", "in^2", "square inch", "square inches"]),

  // Volume
  linear("m³", "volume", 1, [
    "m3",
    "m^3",
    "cubic meter",
    "cubic meters",
    "cubic metre",
    "cubic metres",
  ]),
  linear("L", "volume", 0.001, ["l", "liter", "liters", "litre", "litres"]),
  linear("mL", "volume", 1e-6, ["ml", "milliliter", "milliliters", "millilitre", "millilitres"]),
  linear("cm³", "volume", 1e-6, ["cm3", "cm^3", "cc", "cubic centimeter", "cubic centimeters"]),
  linear("gal (US)", "volume", 0.003_785_411_784, [
    "gal",
    "gallon",
    "gallons",
    "us gallon",
    "us gallons",
  ]),
  linear("qt (US)", "volume", 0.000_946_352_946, ["qt", "quart", "quarts"]),
  linear("pt (US)", "volume", 0.000_473_176_473, ["pt", "pint", "pints"]),
  linear("fl oz (US)", "volume", 0.000_029_573_529_562_5, [
    "fl oz",
    "floz",
    "fluid ounce",
    "fluid ounces",
  ]),
  linear("cup (US)", "volume", 0.000_236_588_236_5, ["cup", "cups"]),

  // Speed, using km/h as the exact reference so common school conversions
  // do not introduce a repeating 1/3.6 factor.
  linear("m/s", "speed", 3.6, [
    "mps",
    "meter per second",
    "meters per second",
    "metre per second",
    "metres per second",
  ]),
  linear("km/h", "speed", 1, [
    "kmh",
    "kph",
    "kilometer per hour",
    "kilometers per hour",
    "kilometre per hour",
    "kilometres per hour",
  ]),
  linear("mph", "speed", 1.609_344, ["mile per hour", "miles per hour"]),
  linear("ft/s", "speed", 1.097_28, ["fps", "foot per second", "feet per second"]),
  linear("kn", "speed", 1.852, ["knot", "knots"]),

  // Energy
  linear("J", "energy", 1, ["j", "joule", "joules"]),
  linear("kJ", "energy", 1_000, ["kj", "kilojoule", "kilojoules"]),
  linear("cal", "energy", 4.184, ["calorie", "calories"]),
  linear("kcal", "energy", 4_184, ["kilocalorie", "kilocalories"]),
  linear("Wh", "energy", 3_600, ["wh", "watt hour", "watt hours"]),
  linear("kWh", "energy", 3_600_000, ["kwh", "kilowatt hour", "kilowatt hours"]),
  linear("eV", "energy", 1.602_176_634e-19, ["ev", "electronvolt", "electronvolts"]),
  linear("BTU", "energy", 1_055.055_852_62, ["btu"]),

  // Pressure
  linear("Pa", "pressure", 1, ["pa", "pascal", "pascals"]),
  linear("kPa", "pressure", 1_000, ["kpa", "kilopascal", "kilopascals"]),
  linear("MPa", "pressure", 1e6, ["mpa", "megapascal", "megapascals"]),
  linear("bar", "pressure", 100_000, ["bars"]),
  linear("atm", "pressure", 101_325, ["atmosphere", "atmospheres"]),
  linear("psi", "pressure", 6_894.757_293_168, []),
  linear("mmHg", "pressure", 133.322_387_415, ["torr"]),

  // Force
  linear("N", "force", 1, ["n", "newton", "newtons"]),
  linear("lbf", "force", 4.448_221_615_260_5, ["pound-force", "pounds-force"]),

  // Power
  linear("W", "power", 1, ["w", "watt", "watts"]),
  linear("kW", "power", 1_000, ["kw", "kilowatt", "kilowatts"]),
  linear("MW", "power", 1e6, ["mw", "megawatt", "megawatts"]),
  linear("hp", "power", 745.699_871_582_270_2, ["horsepower"]),

  // Angle
  linear("rad", "angle", 1, ["radian", "radians"]),
  linear("deg", "angle", Math.PI / 180, ["degree", "degrees", "°"]),
  linear("grad", "angle", Math.PI / 200, ["gradian", "gradians"]),
  linear("turn", "angle", 2 * Math.PI, ["rev", "revolution", "revolutions"]),

  // Frequency
  linear("Hz", "frequency", 1, ["hz", "hertz"]),
  linear("kHz", "frequency", 1_000, ["khz", "kilohertz"]),
  linear("MHz", "frequency", 1e6, ["mhz", "megahertz"]),
  linear("GHz", "frequency", 1e9, ["ghz", "gigahertz"]),
];

function normalizeUnitName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ").replace(/\.+$/, "");
}

const UNIT_BY_ALIAS: ReadonlyMap<string, UnitDefinition> = (() => {
  const units = new Map<string, UnitDefinition>();

  for (const definition of UNIT_DEFINITIONS) {
    for (const alias of [definition.symbol, ...definition.aliases]) {
      const key = normalizeUnitName(alias);
      if (key.length === 0) {
        throw new Error("Unit aliases cannot be empty");
      }

      const existing = units.get(key);
      if (existing && existing !== definition) {
        throw new Error(`Duplicate unit alias: ${key}`);
      }
      units.set(key, definition);
    }
  }

  return units;
})();

export class UnitMathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnitMathError";
  }
}

type ParsedDecimal = DecimalValue & {
  fractionalDigits: number;
  hasDecimalPoint: boolean;
  hasExponent: boolean;
};

const DECIMAL_PATTERN = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/;
const MAX_DECIMAL_EXPONENT = 400;
// Keep plain output readable; longer magnitudes switch to scientific notation.
const MAX_ROUNDED_PLAIN_LENGTH = 32;
// Extra quotient digits guard rounding boundaries without turning the
// conversion into a fixed-precision float operation.
const DIVISION_DIGITS = 40;

function displayUnitName(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > MAX_UNIT_NAME_LENGTH
    ? `${trimmed.slice(0, MAX_UNIT_NAME_LENGTH)}…`
    : trimmed;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function parseDecimal(raw: string): ParsedDecimal {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new UnitMathError("Enter a decimal value.");
  }
  if (trimmed.length > MAX_SIGNIFICANT_FIGURES_INPUT_LENGTH) {
    throw new UnitMathError(
      `Values can use at most ${MAX_SIGNIFICANT_FIGURES_INPUT_LENGTH} characters.`,
    );
  }

  const match = DECIMAL_PATTERN.exec(trimmed);
  if (!match) {
    throw new UnitMathError("Use a plain decimal number, not a fraction, expression, or unit.");
  }

  const integerPart = match[2] ?? "";
  const fractionPart = match[3] ?? match[4] ?? "";
  const digits = `${integerPart}${fractionPart}`;
  if (digits.length === 0) {
    throw new UnitMathError("Enter a decimal value.");
  }

  const exponentText = match[5] ?? "0";
  const exponent = Number(exponentText);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > MAX_DECIMAL_EXPONENT) {
    throw new UnitMathError("The value is outside the supported range.");
  }

  const numericValue = Number(trimmed);
  if (!Number.isFinite(numericValue)) {
    throw new UnitMathError("The value is outside the supported range.");
  }
  if (numericValue === 0 && /[1-9]/.test(digits)) {
    throw new UnitMathError("The value is too small to represent.");
  }

  return {
    sign: match[1] === "-" ? -1 : 1,
    digits,
    decimalPosition: integerPart.length + exponent,
    fractionalDigits: fractionPart.length,
    hasDecimalPoint: match[3] !== undefined || match[4] !== undefined,
    hasExponent: match[5] !== undefined,
  };
}

function countSignificantFigures(parsed: ParsedDecimal): {
  figures: number;
  ambiguous: boolean;
} {
  const firstNonZero = parsed.digits.search(/[1-9]/);
  if (firstNonZero === -1) {
    if (parsed.fractionalDigits > 0) {
      return { figures: parsed.fractionalDigits, ambiguous: false };
    }
    return { figures: 1, ambiguous: true };
  }

  if (parsed.hasDecimalPoint || parsed.hasExponent) {
    return { figures: parsed.digits.length - firstNonZero, ambiguous: false };
  }

  let end = parsed.digits.length;
  while (end > firstNonZero + 1 && parsed.digits[end - 1] === "0") {
    end -= 1;
  }

  return {
    figures: end - firstNonZero,
    ambiguous: end < parsed.digits.length,
  };
}

function multiplyDecimals(left: DecimalValue, right: DecimalValue): DecimalValue {
  const digits = (BigInt(left.digits) * BigInt(right.digits)).toString();
  return {
    sign: left.sign === right.sign ? 1 : -1,
    digits,
    decimalPosition:
      digits.length +
      left.decimalPosition +
      right.decimalPosition -
      left.digits.length -
      right.digits.length,
  };
}

function decimalToFraction(decimal: DecimalValue): {
  numerator: bigint;
  denominator: bigint;
} {
  const sign = BigInt(decimal.sign);
  const digits = BigInt(decimal.digits);
  const shift = decimal.decimalPosition - decimal.digits.length;

  if (shift >= 0) {
    return {
      numerator: sign * digits * 10n ** BigInt(shift),
      denominator: 1n,
    };
  }

  return {
    numerator: sign * digits,
    denominator: 10n ** BigInt(-shift),
  };
}

function integerDecimal(value: bigint): DecimalValue {
  const sign = value < 0n ? -1 : 1;
  const digits = (value < 0n ? -value : value).toString();
  return { sign, digits, decimalPosition: digits.length };
}

function convertTemperature(
  from: TemperatureUnitDefinition,
  to: TemperatureUnitDefinition,
  value: DecimalValue,
): DecimalValue {
  const input = decimalToFraction(value);
  const kelvinNumerator = from.numerator * input.numerator + from.offset * input.denominator;
  const kelvinDenominator = from.denominator * input.denominator;

  if (kelvinNumerator < 0n) {
    throw new UnitMathError("The temperature is below absolute zero.");
  }

  const numerator = to.denominator * kelvinNumerator - to.offset * kelvinDenominator;
  const denominator = kelvinDenominator * to.numerator;
  if (denominator < 0n) {
    return divideDecimals(integerDecimal(-numerator), integerDecimal(-denominator));
  }

  return divideDecimals(integerDecimal(numerator), integerDecimal(denominator));
}

function scaledQuotient(numerator: bigint, denominator: bigint, scale: number): bigint {
  if (scale >= 0) {
    return (numerator * 10n ** BigInt(scale)) / denominator;
  }
  return numerator / (denominator * 10n ** BigInt(-scale));
}

/**
 * Divide two decimal values and keep enough significant digits to decide a
 * later significant-figure rounding. The quotient is not reduced to a float,
 * so ratios such as 1 / 0.3048 preserve their exact decimal boundary.
 */
function divideDecimals(numerator: DecimalValue, denominator: DecimalValue): DecimalValue {
  const numeratorDigits = numerator.digits.replace(/^0+/, "") || "0";
  const denominatorDigits = denominator.digits.replace(/^0+/, "") || "0";
  if (denominatorDigits === "0") {
    throw new UnitMathError("Division by zero.");
  }
  if (numeratorDigits === "0") {
    return { sign: 1, digits: "0", decimalPosition: 1 };
  }

  const numeratorInteger = BigInt(numeratorDigits);
  const denominatorInteger = BigInt(denominatorDigits);
  const exponent =
    numerator.decimalPosition -
    numerator.digits.length -
    (denominator.decimalPosition - denominator.digits.length);

  let scale = DIVISION_DIGITS - (numeratorDigits.length - denominatorDigits.length + 1);
  let scaled = scaledQuotient(numeratorInteger, denominatorInteger, scale);

  while (scaled.toString().length < DIVISION_DIGITS) {
    scale += 1;
    scaled = scaledQuotient(numeratorInteger, denominatorInteger, scale);
  }
  while (scaled.toString().length > DIVISION_DIGITS) {
    scale -= 1;
    scaled = scaledQuotient(numeratorInteger, denominatorInteger, scale);
  }

  const digits = scaled.toString();
  return {
    sign: numerator.sign === denominator.sign ? 1 : -1,
    digits,
    decimalPosition: digits.length + exponent - scale,
  };
}

function decimalToNumber(decimal: DecimalValue): number {
  if (decimal.digits === "0") return 0;
  const magnitude = Number(`${decimal.digits}e${decimal.decimalPosition - decimal.digits.length}`);
  return decimal.sign === -1 ? -magnitude : magnitude;
}

function formatDecimalDigits(digits: string, exponent: number): string {
  const decimalPosition = digits.length + exponent;
  if (decimalPosition <= 0) {
    return `0.${"0".repeat(-decimalPosition)}${digits}`;
  }
  if (decimalPosition >= digits.length) {
    return `${digits}${"0".repeat(decimalPosition - digits.length)}`;
  }
  return `${digits.slice(0, decimalPosition)}.${digits.slice(decimalPosition)}`;
}

function formatScientific(digits: string, exponent: number): string {
  const power = digits.length + exponent - 1;
  const mantissa = digits.length === 1 ? digits : `${digits[0]}.${digits.slice(1)}`;
  return `${mantissa} × 10^${power}`;
}

function roundToSignificantFigures(
  parsed: DecimalValue,
  figures: number,
): { rounded: string; scientific: string | null } {
  const firstNonZero = parsed.digits.search(/[1-9]/);
  if (firstNonZero === -1) {
    const rounded = figures > 1 ? `0.${"0".repeat(figures)}` : "0";
    return { rounded, scientific: null };
  }

  const significant = parsed.digits.slice(firstNonZero);
  let head = significant.slice(0, figures);
  let exponent = parsed.decimalPosition - (firstNonZero + figures);
  const nextDigit = significant[figures];

  if (nextDigit !== undefined && nextDigit >= "5") {
    let incremented = (BigInt(head) + 1n).toString();
    if (incremented.length > figures) {
      incremented = incremented.slice(0, -1);
      exponent += 1;
    }
    head = incremented.padStart(figures, "0");
  }

  head = head.padEnd(figures, "0");
  const plain = formatDecimalDigits(head, exponent);
  const scientific = formatScientific(head, exponent);
  const sign = parsed.sign === -1 ? "-" : "";

  return {
    rounded: `${sign}${plain.length > MAX_ROUNDED_PLAIN_LENGTH ? scientific : plain}`,
    scientific: `${sign}${scientific}`,
  };
}

function trimFractionZeros(value: string): string {
  const separator = value.indexOf(" × ");
  const mantissa = separator === -1 ? value : value.slice(0, separator);
  const exponent = separator === -1 ? "" : value.slice(separator);
  const trimmed = mantissa.includes(".")
    ? mantissa.replace(/0+$/, "").replace(/\.$/, "")
    : mantissa;
  return `${trimmed}${exponent}`;
}

function formatGeneralDecimal(decimal: DecimalValue): string {
  if (decimal.digits === "0") return "0";
  return trimFractionZeros(roundToSignificantFigures(decimal, MAX_SIGNIFICANT_FIGURES).rounded);
}

function resolveUnit(raw: string, label: "from" | "to"): UnitDefinition {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new UnitMathError(`Choose a ${label} unit.`);
  }
  if (trimmed.length > MAX_UNIT_NAME_LENGTH) {
    throw new UnitMathError(`Unit names can use at most ${MAX_UNIT_NAME_LENGTH} characters.`);
  }

  const definition = UNIT_BY_ALIAS.get(normalizeUnitName(trimmed));
  if (!definition) {
    throw new UnitMathError(
      `Unknown ${label} unit: ${displayUnitName(trimmed)}. Use a supported unit symbol or name.`,
    );
  }

  return definition;
}

/**
 * Dimension of one registry unit symbol or alias, or null when the name is
 * unknown. Deterministic analyzers use this so they never keep a second copy of
 * the registry.
 */
export function findUnitDimension(raw: string): UnitDimension | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_UNIT_NAME_LENGTH) return null;
  return UNIT_BY_ALIAS.get(normalizeUnitName(trimmed))?.dimension ?? null;
}

/**
 * Convert one value between units of the same dimension. Throws
 * `UnitMathError` for unknown units, mismatched dimensions, values below
 * absolute zero, and non-finite results.
 */
export function createUnitConversion(input: UnitConversionInput): UnitConversionResult {
  if (!Number.isFinite(input.value)) {
    throw new UnitMathError("The value must be a finite number.");
  }

  const from = resolveUnit(input.from, "from");
  const to = resolveUnit(input.to, "to");

  if (from.dimension !== to.dimension) {
    throw new UnitMathError(
      `Cannot convert ${from.dimension} to ${to.dimension}. Units must measure the same dimension.`,
    );
  }

  let converted: number;
  let convertedDecimal: DecimalValue | null = null;
  let factor: number | null;

  if (from.dimension === "temperature") {
    if (to.dimension !== "temperature") {
      throw new UnitMathError("Units must measure the same dimension.");
    }

    convertedDecimal = convertTemperature(from, to, parseDecimal(String(input.value)));
    converted = decimalToNumber(convertedDecimal);
    factor = null;
  } else {
    if (to.dimension === "temperature") {
      throw new UnitMathError("Units must measure the same dimension.");
    }

    // Divide the decimal value by the target factor after multiplying by the
    // source factor. Reducing the ratio to a Number first would feed binary
    // error into the rounding digit, for example 0.381 / 0.3048.
    const ratio = from.factor / to.factor;
    if (!Number.isFinite(ratio) || ratio <= 0) {
      throw new UnitMathError("The conversion result is outside the supported range.");
    }

    const numerator = multiplyDecimals(
      parseDecimal(String(input.value)),
      parseDecimal(String(from.factor)),
    );
    convertedDecimal = divideDecimals(numerator, parseDecimal(String(to.factor)));
    converted = decimalToNumber(convertedDecimal);
    if (converted === 0 && input.value !== 0) {
      throw new UnitMathError("The conversion result is too small to represent.");
    }

    factor = Number(ratio.toPrecision(MAX_SIGNIFICANT_FIGURES));
    if (!Number.isFinite(factor) || factor <= 0) {
      throw new UnitMathError("The conversion result is outside the supported range.");
    }
  }

  if (!Number.isFinite(converted)) {
    throw new UnitMathError("The conversion result is outside the supported range.");
  }

  const outputValue = normalizeZero(converted);
  const decimalValue = convertedDecimal ?? parseDecimal(String(outputValue));
  const significantFigures = input.significantFigures ?? null;
  let formatted: string;
  let scientific: string | null = null;

  if (significantFigures !== null) {
    if (significantFigures < 1 || significantFigures > MAX_SIGNIFICANT_FIGURES) {
      throw new UnitMathError(
        `Significant figures must be between 1 and ${MAX_SIGNIFICANT_FIGURES}.`,
      );
    }
    // Round the decimal conversion value. Normalizing to general display
    // precision first could round across a significant-figure boundary.
    const rounded = roundToSignificantFigures(decimalValue, significantFigures);
    formatted = rounded.rounded;
    scientific = rounded.scientific;
  } else {
    formatted = formatGeneralDecimal(decimalValue);
  }

  return unitConversionResultSchema.parse({
    kind: "conversion",
    version: UNIT_CONVERSION_VERSION,
    dimension: from.dimension,
    from: from.symbol,
    to: to.symbol,
    inputValue: normalizeZero(input.value),
    outputValue,
    factor: factor === null ? null : normalizeZero(factor),
    significantFigures,
    formatted,
    scientific,
  });
}

/**
 * Count significant figures in a measured decimal value and optionally round
 * it. Strings preserve trailing zeros, so prefer a string over a number.
 * Throws `UnitMathError` for unsupported notation and for requests that would
 * invent precision.
 */
export function createSignificantFiguresResult(
  input: SignificantFiguresInput,
): SignificantFiguresResult {
  const raw = typeof input.value === "string" ? input.value.trim() : String(input.value);
  const parsed = parseDecimal(raw);
  const counted = countSignificantFigures(parsed);
  const roundedTo = input.roundTo ?? null;
  let rounded: string | null = null;
  let scientific: string | null = null;

  if (roundedTo !== null) {
    if (roundedTo < 1 || roundedTo > MAX_SIGNIFICANT_FIGURES) {
      throw new UnitMathError(
        `Significant figures must be between 1 and ${MAX_SIGNIFICANT_FIGURES}.`,
      );
    }
    if (roundedTo > counted.figures) {
      throw new UnitMathError(
        `The value has ${counted.figures} significant ${
          counted.figures === 1 ? "figure" : "figures"
        }, so rounding to ${roundedTo} would invent precision.`,
      );
    }

    const result = roundToSignificantFigures(parsed, roundedTo);
    rounded = result.rounded;
    scientific = result.scientific;
  }

  return significantFiguresResultSchema.parse({
    kind: "significant_figures",
    version: UNIT_CONVERSION_VERSION,
    input: raw,
    figures: counted.figures,
    ambiguous: counted.ambiguous,
    roundedTo,
    rounded,
    scientific,
  });
}
