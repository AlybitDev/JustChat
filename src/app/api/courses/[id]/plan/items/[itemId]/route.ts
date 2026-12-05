import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody, parseUuidParam } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { deleteStudyPlanItem, updateStudyPlanItem } from "@/lib/study/plans";
import { updateStudyPlanItemSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string; itemId: string }>;
};

async function requireCourse(userId: string, rawId: string) {
  const id = parseUuidParam(rawId, "Course not found");
  const course = await getCourse(userId, id);
  if (!course) throw new ApiError(404, "Course not found");
  return course;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId, itemId: rawItemId } = await context.params;
    const course = await requireCourse(user.id, rawId);
    const itemId = parseUuidParam(rawItemId, "Study item not found");
    const input = await parseJsonBody(request, updateStudyPlanItemSchema);

    const item = await updateStudyPlanItem({
      userId: user.id,
      courseId: course.id,
      itemId,
      title: input.title,
      description: input.description,
      chapter: input.chapter,
      date: input.date,
      materialId: input.materialId,
      pageStart: input.pageStart,
      pageEnd: input.pageEnd,
      completed: input.completed,
    });
    if (!item) throw new ApiError(404, "Study item not found");

    return NextResponse.json({ item });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId, itemId: rawItemId } = await context.params;
    const course = await requireCourse(user.id, rawId);
    const itemId = parseUuidParam(rawItemId, "Study item not found");

    const deleted = await deleteStudyPlanItem({
      userId: user.id,
      courseId: course.id,
      itemId,
    });
    if (!deleted) throw new ApiError(404, "Study item not found");

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
