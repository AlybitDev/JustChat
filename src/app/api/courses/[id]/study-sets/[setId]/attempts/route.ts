import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { createQuizAttempt } from "@/lib/study/quiz-attempts";
import { createQuizAttemptSchema, uuidParamSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string; setId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawCourseId, setId: rawSetId } = await context.params;

    const courseId = uuidParamSchema.safeParse(rawCourseId);
    if (!courseId.success) throw new ApiError(404, "Course not found");
    const setId = uuidParamSchema.safeParse(rawSetId);
    if (!setId.success) throw new ApiError(404, "Quiz not found");

    const course = await getCourse(user.id, courseId.data);
    if (!course) throw new ApiError(404, "Course not found");

    const input = await parseJsonBody(request, createQuizAttemptSchema);
    const created = await createQuizAttempt({
      userId: user.id,
      courseId: course.id,
      studySetId: setId.data,
      attemptId: input.attemptId,
      answers: input.answers,
    });
    if (!created) throw new ApiError(404, "Quiz not found");

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
