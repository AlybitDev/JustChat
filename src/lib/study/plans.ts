import "server-only";

import { and, asc, count, desc, eq, gte, inArray } from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import {
  courses,
  materials,
  studyPlanItems,
  studyPlans,
  usageEvents,
  users,
  type StudyPlan,
  type StudyPlanItemRow,
} from "@/lib/db/schema";
import { assignStudyItemDates, MAX_STUDY_PLAN_ITEMS, summarizeStudyPlan } from "@/lib/study/plan";
import type { PreparedPlanItem } from "@/lib/study/plan-generation";
import {
  daysBetweenDateKeys,
  todayDateKey,
  validateExamDate,
  validatePlanItemDate,
} from "@/lib/study/plan-dates";
import type { StudyPlanDetail, StudyPlanItem } from "@/types/study";

type Database = ReturnType<typeof getDb>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Serialize a PostgreSQL `date` as a stable `YYYY-MM-DD` key. */
function dateKey(value: string | Date): string {
  return typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

function toStudyPlanItem(row: StudyPlanItemRow): StudyPlanItem {
  return {
    id: row.id,
    source: row.source,
    date: dateKey(row.date),
    position: row.position,
    title: row.title,
    description: row.description,
    chapter: row.chapter,
    materialId: row.materialId,
    materialFilename: row.materialFilename,
    pageStart: row.pageStart,
    pageEnd: row.pageEnd,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

function toStudyPlanDetail(plan: StudyPlan, items: StudyPlanItem[], now: Date): StudyPlanDetail {
  return {
    id: plan.id,
    courseId: plan.courseId,
    examDate: dateKey(plan.examDate),
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
    generatedItems: items.filter((item) => item.source === "ai").length,
    ...summarizeStudyPlan({
      items,
      examDate: plan.examDate,
      now,
    }),
  };
}

export async function getStudyPlanDetail(
  userId: string,
  courseId: string,
  now: Date = new Date(),
): Promise<StudyPlanDetail | null> {
  const db = getDb();

  // Read the plan and its items from one snapshot. Plan writes commit the plan
  // update and item changes in one transaction, so mixing two statement
  // snapshots could pair old settings with new items.
  return db.transaction(
    async (tx) => {
      const [plan] = await tx
        .select()
        .from(studyPlans)
        .where(and(eq(studyPlans.userId, userId), eq(studyPlans.courseId, courseId)))
        .limit(1);
      if (!plan) return null;

      const items = await tx
        .select()
        .from(studyPlanItems)
        .where(eq(studyPlanItems.planId, plan.id))
        .orderBy(asc(studyPlanItems.date), asc(studyPlanItems.position));

      return toStudyPlanDetail(plan, items.map(toStudyPlanItem), now);
    },
    { isolationLevel: "repeatable read" },
  );
}

/**
 * Lock the owner before the course, matching `createMaterial`.
 *
 * `NO KEY UPDATE` still serializes plan writes against material uploads, but
 * it does not conflict with the `KEY SHARE` lock that a study-set insert needs
 * on the user row. Study-set creation holds the course lock first, so a plan
 * holding a stronger user lock here could deadlock with it.
 */
async function lockUser(tx: Transaction, userId: string): Promise<void> {
  const [user] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
    .for("no key update");
  if (!user) throw new ApiError(401, "You must be signed in");
}

async function lockCourse(tx: Transaction, userId: string, courseId: string): Promise<void> {
  const [course] = await tx
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.userId, userId)))
    .limit(1)
    .for("update");
  if (!course) throw new ApiError(404, "Course not found");
}

async function lockPlan(
  tx: Transaction,
  userId: string,
  courseId: string,
): Promise<StudyPlan | null> {
  const [plan] = await tx
    .select()
    .from(studyPlans)
    .where(and(eq(studyPlans.userId, userId), eq(studyPlans.courseId, courseId)))
    .limit(1)
    .for("update");
  return plan ?? null;
}

async function requirePlan(tx: Transaction, userId: string, courseId: string): Promise<StudyPlan> {
  const plan = await lockPlan(tx, userId, courseId);
  if (!plan) throw new ApiError(404, "Study plan not found");
  return plan;
}

