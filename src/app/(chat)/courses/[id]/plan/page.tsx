import { AlertTriangle, ArrowLeft, CalendarDays, CheckCircle2, Clock3 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StudyPlanActions } from "@/components/study/study-plan-actions";
import { StudyPlanDialog } from "@/components/study/study-plan-dialog";
import { StudyPlanSessions } from "@/components/study/study-plan-sessions";
import { StudyPlanTaskDialog } from "@/components/study/study-plan-task-dialog";
import { Badge } from "@/components/ui/badge";
import { requireUserPage } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { formatStudyPlanDate } from "@/lib/study/plan-dates";
import { getStudyPlanDetail } from "@/lib/study/plans";
import { uuidParamSchema } from "@/lib/validators";

export const metadata: Metadata = {
  title: "Study plan",
};

type PageProps = {
  params: Promise<{ id: string }>;
};

function countdownLabel(daysUntilExam: number): string {
  if (daysUntilExam < 0) return "Exam date passed";
  if (daysUntilExam === 0) return "Exam is today";
  if (daysUntilExam === 1) return "Exam tomorrow";
  return `Exam in ${daysUntilExam} days`;
}

export default async function StudyPlanPage({ params }: PageProps) {
  const user = await requireUserPage();
  const { id: rawId } = await params;
  const parsedId = uuidParamSchema.safeParse(rawId);
  if (!parsedId.success) notFound();

  const course = await getCourse(user.id, parsedId.data);
  if (!course) notFound();

  const plan = await getStudyPlanDetail(user.id, course.id);

  return (
    <div className="flex-1 scrollbar-thin overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <Link
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-lg text-sm transition outline-none focus-visible:ring-2"
          href={`/courses/${course.id}`}
        >
          <ArrowLeft className="size-4" />
          {course.name}
        </Link>

        <header className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-muted-foreground mb-2 flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase">
              <CalendarDays className="size-3.5" />
              Course plan
            </p>
            <h1 className="font-serif text-3xl font-medium tracking-tight sm:text-4xl">
              Study plan
            </h1>
            <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-relaxed">
              A content-first plan for {course.name}. Sessions come from your materials in page
              order, and you can add your own tasks. Marking a session done is optional.
            </p>
          </div>
          {plan ? (
            <div className="flex flex-wrap items-center gap-2">
              <StudyPlanDialog courseId={course.id} label="Edit plan" plan={plan} />
              <StudyPlanActions courseId={course.id} plan={plan} />
            </div>
          ) : null}
        </header>

        {!plan ? (
          <section aria-labelledby="no-plan-heading" className="mt-8">
            <div className="border-border bg-card rounded-2xl border border-dashed p-8 text-center">
              <CalendarDays className="text-muted-foreground mx-auto mb-3 size-7" />
              <h2 className="font-medium" id="no-plan-heading">
                No study plan yet
              </h2>
              <p className="text-muted-foreground mx-auto mt-1 max-w-md text-sm leading-relaxed">
                Set an exam date and daily study time. The plan will split your material pages
                across the days before the exam and leave room for custom tasks.
              </p>
              <div className="mt-5 flex justify-center">
                <StudyPlanDialog courseId={course.id} label="Set up study plan" />
              </div>
            </div>
          </section>
        ) : (
          <>
            {plan.status === "expired" ? (
              <div
                className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-400"
                role="status"
              >
                This exam date has passed. Edit the plan to choose a new date before adding tasks or
                rebuilding the material sessions.
              </div>
            ) : null}

            <section aria-labelledby="plan-summary-heading" className="mt-6">
              <div className="border-border bg-card rounded-2xl border p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-medium" id="plan-summary-heading">
                      {countdownLabel(plan.daysUntilExam)}
                    </h2>
                    <p className="text-muted-foreground mt-1 text-sm">
                      Exam on {formatStudyPlanDate(plan.examDate)} · {plan.minutesPerDay} minutes
                      per day
                    </p>
                  </div>
                  {plan.unscheduledPages > 0 ? (
                    <Badge variant="warning">
                      {plan.unscheduledPages} unscheduled{" "}
                      {plan.unscheduledPages === 1 ? "page" : "pages"}
                    </Badge>
                  ) : null}
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div className="bg-muted/50 rounded-xl px-3 py-2">
                    <p className="text-muted-foreground text-xs">Sessions</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-medium tabular-nums">
                      <CheckCircle2 className="size-4" />
                      {plan.completedSessions} of {plan.totalSessions} done
                    </p>
                  </div>
                  <div className="bg-muted/50 rounded-xl px-3 py-2">
                    <p className="text-muted-foreground text-xs">Planned time</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-medium tabular-nums">
                      <Clock3 className="size-4" />
                      {plan.totalMinutes} min
                    </p>
                  </div>
                  <div className="bg-muted/50 rounded-xl px-3 py-2">
                    <p className="text-muted-foreground text-xs">Daily budget</p>
                    <p className="mt-1 text-sm font-medium tabular-nums">
                      {plan.minutesPerDay} min/day
                    </p>
                  </div>
                </div>

                {plan.unscheduledPages > 0 || plan.overCapacityMinutes > 0 ? (
                  <div className="mt-4 flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <p className="leading-relaxed">
                      {plan.unscheduledPages > 0
                        ? `${plan.unscheduledPages} material ${
                            plan.unscheduledPages === 1 ? "page does" : "pages do"
                          } not fit before this exam date. `
                        : null}
                      {plan.overCapacityMinutes > 0
                        ? `${plan.overCapacityMinutes} ${
                            plan.overCapacityMinutes === 1 ? "minute is" : "minutes are"
                          } over the daily budget across the plan.`
                        : null}
                    </p>
                  </div>
                ) : null}
              </div>
            </section>

            <section aria-labelledby="plan-sessions-heading" className="mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-medium" id="plan-sessions-heading">
                    Sessions
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Material sessions come from your uploaded files. Custom tasks are yours.
                  </p>
                </div>
                {plan.status !== "expired" ? (
                  <StudyPlanTaskDialog courseId={course.id} examDate={plan.examDate} />
                ) : null}
              </div>

              <StudyPlanSessions courseId={course.id} plan={plan} />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
