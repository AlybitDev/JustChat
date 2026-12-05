"use client";

import { CalendarDays, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { formatStudyPlanDate } from "@/lib/study/plan-dates";
import type { MaterialSummary, StudyPlanDetail } from "@/types/study";

/**
 * AI-assisted plan creation. The model proposes grounded study items; the app
 * spreads them across the days before the exam and leaves learner-written
 * items untouched.
 */
export function StudyPlanGenerateDialog({
  courseId,
  plan,
  materials,
  disabled,
}: {
  courseId: string;
  plan: StudyPlanDetail;
  materials: MaterialSummary[];
  disabled?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [materialId, setMaterialId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && busy) return;
    setOpen(nextOpen);
    if (nextOpen) {
      setInstructions("");
      setMaterialId("");
      setError(null);
    }
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/plan/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instructions,
          materialId: materialId || undefined,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        items?: number;
        error?: string;
      } | null;
      if (!response.ok) {
        throw new Error(payload?.error ?? "Could not generate study items");
      }

      setOpen(false);
      toast.success(
        payload?.items
          ? `${payload.items} study ${payload.items === 1 ? "item" : "items"} generated`
          : "Study items generated",
      );
      router.refresh();
    } catch (generateError) {
      setError(
        generateError instanceof Error ? generateError.message : "Could not generate study items",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogTrigger asChild>
        <Button disabled={disabled} size="sm" variant="outline">
          <Sparkles className="size-4" />
          Plan with AI
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Plan with AI</DialogTitle>
          <DialogDescription>
            The model proposes study items from your materials, and the app spreads them across the
            days before your exam. Your own items are kept.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="plan-generate-instructions">What should it emphasize?</Label>
            <Textarea
              id="plan-generate-instructions"
              maxLength={500}
              onChange={(event) => setInstructions(event.target.value)}
              placeholder="Focus on exam-style problems and skip the history chapter."
              value={instructions}
            />
          </div>

          {materials.length > 0 ? (
            <div className="space-y-2">
              <Label htmlFor="plan-generate-material">Limit to one material</Label>
              <NativeSelect
                id="plan-generate-material"
                onChange={(event) => setMaterialId(event.target.value)}
                value={materialId}
              >
                <option value="">All course materials</option>
                {materials.map((material) => (
                  <option key={material.id} value={material.id}>
                    {material.filename}
                  </option>
                ))}
              </NativeSelect>
              <p className="text-muted-foreground text-xs">
                Choosing one file narrows the excerpts the model sees.
              </p>
            </div>
          ) : null}

          <p className="text-muted-foreground bg-muted/60 flex items-start gap-2 rounded-lg px-3 py-2 text-xs leading-relaxed">
            <CalendarDays className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Exam on {formatStudyPlanDate(plan.examDate)}. Every AI-generated item, including its
              completion marks, is replaced on each run. Add your own item to keep it.
            </span>
          </p>

          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button disabled={busy} onClick={() => setOpen(false)} type="button" variant="ghost">
            Cancel
          </Button>
          <Button disabled={busy} onClick={submit} type="button">
            {busy ? "Generating…" : "Generate items"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
