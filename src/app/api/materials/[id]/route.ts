import { NextResponse } from "next/server";

import { ApiError, handleRouteError } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { deleteMaterial } from "@/lib/study/materials";
import { deleteStoredMaterial } from "@/lib/storage";
import { uuidParamSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const parsedId = uuidParamSchema.safeParse(rawId);
    if (!parsedId.success) throw new ApiError(404, "Material not found");

    const deleted = await deleteMaterial(user.id, parsedId.data);
    if (!deleted) throw new ApiError(404, "Material not found");

    await deleteStoredMaterial(deleted.storageKey);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
