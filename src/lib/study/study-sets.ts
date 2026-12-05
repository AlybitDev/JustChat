import "server-only";

import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  notExists,
  sql,
  type SQLWrapper,
} from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import {
  cards,
  courses,
  materialChunks,
  materialPages,
  materials,
  quizAttempts,
  quizQuestions,
  studySets,
  usageEvents,
  type Card,
  type Material,
  type QuizQuestionRow,
  type StudySet,
} from "@/lib/db/schema";
import type { CourseGenerationSource } from "@/lib/study/generation-context";
import { MAX_STUDY_SETS_PER_COURSE } from "@/lib/study/generation-limits";
import type { PreparedCard } from "@/lib/study/flashcards";
import type { PreparedQuestion } from "@/lib/study/quizzes";
import { listLatestCardReviews } from "@/lib/study/reviews";
import type {
  QuizAttemptSummary,
  QuizQuestion,
  StudyCard,
  StudyCardReview,
  StudySetDetail,
  StudySetScope,
  StudySetSummary,
} from "@/types/study";

/** Evenly sampled excerpts per material for one course-wide generation. */
export const COURSE_GENERATION_SOURCES_PER_MATERIAL = 24;

/** Bound one page excerpt before it reaches memory or the prompt budget. */
export const COURSE_GENERATION_SOURCE_MAX_CHARS = 4_000;

export function toStudySetSummary(set: StudySet): StudySetSummary {
  return {
    id: set.id,
    courseId: set.courseId,
    scope: set.scope,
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
    sourceFilename: card.sourceFilename,
    sourcePageNumber: card.sourcePageNumber,
    review,
  };
}

function toQuizQuestion(question: QuizQuestionRow): QuizQuestion {
  return {
    id: question.id,
    position: question.position,
    prompt: question.prompt,
    choices: question.choices,
    topic: question.topic,
    sourceFilename: question.sourceFilename,
    sourcePageNumber: question.sourcePageNumber,
  };
}

