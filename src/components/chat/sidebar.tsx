"use client";

import {
  BookOpen,
  ChevronDown,
  Folder,
  LogOut,
  PanelLeftClose,
  Plus,
  Search,
  Shield,
  UserPlus,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useRef, useState } from "react";

import { Logo } from "@/components/logo";
import { CourseCreateDialog } from "@/components/study/course-create-dialog";
import { FolderCreateDialog } from "@/components/study/folder-create-dialog";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, getInitials } from "@/lib/utils";
import type { ConversationSummary, SessionUser } from "@/types/chat";
import type { CourseSummary, FolderSummary } from "@/types/study";

import { ConversationItem } from "./conversation-item";
import { InviteDialog } from "./invite-dialog";

export function Sidebar({
  user,
  folders,
  courses,
  conversations,
  invitesEnabled,
  onCollapse,
  onClose,
}: {
  user: SessionUser;
  folders: FolderSummary[];
  courses: CourseSummary[];
  conversations: ConversationSummary[];
  invitesEnabled: boolean;
  onCollapse?: () => void;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const inviteButtonRef = useRef<HTMLButtonElement>(null);

  const courseFolders = folders.filter((folder) => folder.scope === "course");
  const chatFolders = folders.filter((folder) => folder.scope === "chat");
  const courseFolderIds = new Set(courseFolders.map((folder) => folder.id));
  const chatFolderIds = new Set(chatFolders.map((folder) => folder.id));
  const unfiledCourses = courses.filter(
    (course) => !course.folderId || !courseFolderIds.has(course.folderId),
  );
  const visibleConversations = conversations.filter(
    (conversation) => !conversation.folderId || !chatFolderIds.has(conversation.folderId),
  );

  const searchableConversations = query.trim() ? conversations : visibleConversations;
  const filtered = searchableConversations.filter((conversation) =>
    conversation.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <>
      <div className="bg-sidebar text-sidebar-foreground flex h-full w-full flex-col">
        <div className="flex h-16 shrink-0 items-center justify-between px-3">
          <Link
            className="focus-visible:ring-ring flex items-center gap-2.5 rounded-lg px-1 outline-none focus-visible:ring-2"
            href="/"
            onClick={onClose}
          >
            <Logo size={22} />
            <span className="font-serif text-xl font-medium tracking-tight">JustChat</span>
          </Link>
          {onClose ? (
            <Button aria-label="Close sidebar" onClick={onClose} size="icon" variant="ghost">
              <X className="size-4" />
            </Button>
          ) : onCollapse ? (
            <Button
              aria-label="Collapse sidebar"
              className="text-sidebar-foreground/70"
              onClick={onCollapse}
              size="icon"
              variant="ghost"
            >
              <PanelLeftClose className="size-4" />
            </Button>
          ) : null}
        </div>

        <div className="px-3">
          <Link
            className="border-sidebar-foreground/10 bg-sidebar-foreground/5 hover:bg-sidebar-foreground/10 flex h-10 items-center gap-2.5 rounded-xl border px-3 text-sm font-medium transition-colors"
            href="/new"
            onClick={onClose}
          >
            <Plus className="size-4" />
            New chat
          </Link>
        </div>

        <div className="px-3 pt-3">
          <div className="relative">
            <Search className="text-sidebar-foreground/40 pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <input
              aria-label="Search chats"
              className="bg-sidebar-foreground/5 placeholder:text-sidebar-foreground/35 focus:bg-sidebar-foreground/10 focus:ring-sidebar-foreground/15 h-9 w-full rounded-xl pr-3 pl-9 text-sm transition outline-none focus:ring-1"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search chats"
              value={query}
            />
          </div>
        </div>

        <div className="mt-4 flex-1 scrollbar-thin overflow-y-auto px-2 pb-4">
          <div className="mb-5">
            <div className="flex items-center justify-between gap-2 px-2 pb-2">
              <p className="text-sidebar-foreground/40 text-[11px] font-medium tracking-[0.16em] uppercase">
                Courses
              </p>
              <div className="flex items-center gap-0.5">
                <FolderCreateDialog iconOnly onCreated={onClose} scope="course" />
                <CourseCreateDialog iconOnly onCreated={onClose} />
              </div>
            </div>

            <div className="space-y-0.5">
              {courseFolders.map((folder) => {
                const active = pathname === `/folders/${folder.id}`;
                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors",
                      active
                        ? "text-sidebar-foreground bg-black/5 dark:bg-white/5"
                        : "text-sidebar-foreground/80 hover:bg-black/5 dark:hover:bg-white/5",
                    )}
                    href={`/folders/${folder.id}`}
                    key={folder.id}
                    onClick={onClose}
                    title={folder.name}
                  >
                    <Folder className="size-4 shrink-0 opacity-70" />
                    <span className="truncate">{folder.name}</span>
                  </Link>
                );
              })}

              {unfiledCourses.map((course) => {
                const active = pathname === `/courses/${course.id}`;
                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors",
                      active
                        ? "text-sidebar-foreground bg-black/5 dark:bg-white/5"
                        : "text-sidebar-foreground/80 hover:bg-black/5 dark:hover:bg-white/5",
                    )}
                    href={`/courses/${course.id}`}
                    key={course.id}
                    onClick={onClose}
                    title={course.name}
                  >
                    <BookOpen className="size-4 shrink-0 opacity-70" />
                    <span className="truncate">{course.name}</span>
                  </Link>
                );
              })}
            </div>

            {courseFolders.length === 0 && unfiledCourses.length === 0 ? (
              <p className="text-sidebar-foreground/45 px-2 py-3 text-xs leading-relaxed">
                Create a course to organize your chats.
              </p>
            ) : unfiledCourses.length === 0 ? (
              <p className="text-sidebar-foreground/45 px-2 py-3 text-xs leading-relaxed">
                All courses are in course folders.
              </p>
            ) : null}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 px-2 pb-2">
              <p className="text-sidebar-foreground/40 text-[11px] font-medium tracking-[0.16em] uppercase">
                Chats
              </p>
              <FolderCreateDialog iconOnly onCreated={onClose} scope="chat" />
            </div>

            {!query.trim() ? (
              <div className="mb-0.5 space-y-0.5">
                {chatFolders.map((folder) => {
                  const active = pathname === `/folders/${folder.id}`;
                  return (
                    <Link
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors",
                        active
                          ? "text-sidebar-foreground bg-black/5 dark:bg-white/5"
                          : "text-sidebar-foreground/80 hover:bg-black/5 dark:hover:bg-white/5",
                      )}
                      href={`/folders/${folder.id}`}
                      key={folder.id}
                      onClick={onClose}
                      title={folder.name}
                    >
                      <Folder className="size-4 shrink-0 opacity-70" />
                      <span className="truncate">{folder.name}</span>
                    </Link>
                  );
                })}
              </div>
            ) : null}

            {filtered.length > 0 ? (
              <div className="space-y-0.5">
                {filtered.map((conversation) => (
                  <ConversationItem
                    conversation={conversation}
                    folders={folders}
                    key={conversation.id}
                    onNavigate={onClose}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sidebar-foreground/45 px-2 py-6 text-sm leading-relaxed">
                {query.trim()
                  ? "No chats match that search."
                  : visibleConversations.length === 0 && conversations.length > 0
                    ? "All chats are in chat folders."
                    : "Your conversations will appear here."}
              </p>
            )}
          </div>
        </div>

        <div className="border-sidebar-foreground/10 space-y-1 border-t p-3">
          {invitesEnabled ? (
            <Button
              className="text-sidebar-foreground/80 hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground w-full justify-start"
              onClick={() => setInviteOpen(true)}
              ref={inviteButtonRef}
              variant="ghost"
            >
              <UserPlus className="size-4" />
              Invite people
            </Button>
          ) : null}

          {user.role === "admin" ? (
            <Button
              asChild
              className="text-sidebar-foreground/80 hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground w-full justify-start"
              variant="ghost"
            >
              <Link href="/admin" onClick={onClose}>
                <Shield className="size-4" />
                Admin
              </Link>
            </Button>
          ) : null}

          <div className="flex items-center justify-between gap-2 pt-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="hover:bg-sidebar-foreground/10 focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-2 rounded-xl p-1.5 text-left transition outline-none focus-visible:ring-2">
                  <Avatar className="size-8">
                    <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{user.name}</span>
                    <span className="text-sidebar-foreground/45 block truncate text-[11px]">
                      {user.role === "admin" ? "Admin" : "Member"}
                    </span>
                  </span>
                  <ChevronDown className="text-sidebar-foreground/40 size-4 shrink-0" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56" side="top">
                <DropdownMenuLabel>
                  <span className="text-foreground block truncate text-sm">{user.name}</span>
                  <span className="block truncate font-normal">{user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {user.role === "admin" ? (
                  <DropdownMenuItem asChild>
                    <Link href="/admin" onClick={onClose}>
                      <Shield className="size-4" />
                      Admin settings
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onClick={() => signOut({ callbackUrl: "/sign-in" })}>
                  <LogOut className="size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <ThemeToggle />
          </div>
        </div>
      </div>

      <InviteDialog
        onClosed={() => inviteButtonRef.current?.focus()}
        onOpenChange={setInviteOpen}
        open={inviteOpen}
      />
    </>
  );
}
