"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn, formatTokens } from "@/lib/utils";

export function ContextMeter({
  estimated,
  limit,
  className,
}: {
  estimated: number;
  limit: number;
  className?: string;
}) {
  const ratio = limit > 0 ? Math.min(100, (estimated / limit) * 100) : 0;
  const over = estimated > limit;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          className={cn("text-muted-foreground flex items-center gap-1.5 text-[11px]", className)}
        >
          <div className="bg-muted h-1 w-14 overflow-hidden rounded-full">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                over ? "bg-red-500" : "bg-accent",
              )}
              style={{ width: `${Math.max(2, ratio)}%` }}
            />
          </div>
          <span className={cn("tabular-nums", over && "text-red-500")}>
            {formatTokens(estimated)} / {formatTokens(limit)}
          </span>
        </div>
      </TooltipTrigger>
      <TooltipContent side="top">
        <p>Estimated context used. Older messages are trimmed when the limit is reached.</p>
      </TooltipContent>
    </Tooltip>
  );
}
