import "server-only";

import { and, asc, count, desc, eq, gte } from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import {
  cards,
  courses,
  materialPages,
  materials,
  studySets,
  usageEvents,
  type Card,
  type Material,
  type StudySet,
} from "@/lib/db/schema";
import { MAX_STUDY_SETS_PER_COURSE } from "@/lib/study/generation-limits";
import type { PreparedCard } from "@/lib/study/flashcards";
import { listLatestCardReviews } from "@/lib/study/reviews";
import type { StudyCard, StudyCardReview, StudySetDetail, StudySetSummary } from "@/types/study";

export function toStudySetSummary(set: StudySet): StudySetSummary {
  return {
    id: set.id,
    courseId: set.courseId,
    materialId: set.materialId,
    materialFilename: set.materialFilename,
    kind: set.kind,
    title: set.title,
    cardCount: set.cardCount,
    createdAt: set.createdAt.toISOString(),
  };
}

function toStudyCard(card: Card, review: StudyCardReview | null): StudyCard {
  return {
    id: card.id,
    position: card.position,
    front: card.front,
    back: card.back,
    topic: card.topic,
    sourcePageNumber: card.sourcePageNumber,
    review,
  };
}

export async function listCourseStudySets(
  userId: string,
  courseId: string,
): Promise<StudySetSummary[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(studySets)
    .where(and(eq(studySets.userId, userId), eq(studySets.courseId, courseId)))
    .orderBy(desc(studySets.createdAt))
    .limit(MAX_STUDY_SETS_PER_COURSE);

  return rows.map(toStudySetSummary);
}

export async function countCourseStudySets(userId: string, courseId: string): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({ value: count() })
    .from(studySets)
    .where(and(eq(studySets.userId, userId), eq(studySets.courseId, courseId)));
  return Number(row?.value ?? 0);
}

export async function getStudySetDetail(
  userId: string,
  courseId: string,
  studySetId: string,
): Promise<StudySetDetail | null> {
  const db = getDb();
  const [set] = await db
    .select()
    .from(studySets)
    .where(
      and(
        eq(studySets.id, studySetId),
        eq(studySets.userId, userId),
        eq(studySets.courseId, courseId),
      ),
    )
    .limit(1);
  if (!set) return null;

  const [cardRows, reviewOutcome] = await Promise.all([
    db.select().from(cards).where(eq(cards.studySetId, set.id)).orderBy(asc(cards.position)),
    listLatestCardReviews(userId, set.id).then(
      (reviews) => ({ ok: true as const, reviews }),
      (error: unknown) => ({ ok: false as const, error }),
    ),
  ]);

  let reviews = new Map<string, StudyCardReview>();
  let reviewsAvailable = true;
  if (reviewOutcome.ok) {
    reviews = reviewOutcome.reviews;
  } else {
    // Review metadata is optional for reading the card list. Keep the page
    // usable and hide due state rather than showing every card as new.
    reviewsAvailable = false;
    console.error(
      "[reviews]",
      reviewOutcome.error instanceof Error ? reviewOutcome.error.name : "unknown",
    );
  }

  return {
    ...toStudySetSummary(set),
    cards: cardRows.map((card) => toStudyCard(card, reviews.get(card.id) ?? null)),
    reviewsAvailable,
  };
}

export type GenerationMaterial = {
  material: Material;
  pages: Array<{ pageNumber: number; content: string }>;
};

/**
 * Load one material and its pages scoped to both the user and the course. The
 * model never supplies these IDs; the route resolves them from the request and
 * checks them here.
 */
export async function getGenerationMaterial(
  userId: string,
  courseId: string,
  materialId: string,
): Promise<GenerationMaterial | null> {
  const db = getDb();
  const [material] = await db
    .select()
    .from(materials)
    .where(
      and(
        eq(materials.id, materialId),
        eq(materials.userId, userId),
        eq(materials.courseId, courseId),
      ),
    )
    .limit(1);
  if (!material) return null;

  const pages = await db
    .select({ pageNumber: materialPages.pageNumber, content: materialPages.content })
    .from(materialPages)
    .where(eq(materialPages.materialId, material.id))
    .orderBy(asc(materialPages.pageNumber));

  return { material, pages };
}

export async function createStudySet(input: {
  userId: string;
  courseId: string;
  materialId: string;
  materialFilename: string;
  title: string;
  modelId: string;
  modelLabel: string;
  cards: PreparedCard[];
  usageEventId: string;
  inputTokens: number | null;
  outputTokens: number | null;
}): Promise<StudySet> {
  const db = getDb();

  return db.transaction(async (tx) => {
    await tx
      .select({ id: courses.id })
      .from(courses)
      .where(and(eq(courses.id, input.courseId), eq(courses.userId, input.userId)))
      .limit(1)
      .for("update");

    const [setCount] = await tx
      .select({ value: count() })
      .from(studySets)
      .where(and(eq(studySets.userId, input.userId), eq(studySets.courseId, input.courseId)));
    if (Number(setCount?.value ?? 0) >= MAX_STUDY_SETS_PER_COURSE) {
      throw new ApiError(
        400,
        `A course can hold at most ${MAX_STUDY_SETS_PER_COURSE} study sets. Delete one first.`,
      );
    }

    const [set] = await tx
      .insert(studySets)
      .values({
        userId: input.userId,
        courseId: input.courseId,
        materialId: input.materialId,
        materialFilename: input.materialFilename,
        kind: "flashcard",
        title: input.title,
        cardCount: input.cards.length,
        modelId: input.modelId,
        modelLabel: input.modelLabel,
      })
      .returning();
    if (!set) throw new Error("Could not create the study set");

    await tx.insert(cards).values(
      input.cards.map((card, index) => ({
        studySetId: set.id,
        position: index,
        front: card.front,
        back: card.back,
        topic: card.topic,
        sourcePageNumber: card.sourcePageNumber,
      })),
    );

    await tx
      .update(courses)
      .set({ updatedAt: new Date() })
      .where(and(eq(courses.id, input.courseId), eq(courses.userId, input.userId)));

    await tx
      .update(usageEvents)
      .set({
        status: "succeeded",
        studySetId: set.id,
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
      })
      .where(and(eq(usageEvents.id, input.usageEventId), eq(usageEvents.status, "pending")));

    return set;
  });
}

export async function deleteStudySet(
  userId: string,
  courseId: string,
  studySetId: string,
): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(studySets)
    .where(
      and(
        eq(studySets.id, studySetId),
        eq(studySets.userId, userId),
        eq(studySets.courseId, courseId),
      ),
    )
    .returning({ id: studySets.id });

  return deleted.length > 0;
}

/** Count today's generations for the dashboard hint. */
export async function countGenerationsSince(userId: string, since: Date): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({ value: count() })
    .from(usageEvents)
    .where(and(eq(usageEvents.userId, userId), gte(usageEvents.createdAt, since)));
  return Number(row?.value ?? 0);
}
