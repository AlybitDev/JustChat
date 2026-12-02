import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { deleteCourse, toCourseSummary, updateCourse } from "@/lib/study/courses";
import { getFolder } from "@/lib/study/folders";
import { updateCourseSchema, uuidParamSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseCourseId(rawId: string) {
  const parsed = uuidParamSchema.safeParse(rawId);
  if (!parsed.success) throw new ApiError(404, "Course not found");
  return parsed.data;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseCourseId(rawId);
    const input = await parseJsonBody(request, updateCourseSchema);
    if (input.folderId) {
      const folder = await getFolder(user.id, input.folderId);
      if (!folder) throw new ApiError(404, "Folder not found");
      if (folder.scope !== "course") throw new ApiError(400, "That folder is for chats");
    }
    const course = await updateCourse(user.id, id, input);
    if (!course) throw new ApiError(404, "Course not found");

    return NextResponse.json({ course: toCourseSummary(course) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseCourseId(rawId);
    const deleted = await deleteCourse(user.id, id);
    if (!deleted) throw new ApiError(404, "Course not found");

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
