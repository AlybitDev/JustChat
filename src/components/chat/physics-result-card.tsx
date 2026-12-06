import { CheckCircle2, Compass, XCircle } from "lucide-react";

import { formatMathNumber } from "@/lib/math/number-format";
import type {
  DimensionCheckResult,
  PhysicsResult,
  VectorResult,
} from "@/lib/subjects/physics/contract";
import { cn } from "@/lib/utils";

function vectorText(components: readonly number[]): string {
  return `(${components.map(formatMathNumber).join(", ")})`;
}

function axisLabel(index: number): string {
  return ["x", "y", "z"][index] ?? `a${index + 1}`;
}

function VectorCard({ result }: { result: VectorResult }) {
  const operationLabel =
    result.operation === "magnitude_angle"
      ? "Vector resolved"
      : result.operation === "add"
        ? "Vector sum"
        : result.operation === "subtract"
          ? "Vector difference"
          : result.operation === "scale"
            ? "Scaled vector"
            : result.operation === "dot"
              ? "Dot product"
              : "Cross product";

  // A dot product is a scalar, so the operand vector's components, magnitude,
  // and angle are not properties of the result. Show only the scalar.
  const isDot = result.operation === "dot" && result.dot !== undefined;
  const headline = isDot ? formatMathNumber(result.dot ?? 0) : vectorText(result.components);

  return (
    <section
      aria-label={`${operationLabel}: ${headline}`}
      className="bg-muted/30 rounded-xl border px-3 py-2.5 text-sm"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <Compass aria-hidden className="size-4 shrink-0" />
        <span className="font-medium">{operationLabel}</span>
        <span className="text-xs opacity-80">{result.dimension}D</span>
      </div>

      {result.componentsA ? (
        <div className="mt-2 font-mono text-xs break-words opacity-80">
          a = {vectorText(result.componentsA)}
          {result.scalar !== undefined ? ` · scalar ${formatMathNumber(result.scalar)}` : null}
          {result.componentsB ? ` · b = ${vectorText(result.componentsB)}` : null}
        </div>
      ) : null}

      {result.operation === "dot" && result.dot !== undefined ? (
        <div className="mt-1 font-mono text-[13px]">a · b = {formatMathNumber(result.dot)}</div>
      ) : null}

      {result.operation === "cross" && result.cross ? (
        <div className="mt-1 font-mono text-[13px]">a × b = {vectorText(result.cross)}</div>
      ) : null}

      {!isDot ? (
        <>
          <div className="mt-1 font-mono text-[13px]">
            components = {vectorText(result.components)}
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-3 font-mono text-xs opacity-80">
            <span>|v| = {formatMathNumber(result.magnitude)}</span>
            <span>angle = {formatMathNumber(result.angleDegrees)}°</span>
          </div>
        </>
      ) : null}

      <p className="mt-2 text-[11px] leading-relaxed opacity-80">
        {isDot
          ? "Computed by the app from the given components. A dot result is a scalar; the operand vectors are listed above."
          : `Computed by the app from the given components. The angle is measured in the plane of the first two axes, from the positive ${axisLabel(0)} axis toward the ${axisLabel(1)} axis.`}
      </p>
    </section>
  );
}

function DimensionCheckCard({ result }: { result: DimensionCheckResult }) {
  const differencePercent = result.relativeDifference * 100;

  return (
    <section
      aria-label={`Dimension check: ${result.verified ? "verified" : "not verified"}`}
      className={cn(
        "rounded-xl border px-3 py-2.5 text-sm",
        result.verified
          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
          : "border-red-500/25 bg-red-500/10 text-red-800 dark:text-red-300",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {result.verified ? (
          <CheckCircle2 aria-hidden className="size-4 shrink-0" />
        ) : (
          <XCircle aria-hidden className="size-4 shrink-0" />
        )}
        <span className="font-medium">
          {result.verified ? "Verified numerically" : "Not verified numerically"}
        </span>
      </div>

      <div className="mt-2 font-mono text-[13px] break-words">
        {result.left} = {result.right}
      </div>
      <div className="mt-1 flex flex-wrap gap-x-3 font-mono text-xs opacity-80">
        <span>left = {formatMathNumber(result.leftValue)}</span>
        <span>right = {formatMathNumber(result.rightValue)}</span>
        <span>difference = {differencePercent.toFixed(4)}%</span>
      </div>
      {Object.keys(result.variables).length > 0 ? (
        <div className="mt-1 font-mono text-xs break-words opacity-80">
          at{" "}
          {Object.entries(result.variables)
            .map(([name, value]) => `${name} = ${formatMathNumber(value)}`)
            .join(", ")}
        </div>
      ) : null}

      <p className="mt-2 text-[11px] leading-relaxed opacity-80">
        Evaluated by the app at the substituted values. A passing check covers only those values; it
        is not a symbolic proof or a derivation check.
      </p>
    </section>
  );
}

/**
 * Deterministic physics result card. Every displayed value comes from a stored
 * tool result, never from model prose.
 */
export function PhysicsResultCard({ result }: { result: PhysicsResult }) {
  if (result.kind === "vector") return <VectorCard result={result} />;
  return <DimensionCheckCard result={result} />;
}
