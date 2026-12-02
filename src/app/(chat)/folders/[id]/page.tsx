import { ArrowLeft, BookOpen, Folder, MessageSquare, Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConversationItem } from "@/components/chat/conversation-item";
import { CourseCard } from "@/components/study/course-card";
import { CourseCreateDialog } from "@/components/study/course-create-dialog";
import { FolderActions } from "@/components/study/folder-actions";
import { Button } from "@/components/ui/button";
import { requireUserPage } from "@/lib/auth/session";
import { listFolderConversations } from "@/lib/chat/service";
import { listCoursesInFolder } from "@/lib/study/courses";
import { getFolder, listFolders, toFolderSummary } from "@/lib/study/folders";
import { uuidParamSchema } from "@/lib/validators";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function FolderPage({ params }: PageProps) {
  const user = await requireUserPage();
  const { id: rawId } = await params;
  const parsedId = uuidParamSchema.safeParse(rawId);
  if (!parsedId.success) notFound();

  const folder = await getFolder(user.id, parsedId.data);
  if (!folder) notFound();

  const isCourseFolder = folder.scope === "course";
  const [courses, conversations, folders] = await Promise.all([
    isCourseFolder ? listCoursesInFolder(user.id, folder.id) : Promise.resolve([]),
    isCourseFolder ? Promise.resolve([]) : listFolderConversations(user.id, folder.id),
    listFolders(user.id),
  ]);

  const itemCount = isCourseFolder ? courses.length : conversations.length;
  const itemLabel = isCourseFolder
    ? itemCount === 1
      ? "course"
      : "courses"
    : itemCount === 1
      ? "chat"
      : "chats";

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
              <Folder className="size-3.5" />
              {isCourseFolder ? "Course folder" : "Chat folder"}
            </p>
            <h1 className="font-serif text-3xl font-medium tracking-tight sm:text-4xl">
              {folder.name}
            </h1>
            <p className="text-muted-foreground mt-2 text-sm">
              {itemCount} {itemLabel}
            </p>
          </div>
          <FolderActions folder={toFolderSummary(folder)} />
        </header>

        {isCourseFolder ? (
          <section aria-labelledby="folder-courses-heading" className="mt-9">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2
                className="flex items-center gap-2 text-lg font-medium"
                id="folder-courses-heading"
              >
                <BookOpen className="text-muted-foreground size-4" />
                Courses
              </h2>
              <CourseCreateDialog compact folderId={folder.id} />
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
                <h3 className="font-medium">No courses in this folder</h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  Create a course here, or move an existing one into this folder.
                </p>
                <div className="mt-4 flex justify-center">
                  <CourseCreateDialog folderId={folder.id} />
                </div>
              </div>
            )}
          </section>
        ) : (
          <section aria-labelledby="folder-chats-heading" className="mt-9">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-medium" id="folder-chats-heading">
                <MessageSquare className="text-muted-foreground size-4" />
                Chats
              </h2>
              <Button asChild size="sm" variant="ghost">
                <Link href="/new">
                  <Plus className="size-4" />
                  New chat
                </Link>
              </Button>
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
                <h3 className="font-medium">No chats in this folder</h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  Move a chat into this folder from its actions menu, or start a new chat and move
                  it here.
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
        )}
      </div>
    </div>
  );
}
