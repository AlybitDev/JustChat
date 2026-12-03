"use client";

import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/relative-time";
import { MAX_MATERIAL_BYTES, MAX_MATERIAL_PAGES } from "@/lib/study/material-limits";
import { formatFileSize } from "@/lib/utils";
import type { MaterialSummary } from "@/types/study";

export function CourseMaterials({
  courseId,
  materials,
}: {
  courseId: string;
  materials: MaterialSummary[];
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (file.size > MAX_MATERIAL_BYTES) {
      setError(`Materials must be ${MAX_MATERIAL_BYTES / (1024 * 1024)} MB or smaller.`);
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/courses/${courseId}/materials`, {
        method: "POST",
        body,
      });
      const payload = (await response.json().catch(() => null)) as {
        material?: MaterialSummary;
        error?: string;
      } | null;
      if (!response.ok || !payload?.material) {
        throw new Error(payload?.error ?? "Could not upload the material");
      }

      toast.success("Material added");
      router.refresh();
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : "Could not upload the material",
      );
    } finally {
      setUploading(false);
    }
  }

  async function remove(material: MaterialSummary) {
    if (
      !window.confirm(
        `Delete “${material.filename}”? Its extracted pages will be removed from this course.`,
      )
    ) {
      return;
    }

    setDeletingId(material.id);
    setError(null);
    try {
      const response = await fetch(`/api/materials/${material.id}`, { method: "DELETE" });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.error ?? "Could not delete the material");
      }

      toast.success("Material deleted");
      router.refresh();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Could not delete the material",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section aria-labelledby="course-materials-heading" className="mt-9">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-medium" id="course-materials-heading">
            <FileText className="text-muted-foreground size-4" />
            Materials
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            PDF or UTF-8 text, up to {MAX_MATERIAL_BYTES / (1024 * 1024)} MB and{" "}
            {MAX_MATERIAL_PAGES} pages.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            accept=".pdf,.txt,application/pdf,text/plain"
            aria-label="Choose a PDF or text file"
            className="sr-only"
            onChange={upload}
            ref={inputRef}
            type="file"
          />
          <Button
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            size="sm"
            variant="outline"
          >
            {uploading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Upload className="size-4" />
            )}
            {uploading ? "Uploading…" : "Upload"}
          </Button>
        </div>
      </div>

      {error ? (
        <p
          className="border-destructive/30 bg-destructive/5 text-destructive mb-3 rounded-xl border px-3 py-2 text-sm"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {materials.length > 0 ? (
        <div className="divide-border border-border bg-card divide-y overflow-hidden rounded-2xl border">
          {materials.map((material) => (
            <div className="flex items-center gap-3 px-4 py-3" key={material.id}>
              <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-xl">
                <FileText className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{material.filename}</span>
                <span className="text-muted-foreground block truncate text-xs">
                  {material.pageCount} {material.pageCount === 1 ? "page" : "pages"} ·{" "}
                  {formatFileSize(material.sizeBytes)} · Added{" "}
                  <RelativeTime value={material.createdAt} />
                </span>
              </span>
              <Button
                aria-label={`Delete ${material.filename}`}
                disabled={deletingId === material.id}
                onClick={() => remove(material)}
                size="icon"
                variant="ghost"
              >
                {deletingId === material.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Trash2 className="size-4" />
                )}
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <div className="border-border bg-card rounded-2xl border border-dashed p-8 text-center">
          <FileText className="text-muted-foreground mx-auto mb-3 size-6" />
          <h3 className="font-medium">No materials yet</h3>
          <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm leading-relaxed">
            Upload lecture notes or a textbook chapter. Chats in this course can list, search, and
            read these pages, and answers cite the page.
          </p>
          <Button
            className="mt-4"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            variant="outline"
          >
            <Upload className="size-4" />
            Upload material
          </Button>
        </div>
      )}
    </section>
  );
}
