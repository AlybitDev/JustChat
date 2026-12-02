"use client";

import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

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
import { Label } from "@/components/ui/label";
import type { FolderSummary } from "@/types/study";

export function FolderActions({ folder }: { folder: FolderSummary }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState(folder.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actionsButtonRef = useRef<HTMLButtonElement>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    if (!nextName) return;

    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/folders/${folder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextName }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not update the folder");
      }

      setEditOpen(false);
      toast.success("Folder updated");
      router.refresh();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update the folder");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const itemType = folder.scope === "course" ? "courses" : "chats";
    if (
      !window.confirm(`Delete “${folder.name}”? Its ${itemType} will stay, but become unfiled.`)
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/folders/${folder.id}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not delete the folder");
      }

      toast.success("Folder deleted");
      router.push("/");
      router.refresh();
    } catch (deleteError) {
      toast.error(
        deleteError instanceof Error ? deleteError.message : "Could not delete the folder",
      );
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={`Actions for ${folder.name}`}
            ref={actionsButtonRef}
            size="icon"
            variant="ghost"
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onClick={() => {
              setName(folder.name);
              setError(null);
              setEditOpen(true);
            }}
          >
            <Pencil className="size-4" />
            Rename folder
          </DropdownMenuItem>
          <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={remove}>
            <Trash2 className="size-4" />
            Delete folder
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            actionsButtonRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Rename folder</DialogTitle>
            <DialogDescription>Choose a short, descriptive name.</DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={save}>
            <div className="space-y-2">
              <Label htmlFor={`folder-name-${folder.id}`}>Folder name</Label>
              <Input
                autoFocus
                id={`folder-name-${folder.id}`}
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
                value={name}
              />
            </div>

            {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

            <DialogFooter>
              <Button onClick={() => setEditOpen(false)} type="button" variant="ghost">
                Cancel
              </Button>
              <Button disabled={busy || !name.trim()} type="submit">
                {busy ? "Saving…" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