/** The plan must still have days left before it accepts new study items. */
function requireActivePlan(plan: StudyPlan, now: Date) {
  if (daysBetweenDateKeys(todayDateKey(now), dateKey(plan.examDate)) <= 0) {
    throw new ApiError(400, "Update the exam date before changing study items");
  }
}

/**
 * Resolve an optional material link inside the authenticated course. The
 * filename snapshot keeps the item readable if the file is deleted later.
 */
async function resolveMaterialLink(
  tx: Transaction,
  input: {
    userId: string;
    courseId: string;
    materialId: string | null | undefined;
    pageStart?: number | null;
    pageEnd?: number | null;
  },
): Promise<{
  materialId: string | null;
  materialFilename: string | null;
  pageStart: number | null;
  pageEnd: number | null;
}> {
  const materialId = input.materialId ?? null;
  if (!materialId) {
    // Keep the explicit unlink supported, but never accept page bounds that
    // would have nothing to point at.
    if (input.pageStart != null || input.pageEnd != null) {
      throw new ApiError(400, "Choose a material for a page range");
    }
    return { materialId: null, materialFilename: null, pageStart: null, pageEnd: null };
  }

  const [material] = await tx
    .select({
      id: materials.id,
      filename: materials.filename,
      pageCount: materials.pageCount,
    })
    .from(materials)
    .where(
      and(
        eq(materials.id, materialId),
        eq(materials.userId, input.userId),
        eq(materials.courseId, input.courseId),
      ),
    )
    .limit(1);
  if (!material) throw new ApiError(404, "Material not found");

  const pageStart = input.pageStart ?? null;
  const pageEnd = input.pageEnd ?? null;
  if (
    (pageStart !== null && (pageStart < 1 || pageStart > material.pageCount)) ||
    (pageEnd !== null && (pageEnd < 1 || pageEnd > material.pageCount))
  ) {
    throw new ApiError(400, `Pages must be between 1 and ${material.pageCount}`);
  }
  if (pageStart !== null && pageEnd !== null && pageEnd < pageStart) {
    throw new ApiError(400, "The last page must come after the first page");
  }

  return {
    materialId: material.id,
    materialFilename: material.filename,
    pageStart,
    pageEnd,
  };
}

async function nextPosition(tx: Transaction, planId: string, date: string): Promise<number> {
  const [last] = await tx
    .select({ position: studyPlanItems.position })
    .from(studyPlanItems)
    .where(and(eq(studyPlanItems.planId, planId), eq(studyPlanItems.date, date)))
    .orderBy(desc(studyPlanItems.position))
    .limit(1);
  return (last?.position ?? -1) + 1;
}

export async function saveStudyPlan(input: {
  userId: string;
  courseId: string;
  examDate: string;
  now?: Date;
}): Promise<StudyPlanDetail> {
  const now = input.now ?? new Date();
  const dateError = validateExamDate(input.examDate, now);
  if (dateError) throw new ApiError(400, dateError);
  const db = getDb();

  await db.transaction(async (tx) => {
    await lockUser(tx, input.userId);
    await lockCourse(tx, input.userId, input.courseId);
    const existing = await lockPlan(tx, input.userId, input.courseId);

    if (existing) {
      // Learner-owned items define the plan, so moving the exam earlier must
      // not silently leave one on or after the new exam date.
      const [lateItem] = await tx
        .select({ title: studyPlanItems.title, date: studyPlanItems.date })
        .from(studyPlanItems)
        .where(
          and(
            eq(studyPlanItems.planId, existing.id),
            eq(studyPlanItems.source, "manual"),
            gte(studyPlanItems.date, dateKey(input.examDate)),
          ),
        )
        .orderBy(asc(studyPlanItems.date))
        .limit(1);
      if (lateItem) {
        throw new ApiError(
          400,
          `Move or delete “${lateItem.title}” (${dateKey(lateItem.date)}) before choosing that exam date.`,
        );
      }

      // AI items outside the new horizon are app-generated and reproducible;
      // drop them rather than blocking the learner on content they did not
      // write.
      await tx
        .delete(studyPlanItems)
        .where(
          and(
            eq(studyPlanItems.planId, existing.id),
            eq(studyPlanItems.source, "ai"),
            gte(studyPlanItems.date, dateKey(input.examDate)),
          ),
        );

      const [updated] = await tx
        .update(studyPlans)
        .set({ examDate: input.examDate, updatedAt: now })
        .where(eq(studyPlans.id, existing.id))
        .returning();
      if (!updated) throw new ApiError(500, "Could not update the study plan");
    } else {
      const [created] = await tx
        .insert(studyPlans)
        .values({
          userId: input.userId,
          courseId: input.courseId,
          examDate: input.examDate,
        })
        .returning();
      if (!created) throw new ApiError(500, "Could not create the study plan");
    }

    await tx
      .update(courses)
      .set({ updatedAt: now })
      .where(and(eq(courses.id, input.courseId), eq(courses.userId, input.userId)));
  });

  const detail = await getStudyPlanDetail(input.userId, input.courseId, now);
  if (!detail) throw new ApiError(500, "Could not load the study plan");
  return detail;
}

