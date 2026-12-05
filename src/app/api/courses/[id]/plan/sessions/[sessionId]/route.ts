import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody, parseUuidParam } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { deleteCustomTask, updateStudyPlanSession } from "@/lib/study/plans";
import { updateStudyPlanSessionSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string; sessionId: string }>;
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
    const { id: rawId, sessionId: rawSessionId } = await context.params;
    const course = await requireCourse(user.id, rawId);
    const sessionId = parseUuidParam(rawSessionId, "Session not found");
    const input = await parseJsonBody(request, updateStudyPlanSessionSchema);

    const session = await updateStudyPlanSession({
      userId: user.id,
      courseId: course.id,
      sessionId,
      title: input.title,
      date: input.date,
      estimatedMinutes: input.estimatedMinutes,
      completed: input.completed,
    });
    if (!session) throw new ApiError(404, "Session not found");

    return NextResponse.json({ session });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId, sessionId: rawSessionId } = await context.params;
    const course = await requireCourse(user.id, rawId);
    const sessionId = parseUuidParam(rawSessionId, "Session not found");

    const deleted = await deleteCustomTask({
      userId: user.id,
      courseId: course.id,
      sessionId,
    });
    if (!deleted) throw new ApiError(404, "Session not found");

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
