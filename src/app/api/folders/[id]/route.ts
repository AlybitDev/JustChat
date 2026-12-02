import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { deleteFolder, toFolderSummary, updateFolder } from "@/lib/study/folders";
import { updateFolderSchema, uuidParamSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseFolderId(rawId: string) {
  const parsed = uuidParamSchema.safeParse(rawId);
  if (!parsed.success) throw new ApiError(404, "Folder not found");
  return parsed.data;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseFolderId(rawId);
    const input = await parseJsonBody(request, updateFolderSchema);
    const folder = await updateFolder(user.id, id, input);
    if (!folder) throw new ApiError(404, "Folder not found");

    return NextResponse.json({ folder: toFolderSummary(folder) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseFolderId(rawId);
    const deleted = await deleteFolder(user.id, id);
    if (!deleted) throw new ApiError(404, "Folder not found");

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
