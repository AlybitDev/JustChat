import { CalendarClock } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { DueReviewSummary } from "@/lib/study/progress";

export function DashboardDueReviews({ summary }: { summary: DueReviewSummary }) {
  const courseCount = summary.courses.length + summary.hiddenCourses;

  return (
    <section aria-labelledby="dashboard-due-heading">
      <div className="border-border bg-card flex h-full flex-col rounded-2xl border p-5">
        <div className="flex items-start gap-3">
          <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
            <CalendarClock className="size-5" />
          </span>
          <div>
            <h3 className="font-medium" id="dashboard-due-heading">
              Due reviews
            </h3>
            <p className="text-muted-foreground mt-1 text-sm">
              {summary.total > 0
                ? `${summary.total} ${
                    summary.total === 1 ? "card is" : "cards are"
                  } ready across ${courseCount} ${courseCount === 1 ? "course" : "courses"}.`
                : "No cards are due right now. New and scheduled cards will appear here."}
            </p>
          </div>
        </div>

        {summary.courses.length > 0 ? (
          <>
            <ul className="mt-4 space-y-1.5">
              {summary.courses.map((course) => (
                <li key={course.courseId}>
                  <Link
                    aria-label={`Review ${course.courseName}: ${course.count} due ${
                      course.count === 1 ? "card" : "cards"
                    }`}
                    className="hover:bg-muted/50 focus-visible:ring-ring flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm transition outline-none focus-visible:ring-2"
                    href={`/courses/${course.courseId}/review`}
                  >
                    <span className="truncate">{course.courseName}</span>
                    <Badge variant="secondary">{course.count}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
            {summary.hiddenCourses > 0 ? (
              <p className="text-muted-foreground mt-3 text-xs">
                and {summary.hiddenCourses} more{" "}
                {summary.hiddenCourses === 1 ? "course" : "courses"}
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
