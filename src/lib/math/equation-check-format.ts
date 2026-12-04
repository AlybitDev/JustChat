/** Format a stored numeric check value without locale-dependent output. */
export function formatEquationCheckNumber(value: number): string {
  if (!Number.isFinite(value)) return "out of range";

  const normalized = Object.is(value, -0) ? 0 : value;
  if (Number.isInteger(normalized) && Math.abs(normalized) < 1e21) {
    return String(normalized);
  }

  const absolute = Math.abs(normalized);
  if (absolute !== 0 && (absolute < 1e-6 || absolute >= 1e9)) {
    return normalized
      .toExponential(6)
      .replace(/\.?0+e/, "e")
      .replace("e+", "e");
  }

  return String(Number(normalized.toPrecision(12)));
}
