"use client";

import { Loader2, Pencil, Plus } from "lucide-react";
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
  DEFAULT_CUSTOM_TASK_MINUTES,
  MAX_STUDY_PLAN_MINUTES,
  MIN_STUDY_PLAN_MINUTES,
} from "@/lib/study/plan";
import { addDaysToDateKey, todayDateKey } from "@/lib/study/plan-dates";
import type { StudyPlanSession } from "@/types/study";

export function StudyPlanTaskDialog({
  courseId,
  examDate,
  task,
  label,
  variant = "outline",
  size = "sm",
}: {
  courseId: string;
  examDate: string;
  task?: StudyPlanSession;
  label?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(task?.title ?? "");
  const [date, setDate] = useState(task?.date ?? todayDateKey());
  const [minutes, setMinutes] = useState(
    String(task?.estimatedMinutes ?? DEFAULT_CUSTOM_TASK_MINUTES),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const minDate = todayDateKey();
  const maxDate = addDaysToDateKey(examDate, -1);
  // A task saved before today must keep its date when only the title changes.
  const dateMin = task && task.date < minDate ? task.date : minDate;

  function handleOpenChange(nextOpen: boolean) {
    // Ignore Escape, overlay clicks, and the close button while a save is in
    // flight so an earlier request cannot close a newer draft.
    if (!nextOpen && busy) return;
    setOpen(nextOpen);
    if (nextOpen) {
      setTitle(task?.title ?? "");
      setDate(task?.date ?? minDate);
      setMinutes(String(task?.estimatedMinutes ?? DEFAULT_CUSTOM_TASK_MINUTES));
      setError(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Enter a task title");
      return;
    }
    const estimatedMinutes = Number(minutes);
    if (!Number.isInteger(estimatedMinutes)) {
      setError("Enter whole minutes");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const endpoint = task
        ? `/api/courses/${courseId}/plan/sessions/${task.id}`
        : `/api/courses/${courseId}/plan/sessions`;
      const response = await fetch(endpoint, {
        method: task ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmedTitle, date, estimatedMinutes }),
      });
      const payload = (await response.json().catch(() => null)) as {
        session?: StudyPlanSession;
        error?: string;
      } | null;
      if (!response.ok || !payload?.session) {
        throw new Error(payload?.error ?? "Could not save the task");
      }

      setOpen(false);
      toast.success(task ? "Task updated" : "Task added");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the task");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogTrigger asChild>
        <Button aria-label={task ? `Edit ${task.title}` : undefined} size={size} variant={variant}>
          {task ? <Pencil className="size-4" /> : <Plus className="size-4" />}
          {label ?? (task ? null : "Add task")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{task ? "Edit study task" : "Add a study task"}</DialogTitle>
          <DialogDescription>
            A custom task is not tied to a material. Use it for practice, revision, or anything else
            you want to schedule.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor={`study-plan-task-title-${task?.id ?? "new"}`}>Task title</Label>
            <Input
              autoFocus
              id={`study-plan-task-title-${task?.id ?? "new"}`}
              maxLength={160}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Practice integration by parts"
              required
              value={title}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`study-plan-task-date-${task?.id ?? "new"}`}>Date</Label>
              <Input
                id={`study-plan-task-date-${task?.id ?? "new"}`}
                max={maxDate}
                min={dateMin}
                onChange={(event) => setDate(event.target.value)}
                required
                type="date"
                value={date}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`study-plan-task-minutes-${task?.id ?? "new"}`}>Minutes</Label>
              <Input
                id={`study-plan-task-minutes-${task?.id ?? "new"}`}
                max={MAX_STUDY_PLAN_MINUTES}
                min={MIN_STUDY_PLAN_MINUTES}
                onChange={(event) => setMinutes(event.target.value)}
                required
                step={1}
                type="number"
                value={minutes}
              />
            </div>
          </div>

          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

          <DialogFooter>
            <Button disabled={busy} onClick={() => setOpen(false)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button disabled={busy} type="submit">
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {busy ? "Saving…" : task ? "Save task" : "Add task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
