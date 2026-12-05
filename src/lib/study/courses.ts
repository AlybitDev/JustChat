import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { courses, materials, users, type Course } from "@/lib/db/schema";
import { deleteStoredMaterial } from "@/lib/storage";
import type { CourseSummary } from "@/types/study";

/**
 * Course reads intentionally exclude the legacy `topic_mastery_enabled`
 * column. This build can run after a later migration drops it, so the drop
 * does not break the previous release during rollout.
 */
const courseColumns = {
  id: courses.id,
  userId: courses.userId,
  folderId: courses.folderId,
  name: courses.name,
  description: courses.description,
  createdAt: courses.createdAt,
  updatedAt: courses.updatedAt,
};

export type CourseRecord = Omit<Course, "topicMasteryEnabled">;

export function toCourseSummary(course: CourseRecord): CourseSummary {
  return {
    id: course.id,
    name: course.name,
    description: course.description,
    folderId: course.folderId,
    createdAt: course.createdAt.toISOString(),
    updatedAt: course.updatedAt.toISOString(),
  };
}

export async function listCourses(userId: string): Promise<CourseSummary[]> {
  const db = getDb();
  const rows = await db
    .select(courseColumns)
    .from(courses)
    .where(eq(courses.userId, userId))
    .orderBy(desc(courses.updatedAt))
    .limit(100);

  return rows.map(toCourseSummary);
}

export async function listCoursesInFolder(
  userId: string,
  folderId: string,
): Promise<CourseSummary[]> {
  const db = getDb();
  const rows = await db
    .select(courseColumns)
    .from(courses)
    .where(and(eq(courses.userId, userId), eq(courses.folderId, folderId)))
    .orderBy(desc(courses.updatedAt))
    .limit(100);

  return rows.map(toCourseSummary);
}

export async function getCourse(userId: string, courseId: string): Promise<CourseRecord | null> {
  const db = getDb();
  const [course] = await db
    .select(courseColumns)
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.userId, userId)))
    .limit(1);

  return course ?? null;
}

export async function createCourse(input: {
  userId: string;
  name: string;
  description: string;
  folderId: string | null;
}): Promise<CourseRecord> {
  const db = getDb();
  const [course] = await db
    .insert(courses)
    .values({
      userId: input.userId,
      name: input.name,
      description: input.description,
      folderId: input.folderId,
    })
    .returning(courseColumns);

  if (!course) throw new Error("Could not create course");
  return course;
}

export async function updateCourse(
  userId: string,
  courseId: string,
  input: { name?: string; description?: string; folderId?: string | null },
): Promise<CourseRecord | null> {
  const db = getDb();
  const values: {
    updatedAt: Date;
    name?: string;
    description?: string;
    folderId?: string | null;
  } = {
    updatedAt: new Date(),
  };
  if (input.name !== undefined) values.name = input.name;
  if (input.description !== undefined) values.description = input.description;
  if (input.folderId !== undefined) values.folderId = input.folderId;

  const [course] = await db
    .update(courses)
    .set(values)
    .where(and(eq(courses.id, courseId), eq(courses.userId, userId)))
    .returning(courseColumns);

  return course ?? null;
}

export async function deleteCourse(userId: string, courseId: string): Promise<boolean> {
  const db = getDb();
  const storageKeys = await db.transaction(async (tx) => {
    // Serialize with createMaterial so a concurrent upload cannot commit
    // between collecting storage keys and deleting the course.
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
      .for("update");

    const rows = await tx
      .select({ storageKey: materials.storageKey })
      .from(materials)
      .where(and(eq(materials.userId, userId), eq(materials.courseId, courseId)));

    const deleted = await tx
      .delete(courses)
      .where(and(eq(courses.id, courseId), eq(courses.userId, userId)))
      .returning({ id: courses.id });

    return deleted.length > 0 ? rows.map((row) => row.storageKey) : null;
  });

  if (!storageKeys) return false;

  await Promise.all(storageKeys.map((storageKey) => deleteStoredMaterial(storageKey)));
  return true;
}

export async function touchCourse(userId: string, courseId: string): Promise<void> {
  const db = getDb();
  await db
    .update(courses)
    .set({ updatedAt: new Date() })
    .where(and(eq(courses.id, courseId), eq(courses.userId, userId)));
}
