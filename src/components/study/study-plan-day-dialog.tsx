"use client";

import { CheckCircle2, Circle, FileText, Loader2, PenLine, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type RefObject } from "react";
import { toast } from "sonner";

import { StudyPlanItemDialog } from "@/components/study/study-plan-item-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatStudyPlanDate, todayDateKey } from "@/lib/study/plan-dates";
import { cn } from "@/lib/utils";
import type {
  MaterialSummary,
  StudyPlanDaySummary,
  StudyPlanDetail,
  StudyPlanItem,
} from "@/types/study";

function pageLabel(item: StudyPlanItem): string | null {
  if (item.pageStart === null && item.pageEnd === null) return null;
  if (item.pageStart !== null && item.pageEnd !== null) {
    return item.pageStart === item.pageEnd
      ? `p. ${item.pageStart}`
      : `pp. ${item.pageStart}–${item.pageEnd}`;
  }
  return item.pageStart !== null ? `p. ${item.pageStart}` : `p. ${item.pageEnd}`;
}

/** Link to the private material reader for this item's page range. */
export function StudyPlanItemMaterialLink({
  item,
  courseId,
}: {
  item: StudyPlanItem;
  courseId: string;
}) {
  if (!item.materialId) return null;
  const pages = pageLabel(item);
  // Either bound can be set on its own; open at the first referenced page.
  const linkedPage = item.pageStart ?? item.pageEnd;
  const query = linkedPage ? `?page=${linkedPage}#page-${linkedPage}` : "";

  return (
    <Link
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-md underline-offset-4 transition outline-none hover:underline focus-visible:ring-2"
      href={`/courses/${courseId}/materials/${item.materialId}${query}`}
    >
      <FileText className="size-3.5" />
      {item.materialFilename ?? "Material"}
      {pages ? ` · ${pages}` : null}
    </Link>
  );
}

export function StudyPlanItemRow({
  courseId,
  item,
  examDate,
  materials,
  canEdit,
}: {
  courseId: string;
  item: StudyPlanItem;
  examDate: string;
  materials: MaterialSummary[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const completed = item.completedAt !== null;

  async function update(body: Record<string, unknown>, message: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/plan/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? message);
      router.refresh();
    } catch (updateError) {
      const messageText = updateError instanceof Error ? updateError.message : message;
      setError(messageText);
      toast.error(messageText);
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    await update({ completed: !completed }, "Could not update the study item");
  }

  async function remove() {
    if (!window.confirm(`Delete “${item.title}”?`)) return;

    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/plan/items/${item.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Could not delete the study item");
      toast.success("Study item deleted");
      router.refresh();
    } catch (deleteError) {
      const messageText =
        deleteError instanceof Error ? deleteError.message : "Could not delete the study item";
      setError(messageText);
      toast.error(messageText);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cn("flex flex-wrap items-start gap-3 px-4 py-3", completed && "opacity-70")}>
      <Button
        aria-label={completed ? `Mark ${item.title} not done` : `Mark ${item.title} done`}
        aria-pressed={completed}
        disabled={busy}
        onClick={toggle}
        size="icon"
        variant="ghost"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : completed ? (
          <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Circle className="size-4" />
        )}
      </Button>

      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium", completed && "text-muted-foreground line-through")}>
          {item.title}
        </p>
        {item.description ? (
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed whitespace-pre-line">
            {item.description}
          </p>
        ) : null}
        <p className="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {item.chapter ? <span>{item.chapter}</span> : null}
          <StudyPlanItemMaterialLink courseId={courseId} item={item} />
          <span className="inline-flex items-center gap-1.5">
            {item.source === "ai" ? (
              <>
                <Sparkles className="size-3.5" />
                AI suggestion
              </>
            ) : (
              <>
                <PenLine className="size-3.5" />
                Your item
              </>
            )}
          </span>
          {completed ? <span className="text-emerald-600 dark:text-emerald-400">Done</span> : null}
        </p>
        {error ? <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p> : null}
      </div>

      {item.source === "manual" ? (
        <div className="flex items-center gap-1">
          {canEdit ? (
            <StudyPlanItemDialog
              courseId={courseId}
              examDate={examDate}
              item={item}
              materials={materials}
              size="icon"
              trigger="icon"
              variant="ghost"
            />
          ) : null}
          <Button
            aria-label={`Delete ${item.title}`}
            disabled={busy}
            onClick={remove}
            size="icon"
            variant="ghost"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** A single day, opened from the plan list or the calendar strip. */
export function StudyPlanDayDialog({
  courseId,
  plan,
  materials,
  day,
  open,
  onOpenChange,
  returnFocusTo,
}: {
  courseId: string;
  plan: StudyPlanDetail;
  materials: MaterialSummary[];
  day: StudyPlanDaySummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Day button that opened the dialog; Radix restores focus here on close. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}) {
  // Adding is limited to today and later, but an existing item stays editable
  // while the plan is active so unfinished work can move forward.
  const canAdd = plan.status === "active" && day.date >= todayDateKey();
  const canEdit = plan.status === "active";

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="max-w-2xl"
        onCloseAutoFocus={(event) => {
          if (!open && returnFocusTo.current) {
            event.preventDefault();
            returnFocusTo.current.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{formatStudyPlanDate(day.date)}</DialogTitle>
          <DialogDescription>
            {day.items.length} {day.items.length === 1 ? "study item" : "study items"} ·{" "}
            {day.completedItems} done
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {day.items.length > 0 ? (
            <div className="divide-border border-border divide-y overflow-hidden rounded-xl border">
              {day.items.map((item) => (
                <StudyPlanItemRow
                  canEdit={canEdit}
                  courseId={courseId}
                  examDate={plan.examDate}
                  item={item}
                  key={item.id}
                  materials={materials}
                />
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground rounded-xl border border-dashed px-4 py-6 text-center text-sm">
              Nothing planned for this day.
            </p>
          )}

          {canAdd ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="secondary">Add to this day</Badge>
              <StudyPlanItemDialog
                courseId={courseId}
                defaultDate={day.date}
                examDate={plan.examDate}
                materials={materials}
                size="sm"
              />
            </div>
          ) : (
            <p className="text-muted-foreground text-xs">
              {plan.status === "expired"
                ? "Update the exam date to add study items."
                : "This day has passed. You can still mark items done."}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
