"use client";

import { FolderPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FolderScope, FolderSummary } from "@/types/study";

export function FolderCreateDialog({
  scope,
  className,
  compact = false,
  iconOnly = false,
  variant = "default",
  onCreated,
}: {
  scope: FolderScope;
  className?: string;
  compact?: boolean;
  iconOnly?: boolean;
  variant?: "default" | "outline" | "ghost";
  onCreated?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCourseFolder = scope === "course";
  const label = isCourseFolder ? "New course folder" : "New chat folder";
  const dialogTitle = isCourseFolder ? "Create a course folder" : "Create a chat folder";
  const dialogDescription = isCourseFolder
    ? "Group related courses, such as History or Maths."
    : "Group related chats, such as Exam prep or Research.";
  const placeholder = isCourseFolder ? "Mathematics" : "Exam prep";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, scope }),
      });
      const payload = (await response.json().catch(() => null)) as {
        folder?: FolderSummary;
        error?: string;
      } | null;
      if (!response.ok || !payload?.folder) {
        throw new Error(payload?.error ?? "Could not create the folder");
      }

      setOpen(false);
      setName("");
      toast.success("Folder created");
      onCreated?.();
      router.push(`/folders/${payload.folder.id}`);
      router.refresh();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create the folder");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          aria-label={label}
          className={className}
          size={iconOnly ? "icon" : compact ? "sm" : "default"}
          variant={iconOnly ? "ghost" : compact ? "ghost" : variant}
        >
          <FolderPlus className="size-4" />
          {iconOnly ? null : compact ? "New" : "New folder"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="folder-name">Folder name</Label>
            <Input
              autoFocus
              id="folder-name"
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              placeholder={placeholder}
              value={name}
            />
          </div>

          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

          <DialogFooter>
            <Button onClick={() => setOpen(false)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button disabled={busy || !name.trim()} type="submit">
              {busy ? "Creating…" : "Create folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
