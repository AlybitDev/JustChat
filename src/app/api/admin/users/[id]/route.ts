import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { listUsersForAdmin } from "@/lib/admin/queries";
import { ApiError, handleRouteError, parseJsonBody, parseUuidParam } from "@/lib/api";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { models, users } from "@/lib/db/schema";
import { userUpdateSchema } from "@/lib/validators";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json({ users: await listUsersForAdmin() });
  } catch (error) {
    return handleRouteError(error);
  }
}

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireAdmin();
    const { id: rawId } = await context.params;
    const id = parseUuidParam(rawId, "User not found");
    const input = await parseJsonBody(request, userUpdateSchema);
    const db = getDb();

    if (input.defaultModelId) {
      const [model] = await db
        .select({ id: models.id })
        .from(models)
        .where(eq(models.id, input.defaultModelId))
        .limit(1);
      if (!model) throw new ApiError(400, "Choose a valid default model");
    }

    await db.transaction(async (tx) => {
      // Lock admin rows in a fixed order so concurrent demotions cannot both
      // observe another admin and then remove the last one.
      const admins = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, "admin"))
        .orderBy(asc(users.id))
        .for("update");

      const [target] = await tx.select().from(users).where(eq(users.id, id)).limit(1).for("update");

      if (!target) throw new ApiError(404, "User not found");

      if (target.role === "admin" && input.role === "user" && admins.length <= 1) {
        throw new ApiError(400, "You cannot demote the last admin");
      }

      await tx
        .update(users)
        .set({
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.defaultModelId !== undefined ? { defaultModelId: input.defaultModelId } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, target.id));
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
