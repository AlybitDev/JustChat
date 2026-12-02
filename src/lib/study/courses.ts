import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { getDb } from "@/lib/db";
import { conversations, courses, type Course } from "@/lib/db/schema";
import type { CourseSummary } from "@/types/study";

export function toCourseSummary(course: Course): CourseSummary {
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
    .select()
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
    .select()
    .from(courses)
    .where(and(eq(courses.userId, userId), eq(courses.folderId, folderId)))
    .orderBy(desc(courses.updatedAt))
    .limit(100);

  return rows.map(toCourseSummary);
}

export async function getCourse(userId: string, courseId: string): Promise<Course | null> {
  const db = getDb();
  const [course] = await db
    .select()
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
}): Promise<Course> {
  const db = getDb();
  const [course] = await db
    .insert(courses)
    .values({
      userId: input.userId,
      name: input.name,
      description: input.description,
      folderId: input.folderId,
    })
    .returning();

  if (!course) throw new Error("Could not create course");
  return course;
}

export async function updateCourse(
  userId: string,
  courseId: string,
  input: { name?: string; description?: string; folderId?: string | null },
): Promise<Course | null> {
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
    .returning();

  return course ?? null;
}

export async function deleteCourse(userId: string, courseId: string): Promise<boolean> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [course] = await tx
      .select()
      .from(courses)
      .where(and(eq(courses.id, courseId), eq(courses.userId, userId)))
      .limit(1);
    if (!course) return false;

    // Keep a deleted course's chats in the course's folder as standalone chats.
    await tx
      .update(conversations)
      .set({ folderId: course.folderId })
      .where(eq(conversations.courseId, course.id));

    const deleted = await tx
      .delete(courses)
      .where(and(eq(courses.id, courseId), eq(courses.userId, userId)))
      .returning({ id: courses.id });

    return deleted.length > 0;
  });
}

export async function touchCourse(userId: string, courseId: string): Promise<void> {
  const db = getDb();
  await db
    .update(courses)
    .set({ updatedAt: new Date() })
    .where(and(eq(courses.id, courseId), eq(courses.userId, userId)));
}
