import { NextResponse } from "next/server";

import { handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { createCourse, toCourseSummary } from "@/lib/study/courses";
import { createCourseSchema } from "@/lib/validators";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = await parseJsonBody(request, createCourseSchema);
    const course = await createCourse({
      userId: user.id,
      name: input.name,
      description: input.description,
    });

    return NextResponse.json({ course: toCourseSummary(course) }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
