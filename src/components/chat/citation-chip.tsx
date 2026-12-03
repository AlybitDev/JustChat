import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function CitationChip({ verified, children }: { verified: boolean; children?: ReactNode }) {
  return (
    <span
      className={cn(
        "mx-0.5 inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 align-middle text-[11px] font-medium",
        verified
          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
      )}
      title={
        verified
          ? "Page retrieved from this course's material in this answer or an earlier verified citation. The claim itself is still model text."
          : "Page not retrieved from this course's material, or its label matches more than one material."
      }
    >
      {verified ? (
        <CheckCircle2 aria-hidden className="size-3 shrink-0" />
      ) : (
        <AlertCircle aria-hidden className="size-3 shrink-0" />
      )}
      <span className="min-w-0 truncate">{children}</span>
      {verified ? (
        <span className="sr-only">Verified source page</span>
      ) : (
        <span className="shrink-0">unverified</span>
      )}
    </span>
  );
}
