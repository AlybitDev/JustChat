import { Calculator } from "lucide-react";

import { formatMathNumber } from "@/lib/math/number-format";
import type { MathUnitResult, UnitDimension } from "@/lib/math/unit-contract";

function dimensionLabel(dimension: UnitDimension): string {
  return dimension.charAt(0).toUpperCase() + dimension.slice(1);
}

function ConversionCard({ result }: { result: Extract<MathUnitResult, { kind: "conversion" }> }) {
  const roundingNote =
    result.significantFigures === null
      ? "Displayed at general precision (up to 12 significant figures)."
      : `Rounded to ${result.significantFigures} significant ${
          result.significantFigures === 1 ? "figure" : "figures"
        }.`;
  const temperatureNote =
    result.factor === null ? " Temperature conversion uses fixed offsets." : "";

  return (
    <section
      aria-label={`Unit conversion: ${formatMathNumber(result.inputValue)} ${result.from} to ${result.to}`}
      className="bg-muted/30 rounded-xl border px-3 py-2.5 text-sm"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <Calculator aria-hidden className="size-4 shrink-0" />
        <span className="font-medium">Unit conversion</span>
        <span className="text-xs opacity-80">{dimensionLabel(result.dimension)}</span>
      </div>

      <div className="mt-2 font-mono text-[13px] break-words">
        {formatMathNumber(result.inputValue)} {result.from} → {result.formatted} {result.to}
      </div>

      {result.scientific &&
      result.scientific !== result.formatted &&
      !result.scientific.endsWith("× 10^0") ? (
        <div className="mt-1 font-mono text-xs opacity-80">
          ≈ {result.scientific} {result.to}
        </div>
      ) : null}

      <p className="mt-2 text-[11px] leading-relaxed opacity-80">
        Computed by the app from fixed unit definitions. {roundingNote}
        {temperatureNote}
      </p>
    </section>
  );
}

function SignificantFiguresCard({
  result,
}: {
  result: Extract<MathUnitResult, { kind: "significant_figures" }>;
}) {
  const ambiguityNote = result.ambiguous
    ? " A bare zero or whole-number trailing zeros can have ambiguous precision, so only clearly significant digits were counted."
    : "";

  return (
    <section
      aria-label={`Significant figures: ${result.figures}`}
      className="bg-muted/30 rounded-xl border px-3 py-2.5 text-sm"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <Calculator aria-hidden className="size-4 shrink-0" />
        <span className="font-medium">Significant figures</span>
        <span className="text-xs opacity-80">
          {result.figures} {result.figures === 1 ? "figure" : "figures"}
        </span>
      </div>

      <div className="mt-2 font-mono text-[13px] break-words">
        {result.input} → {result.figures} significant {result.figures === 1 ? "figure" : "figures"}
      </div>

      {result.rounded !== null && result.roundedTo !== null ? (
        <div className="mt-1 font-mono text-[13px]">
          Rounded to {result.roundedTo}: {result.rounded}
        </div>
      ) : null}

      {result.scientific ? (
        <div className="mt-1 font-mono text-xs opacity-80">{result.scientific}</div>
      ) : null}

      <p className="mt-2 text-[11px] leading-relaxed opacity-80">
        Counted by the app from the decimal value.{ambiguityNote}
      </p>
    </section>
  );
}

/**
 * Deterministic unit and significant-figure result card. The displayed values
 * come from stored tool results, never from model prose.
 */
export function MathUnitCard({ result }: { result: MathUnitResult }) {
  return result.kind === "conversion" ? (
    <ConversionCard result={result} />
  ) : (
    <SignificantFiguresCard result={result} />
  );
}
