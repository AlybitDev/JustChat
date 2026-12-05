import "server-only";

import { and, asc, count, desc, eq, inArray, isNull, notExists, sum } from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import {
  attachments,
  courses,
  materialChunks,
  materialPages,
  materials,
  users,
  type Material,
} from "@/lib/db/schema";
import { getUserStorageLimitBytes } from "@/lib/storage";
import {
  chunkMaterialPages,
  MaterialChunkLimitError,
  type MaterialChunk,
} from "@/lib/study/chunks";
import { MAX_MATERIALS_PER_COURSE } from "@/lib/study/material-limits";
import type { MaterialSummary } from "@/types/study";

/** Cap backfill work so opening a legacy course does not stall indefinitely. */
const CHUNK_BACKFILL_BATCH_SIZE = 10;

export function toMaterialSummary(material: Material): MaterialSummary {
  return {
    id: material.id,
    courseId: material.courseId,
    filename: material.filename,
    mimeType: material.mimeType,
    sizeBytes: material.sizeBytes,
    pageCount: material.pageCount,
    createdAt: material.createdAt.toISOString(),
  };
}

export async function listCourseMaterials(
  userId: string,
  courseId: string,
): Promise<MaterialSummary[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(materials)
    .where(and(eq(materials.userId, userId), eq(materials.courseId, courseId)))
    .orderBy(desc(materials.createdAt));

  return rows.map(toMaterialSummary);
}

export async function courseHasMaterials(userId: string, courseId: string): Promise<boolean> {
  const db = getDb();
  const [material] = await db
    .select({ id: materials.id })
    .from(materials)
    .where(and(eq(materials.userId, userId), eq(materials.courseId, courseId)))
    .limit(1);

  return Boolean(material);
}

export async function createMaterial(input: {
  userId: string;
  courseId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  storageKey: string;
  pages: string[];
  chunks: MaterialChunk[];
  chunksSkipped: boolean;
}): Promise<Material> {
  const db = getDb();

  return db.transaction(async (tx) => {
    // Serialize quota checks and inserts for one user.
    const [lockedUser] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, input.userId))
      .limit(1)
      .for("update");
    if (!lockedUser) throw new ApiError(401, "You must be signed in");

    const [course] = await tx
      .select({ id: courses.id })
      .from(courses)
      .where(and(eq(courses.id, input.courseId), eq(courses.userId, input.userId)))
      .limit(1);
    if (!course) throw new ApiError(404, "Course not found");

    const [materialCount] = await tx
      .select({ value: count() })
      .from(materials)
      .where(and(eq(materials.courseId, input.courseId), eq(materials.userId, input.userId)));
    if (Number(materialCount?.value ?? 0) >= MAX_MATERIALS_PER_COURSE) {
      throw new ApiError(
        400,
        `A course can have at most ${MAX_MATERIALS_PER_COURSE} materials. Delete one before uploading another.`,
      );
    }

    const [imageUsage] = await tx
      .select({ value: sum(attachments.sizeBytes) })
      .from(attachments)
      .where(eq(attachments.userId, input.userId));
    const [materialUsage] = await tx
      .select({ value: sum(materials.sizeBytes) })
      .from(materials)
      .where(eq(materials.userId, input.userId));

    const usedBytes = Number(imageUsage?.value ?? 0) + Number(materialUsage?.value ?? 0);
    if (usedBytes + input.sizeBytes > getUserStorageLimitBytes()) {
      throw new ApiError(413, "This account has reached its file storage limit");
    }

    const [material] = await tx
      .insert(materials)
      .values({
        userId: input.userId,
        courseId: input.courseId,
        filename: input.filename,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        pageCount: input.pageCount,
        storageKey: input.storageKey,
        chunksSkippedAt: input.chunksSkipped ? new Date() : null,
      })
      .returning();

    if (!material) throw new Error("Could not create material");

    await tx.insert(materialPages).values(
      input.pages.map((content, index) => ({
        materialId: material.id,
        pageNumber: index + 1,
        content,
      })),
    );

    if (input.chunks.length > 0) {
      await tx.insert(materialChunks).values(
        input.chunks.map((chunk) => ({
          materialId: material.id,
          pageNumber: chunk.pageNumber,
          chunkIndex: chunk.chunkIndex,
          section: chunk.section,
          content: chunk.content,
        })),
      );
    }

    await tx
      .update(courses)
      .set({ updatedAt: new Date() })
      .where(and(eq(courses.id, input.courseId), eq(courses.userId, input.userId)));

    return material;
  });
}

/**
 * Build chunks for materials uploaded before chunking existed. The unique
 * `(material, page, chunk)` index and `onConflictDoNothing` make this safe to
 * run concurrently. A bounded batch keeps a large legacy course manageable.
 */
export async function ensureCourseMaterialChunks(
  userId: string,
  courseId: string,
  limit = CHUNK_BACKFILL_BATCH_SIZE,
): Promise<number> {
  try {
    return await backfillCourseMaterialChunks(userId, courseId, limit);
  } catch (error) {
    // Course pages await this before rendering. Backfill is an optimization,
    // so a setup-query failure must not take the page down.
    console.error(
      "[materials] could not start legacy chunk backfill",
      error instanceof Error ? error.name : "unknown error",
    );
    return 0;
  }
}