export async function deleteStudyPlan(userId: string, courseId: string): Promise<boolean> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockUser(tx, userId);
    await lockCourse(tx, userId, courseId);
    const deleted = await tx
      .delete(studyPlans)
      .where(and(eq(studyPlans.userId, userId), eq(studyPlans.courseId, courseId)))
      .returning({ id: studyPlans.id });
    return deleted.length > 0;
  });
}

export async function createStudyPlanItem(input: {
  userId: string;
  courseId: string;
  title: string;
  description: string;
  chapter?: string | null;
  date: string;
  materialId?: string | null;
  pageStart?: number | null;
  pageEnd?: number | null;
  now?: Date;
}): Promise<StudyPlanItem> {
  const now = input.now ?? new Date();
  const db = getDb();

  const row = await db.transaction(async (tx) => {
    await lockUser(tx, input.userId);
    await lockCourse(tx, input.userId, input.courseId);
    const plan = await requirePlan(tx, input.userId, input.courseId);
    requireActivePlan(plan, now);

    const dateError = validatePlanItemDate(input.date, dateKey(plan.examDate), now);
    if (dateError) throw new ApiError(400, dateError);

    const material = await resolveMaterialLink(tx, {
      userId: input.userId,
      courseId: input.courseId,
      materialId: input.materialId,
      pageStart: input.pageStart,
      pageEnd: input.pageEnd,
    });

    const [itemCount] = await tx
      .select({ value: count() })
      .from(studyPlanItems)
      .where(eq(studyPlanItems.planId, plan.id));
    if (Number(itemCount?.value ?? 0) >= MAX_STUDY_PLAN_ITEMS) {
      throw new ApiError(
        400,
        `A plan can hold at most ${MAX_STUDY_PLAN_ITEMS} study items. Remove one first.`,
      );
    }

    const [created] = await tx
      .insert(studyPlanItems)
      .values({
        planId: plan.id,
        source: "manual",
        date: input.date,
        position: await nextPosition(tx, plan.id, input.date),
        title: input.title,
        description: input.description,
        chapter: input.chapter?.trim() || null,
        ...material,
        updatedAt: now,
      })
      .returning();
    if (!created) throw new ApiError(500, "Could not add the study item");
    return created;
  });

  return toStudyPlanItem(row);
}

