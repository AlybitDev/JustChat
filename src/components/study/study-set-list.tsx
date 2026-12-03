"use client";

import { Layers, ListChecks, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import type { StudySetSummary } from "@/types/study";

export function StudySetList({
  courseId,
  studySets,
}: {
  courseId: string;
  studySets: StudySetSummary[];
}) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function remove(studySet: StudySetSummary) {
    const itemLabel = studySet.kind === "quiz" ? "questions and attempts" : "cards";
    if (!window.confirm(`Delete “${studySet.title}”? Its ${itemLabel} will be removed.`)) return;

    setDeletingId(studySet.id);
    try {
      const response = await fetch(`/api/courses/${courseId}/study-sets/${studySet.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Could not delete the set");

      toast.success("Study set deleted");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the set");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="divide-border border-border bg-card divide-y overflow-hidden rounded-2xl border">
      {studySets.map((studySet) => {
        const isQuiz = studySet.kind === "quiz";
        const itemNoun = isQuiz ? "question" : "card";

        return (
          <div className="flex items-center gap-3 px-4 py-3" key={studySet.id}>
            <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-xl">
              {isQuiz ? <ListChecks className="size-4" /> : <Layers className="size-4" />}
            </span>
            <Link
              className="focus-visible:ring-ring min-w-0 flex-1 rounded-lg outline-none focus-visible:ring-2"
              href={`/courses/${courseId}/study-sets/${studySet.id}`}
            >
              <span className="block truncate text-sm font-medium">{studySet.title}</span>
              <span className="text-muted-foreground block truncate text-xs">
                {studySet.cardCount} {studySet.cardCount === 1 ? itemNoun : `${itemNoun}s`} ·{" "}
                <RelativeTime value={studySet.createdAt} />
              </span>
            </Link>
            <Button
              aria-label={`Delete ${studySet.title}`}
              disabled={deletingId === studySet.id}
              onClick={() => remove(studySet)}
              size="icon"
              variant="ghost"
            >
              {deletingId === studySet.id ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
            </Button>
          </div>
        );
      })}
    </div>
  );
}
