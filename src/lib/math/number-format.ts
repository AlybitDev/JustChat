/**
 * Format a stored numeric result with JavaScript's round-trip number
 * representation. This avoids hiding precision that the calculation used.
 */
export function formatMathNumber(value: number): string {
  if (!Number.isFinite(value)) return "out of range";
  return String(Object.is(value, -0) ? 0 : value);
}