function toQuizAttemptSummary(attempt: {
  id: string;
  score: number;
  total: number;
  createdAt: Date;
}): QuizAttemptSummary {
  return {
    id: attempt.id,
    score: attempt.score,
    total: attempt.total,
    createdAt: attempt.createdAt.toISOString(),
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

  if (set.kind === "quiz") {
    const [questionRows, attemptRows] = await Promise.all([
      db
        .select()
        .from(quizQuestions)
        .where(eq(quizQuestions.studySetId, set.id))
        .orderBy(asc(quizQuestions.position)),
      db
        .select({
          id: quizAttempts.id,
          score: quizAttempts.score,
          total: quizAttempts.total,
          createdAt: quizAttempts.createdAt,
        })
        .from(quizAttempts)
        .where(and(eq(quizAttempts.studySetId, set.id), eq(quizAttempts.userId, userId)))
        .orderBy(desc(quizAttempts.createdAt))
        .limit(10),
    ]);

    return {
      ...toStudySetSummary(set),
      cards: [],
      quizQuestions: questionRows.map(toQuizQuestion),
      attempts: attemptRows.map(toQuizAttemptSummary),
      reviewsAvailable: true,
    };
  }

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
    quizQuestions: [],
    attempts: [],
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

type SampledSourceRow = CourseGenerationSource & {
  materialCreatedAt: Date;
  chunkIndex?: number;
};

/**
 * Load excerpts across every material in the course for one course-wide
 * generation. Indexed chunks are sampled evenly per material; materials with
 * no chunks (legacy or over the indexing cap) fall back to page rows. Both
 * queries filter on the authenticated user and the course.
 */
export async function getCourseGenerationSources(
  userId: string,
  courseId: string,
): Promise<CourseGenerationSource[]> {
  const db = getDb();
  const perMaterial = COURSE_GENERATION_SOURCES_PER_MATERIAL;

  const rankedChunks = db.$with("ranked_course_chunks").as(
    db
      .select({
        materialId: materials.id,
        filename: materials.filename,
        pageNumber: materialChunks.pageNumber,
        pageCount: materials.pageCount,
        section: materialChunks.section,
        content: materialChunks.content,
        chunkIndex: materialChunks.chunkIndex,
        materialCreatedAt: materials.createdAt,
        rowNumber: sql<number>`row_number() over (
          partition by ${materials.id}
          order by ${materialChunks.pageNumber}, ${materialChunks.chunkIndex}
        )`.as("row_number"),
        sourceCount: sql<number>`count(*) over (partition by ${materials.id})`.as("source_count"),
      })
      .from(materialChunks)
      .innerJoin(materials, eq(materialChunks.materialId, materials.id))
      .where(and(eq(materials.userId, userId), eq(materials.courseId, courseId))),
  );

  const rankedPages = db.$with("ranked_course_pages").as(
    db
      .select({
        materialId: materials.id,
        filename: materials.filename,
        pageNumber: materialPages.pageNumber,
        pageCount: materials.pageCount,
        section: sql<string | null>`null`.as("section"),
        content:
          sql<string>`left(${materialPages.content}, ${COURSE_GENERATION_SOURCE_MAX_CHARS})`.as(
            "content",
          ),
        materialCreatedAt: materials.createdAt,
        rowNumber: sql<number>`row_number() over (
          partition by ${materials.id}
          order by ${materialPages.pageNumber}
        )`.as("row_number"),
        sourceCount: sql<number>`count(*) over (partition by ${materials.id})`.as("source_count"),
      })
      .from(materialPages)
      .innerJoin(materials, eq(materialPages.materialId, materials.id))
      .where(
        and(
          eq(materials.userId, userId),
          eq(materials.courseId, courseId),
          notExists(
            db
              .select({ id: materialChunks.id })
              .from(materialChunks)
              .where(eq(materialChunks.materialId, materials.id)),
          ),
        ),
      ),
  );

  // Zero-based stride: rows 1, 1+stride, ... stay within `perMaterial` even
  // when the count is an exact multiple, such as 48 sources with stride 2.
  // Keep this arithmetic in sync with `sampledSourceRowCount`.
  const sourceSelection = (table: { rowNumber: SQLWrapper; sourceCount: SQLWrapper }) =>
    sql`mod(${table.rowNumber} - 1, greatest(1, ceil(${table.sourceCount}::numeric / ${perMaterial}))::bigint) = 0`;

  const [chunkRows, pageRows] = await Promise.all([
    db
      .with(rankedChunks)
      .select({
        materialId: rankedChunks.materialId,
        filename: rankedChunks.filename,
        pageNumber: rankedChunks.pageNumber,
        pageCount: rankedChunks.pageCount,
        section: rankedChunks.section,
        content: rankedChunks.content,
        chunkIndex: rankedChunks.chunkIndex,
        materialCreatedAt: rankedChunks.materialCreatedAt,
      })
      .from(rankedChunks)
      .where(
        sourceSelection({
          rowNumber: rankedChunks.rowNumber,
          sourceCount: rankedChunks.sourceCount,
        }),
      )
      .orderBy(
        asc(rankedChunks.materialCreatedAt),
        asc(rankedChunks.materialId),
        asc(rankedChunks.pageNumber),
        asc(rankedChunks.chunkIndex),
      ),
    db
      .with(rankedPages)
      .select({
        materialId: rankedPages.materialId,
        filename: rankedPages.filename,
        pageNumber: rankedPages.pageNumber,
        pageCount: rankedPages.pageCount,
        section: rankedPages.section,
        content: rankedPages.content,
        materialCreatedAt: rankedPages.materialCreatedAt,
      })
      .from(rankedPages)
      .where(
        sourceSelection({
          rowNumber: rankedPages.rowNumber,
          sourceCount: rankedPages.sourceCount,
        }),
      )
      .orderBy(
        asc(rankedPages.materialCreatedAt),
        asc(rankedPages.materialId),
        asc(rankedPages.pageNumber),
      ),
  ]);

  const rows: SampledSourceRow[] = [...chunkRows, ...pageRows];
  rows.sort((left, right) => {
    const byCreated = left.materialCreatedAt.getTime() - right.materialCreatedAt.getTime();
    if (byCreated !== 0) return byCreated;
    if (left.materialId !== right.materialId) {
      return left.materialId.localeCompare(right.materialId);
    }
    if (left.pageNumber !== right.pageNumber) return left.pageNumber - right.pageNumber;
    return (left.chunkIndex ?? 0) - (right.chunkIndex ?? 0);
  });

  return rows.map((row) => ({
    materialId: row.materialId,
    filename: row.filename,
    pageNumber: row.pageNumber,
    pageCount: row.pageCount,
    section: row.section,
    content: row.content,
  }));
}

type StudySetItems =
  { kind: "flashcard"; cards: PreparedCard[] } | { kind: "quiz"; questions: PreparedQuestion[] };

export async function createStudySet(
  input: {
    userId: string;
    courseId: string;
    scope: StudySetScope;
    materialId: string | null;
    materialFilename: string;
    title: string;
    modelId: string;
    modelLabel: string;
    usageEventId: string;
    inputTokens: number | null;
    outputTokens: number | null;
  } & StudySetItems,
): Promise<StudySet> {
  const db = getDb();
  const cardsToInsert = input.kind === "flashcard" ? input.cards : null;
  const questionsToInsert = input.kind === "quiz" ? input.questions : null;
  const itemCount = cardsToInsert?.length ?? questionsToInsert?.length ?? 0;

  return db.transaction(async (tx) => {
    await tx
      .select({ id: courses.id })
      .from(courses)
      .where(and(eq(courses.id, input.courseId), eq(courses.userId, input.userId)))
      .limit(1)
      .for("update");

    // The provider can take minutes. A material may have been deleted since
    // the prompt was built, so keep the filename snapshot but store a null
    // material ID instead of letting the foreign key reject the whole set.
    const sourceMaterialIds = new Set<string>();
    if (input.materialId) sourceMaterialIds.add(input.materialId);
    for (const item of cardsToInsert ?? questionsToInsert ?? []) {
      if (item.sourceMaterialId) sourceMaterialIds.add(item.sourceMaterialId);
    }

    const existingSourceMaterials = new Set<string>();
    if (sourceMaterialIds.size > 0) {
      const rows = await tx
        .select({ id: materials.id })
        .from(materials)
        .where(
          and(
            inArray(materials.id, [...sourceMaterialIds]),
            eq(materials.userId, input.userId),
            eq(materials.courseId, input.courseId),
          ),
        );
      for (const row of rows) existingSourceMaterials.add(row.id);
    }

    const sourceMaterialId = (id: string | null) =>
      id && existingSourceMaterials.has(id) ? id : null;
    const materialId = sourceMaterialId(input.materialId);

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
        materialId,
        materialFilename: input.materialFilename,
        scope: input.scope,
        kind: input.kind,
        title: input.title,
        cardCount: itemCount,
        modelId: input.modelId,
        modelLabel: input.modelLabel,
      })
      .returning();
    if (!set) throw new Error("Could not create the study set");

    if (cardsToInsert) {
      await tx.insert(cards).values(
        cardsToInsert.map((card, index) => ({
          studySetId: set.id,
          position: index,
          front: card.front,
          back: card.back,
          topic: card.topic,
          sourceMaterialId: sourceMaterialId(card.sourceMaterialId),
          sourceFilename: card.sourceFilename,
          sourcePageNumber: card.sourcePageNumber,
        })),
      );
    } else if (questionsToInsert) {
      await tx.insert(quizQuestions).values(
        questionsToInsert.map((question, index) => ({
          studySetId: set.id,
          position: index,
          prompt: question.prompt,
          choices: question.choices,
          correctIndex: question.correctIndex,
          explanation: question.explanation,
          topic: question.topic,
          sourceMaterialId: sourceMaterialId(question.sourceMaterialId),
          sourceFilename: question.sourceFilename,
          sourcePageNumber: question.sourcePageNumber,
        })),
      );
    }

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
