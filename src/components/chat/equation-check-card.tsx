import { CheckCircle2, XCircle } from "lucide-react";

import { formatEquationCheckNumber } from "@/lib/math/equation-check-format";
import type { EquationCheck } from "@/lib/math/equation-check";
import { cn } from "@/lib/utils";

function substitutionLabel(check: EquationCheck): string {
  if (check.values.length === 0) return "constant arithmetic";

  return `at ${check.values
    .map((assignment) => `${assignment.name} = ${formatEquationCheckNumber(assignment.value)}`)
    .join(", ")}`;
}

/**
 * Deterministic numeric check card. The verified state comes from the stored
 * tool result, never from the model's prose. The note keeps the scope honest:
 * agreement at substituted values is not a symbolic proof.
 */
export function EquationCheckCard({ check }: { check: EquationCheck }) {
  const verified = check.verified;
  const status = verified ? "Verified numerically" : "Not verified numerically";

  return (
    <section
      aria-label={status}
      className={cn(
        "rounded-xl border px-3 py-2.5 text-sm",
        verified
          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
          : "border-red-500/25 bg-red-500/10 text-red-800 dark:text-red-300",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {verified ? (
          <CheckCircle2 aria-hidden className="size-4 shrink-0" />
        ) : (
          <XCircle aria-hidden className="size-4 shrink-0" />
        )}
        <span className="font-medium">{status}</span>
        <span className="text-xs opacity-80">{substitutionLabel(check)}</span>
      </div>

      <div className="mt-2 font-mono text-[13px] break-words">
        {check.left} = {check.right}
      </div>

      <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-80">
        <div className="flex gap-1">
          <dt>Left</dt>
          <dd className="font-mono">{formatEquationCheckNumber(check.leftValue)}</dd>
        </div>
        <div className="flex gap-1">
          <dt>Right</dt>
          <dd className="font-mono">{formatEquationCheckNumber(check.rightValue)}</dd>
        </div>
        <div className="flex gap-1">
          <dt>Difference</dt>
          <dd className="font-mono">{formatEquationCheckNumber(check.difference)}</dd>
        </div>
      </dl>

      <p className="mt-2 text-[11px] leading-relaxed opacity-80">
        {verified
          ? `Both sides agree at these values within a relative tolerance of ${formatEquationCheckNumber(
              check.tolerance,
            )}. This is a numeric substitution check, not a proof that the equation holds for every value.`
          : "Both sides disagree at these values. Recheck the expression, the substituted values, or the proposed result. The rest of the answer remains unverified model reasoning."}
      </p>
    </section>
  );
}
