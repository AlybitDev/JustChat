"use client";

import { Folder, Inbox } from "lucide-react";
import { useState, type RefObject } from "react";
import { toast } from "sonner";

import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { FolderSummary } from "@/types/study";

export function MoveToFolderDialog({
  open,
  onOpenChange,
  folders,
  currentFolderId,
  onMove,
  returnFocusTo,
  title = "Move to folder",
  description = "Choose a folder for this item.",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: FolderSummary[];
  currentFolderId: string | null;
  onMove: (folderId: string | null) => Promise<void>;
  returnFocusTo?: RefObject<HTMLElement | null>;
  title?: string;
  description?: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);

  async function choose(folderId: string | null) {
    setBusy(folderId ?? "none");
    try {
      await onMove(folderId);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not move the item");
    } finally {
      setBusy(null);
    }
  }

  const options: Array<{ id: string | null; name: string }> = [
    { id: null, name: "No folder" },
    ...folders.map((folder) => ({ id: folder.id, name: folder.name })),
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (!returnFocusTo?.current) return;
          event.preventDefault();
          returnFocusTo.current.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-1">
          {options.map((option) => {
            const active = option.id === currentFolderId;
            const Icon = option.id ? Folder : Inbox;
            return (
              <button
                aria-pressed={active}
                className={cn(
                  buttonVariants({ variant: active ? "secondary" : "ghost" }),
                  "h-auto w-full justify-start gap-2 px-3 py-2.5 text-left",
                )}
                disabled={busy !== null}
                key={option.id ?? "none"}
                onClick={() => void choose(option.id)}
                type="button"
              >
                <Icon className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                {active ? <span className="text-muted-foreground text-xs">Current</span> : null}
                {busy === (option.id ?? "none") ? (
                  <span className="text-muted-foreground text-xs">Moving…</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
