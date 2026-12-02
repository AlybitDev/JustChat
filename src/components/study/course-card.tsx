import { ArrowRight, GraduationCap } from "lucide-react";
import Link from "next/link";

import type { CourseSummary } from "@/types/study";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(value));
}

export function CourseCard({ course }: { course: CourseSummary }) {
  return (
    <Link
      className="group border-border bg-card hover:border-accent/30 focus-visible:ring-ring rounded-2xl border p-5 transition outline-none focus-visible:ring-2"
      href={`/courses/${course.id}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="bg-accent-soft text-accent flex size-9 shrink-0 items-center justify-center rounded-xl">
            <GraduationCap className="size-4" />
          </span>
          <h3 className="truncate text-base font-medium">{course.name}</h3>
        </div>
        <ArrowRight className="text-muted-foreground size-4 shrink-0 transition group-hover:translate-x-0.5" />
      </div>
      <p className="text-muted-foreground mt-3 line-clamp-2 min-h-10 text-sm leading-relaxed">
        {course.description || "No description yet."}
      </p>
      <p className="text-muted-foreground/70 mt-3 text-xs">
        Updated {formatDate(course.updatedAt)}
      </p>
    </Link>
  );
}