async function backfillCourseMaterialChunks(
  userId: string,
  courseId: string,
  limit: number,
): Promise<number> {
  const db = getDb();
  const missing = await db
    .select({ id: materials.id })
    .from(materials)
    .where(
      and(
        eq(materials.userId, userId),
        eq(materials.courseId, courseId),
        isNull(materials.chunksSkippedAt),
        notExists(
          db
            .select({ id: materialChunks.id })
            .from(materialChunks)
            .where(eq(materialChunks.materialId, materials.id)),
        ),
      ),
    )
    .orderBy(asc(materials.createdAt), asc(materials.id))
    .limit(Math.max(1, limit));

  if (missing.length === 0) return 0;

  const materialIds = missing.map((material) => material.id);
  const pages = await db
    .select({
      materialId: materialPages.materialId,
      pageNumber: materialPages.pageNumber,
      content: materialPages.content,
    })
    .from(materialPages)
    .innerJoin(materials, eq(materialPages.materialId, materials.id))
    .where(
      and(
        inArray(materialPages.materialId, materialIds),
        eq(materials.userId, userId),
        eq(materials.courseId, courseId),
      ),
    )
    .orderBy(asc(materialPages.materialId), asc(materialPages.pageNumber));

  const pagesByMaterial = new Map<string, Array<{ pageNumber: number; content: string }>>();
  for (const page of pages) {
    const list = pagesByMaterial.get(page.materialId) ?? [];
    list.push({ pageNumber: page.pageNumber, content: page.content });
    pagesByMaterial.set(page.materialId, list);
  }

  let inserted = 0;
  for (const materialId of materialIds) {
    const materialPagesForChunking = pagesByMaterial.get(materialId);
    if (!materialPagesForChunking || materialPagesForChunking.length === 0) continue;

    try {
      const chunks: MaterialChunk[] = chunkMaterialPages(materialPagesForChunking);
      if (chunks.length === 0) continue;

      const rows = await db.transaction(async (tx) => {
        // Lock the parent so a concurrent delete cannot remove it between the
        // check and the insert. If it is already gone, skip this material.
        const [parent] = await tx
          .select({ id: materials.id })
          .from(materials)
          .where(
            and(
              eq(materials.id, materialId),
              eq(materials.userId, userId),
              eq(materials.courseId, courseId),
            ),
          )
          .limit(1)
          .for("share");
        if (!parent) return [];

        return tx
          .insert(materialChunks)
          .values(
            chunks.map((chunk) => ({
              materialId,
              pageNumber: chunk.pageNumber,
              chunkIndex: chunk.chunkIndex,
              section: chunk.section,
              content: chunk.content,
            })),
          )
          .onConflictDoNothing()
          .returning({ id: materialChunks.id });
      });

      inserted += rows.length;
    } catch (error) {
      if (error instanceof MaterialChunkLimitError) {
        // This document will always exceed the cap. Remember that so later
        // batches move on to other legitimately unchunked materials.
        try {
          await db
            .update(materials)
            .set({ chunksSkippedAt: new Date() })
            .where(
              and(
                eq(materials.id, materialId),
                eq(materials.userId, userId),
                eq(materials.courseId, courseId),
                isNull(materials.chunksSkippedAt),
              ),
            );
        } catch (markError) {
          console.error(
            "[materials] could not record the chunk skip",
            materialId,
            markError instanceof Error ? markError.name : "unknown error",
          );
        }
      }

      // Leave the material unchunked so the retrieval fallback still works.
      // Log only the error type; never document content.
      console.error(
        "[materials] could not index legacy material",
        materialId,
        error instanceof Error ? error.name : "unknown error",
      );
    }
  }

  return inserted;
}

export async function deleteMaterial(
  userId: string,
  materialId: string,
): Promise<{ storageKey: string; courseId: string } | null> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [material] = await tx
      .select({ courseId: materials.courseId })
      .from(materials)
      .where(and(eq(materials.id, materialId), eq(materials.userId, userId)))
      .limit(1);
    if (!material) return null;

    // Same lock order as createStudySet: course first, then rows that can
    // reference a material. This avoids a deadlock while a course-wide set is
    // being saved.
    const [course] = await tx
      .select({ id: courses.id })
      .from(courses)
      .where(and(eq(courses.id, material.courseId), eq(courses.userId, userId)))
      .limit(1)
      .for("update");

    const [deleted] = await tx
      .delete(materials)
      .where(and(eq(materials.id, materialId), eq(materials.userId, userId)))
      .returning({ storageKey: materials.storageKey, courseId: materials.courseId });

    if (!deleted) return null;

    if (course) {
      await tx.update(courses).set({ updatedAt: new Date() }).where(eq(courses.id, course.id));
    }

    return deleted;
  });
}

/** One material with its extracted pages, scoped to the owner and course. */
export async function getMaterialWithPages(
  userId: string,
  materialId: string,
): Promise<{ material: Material; pages: Array<{ pageNumber: number; content: string }> } | null> {
  const db = getDb();
  const [material] = await db
    .select()
    .from(materials)
    .where(and(eq(materials.id, materialId), eq(materials.userId, userId)))
    .limit(1);
  if (!material) return null;

  const pages = await db
    .select({ pageNumber: materialPages.pageNumber, content: materialPages.content })
    .from(materialPages)
    .where(eq(materialPages.materialId, material.id))
    .orderBy(asc(materialPages.pageNumber));

  return { material, pages };
}
