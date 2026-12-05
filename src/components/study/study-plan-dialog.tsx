"use client";

import { CalendarCog, CalendarPlus, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DEFAULT_STUDY_PLAN_MINUTES,
  MAX_STUDY_PLAN_MINUTES,
  MIN_STUDY_PLAN_MINUTES,
} from "@/lib/study/plan";
import { studyPlanDateLimits } from "@/lib/study/plan-dates";
import type { StudyPlanDetail } from "@/types/study";

export function StudyPlanDialog({
  courseId,
  plan,
  label,
  variant = "default",
  size = "sm",
  className,
}: {
  courseId: string;
  plan?: StudyPlanDetail | null;
  label?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [examDate, setExamDate] = useState(plan?.examDate ?? "");
  const [minutes, setMinutes] = useState(String(plan?.minutesPerDay ?? DEFAULT_STUDY_PLAN_MINUTES));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const limits = studyPlanDateLimits();

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      setExamDate(plan?.examDate ?? "");
      setMinutes(String(plan?.minutesPerDay ?? DEFAULT_STUDY_PLAN_MINUTES));
      setError(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const minutesPerDay = Number(minutes);
    if (!examDate) {
      setError("Choose an exam date");
      return;
    }
    if (!Number.isInteger(minutesPerDay)) {
      setError("Enter whole minutes");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/plan`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examDate, minutesPerDay }),
      });
      const payload = (await response.json().catch(() => null)) as {
        plan?: StudyPlanDetail;
        error?: string;
      } | null;
      if (!response.ok || !payload?.plan) {
        throw new Error(payload?.error ?? "Could not save the study plan");
      }

      setOpen(false);
      toast.success(plan ? "Study plan updated" : "Study plan created");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the study plan");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogTrigger asChild>
        <Button className={className} size={size} variant={variant}>
          {plan ? <CalendarCog className="size-4" /> : <CalendarPlus className="size-4" />}
          {label ?? (plan ? "Edit plan" : "Set up plan")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{plan ? "Edit study plan" : "Set up a study plan"}</DialogTitle>
          <DialogDescription>
            Choose an exam date and how many minutes you can study each day. Sessions are built from
            your materials, not from flashcards.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="study-plan-exam-date">Exam date</Label>
            <Input
              autoFocus
              id="study-plan-exam-date"
              max={limits.max}
              min={limits.min}
              onChange={(event) => setExamDate(event.target.value)}
              required
              type="date"
              value={examDate}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="study-plan-minutes">Study time per day</Label>
            <div className="flex items-center gap-2">
              <Input
                id="study-plan-minutes"
                max={MAX_STUDY_PLAN_MINUTES}
                min={MIN_STUDY_PLAN_MINUTES}
                onChange={(event) => setMinutes(event.target.value)}
                required
                step={5}
                type="number"
                value={minutes}
              />
              <span className="text-muted-foreground text-sm">minutes</span>
            </div>
          </div>

          {plan ? (
            <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-xs leading-relaxed">
              Saving rebuilds the generated material sessions. Your custom tasks stay in place.
              {plan.completedSessions > 0
                ? " Completion marks on generated sessions will be cleared."
                : ""}
            </p>
          ) : null}

          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

          <DialogFooter>
            <Button onClick={() => setOpen(false)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button disabled={busy} type="submit">
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {busy ? "Saving…" : plan ? "Save plan" : "Create plan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
