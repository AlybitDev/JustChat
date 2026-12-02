"use client";

import { GraduationCap, Lightbulb, ListChecks, NotebookText, type LucideIcon } from "lucide-react";

import { STUDY_MODES, STUDY_MODE_META, type StudyMode } from "@/lib/study/modes";
import { cn } from "@/lib/utils";

const MODE_ICONS: Record<StudyMode, LucideIcon> = {
  tutor: GraduationCap,
  explain: Lightbulb,
  quiz: ListChecks,
  summarize: NotebookText,
};

export function StudyModePicker({
  value,
  onChange,
  disabled = false,
}: {
  value: StudyMode;
  onChange: (mode: StudyMode) => void;
  disabled?: boolean;
}) {
  return (
    <div aria-label="Study mode" className="flex flex-wrap items-center gap-1" role="group">
      {STUDY_MODES.map((mode) => {
        const Icon = MODE_ICONS[mode];
        const active = mode === value;
        return (
          <button
            aria-pressed={active}
            className={cn(
              "focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50",
              active
                ? "bg-accent-soft text-accent"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            disabled={disabled}
            key={mode}
            onClick={() => onChange(mode)}
            title={STUDY_MODE_META[mode].description}
            type="button"
          >
            <Icon className="size-3.5" />
            {STUDY_MODE_META[mode].label}
          </button>
        );
      })}
    </div>
  );
}
