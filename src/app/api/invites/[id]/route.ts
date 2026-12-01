import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseUuidParam } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { invites } from "@/lib/db/schema";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseUuidParam(rawId, "Invite not found");
    const db = getDb();
    const [invite] = await db.select().from(invites).where(eq(invites.id, id)).limit(1);

    if (!invite) throw new ApiError(404, "Invite not found");
    if (invite.createdBy !== user.id && user.role !== "admin") {
      throw new ApiError(403, "You cannot revoke this invite");
    }

    await db.delete(invites).where(eq(invites.id, invite.id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
