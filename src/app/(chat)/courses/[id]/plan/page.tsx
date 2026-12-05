import { ArrowLeft, CalendarDays, CheckCircle2, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StudyPlanActions } from "@/components/study/study-plan-actions";
import { StudyPlanCalendar } from "@/components/study/study-plan-calendar";
import { StudyPlanDialog } from "@/components/study/study-plan-dialog";
import { StudyPlanGenerateDialog } from "@/components/study/study-plan-generate-dialog";
import { StudyPlanItemDialog } from "@/components/study/study-plan-item-dialog";
import { Badge } from "@/components/ui/badge";
import { requireUserPage } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { listCourseMaterials } from "@/lib/study/materials";
import { formatStudyPlanDate } from "@/lib/study/plan-dates";
import { getStudyPlanDetail } from "@/lib/study/plans";
import { getSettings } from "@/lib/settings";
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

  const [plan, materials, settings] = await Promise.all([
    getStudyPlanDetail(user.id, course.id),
    listCourseMaterials(user.id, course.id),
    getSettings(),
  ]);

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
              A described plan for {course.name}. Add what you want to study, link materials and
              chapters, and open any day to see its work. AI can suggest items from your material.
            </p>
          </div>
          {plan ? (
            <div className="flex flex-wrap items-center gap-2">
              <StudyPlanItemDialog
                courseId={course.id}
                examDate={plan.examDate}
                materials={materials}
                variant="outline"
              />
              {settings.generationEnabled && materials.length > 0 ? (
                <StudyPlanGenerateDialog
                  courseId={course.id}
                  disabled={plan.status === "expired"}
                  materials={materials}
                  plan={plan}
                />
              ) : null}
              <StudyPlanDialog courseId={course.id} label="Edit exam date" plan={plan} />
              <StudyPlanActions courseId={course.id} />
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
                Set an exam date, then add described study items and link them to your materials.
                You can also ask AI to suggest a plan from the course material.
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
                This exam date has passed. Edit the plan to choose a new date before adding or
                generating study items.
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
                      Exam on {formatStudyPlanDate(plan.examDate)}
                    </p>
                  </div>
                  {plan.generatedItems > 0 ? (
                    <Badge variant="secondary">
                      <Sparkles className="size-3" />
                      {plan.generatedItems} AI {plan.generatedItems === 1 ? "item" : "items"}
                    </Badge>
                  ) : null}
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="bg-muted/50 rounded-xl px-3 py-2">
                    <p className="text-muted-foreground text-xs">Study items</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-medium tabular-nums">
                      <CheckCircle2 className="size-4" />
                      {plan.completedItems} of {plan.totalItems} done
                    </p>
                  </div>
                  <div className="bg-muted/50 rounded-xl px-3 py-2">
                    <p className="text-muted-foreground text-xs">Scheduled days</p>
                    <p className="mt-1 text-sm font-medium tabular-nums">
                      {plan.days.length} {plan.days.length === 1 ? "day" : "days"}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section aria-labelledby="plan-calendar-heading" className="mt-8">
              <div>
                <h2 className="text-lg font-medium" id="plan-calendar-heading">
                  Calendar
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  Open a day to read its items, follow linked material, and mark work done.
                </p>
              </div>

              <div className="mt-4">
                <StudyPlanCalendar courseId={course.id} materials={materials} plan={plan} />
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
