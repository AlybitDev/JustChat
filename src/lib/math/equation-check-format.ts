import { formatMathNumber } from "@/lib/math/number-format";

/**
 * Format a stored numeric check value with JavaScript's round-trip number
 * representation. This avoids hiding precision that the check actually used.
 */
export function formatEquationCheckValue(value: number): string {
  return formatMathNumber(value);
}
