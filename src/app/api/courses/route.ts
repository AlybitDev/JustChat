import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { createCourse, toCourseSummary } from "@/lib/study/courses";
import { getFolder } from "@/lib/study/folders";
import { createCourseSchema } from "@/lib/validators";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = await parseJsonBody(request, createCourseSchema);
    if (input.folderId) {
      const folder = await getFolder(user.id, input.folderId);
      if (!folder) throw new ApiError(404, "Folder not found");
      if (folder.scope !== "course") throw new ApiError(400, "That folder is for chats");
    }
    const course = await createCourse({
      userId: user.id,
      name: input.name,
      description: input.description,
      folderId: input.folderId ?? null,
    });

    return NextResponse.json({ course: toCourseSummary(course) }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
