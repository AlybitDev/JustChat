import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseUuidParam } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { rebuildStudyPlan } from "@/lib/study/plans";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseUuidParam(rawId, "Course not found");
    const course = await getCourse(user.id, id);
    if (!course) throw new ApiError(404, "Course not found");

    const plan = await rebuildStudyPlan({ userId: user.id, courseId: course.id });
    if (!plan) throw new ApiError(404, "Study plan not found");

    return NextResponse.json({ plan });
  } catch (error) {
    return handleRouteError(error);
  }
}
