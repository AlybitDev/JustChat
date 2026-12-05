import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody, parseUuidParam } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { createStudyPlanItem } from "@/lib/study/plans";
import { createStudyPlanItemSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseUuidParam(rawId, "Course not found");
    const course = await getCourse(user.id, id);
    if (!course) throw new ApiError(404, "Course not found");

    const input = await parseJsonBody(request, createStudyPlanItemSchema);
    const item = await createStudyPlanItem({
      userId: user.id,
      courseId: course.id,
      title: input.title,
      description: input.description,
      chapter: input.chapter,
      date: input.date,
      materialId: input.materialId,
      pageStart: input.pageStart,
      pageEnd: input.pageEnd,
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
