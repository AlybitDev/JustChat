import { ArrowLeft, BookOpen, FileText, Layers } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Markdown } from "@/components/chat/markdown";
import { requireUserPage } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { getStudySetDetail } from "@/lib/study/study-sets";
import { formatDateTime } from "@/lib/utils";
import { uuidParamSchema } from "@/lib/validators";

type PageProps = {
  params: Promise<{ id: string; setId: string }>;
};

export default async function StudySetPage({ params }: PageProps) {
  const user = await requireUserPage();
  const { id: rawCourseId, setId: rawSetId } = await params;

  const courseId = uuidParamSchema.safeParse(rawCourseId);
  if (!courseId.success) notFound();
  const setId = uuidParamSchema.safeParse(rawSetId);
  if (!setId.success) notFound();

  const course = await getCourse(user.id, courseId.data);
  if (!course) notFound();

  const studySet = await getStudySetDetail(user.id, course.id, setId.data);
  if (!studySet) notFound();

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
            <Layers className="size-3.5" />
            Flashcards
          </p>
          <h1 className="font-serif text-3xl font-medium tracking-tight">{studySet.title}</h1>
          <p className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-1.5">
              <FileText className="size-3.5" />
              {studySet.materialFilename}
            </span>
            <span>{studySet.cardCount} cards</span>
            <span>{formatDateTime(studySet.createdAt)}</span>
          </p>
          <p className="text-muted-foreground mt-3 max-w-prose text-sm leading-relaxed">
            Read each prompt and try to answer before reading the back. Ratings and due dates arrive
            with review scheduling.
          </p>
        </header>

        {studySet.cards.length > 0 ? (
          <ol className="mt-8 space-y-3">
            {studySet.cards.map((card) => (
              <li className="border-border bg-card rounded-2xl border p-5" key={card.id}>
                <div className="flex items-start justify-between gap-4">
                  <span className="text-muted-foreground text-xs font-medium tabular-nums">
                    {card.position + 1}
                  </span>
                  {card.topic ? (
                    <span className="text-muted-foreground text-xs">{card.topic}</span>
                  ) : null}
                </div>

                <div className="mt-3 text-sm leading-relaxed">
                  <Markdown>{card.front}</Markdown>
                </div>

                <details className="group border-border mt-4 border-t pt-3">
                  <summary className="text-muted-foreground hover:text-foreground focus-visible:ring-ring cursor-pointer rounded-lg text-xs font-medium transition outline-none focus-visible:ring-2">
                    Show answer
                  </summary>
                  <div className="mt-3 text-sm leading-relaxed">
                    <Markdown>{card.back}</Markdown>
                  </div>
                </details>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="bg-muted text-muted-foreground inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs">
                    <BookOpen className="size-3" />
                    {studySet.materialFilename}
                    {card.sourcePageNumber ? `, p. ${card.sourcePageNumber}` : ""}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted-foreground mt-8 text-sm">This set has no cards.</p>
        )}
      </div>
    </div>
  );
}
