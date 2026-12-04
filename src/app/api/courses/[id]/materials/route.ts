import { NextResponse } from "next/server";

import { ApiError, handleRouteError } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { chunkMaterialPages, MaterialChunkingError, type MaterialChunk } from "@/lib/study/chunks";
import { getCourse } from "@/lib/study/courses";
import {
  extractMaterial,
  MaterialExtractionError,
  sanitizeMaterialFilename,
} from "@/lib/study/extract";
import { MAX_MATERIAL_BYTES } from "@/lib/study/material-limits";
import { createMaterial, listCourseMaterials, toMaterialSummary } from "@/lib/study/materials";
import { deleteStoredMaterial, storeMaterial } from "@/lib/storage";
import { readFormDataWithLimit } from "@/lib/upload-form";
import { uuidParamSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const maxDuration = 120;

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function requireCourse(userId: string, rawId: string) {
  const parsedId = uuidParamSchema.safeParse(rawId);
  if (!parsedId.success) throw new ApiError(404, "Course not found");

  const course = await getCourse(userId, parsedId.data);
  if (!course) throw new ApiError(404, "Course not found");
  return course;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const course = await requireCourse(user.id, rawId);
    const materials = await listCourseMaterials(user.id, course.id);

    return NextResponse.json({ materials });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const course = await requireCourse(user.id, rawId);

    const maxRequestBytes = MAX_MATERIAL_BYTES + 1024 * 1024;
    const maxMegabytes = MAX_MATERIAL_BYTES / (1024 * 1024);
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (Number.isFinite(contentLength) && contentLength > maxRequestBytes) {
      throw new ApiError(413, `Materials must be ${maxMegabytes} MB or smaller`);
    }

    const formData = await readFormDataWithLimit(request, maxRequestBytes);
    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new ApiError(400, "Choose a PDF or text file to upload");
    }
    if (file.size === 0) {
      throw new ApiError(400, "The file is empty");
    }
    if (file.size > MAX_MATERIAL_BYTES) {
      throw new ApiError(413, `Materials must be ${maxMegabytes} MB or smaller`);
    }

    const bytes = Buffer.from(await file.arrayBuffer());

    let extracted;
    try {
      extracted = await extractMaterial({ bytes });
    } catch (error) {
      if (error instanceof MaterialExtractionError) {
        throw new ApiError(400, error.message);
      }
      throw error;
    }

    let chunks: MaterialChunk[];
    try {
      chunks = chunkMaterialPages(
        extracted.pages.map((content, index) => ({ pageNumber: index + 1, content })),
      );
    } catch (error) {
      if (error instanceof MaterialChunkingError) {
        throw new ApiError(400, error.message);
      }
      throw error;
    }

    const filename = sanitizeMaterialFilename(file.name, extracted.mimeType);
    const { storageKey } = await storeMaterial({
      userId: user.id,
      mimeType: extracted.mimeType,
      bytes,
    });

    try {
      const material = await createMaterial({
        userId: user.id,
        courseId: course.id,
        filename,
        mimeType: extracted.mimeType,
        sizeBytes: bytes.byteLength,
        pageCount: extracted.pageCount,
        storageKey,
        pages: extracted.pages,
        chunks,
      });

      return NextResponse.json({ material: toMaterialSummary(material) }, { status: 201 });
    } catch (error) {
      await deleteStoredMaterial(storageKey);
      throw error;
    }
  } catch (error) {
    return handleRouteError(error);
  }
}
