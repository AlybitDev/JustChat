"use client";

import { Layers, ListChecks, Sparkles } from "lucide-react";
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
import { NativeSelect } from "@/components/ui/native-select";
import type { MaterialSummary, StudySetKind, StudySetSummary } from "@/types/study";

const COURSE_SCOPE_VALUE = "__course__";

export function StudySetGenerateDialog({
  courseId,
  materials,
  maxItems,
  remaining,
  kind,
}: {
  courseId: string;
  materials: MaterialSummary[];
  maxItems: number;
  remaining: number;
  kind: StudySetKind;
}) {
  const router = useRouter();
  const isQuiz = kind === "quiz";
  const [open, setOpen] = useState(false);
  const [selectedMaterialId, setSelectedMaterialId] = useState("");
  const [count, setCount] = useState(Math.min(isQuiz ? 5 : 10, maxItems));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const courseOption = materials.length > 1;
  const selectionIsCourse = courseOption && selectedMaterialId === COURSE_SCOPE_VALUE;
  const materialId = materials.some((material) => material.id === selectedMaterialId)
    ? selectedMaterialId
    : (materials[0]?.id ?? "");
  const sourceValue = selectionIsCourse ? COURSE_SCOPE_VALUE : materialId;

  const noMaterials = materials.length === 0;
  const exhausted = remaining <= 0;
  const disabled = noMaterials || exhausted || busy;
  const itemNoun = isQuiz ? "questions" : "cards";
  const label = isQuiz ? "quiz" : "flashcard set";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectionIsCourse && !materialId) return;

    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/study-sets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          selectionIsCourse ? { scope: "course", count, kind } : { materialId, count, kind },
        ),
      });
      const payload = (await response.json().catch(() => null)) as {
        studySet?: StudySetSummary;
        error?: string;
      } | null;
      if (!response.ok || !payload?.studySet) {
        throw new Error(payload?.error ?? `Could not generate the ${label}`);
      }
      if (payload.studySet.kind !== kind) {
        throw new Error(
          `The server created a different study set. Refresh the page and try again.`,
        );
      }

      setOpen(false);
      toast.success(isQuiz ? "Quiz generated" : "Flashcards generated");
      router.push(`/courses/${courseId}/study-sets/${payload.studySet.id}`);
      router.refresh();
    } catch (generateError) {
      setError(
        generateError instanceof Error ? generateError.message : `Could not generate the ${label}`,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={disabled} size="sm" variant="outline">
          {isQuiz ? <ListChecks className="size-4" /> : <Sparkles className="size-4" />}
          {isQuiz ? "Generate quiz" : "Generate flashcards"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isQuiz ? "Generate quiz" : "Generate flashcards"}</DialogTitle>
          <DialogDescription>
            {isQuiz
              ? "Questions are built from one material or the whole course and cite the page they came from. Answers stay hidden until you submit the quiz."
              : "Cards are built from one material or the whole course and cite the page they came from. The answer is hidden until you reveal it on the set page."}
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor={`study-set-material-${kind}`}>Source</Label>
            <NativeSelect
              id={`study-set-material-${kind}`}
              onChange={(event) => setSelectedMaterialId(event.target.value)}
              value={sourceValue}
            >
              {courseOption ? (
                <option value={COURSE_SCOPE_VALUE}>
                  All course materials ({materials.length} files)
                </option>
              ) : null}
              {materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.filename} ({material.pageCount}{" "}
                  {material.pageCount === 1 ? "page" : "pages"})
                </option>
              ))}
            </NativeSelect>
            {courseOption ? (
              <p className="text-muted-foreground text-xs">
                Whole-course sets spread the context across materials and cite each item&apos;s
                source page.
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor={`study-set-count-${kind}`}>
              Number of {isQuiz ? "questions" : "cards"}
            </Label>
            <Input
              id={`study-set-count-${kind}`}
              max={maxItems}
              min={1}
              onChange={(event) => setCount(Number(event.target.value))}
              type="number"
              value={count}
            />
            <p className="text-muted-foreground text-xs">
              Up to {maxItems} {itemNoun} per {isQuiz ? "quiz" : "set"}. {remaining} generation
              {remaining === 1 ? "" : "s"} left today.
            </p>
          </div>

          {noMaterials ? (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              {isQuiz ? <ListChecks className="size-4" /> : <Layers className="size-4" />}
              Upload a PDF or text material first.
            </p>
          ) : null}

          {exhausted ? (
            <p className="text-sm text-amber-600 dark:text-amber-400">
              The daily generation limit is reached. Try again tomorrow.
            </p>
          ) : null}

          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button onClick={() => setOpen(false)} type="button" variant="ghost">
              Cancel
            </Button>
            <Button disabled={disabled || (!selectionIsCourse && !materialId)} type="submit">
              {busy ? "Generating…" : "Generate"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
