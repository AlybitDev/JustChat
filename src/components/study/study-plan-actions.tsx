"use client";

import { Loader2, RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { StudyPlanDetail } from "@/types/study";

export function StudyPlanActions({ courseId, plan }: { courseId: string; plan: StudyPlanDetail }) {
  const router = useRouter();
  const [rebuilding, setRebuilding] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function rebuild() {
    const completionNote =
      plan.completedSessions > 0 ? " Completion marks on generated sessions will be cleared." : "";
    if (
      !window.confirm(
        `Rebuild the generated sessions from the current materials? Custom tasks stay in place.${completionNote}`,
      )
    ) {
      return;
    }

    setRebuilding(true);
    try {
      const response = await fetch(`/api/courses/${courseId}/plan/rebuild`, {
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Could not rebuild the plan");

      toast.success("Study plan rebuilt");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not rebuild the plan");
    } finally {
      setRebuilding(false);
    }
  }

  async function remove() {
    if (
      !window.confirm(
        "Delete this study plan? Its sessions and completion marks will be removed. The course and materials stay.",
      )
    ) {
      return;
    }

    setDeleting(true);
    try {
      const response = await fetch(`/api/courses/${courseId}/plan`, { method: "DELETE" });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Could not delete the plan");

      toast.success("Study plan deleted");
      router.push(`/courses/${courseId}`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the plan");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        disabled={rebuilding || plan.status === "expired"}
        onClick={rebuild}
        size="sm"
        title={plan.status === "expired" ? "Update the exam date before rebuilding" : undefined}
        variant="outline"
      >
        {rebuilding ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <RefreshCw className="size-4" />
        )}
        Rebuild
      </Button>
      <Button disabled={deleting} onClick={remove} size="sm" variant="ghost">
        {deleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
        Delete
      </Button>
    </div>
  );
}
