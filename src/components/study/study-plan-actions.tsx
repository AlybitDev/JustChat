"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export function StudyPlanActions({ courseId }: { courseId: string }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    if (
      !window.confirm(
        "Delete this study plan? Its study items and completion marks will be removed. The course and materials stay.",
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
    <Button disabled={deleting} onClick={remove} size="sm" variant="ghost">
      {deleting ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
      Delete
    </Button>
  );
}
