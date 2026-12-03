"use client";

import { Layers, Sparkles } from "lucide-react";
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
import type { MaterialSummary, StudySetSummary } from "@/types/study";

export function FlashcardGenerateDialog({
  courseId,
  materials,
  maxCards,
  remaining,
}: {
  courseId: string;
  materials: MaterialSummary[];
  maxCards: number;
  remaining: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selectedMaterialId, setSelectedMaterialId] = useState("");
  const [count, setCount] = useState(Math.min(10, maxCards));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const materialId = materials.some((material) => material.id === selectedMaterialId)
    ? selectedMaterialId
    : (materials[0]?.id ?? "");

  const noMaterials = materials.length === 0;
  const exhausted = remaining <= 0;
  const disabled = noMaterials || exhausted || busy;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!materialId) return;

    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/study-sets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ materialId, count }),
      });
      const payload = (await response.json().catch(() => null)) as {
        studySet?: StudySetSummary;
        error?: string;
      } | null;
      if (!response.ok || !payload?.studySet) {
        throw new Error(payload?.error ?? "Could not generate flashcards");
      }

      setOpen(false);
      toast.success("Flashcards generated");
      router.push(`/courses/${courseId}/study-sets/${payload.studySet.id}`);
      router.refresh();
    } catch (generateError) {
      setError(
        generateError instanceof Error ? generateError.message : "Could not generate flashcards",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={disabled} size="sm" variant="outline">
          <Sparkles className="size-4" />
          Generate flashcards
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generate flashcards</DialogTitle>
          <DialogDescription>
            Cards are built from one uploaded material and cite the page they came from. The answer
            is hidden until you reveal it on the set page.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="flashcard-material">Material</Label>
            <NativeSelect
              id="flashcard-material"
              onChange={(event) => setSelectedMaterialId(event.target.value)}
              value={materialId}
            >
              {materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.filename} ({material.pageCount}{" "}
                  {material.pageCount === 1 ? "page" : "pages"})
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="space-y-2">
            <Label htmlFor="flashcard-count">Number of cards</Label>
            <Input
              id="flashcard-count"
              max={maxCards}
              min={1}
              onChange={(event) => setCount(Number(event.target.value))}
              type="number"
              value={count}
            />
            <p className="text-muted-foreground text-xs">
              Up to {maxCards} per set. {remaining} generation
              {remaining === 1 ? "" : "s"} left today.
            </p>
          </div>

          {noMaterials ? (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <Layers className="size-4" />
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
            <Button disabled={disabled || !materialId} type="submit">
              {busy ? "Generating…" : "Generate"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
