import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody, parseUuidParam } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { deleteStudyPlan, saveStudyPlan } from "@/lib/study/plans";
import { studyPlanSettingsSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function requireCourse(userId: string, rawId: string) {
  const id = parseUuidParam(rawId, "Course not found");
  const course = await getCourse(userId, id);
  if (!course) throw new ApiError(404, "Course not found");
  return course;
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const course = await requireCourse(user.id, rawId);
    const input = await parseJsonBody(request, studyPlanSettingsSchema);
    const plan = await saveStudyPlan({
      userId: user.id,
      courseId: course.id,
      examDate: input.examDate,
      minutesPerDay: input.minutesPerDay,
    });

    return NextResponse.json({ plan });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const course = await requireCourse(user.id, rawId);
    const deleted = await deleteStudyPlan(user.id, course.id);
    if (!deleted) throw new ApiError(404, "Study plan not found");

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
