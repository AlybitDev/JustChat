import "server-only";

import { and, count, desc, eq, sum } from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import {
  attachments,
  courses,
  materialPages,
  materials,
  users,
  type Material,
} from "@/lib/db/schema";
import { getUserStorageLimitBytes } from "@/lib/storage";
import { MAX_MATERIALS_PER_COURSE } from "@/lib/study/material-limits";
import type { MaterialSummary } from "@/types/study";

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

    await tx
      .update(courses)
      .set({ updatedAt: new Date() })
      .where(and(eq(courses.id, input.courseId), eq(courses.userId, input.userId)));

    return material;
  });
}

export async function deleteMaterial(
  userId: string,
  materialId: string,
): Promise<{ storageKey: string; courseId: string } | null> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [deleted] = await tx
      .delete(materials)
      .where(and(eq(materials.id, materialId), eq(materials.userId, userId)))
      .returning({ storageKey: materials.storageKey, courseId: materials.courseId });

    if (!deleted) return null;

    await tx
      .update(courses)
      .set({ updatedAt: new Date() })
      .where(and(eq(courses.id, deleted.courseId), eq(courses.userId, userId)));

    return deleted;
  });
}
