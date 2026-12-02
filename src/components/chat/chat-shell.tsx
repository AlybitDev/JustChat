"use client";

import { PanelLeft, Plus } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { Wordmark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ConversationSummary, SessionUser } from "@/types/chat";
import type { CourseSummary, FolderSummary } from "@/types/study";

import { Sidebar } from "./sidebar";

export function ChatShell({
  user,
  folders,
  courses,
  conversations,
  invitesEnabled,
  children,
}: {
  user: SessionUser;
  folders: FolderSummary[];
  courses: CourseSummary[];
  conversations: ConversationSummary[];
  invitesEnabled: boolean;
  children: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="bg-background flex min-h-dvh">
      {sidebarOpen ? (
        <div className="border-border hidden w-[280px] shrink-0 border-r lg:block">
          <div className="sticky top-0 h-dvh">
            <Sidebar
              conversations={conversations}
              courses={courses}
              folders={folders}
              invitesEnabled={invitesEnabled}
              onCollapse={() => setSidebarOpen(false)}
              user={user}
            />
          </div>
        </div>
      ) : null}

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            aria-label="Close sidebar"
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            type="button"
          />
          <div className="border-border absolute inset-y-0 left-0 z-50 w-[280px] border-r shadow-2xl">
            <Sidebar
              conversations={conversations}
              courses={courses}
              folders={folders}
              invitesEnabled={invitesEnabled}
              onClose={() => setMobileOpen(false)}
              user={user}
            />
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            "border-border/70 flex h-14 shrink-0 items-center gap-2 border-b px-3",
            sidebarOpen ? "lg:hidden" : "lg:flex",
          )}
        >
          <Button
            aria-label="Open sidebar"
            onClick={() => {
              if (window.innerWidth >= 1024) setSidebarOpen(true);
              else setMobileOpen(true);
            }}
            size="icon"
            variant="ghost"
          >
            <PanelLeft className="size-5" />
          </Button>
          <div className="lg:hidden">
            <Wordmark />
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <Button asChild aria-label="New chat" size="icon" variant="ghost">
              <Link href="/new">
                <Plus className="size-5" />
              </Link>
            </Button>
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}
