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
import { studyPlanDateLimits } from "@/lib/study/plan-dates";
import type { StudyPlanDetail } from "@/types/study";

/** Create the plan or move its exam date. Study items are separate. */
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const limits = studyPlanDateLimits();

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && busy) return;
    setOpen(nextOpen);
    if (nextOpen) {
      setExamDate(plan?.examDate ?? "");
      setError(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!examDate) {
      setError("Choose an exam date");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/plan`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examDate }),
      });
      const payload = (await response.json().catch(() => null)) as {
        plan?: StudyPlanDetail;
        error?: string;
      } | null;
      if (!response.ok || !payload?.plan) {
        throw new Error(payload?.error ?? "Could not save the study plan");
      }

      setOpen(false);
      toast.success(plan ? "Exam date updated" : "Study plan created");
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
          {label ?? (plan ? "Edit exam date" : "Set up plan")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{plan ? "Edit the exam date" : "Set up a study plan"}</DialogTitle>
          <DialogDescription>
            Choose when the exam is. Study items are described separately, so you decide what each
            day covers.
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

          {plan ? (
            <p className="text-muted-foreground bg-muted/60 rounded-lg px-3 py-2 text-xs leading-relaxed">
              Moving the exam earlier is allowed only when no item you wrote falls on or after the
              new date. AI-generated items outside the new range are removed.
            </p>
          ) : null}

          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

          <DialogFooter>
            <Button disabled={busy} onClick={() => setOpen(false)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button disabled={busy} type="submit">
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {busy ? "Saving…" : plan ? "Save date" : "Create plan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
