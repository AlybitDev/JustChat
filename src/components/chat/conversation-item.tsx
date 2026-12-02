"use client";

import { FolderInput, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { MoveToFolderDialog } from "@/components/study/move-to-folder-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ConversationSummary } from "@/types/chat";
import type { FolderSummary } from "@/types/study";

export function ConversationItem({
  conversation,
  folders = [],
  onNavigate,
}: {
  conversation: ConversationSummary;
  folders?: FolderSummary[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const active = pathname === `/c/${conversation.id}`;
  const [renameOpen, setRenameOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [title, setTitle] = useState(conversation.title);
  const [busy, setBusy] = useState(false);
  const actionsButtonRef = useRef<HTMLButtonElement>(null);
  const chatFolders = folders.filter((folder) => folder.scope === "chat");

  async function rename(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextTitle = title.trim();
    if (!nextTitle) return;

    setBusy(true);
    try {
      const response = await fetch(`/api/conversations/${conversation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: nextTitle }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not rename the chat");
      }
      setRenameOpen(false);
      router.refresh();
      toast.success("Chat renamed");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not rename the chat");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete “${conversation.title}”? This cannot be undone.`)) return;

    try {
      const response = await fetch(`/api/conversations/${conversation.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not delete the chat");
      }
      toast.success("Chat deleted");
      if (active) router.push("/");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the chat");
    }
  }

  async function move(folderId: string | null) {
    const response = await fetch(`/api/conversations/${conversation.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderId }),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(payload?.error ?? "Could not move the chat");
    }

    toast.success(folderId ? "Chat moved" : "Chat removed from its folder");
    router.refresh();
  }

  return (
    <div
      className={cn(
        "group flex items-center rounded-lg transition-colors",
        active ? "bg-black/5 dark:bg-white/5" : "hover:bg-black/5 dark:hover:bg-white/5",
      )}
    >
      <Link
        className={cn(
          "min-w-0 flex-1 truncate px-2.5 py-2 text-sm",
          active ? "text-sidebar-foreground" : "text-sidebar-foreground/80",
        )}
        href={`/c/${conversation.id}`}
        onClick={onNavigate}
        title={conversation.title}
      >
        {conversation.title}
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={`Actions for ${conversation.title}`}
            className="mr-1 size-7 shrink-0 opacity-0 transition group-hover:opacity-100 data-[state=open]:opacity-100"
            ref={actionsButtonRef}
            size="icon"
            variant="ghost"
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            onClick={() => {
              setTitle(conversation.title);
              setRenameOpen(true);
            }}
          >
            <Pencil className="size-4" />
            Rename
          </DropdownMenuItem>
          {chatFolders.length > 0 || conversation.folderId ? (
            <DropdownMenuItem onClick={() => setMoveOpen(true)}>
              <FolderInput className="size-4" />
              Move to folder
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={remove}>
            <Trash2 className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename chat</DialogTitle>
            <DialogDescription>Choose a short, descriptive title.</DialogDescription>
          </DialogHeader>
          <form onSubmit={rename}>
            <Input
              autoFocus
              maxLength={120}
              onChange={(event) => setTitle(event.target.value)}
              value={title}
            />
            <DialogFooter className="mt-4">
              <Button onClick={() => setRenameOpen(false)} type="button" variant="ghost">
                Cancel
              </Button>
              <Button disabled={busy || !title.trim()} type="submit">
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <MoveToFolderDialog
        currentFolderId={conversation.folderId}
        description="Choose a folder for this chat."
        folders={chatFolders}
        onMove={move}
        onOpenChange={setMoveOpen}
        open={moveOpen}
        returnFocusTo={actionsButtonRef}
        title={`Move “${conversation.title}”`}
      />
    </div>
  );
}
