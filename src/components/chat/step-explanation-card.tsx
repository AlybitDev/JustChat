import { AlertCircle, CheckCircle2, XCircle } from "lucide-react";

import { formatMathNumber } from "@/lib/math/number-format";
import type { StepCheck, StepExplanation } from "@/lib/math/step-contract";
import { cn } from "@/lib/utils";

function substitutionLabel(values: StepCheck["values"]): string {
  if (values.length === 0) return "constant arithmetic";

  return `at ${values
    .map((assignment) => `${assignment.name} = ${formatMathNumber(assignment.value)}`)
    .join(", ")}`;
}

/**
 * Deterministic step explanation card. Each rewrite and its verified state
 * come from the stored tool result, never from model prose. The note keeps the
 * scope honest: agreement at substituted values is not a symbolic proof.
 */
export function StepExplanationCard({ explanation }: { explanation: StepExplanation }) {
  const verifiedCount = explanation.steps.filter((step) => step.verified).length;
  const total = explanation.steps.length;
  const allVerified = verifiedCount === total;
  const noneVerified = verifiedCount === 0;
  const status = `${verifiedCount} of ${total} ${
    total === 1 ? "rewrite" : "rewrites"
  } verified numerically`;

  return (
    <section
      aria-label={`Step-by-step explanation: ${status}`}
      className={cn(
        "rounded-xl border px-3 py-2.5 text-sm",
        allVerified
          ? "border-emerald-500/25 bg-emerald-500/10"
          : noneVerified
            ? "border-red-500/25 bg-red-500/10"
            : "border-amber-500/25 bg-amber-500/10",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {allVerified ? (
          <CheckCircle2 aria-hidden className="size-4 shrink-0" />
        ) : (
          <AlertCircle aria-hidden className="size-4 shrink-0" />
        )}
        <span className="font-medium">Step-by-step explanation</span>
        <span className="text-xs opacity-80">{status}</span>
      </div>

      <p className="mt-2 text-sm font-medium break-words">{explanation.title}</p>

      <ol className="mt-2 list-none space-y-2">
        {explanation.steps.map((step, index) => (
          <li
            className={cn(
              "rounded-lg border px-2.5 py-2",
              step.verified
                ? "bg-background/40 border-emerald-500/20"
                : "border-red-500/25 bg-red-500/5",
            )}
            key={`${index}-${step.label}`}
          >
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-xs font-medium opacity-70">{index + 1}.</span>
              <span className="font-medium break-words">{step.label}</span>
              <span
                className={cn(
                  "ml-auto inline-flex items-center gap-1 text-[11px] font-medium",
                  step.verified
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-red-700 dark:text-red-300",
                )}
              >
                {step.verified ? (
                  <CheckCircle2 aria-hidden className="size-3.5 shrink-0" />
                ) : (
                  <XCircle aria-hidden className="size-3.5 shrink-0" />
                )}
                {step.verified ? "Verified" : "Not verified"}
              </span>
            </div>

            <div className="mt-1 font-mono text-[13px] break-words">
              {step.before} → {step.after}
            </div>

            <div className="mt-1 text-[11px] opacity-80">{substitutionLabel(step.values)}</div>

            {!step.verified ? (
              <div className="mt-1 font-mono text-[11px] opacity-80">
                before = {formatMathNumber(step.beforeValue)}, after ={" "}
                {formatMathNumber(step.afterValue)}, difference ={" "}
                {formatMathNumber(step.difference)}
              </div>
            ) : null}
          </li>
        ))}
      </ol>

      <p className="mt-2 text-[11px] leading-relaxed opacity-80">
        {allVerified
          ? "The app checked each rewrite by substituting the listed values. A verified step covers only those values, not the whole derivation or a symbolic proof. The surrounding prose remains model reasoning."
          : "The app checked each rewrite by substituting the listed values. Unverified steps disagree at those values and remain model reasoning, not verified work. The surrounding prose also remains model reasoning."}
      </p>
    </section>
  );
}
