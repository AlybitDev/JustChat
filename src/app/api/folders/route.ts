import { NextResponse } from "next/server";

import { handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { createFolder, toFolderSummary } from "@/lib/study/folders";
import { createFolderSchema } from "@/lib/validators";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = await parseJsonBody(request, createFolderSchema);
    const folder = await createFolder({
      userId: user.id,
      name: input.name,
      scope: input.scope,
    });

    return NextResponse.json({ folder: toFolderSummary(folder) }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
