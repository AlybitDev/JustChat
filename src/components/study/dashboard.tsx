import { ArrowRight, BookOpen, Folder, MessageSquare, Plus, Sparkles } from "lucide-react";
import Link from "next/link";

import { CourseCard } from "@/components/study/course-card";
import { CourseCreateDialog } from "@/components/study/course-create-dialog";
import { FolderCreateDialog } from "@/components/study/folder-create-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { STUDY_MODE_META } from "@/lib/study/modes";
import type { ConversationSummary } from "@/types/chat";
import type { CourseSummary, FolderSummary } from "@/types/study";

export function StudyDashboard({
  folders,
  courses,
  conversations,
}: {
  folders: FolderSummary[];
  courses: CourseSummary[];
  conversations: ConversationSummary[];
}) {
  const courseNames = new Map(courses.map((course) => [course.id, course.name]));
  const recentChats = conversations.slice(0, 8);
  const courseCountByFolder = new Map<string, number>();
  for (const course of courses) {
    if (!course.folderId) continue;
    courseCountByFolder.set(course.folderId, (courseCountByFolder.get(course.folderId) ?? 0) + 1);
  }
  const chatCountByFolder = new Map<string, number>();
  for (const conversation of conversations) {
    if (!conversation.folderId) continue;
    chatCountByFolder.set(
      conversation.folderId,
      (chatCountByFolder.get(conversation.folderId) ?? 0) + 1,
    );
  }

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
            <FolderCreateDialog variant="outline" />
          </div>
        </header>

        {folders.length > 0 ? (
          <section aria-labelledby="folders-heading" className="mt-10">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-medium" id="folders-heading">
                <Folder className="text-muted-foreground size-4" />
                Folders
              </h2>
              <span className="text-muted-foreground text-xs">
                {folders.length} {folders.length === 1 ? "folder" : "folders"}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {folders.map((folder) => {
                const courseCount = courseCountByFolder.get(folder.id) ?? 0;
                const chatCount = chatCountByFolder.get(folder.id) ?? 0;
                return (
                  <Link
                    className="group border-border bg-card hover:border-accent/30 focus-visible:ring-ring rounded-2xl border p-4 transition outline-none focus-visible:ring-2"
                    href={`/folders/${folder.id}`}
                    key={folder.id}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-xl">
                        <Folder className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
                      <ArrowRight className="text-muted-foreground size-4 shrink-0 transition group-hover:translate-x-0.5" />
                    </div>
                    <p className="text-muted-foreground mt-3 text-xs">
                      {courseCount} {courseCount === 1 ? "course" : "courses"} · {chatCount}{" "}
                      {chatCount === 1 ? "chat" : "chats"}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}

        <section aria-labelledby="courses-heading" className="mt-10">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-medium" id="courses-heading">
              <BookOpen className="text-muted-foreground size-4" />
              Courses
            </h2>
            <span className="text-muted-foreground text-xs">
              {courses.length} {courses.length === 1 ? "course" : "courses"}
            </span>
          </div>

          {courses.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {courses.map((course) => (
                <CourseCard course={course} key={course.id} />
              ))}
            </div>
          ) : (
            <div className="border-border bg-card rounded-2xl border border-dashed p-8 text-center">
              <BookOpen className="text-muted-foreground mx-auto mb-3 size-6" />
              <h3 className="font-medium">Create your first course</h3>
              <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm leading-relaxed">
                A course keeps related chats together and gives you a place to add study material
                later.
              </p>
              <div className="mt-4">
                <CourseCreateDialog />
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="recent-heading" className="mt-10">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-medium" id="recent-heading">
              <MessageSquare className="text-muted-foreground size-4" />
              Recent chats
            </h2>
            <Button asChild size="sm" variant="ghost">
              <Link href="/new">
                Start a chat
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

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
              <h3 className="font-medium">No chats yet</h3>
              <p className="text-muted-foreground mt-1 text-sm">
                Start a chat and pick a study mode to begin.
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
