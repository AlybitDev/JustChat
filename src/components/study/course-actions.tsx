"use client";

import { FolderInput, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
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
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { CourseSummary, FolderSummary } from "@/types/study";

export function CourseActions({
  course,
  folders,
}: {
  course: CourseSummary;
  folders: FolderSummary[];
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [name, setName] = useState(course.name);
  const [description, setDescription] = useState(course.description);
  const [topicMasteryEnabled, setTopicMasteryEnabled] = useState(course.topicMasteryEnabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actionsButtonRef = useRef<HTMLButtonElement>(null);
  const initialTopicMasteryRef = useRef(course.topicMasteryEnabled);
  const attemptedTopicMasteryRef = useRef<boolean | null>(null);
  const courseFolders = folders.filter((folder) => folder.scope === "course");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    if (!nextName) return;

    setBusy(true);
    setError(null);
    try {
      const payload: {
        name: string;
        description: string;
        topicMasteryEnabled?: boolean;
      } = { name: nextName, description: description.trim() };

      // Only send the flag when it changed while this dialog was open, so a
      // stale form cannot revert an update made in another tab. After a failed
      // save, keep sending an attempted change so a committed-but-lost response
      // can still be reversed or retried.
      if (
        topicMasteryEnabled !== initialTopicMasteryRef.current ||
        attemptedTopicMasteryRef.current !== null
      ) {
        payload.topicMasteryEnabled = topicMasteryEnabled;
        attemptedTopicMasteryRef.current = topicMasteryEnabled;
      }

      const response = await fetch(`/api/courses/${course.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not update the course");
      }

      attemptedTopicMasteryRef.current = null;
      setEditOpen(false);
      toast.success("Course updated");
      router.refresh();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update the course");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete “${course.name}”? Its chats will stay in your recent chats.`))
      return;

    try {
      const response = await fetch(`/api/courses/${course.id}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not delete the course");
      }

      toast.success("Course deleted");
      router.push("/");
      router.refresh();
    } catch (deleteError) {
      toast.error(
        deleteError instanceof Error ? deleteError.message : "Could not delete the course",
      );
    }
  }

  async function move(folderId: string | null) {
    const response = await fetch(`/api/courses/${course.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderId }),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(payload?.error ?? "Could not move the course");
    }

    toast.success(folderId ? "Course moved" : "Course removed from its folder");
    router.refresh();
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={`Actions for ${course.name}`}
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
              setName(course.name);
              setDescription(course.description);
              initialTopicMasteryRef.current = course.topicMasteryEnabled;
              attemptedTopicMasteryRef.current = null;
              setTopicMasteryEnabled(course.topicMasteryEnabled);
              setError(null);
              setEditOpen(true);
            }}
          >
            <Pencil className="size-4" />
            Edit course
          </DropdownMenuItem>
          {courseFolders.length > 0 || course.folderId ? (
            <DropdownMenuItem onClick={() => setMoveOpen(true)}>
              <FolderInput className="size-4" />
              Move to folder
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={remove}>
            <Trash2 className="size-4" />
            Delete course
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit course</DialogTitle>
            <DialogDescription>
              Update the name, description, and progress settings.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={save}>
            <div className="space-y-2">
              <Label htmlFor={`course-name-${course.id}`}>Course name</Label>
              <Input
                autoFocus
                id={`course-name-${course.id}`}
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
                value={name}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor={`course-description-${course.id}`}>Description</Label>
              <Textarea
                id={`course-description-${course.id}`}
                maxLength={1000}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                value={description}
              />
            </div>

            <div className="border-border flex items-start justify-between gap-4 rounded-xl border p-3">
              <div className="space-y-1">
                <Label htmlFor={`course-mastery-${course.id}`}>Topic mastery</Label>
                <p
                  className="text-muted-foreground text-xs leading-relaxed"
                  id={`course-mastery-description-${course.id}`}
                >
                  Show per-topic progress from card reviews and quiz answers. Off by default.
                </p>
              </div>
              <Switch
                aria-describedby={`course-mastery-description-${course.id}`}
                checked={topicMasteryEnabled}
                id={`course-mastery-${course.id}`}
                onCheckedChange={setTopicMasteryEnabled}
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

      <MoveToFolderDialog
        currentFolderId={course.folderId}
        description="Choose a folder for this course. Its chats move with it."
        folders={courseFolders}
        onMove={move}
        onOpenChange={setMoveOpen}
        open={moveOpen}
        returnFocusTo={actionsButtonRef}
        title={`Move “${course.name}”`}
      />
    </>
  );
}
