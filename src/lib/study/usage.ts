import "server-only";

import { and, count, eq, gte, sql } from "drizzle-orm";

import { ApiError } from "@/lib/api";
import { getDb } from "@/lib/db";
import { usageEvents, users } from "@/lib/db/schema";

const GENERATION_LOCK_KEY = "justchat-generation-usage";

export function startOfUtcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
}

/**
 * Reserve one generation before the provider call. The deployment advisory
 * lock serializes cap checks across users, and the user row lock serializes
 * the same user's concurrent requests. The event is inserted as `pending` so
 * a failure still counts against the quota and can be marked afterwards.
 */
export async function reserveGeneration(input: {
  userId: string;
  courseId: string;
  modelId: string;
  kind: "flashcard_generation" | "quiz_generation" | "plan_generation";
  perUserPerDay: number;
  perDeploymentPerDay: number;
}): Promise<string> {
  const db = getDb();
  const since = startOfUtcDay();

  return db.transaction(async (tx) => {
    // Serialize deployment-wide cap checks for this transaction.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${GENERATION_LOCK_KEY}))`);

    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, input.userId))
      .limit(1)
      .for("no key update");

    const [userUsage] = await tx
      .select({ value: count() })
      .from(usageEvents)
      .where(and(eq(usageEvents.userId, input.userId), gte(usageEvents.createdAt, since)));
    if (Number(userUsage?.value ?? 0) >= input.perUserPerDay) {
      throw new ApiError(
        429,
        `The daily generation limit is ${input.perUserPerDay}. Try again tomorrow.`,
      );
    }

    const [deploymentUsage] = await tx
      .select({ value: count() })
      .from(usageEvents)
      .where(gte(usageEvents.createdAt, since));
    if (Number(deploymentUsage?.value ?? 0) >= input.perDeploymentPerDay) {
      throw new ApiError(
        429,
        "The deployment has reached its daily generation limit. Try again tomorrow.",
      );
    }

    const [event] = await tx
      .insert(usageEvents)
      .values({
        userId: input.userId,
        courseId: input.courseId,
        modelId: input.modelId,
        kind: input.kind,
        status: "pending",
      })
      .returning({ id: usageEvents.id });
    if (!event) throw new Error("Could not reserve a generation");

    return event.id;
  });
}

/**
 * Mark a reserved generation that has no study set to attach (a plan batch) as
 * succeeded. Study-set generation marks its own event inside the set insert so
 * the set and the usage row commit together.
 */
export async function completeGeneration(
  eventId: string,
  inputTokens: number | null,
  outputTokens: number | null,
): Promise<void> {
  const db = getDb();
  await db
    .update(usageEvents)
    .set({ status: "succeeded", inputTokens, outputTokens })
    .where(and(eq(usageEvents.id, eventId), eq(usageEvents.status, "pending")));
}

export async function failGeneration(eventId: string): Promise<void> {
  const db = getDb();
  await db
    .update(usageEvents)
    .set({ status: "failed" })
    .where(and(eq(usageEvents.id, eventId), eq(usageEvents.status, "pending")));
}
