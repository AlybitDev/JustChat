import { ArrowRight, BookOpen, MessageSquare, Plus, Sparkles } from "lucide-react";
import Link from "next/link";

import { CourseCard } from "@/components/study/course-card";
import { CourseCreateDialog } from "@/components/study/course-create-dialog";
import { DashboardDueReviews } from "@/components/study/dashboard-due-reviews";
import { FolderCard } from "@/components/study/folder-card";
import { FolderCreateDialog } from "@/components/study/folder-create-dialog";
import { ReviewActivity } from "@/components/study/review-activity";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STUDY_MODE_META } from "@/lib/study/modes";
import type { DueReviewSummary } from "@/lib/study/progress";
import type { ReviewActivitySummary } from "@/lib/study/streaks";
import type { ConversationSummary } from "@/types/chat";
import type { CourseSummary, FolderCounts, FolderSummary } from "@/types/study";

export function StudyDashboard({
  folders,
  folderCounts,
  courses,
  conversations,
  dueReviews,
  activity,
}: {
  folders: FolderSummary[];
  folderCounts: FolderCounts;
  courses: CourseSummary[];
  conversations: ConversationSummary[];
  dueReviews: DueReviewSummary;
  activity: ReviewActivitySummary;
}) {
  const courseFolders = folders.filter((folder) => folder.scope === "course");
  const chatFolders = folders.filter((folder) => folder.scope === "chat");
  const courseFolderIds = new Set(courseFolders.map((folder) => folder.id));
  const chatFolderIds = new Set(chatFolders.map((folder) => folder.id));
  const unfiledCourses = courses.filter(
    (course) => !course.folderId || !courseFolderIds.has(course.folderId),
  );
  const recentChats = conversations
    .filter((conversation) => !conversation.folderId || !chatFolderIds.has(conversation.folderId))
    .slice(0, 8);
  const courseNames = new Map(courses.map((course) => [course.id, course.name]));

  return (
    <div className="flex-1 scrollbar-thin overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-muted-foreground mb-2 flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase">
              <Sparkles className="size-3.5" />
              Study workspace
            </p>
            <h1 className="font-serif text-3xl font-medium tracking-tight sm:text-4xl">
              What are you studying?
            </h1>
            <p className="text-muted-foreground mt-2 max-w-xl text-sm leading-relaxed">
              Organize chats by course, then use a tutor, explanation, quiz, or summary mode to work
              through the material.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild>
              <Link href="/new">
                <Plus className="size-4" />
                New chat
              </Link>
            </Button>
            <CourseCreateDialog />
          </div>
        </header>

        {courses.length > 0 ? (
          <section aria-labelledby="progress-heading" className="mt-9">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-medium" id="progress-heading">
                Progress
              </h2>
              <p className="text-muted-foreground text-xs">Across all your courses</p>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <DashboardDueReviews summary={dueReviews} />
              <ReviewActivity activity={activity} className="mt-0 h-full" headingLevel={3} />
            </div>
          </section>
        ) : null}

        <section aria-labelledby="courses-heading" className="mt-10">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-medium" id="courses-heading">
              <BookOpen className="text-muted-foreground size-4" />
              Courses
            </h2>
            <div className="flex items-center gap-1">
              <FolderCreateDialog iconOnly scope="course" />
              <CourseCreateDialog iconOnly />
            </div>
          </div>

          {courseFolders.length > 0 || unfiledCourses.length > 0 ? (
            <>
              {courseFolders.length > 0 ? (
                <div className="mb-3 grid gap-3 sm:grid-cols-2">
                  {courseFolders.map((folder) => {
                    const count = folderCounts.courses[folder.id] ?? 0;
                    return (
                      <FolderCard
                        countLabel={`${count} ${count === 1 ? "course" : "courses"}`}
                        folder={folder}
                        key={folder.id}
                      />
                    );
                  })}
                </div>
              ) : null}

              {unfiledCourses.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {unfiledCourses.map((course) => (
                    <CourseCard course={course} key={course.id} />
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <div className="border-border bg-card rounded-2xl border border-dashed p-8 text-center">
              <BookOpen className="text-muted-foreground mx-auto mb-3 size-6" />
              <h3 className="font-medium">Create your first course</h3>
              <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm leading-relaxed">
                A course keeps related chats together and gives you a place to add study material
                later.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <CourseCreateDialog />
                <FolderCreateDialog scope="course" variant="outline" />
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="recent-heading" className="mt-10">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-medium" id="recent-heading">
              <MessageSquare className="text-muted-foreground size-4" />
              Recent chats
            </h2>
            <div className="flex items-center gap-1.5">
              <FolderCreateDialog iconOnly scope="chat" />
              <Button asChild size="sm" variant="ghost">
                <Link href="/new">
                  Start a chat
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>
          </div>

          {chatFolders.length > 0 ? (
            <div className="mb-3 grid gap-3 sm:grid-cols-2">
              {chatFolders.map((folder) => {
                const count = folderCounts.chats[folder.id] ?? 0;
                return (
                  <FolderCard
                    countLabel={`${count} ${count === 1 ? "chat" : "chats"}`}
                    folder={folder}
                    key={folder.id}
                  />
                );
              })}
            </div>
          ) : null}

          {recentChats.length > 0 ? (
            <div className="divide-border border-border bg-card divide-y overflow-hidden rounded-2xl border">
              {recentChats.map((conversation) => (
                <Link
                  className="hover:bg-muted/50 focus-visible:bg-muted/50 flex items-center gap-3 px-4 py-3 transition outline-none"
                  href={`/c/${conversation.id}`}
                  key={conversation.id}
                >
                  <MessageSquare className="text-muted-foreground size-4 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{conversation.title}</span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {conversation.courseId
                        ? (courseNames.get(conversation.courseId) ?? "Course")
                        : "General"}
                    </span>
                  </span>
                  <Badge variant="secondary">{STUDY_MODE_META[conversation.mode].shortLabel}</Badge>
                  <ArrowRight className="text-muted-foreground hidden size-4 shrink-0 sm:block" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="border-border bg-card rounded-2xl border border-dashed p-8 text-center">
              <MessageSquare className="text-muted-foreground mx-auto mb-3 size-6" />
              <h3 className="font-medium">
                {chatFolders.length > 0 ? "All chats are in chat folders" : "No chats yet"}
              </h3>
              <p className="text-muted-foreground mt-1 text-sm">
                {chatFolders.length > 0
                  ? "Open a chat folder to find them, or start a new chat."
                  : "Start a chat and pick a study mode to begin."}
              </p>
              <Button asChild className="mt-4">
                <Link href="/new">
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