export async function updateStudyPlanItem(input: {
  userId: string;
  courseId: string;
  itemId: string;
  title?: string;
  description?: string;
  chapter?: string | null;
  date?: string;
  materialId?: string | null;
  pageStart?: number | null;
  pageEnd?: number | null;
  completed?: boolean;
  now?: Date;
}): Promise<StudyPlanItem | null> {
  const now = input.now ?? new Date();
  const db = getDb();

  const row = await db.transaction(async (tx) => {
    await lockUser(tx, input.userId);
    await lockCourse(tx, input.userId, input.courseId);
    const plan = await requirePlan(tx, input.userId, input.courseId);

    const [item] = await tx
      .select()
      .from(studyPlanItems)
      .where(and(eq(studyPlanItems.id, input.itemId), eq(studyPlanItems.planId, plan.id)))
      .limit(1)
      .for("update");
    if (!item) return null;

    const editsContent =
      input.title !== undefined ||
      input.description !== undefined ||
      input.chapter !== undefined ||
      input.date !== undefined ||
      input.materialId !== undefined ||
      input.pageStart !== undefined ||
      input.pageEnd !== undefined;
    if (item.source === "ai" && editsContent) {
      throw new ApiError(
        400,
        "Generated study items cannot be edited. Regenerate them or add your own item.",
      );
    }
    if (editsContent) requireActivePlan(plan, now);

    let position = item.position;
    if (input.date !== undefined && input.date !== dateKey(item.date)) {
      const dateError = validatePlanItemDate(input.date, dateKey(plan.examDate), now);
      if (dateError) throw new ApiError(400, dateError);
      position = await nextPosition(tx, plan.id, input.date);
    }

    // A material or page change resolves the whole link together so the
    // filename snapshot can never drift from the stored material ID.
    const touchesMaterial =
      input.materialId !== undefined ||
      input.pageStart !== undefined ||
      input.pageEnd !== undefined;
    // An explicit unlink clears inherited page bounds unless the request sets
    // its own. Sending only `materialId: null` must still unlink an item that
    // was saved with a page range.
    const unlinksMaterial = input.materialId === null;
    const material = touchesMaterial
      ? await resolveMaterialLink(tx, {
          userId: input.userId,
          courseId: input.courseId,
          materialId: input.materialId !== undefined ? input.materialId : item.materialId,
          pageStart:
            input.pageStart !== undefined
              ? input.pageStart
              : unlinksMaterial
                ? null
                : item.pageStart,
          pageEnd:
            input.pageEnd !== undefined ? input.pageEnd : unlinksMaterial ? null : item.pageEnd,
        })
      : null;

    const completedAt =
      input.completed === undefined
        ? item.completedAt
        : input.completed
          ? (item.completedAt ?? now)
          : null;

    const [updated] = await tx
      .update(studyPlanItems)
      .set({
        title: input.title ?? item.title,
        description: input.description ?? item.description,
        chapter: input.chapter === undefined ? item.chapter : input.chapter?.trim() || null,
        date: input.date ?? dateKey(item.date),
        position,
        materialId: material ? material.materialId : item.materialId,
        materialFilename: material ? material.materialFilename : item.materialFilename,
        pageStart: material ? material.pageStart : item.pageStart,
        pageEnd: material ? material.pageEnd : item.pageEnd,
        completedAt,
        updatedAt: now,
      })
      .where(eq(studyPlanItems.id, item.id))
      .returning();
    if (!updated) throw new ApiError(500, "Could not update the study item");
    return updated;
  });

  return row ? toStudyPlanItem(row) : null;
}

export async function deleteStudyPlanItem(input: {
  userId: string;
  courseId: string;
  itemId: string;
}): Promise<boolean> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockUser(tx, input.userId);
    await lockCourse(tx, input.userId, input.courseId);
    const plan = await requirePlan(tx, input.userId, input.courseId);

    const [item] = await tx
      .select({ id: studyPlanItems.id, source: studyPlanItems.source })
      .from(studyPlanItems)
      .where(and(eq(studyPlanItems.id, input.itemId), eq(studyPlanItems.planId, plan.id)))
      .limit(1)
      .for("update");
    if (!item) return false;
    if (item.source === "ai") {
      throw new ApiError(
        400,
        "Generated study items cannot be deleted individually. Regenerate the plan instead.",
      );
    }

    const deleted = await tx
      .delete(studyPlanItems)
      .where(eq(studyPlanItems.id, item.id))
      .returning({ id: studyPlanItems.id });
    return deleted.length > 0;
  });
}

/**
 * Highest manual position per date. AI items must start after it because the
 * unique index is on `(plan, date, position)`; a manual count would collide
 * when an earlier position was deleted.
 */
async function manualPositionWatermarks(
  tx: Transaction,
  planId: string,
): Promise<Map<string, number>> {
  const rows = await tx
    .select({ date: studyPlanItems.date, position: studyPlanItems.position })
    .from(studyPlanItems)
    .where(and(eq(studyPlanItems.planId, planId), eq(studyPlanItems.source, "manual")));

  const watermarks = new Map<string, number>();
  for (const row of rows) {
    const key = dateKey(row.date);
    watermarks.set(key, Math.max(watermarks.get(key) ?? -1, row.position));
  }
  return watermarks;
}

