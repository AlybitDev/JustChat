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
import type { FolderSummary } from "@/types/study";

export function FolderCreateDialog({
  className,
  compact = false,
  variant = "default",
  onCreated,
}: {
  className?: string;
  compact?: boolean;
  variant?: "default" | "outline" | "ghost";
  onCreated?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        body: JSON.stringify({ name: trimmed }),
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
          aria-label={compact ? "New folder" : undefined}
          className={className}
          size={compact ? "sm" : "default"}
          variant={compact ? "ghost" : variant}
        >
          <FolderPlus className="size-4" />
          {compact ? "New" : "New folder"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a folder</DialogTitle>
          <DialogDescription>
            Group related courses and chats, such as History or Maths.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="folder-name">Folder name</Label>
            <Input
              autoFocus
              id="folder-name"
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              placeholder="Mathematics"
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
