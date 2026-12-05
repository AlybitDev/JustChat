import { ArrowLeft, CalendarClock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CourseReviewQueue } from "@/components/study/course-review-queue";
import { requireUserPage } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { getCourseReviewQueue } from "@/lib/study/reviews";
import { uuidParamSchema } from "@/lib/validators";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function CourseReviewPage({ params }: PageProps) {
  const user = await requireUserPage();
  const { id: rawId } = await params;
  const parsedId = uuidParamSchema.safeParse(rawId);
  if (!parsedId.success) notFound();

  const course = await getCourse(user.id, parsedId.data);
  if (!course) notFound();

  const queue = await getCourseReviewQueue({ userId: user.id, courseId: course.id });

  return (
    <div className="flex-1 scrollbar-thin overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <Link
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-lg text-sm transition outline-none focus-visible:ring-2"
          href={`/courses/${course.id}`}
        >
          <ArrowLeft className="size-4" />
          {course.name}
        </Link>

        <header className="mt-5">
          <p className="text-muted-foreground mb-2 flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase">
            <CalendarClock className="size-3.5" />
            Flashcards
          </p>
          <h1 className="font-serif text-3xl font-medium tracking-tight">Due review</h1>
          <p className="text-muted-foreground mt-2 max-w-prose text-sm leading-relaxed">
            {queue.dueCount > 0
              ? `${queue.dueCount} ${
                  queue.dueCount === 1 ? "card is" : "cards are"
                } due across this course. Reveal each answer, then rate how well you knew it.`
              : "No cards are due right now. New and scheduled cards will appear here when they are ready."}
          </p>
          {queue.dueCount > queue.cards.length ? (
            <p className="text-muted-foreground mt-2 text-xs">
              Showing the first {queue.cards.length} of {queue.dueCount} due cards.
            </p>
          ) : null}
        </header>

        <CourseReviewQueue
          cards={queue.cards}
          courseId={course.id}
          dueCount={queue.dueCount}
          limit={queue.limit}
        />
      </div>
    </div>
  );
}
