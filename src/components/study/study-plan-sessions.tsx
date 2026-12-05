"use client";

import { CheckCircle2, Circle, Clock3, FileText, Loader2, PenLine, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { StudyPlanTaskDialog } from "@/components/study/study-plan-task-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatStudyPlanDate, todayDateKey } from "@/lib/study/plan-dates";
import { cn } from "@/lib/utils";
import type { StudyPlanDetail, StudyPlanSession } from "@/types/study";

function pageLabel(session: StudyPlanSession): string | null {
  if (session.pageStart === null || session.pageEnd === null) return null;
  return session.pageStart === session.pageEnd
    ? `p. ${session.pageStart}`
    : `pp. ${session.pageStart}–${session.pageEnd}`;
}

export function StudyPlanSessions({ courseId, plan }: { courseId: string; plan: StudyPlanDetail }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = todayDateKey();

  async function toggle(session: StudyPlanSession) {
    setBusyId(session.id);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/plan/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: session.completedAt === null }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Could not update the session");

      router.refresh();
    } catch (updateError) {
      const message =
        updateError instanceof Error ? updateError.message : "Could not update the session";
      setError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(session: StudyPlanSession) {
    if (!window.confirm(`Delete “${session.title}”?`)) return;

    setBusyId(session.id);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/plan/sessions/${session.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Could not delete the task");

      toast.success("Task deleted");
      router.refresh();
    } catch (deleteError) {
      const message =
        deleteError instanceof Error ? deleteError.message : "Could not delete the task";
      setError(message);
      toast.error(message);
    } finally {
      setBusyId(null);
    }
  }

  if (plan.days.length === 0) {
    return (
      <div className="border-border bg-card mt-4 rounded-2xl border border-dashed p-8 text-center">
        <PenLine className="text-muted-foreground mx-auto mb-3 size-6" />
        <h3 className="font-medium">No sessions yet</h3>
        <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm leading-relaxed">
          Add a custom task, or upload material and rebuild the plan to create material sessions.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-6">
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      {plan.days.map((day) => (
        <section aria-labelledby={`plan-day-${day.date}`} key={day.date}>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <h3 className="text-sm font-medium" id={`plan-day-${day.date}`}>
                {formatStudyPlanDate(day.date)}
              </h3>
              {day.date === today ? <Badge>Today</Badge> : null}
              {day.date < today ? <Badge variant="secondary">Past</Badge> : null}
              <span className="text-muted-foreground text-xs">
                {day.totalMinutes} min · {day.completedSessions} of {day.sessions.length} done
              </span>
            </div>
            {day.overCapacityMinutes > 0 ? (
              <Badge variant="warning">+{day.overCapacityMinutes} min over</Badge>
            ) : null}
          </div>

          <div className="divide-border border-border bg-card divide-y overflow-hidden rounded-2xl border">
            {day.sessions.map((session) => {
              const completed = session.completedAt !== null;
              const pages = pageLabel(session);
              const busy = busyId === session.id;

              return (
                <div
                  className={cn(
                    "flex flex-wrap items-start gap-3 px-4 py-3",
                    completed && "opacity-70",
                  )}
                  key={session.id}
                >
                  <Button
                    aria-label={
                      completed ? `Mark ${session.title} not done` : `Mark ${session.title} done`
                    }
                    aria-pressed={completed}
                    disabled={busy}
                    onClick={() => toggle(session)}
                    size="icon"
                    variant="ghost"
                  >
                    {busy ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : completed ? (
                      <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="size-4" />
                    )}
                  </Button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-sm font-medium",
                        completed && "text-muted-foreground line-through",
                      )}
                    >
                      {session.title}
                    </p>
                    <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      {session.kind === "material" ? (
                        <span className="inline-flex items-center gap-1.5">
                          <FileText className="size-3.5" />
                          {session.materialFilename ?? "Material"}
                          {pages ? ` · ${pages}` : null}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <PenLine className="size-3.5" />
                          Custom task
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 className="size-3.5" />
                        {session.estimatedMinutes} min
                      </span>
                      {completed ? (
                        <span className="text-emerald-600 dark:text-emerald-400">Done</span>
                      ) : null}
                    </p>
                  </div>

                  {session.kind === "custom" ? (
                    <div className="flex items-center gap-1">
                      {plan.status === "active" ? (
                        <StudyPlanTaskDialog
                          courseId={courseId}
                          examDate={plan.examDate}
                          size="icon"
                          task={session}
                          variant="ghost"
                        />
                      ) : null}
                      <Button
                        aria-label={`Delete ${session.title}`}
                        disabled={busy}
                        onClick={() => remove(session)}
                        size="icon"
                        variant="ghost"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