/** How many manual items sit on each day, used only to balance the schedule. */
function countByDate(rows: ReadonlyArray<{ date: string | Date }>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = dateKey(row.date);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * Replace every AI-generated item with a new batch. Manual items stay in place
 * and shape the schedule, so regenerating never deletes work the learner
 * created.
 */
/**
 * Replace every AI-generated item with a new batch. Manual items stay in place
 * and shape the schedule, so regenerating never deletes work the learner
 * created.
 *
 * `expectedPlanId` pins the write to the plan that requested the generation.
 * A learner can delete that plan and create another while the provider call is
 * running; writing into the replacement plan would overwrite its items.
 */
export async function replaceGeneratedStudyPlanItems(input: {
  userId: string;
  courseId: string;
  expectedPlanId: string;
  items: readonly PreparedPlanItem[];
  usageEventId: string;
  inputTokens: number | null;
  outputTokens: number | null;
  now?: Date;
}): Promise<StudyPlanItem[]> {
  const db = getDb();

  return db.transaction(async (tx) => {
    await lockUser(tx, input.userId);
    await lockCourse(tx, input.userId, input.courseId);
    // Read the clock after both locks. A long lock wait at the end of the
    // plan window must not let the guard and schedule use a stale time.
    const now = input.now ?? new Date();

    const plan = await requirePlan(tx, input.userId, input.courseId);
    if (plan.id !== input.expectedPlanId) {
      throw new ApiError(
        409,
        "This study plan changed while the items were generated. Open the plan and try again.",
      );
    }
    requireActivePlan(plan, now);

    const manualRows = await tx
      .select({ date: studyPlanItems.date })
      .from(studyPlanItems)
      .where(and(eq(studyPlanItems.planId, plan.id), eq(studyPlanItems.source, "manual")));
    const counts = countByDate(manualRows);
    const manualTotal = manualRows.length;
    const capacity = Math.max(0, MAX_STUDY_PLAN_ITEMS - manualTotal);
    const items = input.items.slice(0, capacity);
    if (items.length === 0) {
      throw new ApiError(
        400,
        `The plan already holds ${MAX_STUDY_PLAN_ITEMS} items. Remove one before generating more.`,
      );
    }

    // A material can be deleted during the provider call. Keep the filename
    // snapshot but drop the stale link instead of failing the whole batch on
    // the foreign key.
    const materialIds = new Set(
      items.map((item) => item.materialId).filter((id): id is string => Boolean(id)),
    );
    const existingMaterials = new Set<string>();
    if (materialIds.size > 0) {
      const rows = await tx
        .select({ id: materials.id })
        .from(materials)
        .where(
          and(
            inArray(materials.id, [...materialIds]),
            eq(materials.userId, input.userId),
            eq(materials.courseId, input.courseId),
          ),
        );
      for (const row of rows) existingMaterials.add(row.id);
    }

    await tx
      .delete(studyPlanItems)
      .where(and(eq(studyPlanItems.planId, plan.id), eq(studyPlanItems.source, "ai")));

    const dates = assignStudyItemDates({
      now,
      examDate: dateKey(plan.examDate),
      itemCount: items.length,
      existingItemCounts: counts,
    }).sort();
    const nextPositions = await manualPositionWatermarks(tx, plan.id);

    const created = await tx
      .insert(studyPlanItems)
      .values(
        items.map((item, index) => {
          const date = dates[index]!;
          const position = (nextPositions.get(date) ?? -1) + 1;
          nextPositions.set(date, position);
          return {
            planId: plan.id,
            source: "ai" as const,
            date,
            position,
            title: item.title,
            description: item.description,
            chapter: item.chapter,
            materialId:
              item.materialId && existingMaterials.has(item.materialId) ? item.materialId : null,
            materialFilename: item.materialFilename,
            pageStart: item.pageStart,
            pageEnd: item.pageEnd,
            updatedAt: now,
          };
        }),
      )
      .returning();

    await tx.update(studyPlans).set({ updatedAt: now }).where(eq(studyPlans.id, plan.id));

    // Mark the reservation succeeded in the same transaction as the items, so
    // a failure cannot leave a replaced plan while reporting an error.
    await tx
      .update(usageEvents)
      .set({
        status: "succeeded",
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
      })
      .where(and(eq(usageEvents.id, input.usageEventId), eq(usageEvents.status, "pending")));

    return created.map(toStudyPlanItem);
  });
}
