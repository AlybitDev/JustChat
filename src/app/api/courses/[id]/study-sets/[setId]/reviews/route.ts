import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getCourse } from "@/lib/study/courses";
import { recordCardReview } from "@/lib/study/reviews";
import { recordCardReviewSchema, uuidParamSchema } from "@/lib/validators";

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
    if (!setId.success) throw new ApiError(404, "Study set not found");

    const course = await getCourse(user.id, courseId.data);
    if (!course) throw new ApiError(404, "Course not found");

    const input = await parseJsonBody(request, recordCardReviewSchema);
    const review = await recordCardReview({
      userId: user.id,
      courseId: course.id,
      studySetId: setId.data,
      cardId: input.cardId,
      reviewId: input.reviewId,
      rating: input.rating,
    });
    if (!review) throw new ApiError(404, "Card not found");

    return NextResponse.json({ review });
  } catch (error) {
    return handleRouteError(error);
  }
}
