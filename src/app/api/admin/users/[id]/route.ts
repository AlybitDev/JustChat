import { eq, ne, and } from "drizzle-orm";
import { NextResponse } from "next/server";

import { listUsersForAdmin } from "@/lib/admin/queries";
import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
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
    const admin = await requireAdmin();
    const { id } = await context.params;
    const input = await parseJsonBody(request, userUpdateSchema);
    const db = getDb();

    const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!target) throw new ApiError(404, "User not found");

    if (target.role === "admin" && input.role === "user") {
      if (target.id === admin.id) {
        const [otherAdmins] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.role, "admin"), ne(users.id, target.id)))
          .limit(1);
        if (!otherAdmins) throw new ApiError(400, "You cannot demote the last admin");
      } else {
        const [otherAdmins] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.role, "admin"), ne(users.id, target.id)))
          .limit(1);
        if (!otherAdmins) throw new ApiError(400, "You cannot demote the last admin");
      }
    }

    if (input.defaultModelId) {
      const [model] = await db
        .select({ id: models.id })
        .from(models)
        .where(eq(models.id, input.defaultModelId))
        .limit(1);
      if (!model) throw new ApiError(400, "Choose a valid default model");
    }

    await db
      .update(users)
      .set({
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.defaultModelId !== undefined ? { defaultModelId: input.defaultModelId } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, target.id));

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
