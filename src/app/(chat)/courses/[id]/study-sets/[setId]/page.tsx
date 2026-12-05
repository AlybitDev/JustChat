import { ArrowLeft, BookOpen, FileText, History, Layers, ListChecks } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Markdown } from "@/components/chat/markdown";
import { CardDueBadge } from "@/components/study/card-due-badge";
import { FlashcardReview } from "@/components/study/flashcard-review";
import { QuizRunner } from "@/components/study/quiz-runner";
import { RelativeTime } from "@/components/ui/relative-time";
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

  const now = new Date();
  const isQuiz = studySet.kind === "quiz";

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
            {isQuiz ? <ListChecks className="size-3.5" /> : <Layers className="size-3.5" />}
            {isQuiz ? "Quiz" : "Flashcards"}
          </p>
          <h1 className="font-serif text-3xl font-medium tracking-tight">{studySet.title}</h1>
          <p className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-1.5">
              <FileText className="size-3.5" />
              {studySet.materialFilename}
            </span>
            <span>
              {studySet.cardCount} {isQuiz ? "questions" : "cards"}
            </span>
            <span>{formatDateTime(studySet.createdAt)}</span>
          </p>
          <p className="text-muted-foreground mt-3 max-w-prose text-sm leading-relaxed">
            {isQuiz
              ? "Answer every question, then submit to see your score and explanations. Each attempt is saved."
              : "Reveal each answer before rating it. Again, hard, good, and easy set the next due date."}
          </p>
        </header>

        {isQuiz ? (
          <>
            <QuizRunner
              courseId={course.id}
              materialFilename={studySet.materialFilename}
              questions={studySet.quizQuestions}
              studySetId={studySet.id}
            />

            <section aria-labelledby="attempts-heading" className="mt-9">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-medium" id="attempts-heading">
                  <History className="text-muted-foreground size-4" />
                  Past attempts
                </h2>
                <span className="text-muted-foreground text-xs">
                  {studySet.attempts.length} saved
                </span>
              </div>

              {studySet.attempts.length > 0 ? (
                <div className="divide-border border-border bg-card divide-y overflow-hidden rounded-2xl border">
                  {studySet.attempts.map((attempt) => (
                    <div
                      className="flex items-center justify-between gap-3 px-4 py-3"
                      key={attempt.id}
                    >
                      <span className="text-sm font-medium tabular-nums">
                        {attempt.score} / {attempt.total}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {Math.round((attempt.score / Math.max(1, attempt.total)) * 100)}% ·{" "}
                        <RelativeTime value={attempt.createdAt} />
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">
                  No attempts yet. Submit the quiz to save your first score.
                </p>
              )}
            </section>
          </>
        ) : (
          <>
            {studySet.reviewsAvailable ? (
              <FlashcardReview
                cards={studySet.cards}
                courseId={course.id}
                materialFilename={studySet.materialFilename}
                now={now.toISOString()}
                studySetId={studySet.id}
              />
            ) : (
              <div
                className="mt-8 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-700 dark:text-amber-400"
                role="status"
              >
                Review history is temporarily unavailable, so due dates are hidden. Reload the page
                to try again.
              </div>
            )}

            <section aria-labelledby="all-cards-heading" className="mt-9">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-medium" id="all-cards-heading">
                  <Layers className="text-muted-foreground size-4" />
                  All cards
                </h2>
                <span className="text-muted-foreground text-xs">{studySet.cardCount} cards</span>
              </div>

              {studySet.cards.length > 0 ? (
                <ol className="space-y-3">
                  {studySet.cards.map((card) => {
                    return (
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
                            {card.sourceFilename ?? studySet.materialFilename}
                            {card.sourcePageNumber ? `, p. ${card.sourcePageNumber}` : ""}
                          </span>
                          {studySet.reviewsAvailable ? (
                            <CardDueBadge
                              dueAt={card.review?.dueAt ?? null}
                              now={now.toISOString()}
                              reviewed={card.review !== null}
                            />
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="text-muted-foreground text-sm">This set has no cards.</p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
