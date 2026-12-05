import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Layers,
  ListChecks,
  MessageSquare,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConversationItem } from "@/components/chat/conversation-item";
import { CourseActions } from "@/components/study/course-actions";
import { CourseMaterials } from "@/components/study/course-materials";
import { ReviewActivity } from "@/components/study/review-activity";
import { StudySetGenerateDialog } from "@/components/study/study-set-generate-dialog";
import { StudySetList } from "@/components/study/study-set-list";
import { TopicMasteryPanel } from "@/components/study/topic-mastery";
import { Button } from "@/components/ui/button";
import { requireUserPage } from "@/lib/auth/session";
import { listCourseConversations } from "@/lib/chat/service";
import { getCourse, toCourseSummary } from "@/lib/study/courses";
import { listFolders } from "@/lib/study/folders";
import { ensureCourseMaterialChunks, listCourseMaterials } from "@/lib/study/materials";
import { getCourseTopicMastery } from "@/lib/study/mastery-data";
import { STUDY_MODES, STUDY_MODE_META } from "@/lib/study/modes";
import { countCourseDueCards, getCourseReviewActivity } from "@/lib/study/reviews";
import { countGenerationsSince, listCourseStudySets } from "@/lib/study/study-sets";
import { startOfUtcDay } from "@/lib/study/usage";
import { getSettings } from "@/lib/settings";
import { uuidParamSchema } from "@/lib/validators";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function CoursePage({ params }: PageProps) {
  const user = await requireUserPage();
  const { id: rawId } = await params;
  const parsedId = uuidParamSchema.safeParse(rawId);
  if (!parsedId.success) notFound();

  const course = await getCourse(user.id, parsedId.data);
  if (!course) notFound();

  const [
    conversations,
    folders,
    materials,
    studySets,
    settings,
    generationsUsed,
    dueCount,
    activity,
    mastery,
  ] = await Promise.all([
    listCourseConversations(user.id, course.id),
    listFolders(user.id),
    listCourseMaterials(user.id, course.id),
    listCourseStudySets(user.id, course.id),
    getSettings(),
    countGenerationsSince(user.id, startOfUtcDay()),
    countCourseDueCards(user.id, course.id),
    getCourseReviewActivity(user.id, course.id),
    course.topicMasteryEnabled ? getCourseTopicMastery(user.id, course.id) : Promise.resolve(null),
    // Index materials uploaded before chunking existed. The first batch is
    // capped; the retrieval layer also backfills before searching.
    ensureCourseMaterialChunks(user.id, course.id),
  ]);
  const summary = toCourseSummary(course);
  const flashcards = studySets.filter((studySet) => studySet.kind === "flashcard");
  const quizzes = studySets.filter((studySet) => studySet.kind === "quiz");
  const remainingGenerations = Math.max(0, settings.maxGenerationsPerUserPerDay - generationsUsed);

  return (
    <div className="flex-1 scrollbar-thin overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <Link
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-lg text-sm transition outline-none focus-visible:ring-2"
          href="/"
        >
          <ArrowLeft className="size-4" />
          Dashboard
        </Link>

        <header className="mt-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-muted-foreground mb-2 flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase">
              <BookOpen className="size-3.5" />
              Course
            </p>
            <h1 className="font-serif text-3xl font-medium tracking-tight sm:text-4xl">
              {course.name}
            </h1>
            <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-relaxed">
              {course.description || "No description yet. Edit the course to add one."}
            </p>
          </div>
          <CourseActions course={summary} folders={folders} />
        </header>

        <section aria-labelledby="due-heading" className="mt-7">
          <div className="border-border bg-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5">
            <div className="flex items-start gap-3">
              <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
                <CalendarClock className="size-5" />
              </span>
              <div>
                <h2 className="font-medium" id="due-heading">
                  Due now
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  {dueCount > 0
                    ? `${dueCount} ${dueCount === 1 ? "card is" : "cards are"} ready across this course.`
                    : "No cards are due. Review a set or come back when the next card is scheduled."}
                </p>
              </div>
            </div>
            {dueCount > 0 ? (
              <Button asChild>
                <Link href={`/courses/${course.id}/review`}>Review due cards</Link>
              </Button>
            ) : null}
          </div>
        </section>

        <ReviewActivity activity={activity} />

        {mastery ? <TopicMasteryPanel mastery={mastery} /> : null}

        <section aria-labelledby="start-heading" className="mt-9">
          <h2 className="text-lg font-medium" id="start-heading">
            Start a study chat
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Pick how you want to work through this course.
          </p>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {STUDY_MODES.map((mode) => {
              const meta = STUDY_MODE_META[mode];
              return (
                <Link
                  className="group border-border bg-card hover:border-accent/30 focus-visible:ring-ring rounded-xl border p-4 transition outline-none focus-visible:ring-2"
                  href={`/new?courseId=${course.id}&mode=${mode}`}
                  key={mode}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{meta.label}</span>
                    <Plus className="text-muted-foreground size-4 transition group-hover:rotate-90" />
                  </span>
                  <span className="text-muted-foreground mt-1 block text-xs leading-relaxed">
                    {meta.description}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <CourseMaterials courseId={course.id} materials={materials} />

        <section aria-labelledby="flashcards-heading" className="mt-9">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-medium" id="flashcards-heading">
                <Layers className="text-muted-foreground size-4" />
                Flashcards
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Generate cards from one material or the whole course. Each card cites the page it
                came from.
              </p>
            </div>

            {settings.generationEnabled ? (
              <StudySetGenerateDialog
                courseId={course.id}
                kind="flashcard"
                materials={materials}
                maxItems={settings.maxCardsPerSet}
                remaining={remainingGenerations}
              />
            ) : (
              <span className="text-muted-foreground text-xs">
                Enable generation_enabled in justchat.toml
              </span>
            )}
          </div>

          {flashcards.length > 0 ? (
            <StudySetList courseId={course.id} studySets={flashcards} />
          ) : (
            <div className="border-border bg-card rounded-2xl border border-dashed p-8 text-center">
              <Layers className="text-muted-foreground mx-auto mb-3 size-6" />
              <h3 className="font-medium">No flashcards yet</h3>
              <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm leading-relaxed">
                {materials.length > 0
                  ? "Generate a set from the materials above, then read through it."
                  : "Upload a material above, then generate a set from it."}
              </p>
            </div>
          )}
        </section>

        <section aria-labelledby="quizzes-heading" className="mt-9">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-medium" id="quizzes-heading">
                <ListChecks className="text-muted-foreground size-4" />
                Quizzes
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Generate multiple-choice questions from one material or the whole course, with page
                citations.
              </p>
            </div>

            {settings.generationEnabled ? (
              <StudySetGenerateDialog
                courseId={course.id}
                kind="quiz"
                materials={materials}
                maxItems={settings.maxCardsPerSet}
                remaining={remainingGenerations}
              />
            ) : (
              <span className="text-muted-foreground text-xs">
                Enable generation_enabled in justchat.toml
              </span>
            )}
          </div>

          {quizzes.length > 0 ? (
            <StudySetList courseId={course.id} studySets={quizzes} />
          ) : (
            <div className="border-border bg-card rounded-2xl border border-dashed p-8 text-center">
              <ListChecks className="text-muted-foreground mx-auto mb-3 size-6" />
              <h3 className="font-medium">No quizzes yet</h3>
              <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm leading-relaxed">
                {materials.length > 0
                  ? "Generate a quiz from the materials above, then test yourself."
                  : "Upload a material above, then generate a quiz from it."}
              </p>
            </div>
          )}
        </section>

        <section aria-labelledby="course-chats-heading" className="mt-9">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-medium" id="course-chats-heading">
              <MessageSquare className="text-muted-foreground size-4" />
              Chats
            </h2>
            <span className="text-muted-foreground text-xs">
              {conversations.length} {conversations.length === 1 ? "chat" : "chats"}
            </span>
          </div>

          {conversations.length > 0 ? (
            <div className="divide-border border-border bg-card divide-y overflow-hidden rounded-2xl border">
              {conversations.map((conversation) => (
                <ConversationItem
                  conversation={conversation}
                  folders={folders}
                  key={conversation.id}
                />
              ))}
            </div>
          ) : (
            <div className="border-border bg-card rounded-2xl border border-dashed p-8 text-center">
              <MessageSquare className="text-muted-foreground mx-auto mb-3 size-6" />
              <h3 className="font-medium">No chats in this course yet</h3>
              <p className="text-muted-foreground mt-1 text-sm">
                Start with a tutor chat, or quiz yourself on the material.
              </p>
              <Button asChild className="mt-4">
                <Link href={`/new?courseId=${course.id}`}>
                  <Plus className="size-4" />
                  Start a chat
                </Link>
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
