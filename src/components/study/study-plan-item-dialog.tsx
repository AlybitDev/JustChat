"use client";

import { Loader2, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";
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
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_PLAN_ITEM_CHAPTER_CHARS,
  MAX_PLAN_ITEM_DESCRIPTION_CHARS,
  MAX_PLAN_ITEM_TITLE_CHARS,
} from "@/lib/study/plan";
import { addDaysToDateKey, todayDateKey } from "@/lib/study/plan-dates";
import type { MaterialSummary, StudyPlanItem } from "@/types/study";

/**
 * Create or edit a described study item. The page range and material are
 * optional; a plain description is enough.
 */
export function StudyPlanItemDialog({
  courseId,
  examDate,
  materials,
  item,
  defaultDate,
  label,
  trigger,
  variant = "outline",
  size = "sm",
}: {
  courseId: string;
  examDate: string;
  materials: MaterialSummary[];
  item?: StudyPlanItem;
  defaultDate?: string;
  label?: string;
  trigger?: "icon" | "button";
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(item?.title ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [chapter, setChapter] = useState(item?.chapter ?? "");
  const [date, setDate] = useState(item?.date ?? defaultDate ?? todayDateKey());
  const [materialId, setMaterialId] = useState(item?.materialId ?? "");
  const [pageStart, setPageStart] = useState(item?.pageStart ? String(item.pageStart) : "");
  const [pageEnd, setPageEnd] = useState(item?.pageEnd ? String(item.pageEnd) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const minDate = todayDateKey();
  // A saved item before today must keep its date when only its title changes.
  const dateMin = item && item.date < minDate ? item.date : minDate;
  const maxDate = addDaysToDateKey(examDate, -1);
  const selectedMaterial = materials.find((material) => material.id === materialId);

  function resetDraft() {
    setTitle(item?.title ?? "");
    setDescription(item?.description ?? "");
    setChapter(item?.chapter ?? "");
    setDate(item?.date ?? defaultDate ?? todayDateKey());
    setMaterialId(item?.materialId ?? "");
    setPageStart(item?.pageStart ? String(item.pageStart) : "");
    setPageEnd(item?.pageEnd ? String(item.pageEnd) : "");
    setError(null);
  }

  function handleOpenChange(nextOpen: boolean) {
    // Ignore Escape, overlay clicks, and the close button while a save is in
    // flight so an earlier request cannot close a newer draft.
    if (!nextOpen && busy) return;
    setOpen(nextOpen);
    if (nextOpen) resetDraft();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Enter what you want to study");
      return;
    }
    if (!date) {
      setError("Choose a study date");
      return;
    }

    const body: Record<string, unknown> = {
      title: trimmedTitle,
      description: description.trim(),
      date,
      materialId: materialId || null,
    };
    const trimmedChapter = chapter.trim();
    if (trimmedChapter || item) body.chapter = trimmedChapter || null;
    if (materialId) {
      // Send each bound explicitly. An omitted key means "keep the stored
      // value", so a cleared field must be sent as null.
      body.pageStart = pageStart ? Number(pageStart) : null;
      body.pageEnd = pageEnd ? Number(pageEnd) : null;
    } else {
      body.pageStart = null;
      body.pageEnd = null;
    }

    setBusy(true);
    setError(null);
    try {
      const endpoint = item
        ? `/api/courses/${courseId}/plan/items/${item.id}`
        : `/api/courses/${courseId}/plan/items`;
      const response = await fetch(endpoint, {
        method: item ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => null)) as {
        item?: StudyPlanItem;
        error?: string;
      } | null;
      if (!response.ok || !payload?.item) {
        throw new Error(payload?.error ?? "Could not save the study item");
      }

      setOpen(false);
      toast.success(item ? "Study item updated" : "Study item added");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save the study item");
    } finally {
      setBusy(false);
    }
  }

  const triggerButton =
    trigger === "icon" ? (
      <Button
        aria-label={item ? `Edit ${item.title}` : "Add study item"}
        size="icon"
        variant={variant}
      >
        {item ? <Pencil className="size-4" /> : <Plus className="size-4" />}
      </Button>
    ) : (
      <Button size={size} variant={variant}>
        {item ? <Pencil className="size-4" /> : <Plus className="size-4" />}
        {label ?? (item ? "Edit item" : "Add study item")}
      </Button>
    );

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogTrigger asChild>{triggerButton}</DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? "Edit study item" : "Add a study item"}</DialogTitle>
          <DialogDescription>
            Describe what to study. Link a material and page range when it helps, or leave the item
            as a free-form task.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor={`plan-item-title-${item?.id ?? "new"}`}>What to study</Label>
            <Input
              autoFocus
              id={`plan-item-title-${item?.id ?? "new"}`}
              maxLength={MAX_PLAN_ITEM_TITLE_CHARS}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Work through integration by parts"
              required
              value={title}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`plan-item-description-${item?.id ?? "new"}`}>Description</Label>
            <Textarea
              id={`plan-item-description-${item?.id ?? "new"}`}
              maxLength={MAX_PLAN_ITEM_DESCRIPTION_CHARS}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Read section 8.2, then redo examples 3 and 4 without looking at the solutions."
              value={description}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`plan-item-chapter-${item?.id ?? "new"}`}>Chapter or topic</Label>
              <Input
                id={`plan-item-chapter-${item?.id ?? "new"}`}
                maxLength={MAX_PLAN_ITEM_CHAPTER_CHARS}
                onChange={(event) => setChapter(event.target.value)}
                placeholder="Chapter 8 · Techniques of integration"
                value={chapter}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`plan-item-date-${item?.id ?? "new"}`}>Study date</Label>
              <Input
                id={`plan-item-date-${item?.id ?? "new"}`}
                max={maxDate}
                min={dateMin}
                onChange={(event) => setDate(event.target.value)}
                required
                type="date"
                value={date}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`plan-item-material-${item?.id ?? "new"}`}>Linked material</Label>
            <NativeSelect
              id={`plan-item-material-${item?.id ?? "new"}`}
              onChange={(event) => {
                setMaterialId(event.target.value);
                if (!event.target.value) {
                  setPageStart("");
                  setPageEnd("");
                }
              }}
              value={materialId}
            >
              <option value="">No material</option>
              {materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.filename}
                </option>
              ))}
            </NativeSelect>
          </div>

          {selectedMaterial ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`plan-item-page-start-${item?.id ?? "new"}`}>First page</Label>
                <Input
                  id={`plan-item-page-start-${item?.id ?? "new"}`}
                  max={selectedMaterial.pageCount}
                  min={1}
                  onChange={(event) => setPageStart(event.target.value)}
                  placeholder="1"
                  type="number"
                  value={pageStart}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`plan-item-page-end-${item?.id ?? "new"}`}>Last page</Label>
                <Input
                  id={`plan-item-page-end-${item?.id ?? "new"}`}
                  max={selectedMaterial.pageCount}
                  min={1}
                  onChange={(event) => setPageEnd(event.target.value)}
                  placeholder={String(selectedMaterial.pageCount)}
                  type="number"
                  value={pageEnd}
                />
              </div>
            </div>
          ) : null}

          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

          <DialogFooter>
            <Button disabled={busy} onClick={() => setOpen(false)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button disabled={busy} type="submit">
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {busy ? "Saving…" : item ? "Save item" : "Add item"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
