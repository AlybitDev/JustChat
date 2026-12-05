import { AlertTriangle, CalendarDays, CalendarPlus, CheckCircle2, Sparkles } from "lucide-react";
import Link from "next/link";

import { StudyPlanDialog } from "@/components/study/study-plan-dialog";
import { Button } from "@/components/ui/button";
import { formatStudyPlanDate } from "@/lib/study/plan-dates";
import type { StudyPlanDetail } from "@/types/study";

function examCountdown(plan: StudyPlanDetail): string {
  if (plan.daysUntilExam < 0) return "Exam date passed";
  if (plan.daysUntilExam === 0) return "Exam is today";
  if (plan.daysUntilExam === 1) return "Exam tomorrow";
  return `Exam in ${plan.daysUntilExam} days`;
}

/**
 * Compact course-page summary. The calendar lives on the course plan page;
 * this card stays focused on the exam, today's work, and progress.
 */
export function StudyPlanCard({
  courseId,
  plan,
  hasMaterials,
}: {
  courseId: string;
  plan: StudyPlanDetail | null;
  hasMaterials: boolean;
}) {
  if (!plan) {
    return (
      <section aria-labelledby="study-plan-heading" className="mt-3">
        <div className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
              <CalendarPlus className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-medium" id="study-plan-heading">
                Study plan
              </h2>
              <p className="text-muted-foreground mt-1 max-w-xl text-sm leading-relaxed">
                Set an exam date, then describe what to study each day. Link{" "}
                {hasMaterials ? "your materials" : "materials you add"} and chapters, or let AI
                suggest items.
              </p>
            </div>
          </div>
          <StudyPlanDialog courseId={courseId} label="Set up plan" size="sm" />
        </div>
      </section>
    );
  }

  const todayItems = plan.today?.items.length ?? 0;
  const todayDone = plan.today?.completedItems ?? 0;
  const todayCopy =
    todayItems > 0
      ? `${todayItems} ${todayItems === 1 ? "study item" : "study items"} today${
          todayDone > 0 ? ` · ${todayDone} done` : ""
        }`
      : "Nothing planned for today.";

  return (
    <section aria-labelledby="study-plan-heading" className="mt-3">
      <div className="border-border bg-card rounded-2xl border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
              <CalendarDays className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <h2 className="font-medium" id="study-plan-heading">
                  Study plan
                </h2>
                <span className="text-muted-foreground text-xs">
                  {formatStudyPlanDate(plan.examDate)} · {examCountdown(plan)}
                </span>
              </div>
              <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-3.5" />
                  {todayCopy}
                </span>
                {plan.totalItems > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5" />
                    {plan.completedItems} of {plan.totalItems}{" "}
                    {plan.totalItems === 1 ? "item" : "items"} done
                  </span>
                ) : null}
                {plan.generatedItems > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="size-3.5" />
                    {plan.generatedItems} from AI
                  </span>
                ) : null}
              </p>
              {plan.status === "expired" ? (
                <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <span>This exam date has passed. Edit it to keep planning.</span>
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StudyPlanDialog
              courseId={courseId}
              label="Edit date"
              plan={plan}
              size="sm"
              variant="ghost"
            />
            <Button asChild size="sm" variant="outline">
              <Link href={`/courses/${courseId}/plan`}>Open plan</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
