"use client";

import { Plus } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import type { CourseSummary } from "@/types/study";

export function CourseCreateDialog({
  className,
  compact = false,
  iconOnly = false,
  folderId = null,
  onCreated,
}: {
  className?: string;
  compact?: boolean;
  iconOnly?: boolean;
  folderId?: string | null;
  onCreated?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          description: description.trim(),
          folderId,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        course?: CourseSummary;
        error?: string;
      } | null;
      if (!response.ok || !payload?.course) {
        throw new Error(payload?.error ?? "Could not create the course");
      }

      setOpen(false);
      setName("");
      setDescription("");
      toast.success("Course created");
      onCreated?.();
      router.push(`/courses/${payload.course.id}`);
      router.refresh();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create the course");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          aria-label="New course"
          className={className}
          size={iconOnly ? "icon" : compact ? "sm" : "default"}
          variant={iconOnly ? "ghost" : compact ? "ghost" : "default"}
        >
          <Plus className="size-4" />
          {iconOnly ? null : compact ? "New" : "New course"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a course</DialogTitle>
          <DialogDescription>
            Group your chats, notes, and study sets around one subject.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="course-name">Course name</Label>
            <Input
              autoFocus
              id="course-name"
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
              placeholder="Linear algebra"
              value={name}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="course-description">Description</Label>
            <Textarea
              id="course-description"
              maxLength={1000}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What are you covering, and what do you want to remember?"
              rows={3}
              value={description}
            />
          </div>

          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

          <DialogFooter>
            <Button onClick={() => setOpen(false)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button disabled={busy || !name.trim()} type="submit">
              {busy ? "Creating…" : "Create course"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
