import { ArrowLeft, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { requireUserPage } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { getMaterialWithPages } from "@/lib/study/materials";
import { formatFileSize } from "@/lib/utils";
import { uuidParamSchema } from "@/lib/validators";

export const metadata: Metadata = {
  title: "Material",
};

type PageProps = {
  params: Promise<{ id: string; materialId: string }>;
  searchParams: Promise<{ page?: string }>;
};

/**
 * Private reading view for one course material. The plan links here with a
 * page anchor so a study item opens at the page it references. Ownership is
 * checked on the server; the file itself is never served from a public path.
 */
export default async function MaterialPage({ params, searchParams }: PageProps) {
  const user = await requireUserPage();
  const { id: rawId, materialId: rawMaterialId } = await params;
  const courseId = uuidParamSchema.safeParse(rawId);
  const materialId = uuidParamSchema.safeParse(rawMaterialId);
  if (!courseId.success || !materialId.success) notFound();

  const course = await getCourse(user.id, courseId.data);
  if (!course) notFound();

  const material = await getMaterialWithPages(user.id, materialId.data);
  if (!material || material.material.courseId !== course.id) notFound();

  const { page: rawPage } = await searchParams;
  const requestedPage = Number(rawPage);
  const initialPage =
    Number.isInteger(requestedPage) &&
    requestedPage >= 1 &&
    requestedPage <= material.material.pageCount
      ? requestedPage
      : 1;

  return (
    <div className="flex-1 scrollbar-thin overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <Link
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1.5 rounded-lg text-sm transition outline-none focus-visible:ring-2"
          href={`/courses/${course.id}/plan`}
        >
          <ArrowLeft className="size-4" />
          {course.name} plan
        </Link>

        <header className="mt-5">
          <p className="text-muted-foreground mb-2 flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase">
            <FileText className="size-3.5" />
            Course material
          </p>
          <h1 className="font-serif text-3xl font-medium tracking-tight break-words sm:text-4xl">
            {material.material.filename}
          </h1>
          <p className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span>
              {material.material.pageCount} {material.material.pageCount === 1 ? "page" : "pages"}
            </span>
            <span>{formatFileSize(material.material.sizeBytes)}</span>
            <Badge variant="secondary">Private</Badge>
          </p>
        </header>

        {material.pages.length > 0 ? (
          <div className="mt-6 space-y-4">
            {material.pages.map((page) => (
              <article
                className="border-border bg-card scroll-mt-6 rounded-2xl border p-5"
                id={`page-${page.pageNumber}`}
                key={page.pageNumber}
                tabIndex={page.pageNumber === initialPage ? -1 : undefined}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-muted-foreground text-xs font-medium tracking-[0.12em] uppercase">
                    Page {page.pageNumber}
                  </h2>
                  {page.pageNumber === initialPage ? <Badge>Linked page</Badge> : null}
                </div>
                <div className="text-foreground text-sm leading-relaxed break-words whitespace-pre-wrap">
                  {page.content}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="border-border bg-card mt-6 rounded-2xl border border-dashed p-8 text-center">
            <FileText className="text-muted-foreground mx-auto mb-3 size-6" />
            <h2 className="font-medium">No extracted text</h2>
            <p className="text-muted-foreground mx-auto mt-1 max-w-sm text-sm leading-relaxed">
              This material has no readable pages. Re-upload a PDF with a text layer or a UTF-8 text
              file.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
