"use client";

import { Check, ChevronDown, Eye, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { ModelOption } from "@/types/chat";

export function ModelPicker({
  models,
  value,
  onChange,
  disabled,
}: {
  models: ModelOption[];
  value: string;
  onChange: (modelId: string) => void;
  disabled?: boolean;
}) {
  const selected = models.find((model) => model.id === value);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          className="text-muted-foreground hover:text-foreground max-w-44 gap-1 px-2 text-xs"
          disabled={disabled || models.length === 0}
          size="sm"
          type="button"
          variant="ghost"
        >
          <span className="truncate">{selected?.displayName ?? "Select model"}</span>
          <ChevronDown className="size-3.5 shrink-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72" side="top">
        <DropdownMenuLabel>Model</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {models.map((model) => {
          const active = model.id === value;
          return (
            <DropdownMenuItem
              className="items-start py-2.5"
              key={model.id}
              onClick={() => onChange(model.id)}
            >
              <div className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
                {active ? <Check className="text-accent size-4" /> : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className={cn("truncate text-sm", active && "text-accent font-medium")}>
                  {model.displayName}
                </p>
                <p className="text-muted-foreground mt-0.5 flex items-center gap-1.5 text-[11px]">
                  <span className="truncate">{model.providerName}</span>
                  {model.supportsVision ? (
                    <span className="flex items-center gap-0.5">
                      <Eye className="size-3" />
                      Vision
                    </span>
                  ) : null}
                  {model.supportsDeepThinking ? (
                    <span className="flex items-center gap-0.5">
                      <Sparkles className="size-3" />
                      Deep
                    </span>
                  ) : null}
                </p>
              </div>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
