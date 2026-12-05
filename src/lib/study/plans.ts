import "server-only";

import { and, asc, desc, eq, gte } from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import {
  courses,
  materials,
  studyPlanSessions,
  studyPlans,
  users,
  type StudyPlan,
  type StudyPlanSessionRow,
} from "@/lib/db/schema";
import {
  MAX_STUDY_PLAN_MINUTES,
  MIN_STUDY_PLAN_MINUTES,
  generateStudyPlan,
  summarizeStudyPlan,
} from "@/lib/study/plan";
import {
  daysBetweenDateKeys,
  todayDateKey,
  validateExamDate,
  validateTaskDate,
} from "@/lib/study/plan-dates";
import type { StudyPlanDetail, StudyPlanSession } from "@/types/study";

type Database = ReturnType<typeof getDb>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Serialize a PostgreSQL `date` as a stable `YYYY-MM-DD` key. */
function dateKey(value: string | Date): string {
  return typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

function toStudyPlanSession(row: StudyPlanSessionRow): StudyPlanSession {
  return {
    id: row.id,
    kind: row.kind,
    date: dateKey(row.date),
    position: row.position,
    title: row.title,
    materialId: row.materialId,
    materialFilename: row.materialFilename,
    pageStart: row.pageStart,
    pageEnd: row.pageEnd,
    estimatedMinutes: row.estimatedMinutes,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

function toStudyPlanDetail(
  plan: StudyPlan,
  sessions: StudyPlanSession[],
  now: Date,
): StudyPlanDetail {
  return {
    id: plan.id,
    courseId: plan.courseId,
    examDate: dateKey(plan.examDate),
    minutesPerDay: plan.minutesPerDay,
    unscheduledPages: plan.unscheduledPages,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
    ...summarizeStudyPlan({
      sessions,
      examDate: plan.examDate,
      minutesPerDay: plan.minutesPerDay,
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

  // Read the plan and its sessions from one snapshot. A settings save commits
  // its plan update and regenerated sessions in one transaction, so mixing two
  // statement snapshots could pair old settings with new sessions.
  return db.transaction(
    async (tx) => {
      const [plan] = await tx
        .select()
        .from(studyPlans)
        .where(and(eq(studyPlans.userId, userId), eq(studyPlans.courseId, courseId)))
        .limit(1);
      if (!plan) return null;

      const sessions = await tx
        .select()
        .from(studyPlanSessions)
        .where(eq(studyPlanSessions.planId, plan.id))
        .orderBy(asc(studyPlanSessions.date), asc(studyPlanSessions.position));

      return toStudyPlanDetail(plan, sessions.map(toStudyPlanSession), now);
    },
    { isolationLevel: "repeatable read" },
  );
}

function validateSettings(examDate: string, minutesPerDay: number, now: Date) {
  const dateError = validateExamDate(examDate, now);
  if (dateError) throw new ApiError(400, dateError);
  if (
    !Number.isInteger(minutesPerDay) ||
    minutesPerDay < MIN_STUDY_PLAN_MINUTES ||
    minutesPerDay > MAX_STUDY_PLAN_MINUTES
  ) {
    throw new ApiError(
      400,
      `Daily study time must be between ${MIN_STUDY_PLAN_MINUTES} and ${MAX_STUDY_PLAN_MINUTES} minutes`,
    );
  }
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

/**
 * Rebuild only generated material sessions. Custom tasks stay in place and
 * reserve their minutes, so a rebuild never deletes a learner-created task.
 */
async function regenerateMaterialSessions(
  tx: Transaction,
  plan: StudyPlan,
  now: Date,
): Promise<void> {
  const materialRows = await tx
    .select({
      id: materials.id,
      filename: materials.filename,
      pageCount: materials.pageCount,
      createdAt: materials.createdAt,
    })
    .from(materials)
    .where(and(eq(materials.userId, plan.userId), eq(materials.courseId, plan.courseId)))
    .orderBy(asc(materials.createdAt), asc(materials.id));

  const customRows = await tx
    .select()
    .from(studyPlanSessions)
    .where(and(eq(studyPlanSessions.planId, plan.id), eq(studyPlanSessions.kind, "custom")))
    .orderBy(asc(studyPlanSessions.date), asc(studyPlanSessions.position));

  const generation = generateStudyPlan({
    now,
    examDate: plan.examDate,
    minutesPerDay: plan.minutesPerDay,
    materials: materialRows.map((material) => ({
      id: material.id,
      filename: material.filename,
      pageCount: material.pageCount,
      createdAt: material.createdAt.toISOString(),
    })),
    customTasks: customRows.map((task) => ({
      date: dateKey(task.date),
      estimatedMinutes: task.estimatedMinutes,
    })),
  });

  await tx
    .delete(studyPlanSessions)
    .where(and(eq(studyPlanSessions.planId, plan.id), eq(studyPlanSessions.kind, "material")));

  if (generation.sessions.length > 0) {
    const nextPosition = new Map<string, number>();
    for (const task of customRows) {
      nextPosition.set(task.date, Math.max(nextPosition.get(task.date) ?? -1, task.position));
    }

    await tx.insert(studyPlanSessions).values(
      generation.sessions.map((session) => {
        const position = (nextPosition.get(session.date) ?? -1) + 1;
        nextPosition.set(session.date, position);
        return {
          planId: plan.id,
          kind: session.kind,
          date: session.date,
          position,
          title: session.title,
          materialId: session.materialId,
          materialFilename: session.materialFilename,
          pageStart: session.pageStart,
          pageEnd: session.pageEnd,
          estimatedMinutes: session.estimatedMinutes,
        };
      }),
    );
  }

  await tx
    .update(studyPlans)
    .set({ unscheduledPages: generation.unscheduledPages, updatedAt: now })
    .where(eq(studyPlans.id, plan.id));
}

export async function saveStudyPlan(input: {
  userId: string;
  courseId: string;
  examDate: string;
  minutesPerDay: number;
  now?: Date;
}): Promise<StudyPlanDetail> {
  const now = input.now ?? new Date();
  validateSettings(input.examDate, input.minutesPerDay, now);
  const db = getDb();

  await db.transaction(async (tx) => {
    await lockUser(tx, input.userId);
    await lockCourse(tx, input.userId, input.courseId);
    const existing = await lockPlan(tx, input.userId, input.courseId);

    let plan: StudyPlan;
    if (existing) {
      // Moving the exam earlier must not leave a custom task on or after it,
      // because those days are outside the planner's horizon.
      const [lateTask] = await tx
        .select({ title: studyPlanSessions.title, date: studyPlanSessions.date })
        .from(studyPlanSessions)
        .where(
          and(
            eq(studyPlanSessions.planId, existing.id),
            eq(studyPlanSessions.kind, "custom"),
            gte(studyPlanSessions.date, dateKey(input.examDate)),
          ),
        )
        .orderBy(asc(studyPlanSessions.date))
        .limit(1);
      if (lateTask) {
        throw new ApiError(
          400,
          `Move or delete “${lateTask.title}” (${dateKey(lateTask.date)}) before choosing that exam date.`,
        );
      }

      const [updated] = await tx
        .update(studyPlans)
        .set({
          examDate: input.examDate,
          minutesPerDay: input.minutesPerDay,
          updatedAt: now,
        })
        .where(eq(studyPlans.id, existing.id))
        .returning();
      if (!updated) throw new ApiError(500, "Could not update the study plan");
      plan = updated;
    } else {
      const [created] = await tx
        .insert(studyPlans)
        .values({
          userId: input.userId,
          courseId: input.courseId,
          examDate: input.examDate,
          minutesPerDay: input.minutesPerDay,
        })
        .returning();
      if (!created) throw new ApiError(500, "Could not create the study plan");
      plan = created;
    }

    await regenerateMaterialSessions(tx, plan, now);
  });

  const detail = await getStudyPlanDetail(input.userId, input.courseId, now);
  if (!detail) throw new ApiError(500, "Could not load the study plan");
  return detail;
}

export async function rebuildStudyPlan(input: {
  userId: string;
  courseId: string;
  now?: Date;
}): Promise<StudyPlanDetail | null> {
  const now = input.now ?? new Date();
  const db = getDb();

  const found = await db.transaction(async (tx) => {
    await lockUser(tx, input.userId);
    await lockCourse(tx, input.userId, input.courseId);
    const plan = await lockPlan(tx, input.userId, input.courseId);
    if (!plan) return false;
    if (daysBetweenDateKeys(todayDateKey(now), dateKey(plan.examDate)) <= 0) {
      throw new ApiError(400, "Update the exam date before rebuilding the plan");
    }
    await regenerateMaterialSessions(tx, plan, now);
    return true;
  });

  if (!found) return null;
  return getStudyPlanDetail(input.userId, input.courseId, now);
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

export async function createCustomTask(input: {
  userId: string;
  courseId: string;
  title: string;
  date: string;
  estimatedMinutes: number;
  now?: Date;
}): Promise<StudyPlanSession> {
  const now = input.now ?? new Date();
  const db = getDb();

  const row = await db.transaction(async (tx) => {
    await lockUser(tx, input.userId);
    await lockCourse(tx, input.userId, input.courseId);
    const plan = await lockPlan(tx, input.userId, input.courseId);
    if (!plan) throw new ApiError(404, "Study plan not found");
    if (daysBetweenDateKeys(todayDateKey(now), dateKey(plan.examDate)) <= 0) {
      throw new ApiError(400, "Update the exam date before adding tasks");
    }
    const dateError = validateTaskDate(input.date, dateKey(plan.examDate), now);
    if (dateError) throw new ApiError(400, dateError);

    const [last] = await tx
      .select({ position: studyPlanSessions.position })
      .from(studyPlanSessions)
      .where(and(eq(studyPlanSessions.planId, plan.id), eq(studyPlanSessions.date, input.date)))
      .orderBy(desc(studyPlanSessions.position))
      .limit(1);

    const [created] = await tx
      .insert(studyPlanSessions)
      .values({
        planId: plan.id,
        kind: "custom",
        date: input.date,
        position: (last?.position ?? -1) + 1,
        title: input.title,
        estimatedMinutes: input.estimatedMinutes,
        updatedAt: now,
      })
      .returning();
    if (!created) throw new ApiError(500, "Could not add the task");
    return created;
  });

  return toStudyPlanSession(row);
}

export async function updateStudyPlanSession(input: {
  userId: string;
  courseId: string;
  sessionId: string;
  title?: string;
  date?: string;
  estimatedMinutes?: number;
  completed?: boolean;
  now?: Date;
}): Promise<StudyPlanSession | null> {
  const now = input.now ?? new Date();
  const db = getDb();

  const row = await db.transaction(async (tx) => {
    await lockUser(tx, input.userId);
    await lockCourse(tx, input.userId, input.courseId);
    const plan = await lockPlan(tx, input.userId, input.courseId);
    if (!plan) return null;

    const [session] = await tx
      .select()
      .from(studyPlanSessions)
      .where(and(eq(studyPlanSessions.id, input.sessionId), eq(studyPlanSessions.planId, plan.id)))
      .limit(1)
      .for("update");
    if (!session) return null;

    const editsContent =
      input.title !== undefined || input.date !== undefined || input.estimatedMinutes !== undefined;
    if (session.kind === "material" && editsContent) {
      throw new ApiError(400, "Generated sessions cannot be edited. Rebuild the plan instead.");
    }

    let position = session.position;
    if (session.kind === "custom" && input.date !== undefined && input.date !== session.date) {
      const dateError = validateTaskDate(input.date, dateKey(plan.examDate), now);
      if (dateError) throw new ApiError(400, dateError);

      const [last] = await tx
        .select({ position: studyPlanSessions.position })
        .from(studyPlanSessions)
        .where(and(eq(studyPlanSessions.planId, plan.id), eq(studyPlanSessions.date, input.date)))
        .orderBy(desc(studyPlanSessions.position))
        .limit(1);
      position = (last?.position ?? -1) + 1;
    }

    const [updated] = await tx
      .update(studyPlanSessions)
      .set({
        title: input.title ?? session.title,
        date: input.date ?? dateKey(session.date),
        position,
        estimatedMinutes: input.estimatedMinutes ?? session.estimatedMinutes,
        completedAt:
          input.completed === undefined ? session.completedAt : input.completed ? now : null,
        updatedAt: now,
      })
      .where(eq(studyPlanSessions.id, session.id))
      .returning();
    if (!updated) throw new ApiError(500, "Could not update the session");
    return updated;
  });

  return row ? toStudyPlanSession(row) : null;
}

export async function deleteCustomTask(input: {
  userId: string;
  courseId: string;
  sessionId: string;
}): Promise<boolean> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockUser(tx, input.userId);
    await lockCourse(tx, input.userId, input.courseId);
    const plan = await lockPlan(tx, input.userId, input.courseId);
    if (!plan) return false;

    const [session] = await tx
      .select({ id: studyPlanSessions.id, kind: studyPlanSessions.kind })
      .from(studyPlanSessions)
      .where(and(eq(studyPlanSessions.id, input.sessionId), eq(studyPlanSessions.planId, plan.id)))
      .limit(1)
      .for("update");
    if (!session) return false;
    if (session.kind !== "custom") {
      throw new ApiError(
        400,
        "Only custom tasks can be deleted. Rebuild the plan to change generated sessions.",
      );
    }

    const deleted = await tx
      .delete(studyPlanSessions)
      .where(eq(studyPlanSessions.id, session.id))
      .returning({ id: studyPlanSessions.id });
    return deleted.length > 0;
  });
}
