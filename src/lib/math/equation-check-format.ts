/**
 * Format a stored numeric check value with JavaScript's round-trip number
 * representation. This avoids hiding precision that the check actually used.
 */
export function formatEquationCheckValue(value: number): string {
  if (!Number.isFinite(value)) return "out of range";
  return String(Object.is(value, -0) ? 0 : value);
}
