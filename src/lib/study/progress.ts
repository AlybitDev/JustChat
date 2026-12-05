export type DueCourseRow = {
  courseId: string;
  courseName: string;
  count: number | string;
};

export type CourseDueCount = {
  courseId: string;
  courseName: string;
  count: number;
};

export type DueReviewSummary = {
  total: number;
  courses: CourseDueCount[];
  hiddenCourses: number;
};

const DEFAULT_VISIBLE_COURSES = 3;

/**
 * Turn grouped due-card rows into the dashboard summary. The query already
 * scopes rows to the authenticated user; this helper only normalizes counts
 * and picks a stable order so the dashboard does not depend on row order.
 */
export function summarizeDueReviews(
  rows: ReadonlyArray<DueCourseRow>,
  visibleCourses: number = DEFAULT_VISIBLE_COURSES,
): DueReviewSummary {
  const byCourse = new Map<string, CourseDueCount>();

  for (const row of rows) {
    const count = Number(row.count);
    if (!Number.isFinite(count) || count <= 0) continue;

    const existing = byCourse.get(row.courseId);
    byCourse.set(row.courseId, {
      courseId: row.courseId,
      courseName: row.courseName,
      count: (existing?.count ?? 0) + count,
    });
  }

  const sorted = [...byCourse.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.courseName !== b.courseName) return a.courseName < b.courseName ? -1 : 1;
    if (a.courseId === b.courseId) return 0;
    return a.courseId < b.courseId ? -1 : 1;
  });

  const limit = Number.isFinite(visibleCourses)
    ? Math.max(0, Math.floor(visibleCourses))
    : sorted.length;
  const courses = sorted.slice(0, limit);
  const total = sorted.reduce((sum, row) => sum + row.count, 0);

  return {
    total,
    courses,
    hiddenCourses: sorted.length - courses.length,
  };
}
