import { describe, expect, it } from "vitest";

import { summarizeDueReviews } from "@/lib/study/progress";

function row(courseId: string, courseName: string, count: number | string) {
  return { courseId, courseName, count };
}

describe("summarizeDueReviews", () => {
  it("returns an empty summary when nothing is due", () => {
    expect(summarizeDueReviews([])).toEqual({
      total: 0,
      courses: [],
      hiddenCourses: 0,
    });
  });

  it("sums the total across courses and normalizes count strings", () => {
    const summary = summarizeDueReviews([
      row("a", "Algebra", "4"),
      row("b", "Biology", 3),
      row("c", "Chemistry", 2),
    ]);

    expect(summary.total).toBe(9);
    expect(summary.hiddenCourses).toBe(0);
    expect(summary.courses.map((course) => course.count)).toEqual([4, 3, 2]);
  });

  it("ignores zero, negative, and non-finite counts", () => {
    const summary = summarizeDueReviews([
      row("a", "Algebra", 0),
      row("b", "Biology", -2),
      row("c", "Chemistry", "not-a-number"),
      row("d", "Drama", Number.POSITIVE_INFINITY),
      row("e", "Economics", 1),
    ]);

    expect(summary.total).toBe(1);
    expect(summary.courses).toEqual([{ courseId: "e", courseName: "Economics", count: 1 }]);
  });

  it("sorts by due count and then by course name", () => {
    const summary = summarizeDueReviews(
      [
        row("a", "Zoology", 2),
        row("b", "Algebra", 2),
        row("c", "Biology", 5),
        row("d", "Chemistry", 2),
      ],
      10,
    );

    expect(summary.courses.map((course) => course.courseName)).toEqual([
      "Biology",
      "Algebra",
      "Chemistry",
      "Zoology",
    ]);
  });

  it("caps the visible courses and reports the hidden ones", () => {
    const summary = summarizeDueReviews(
      [
        row("a", "Algebra", 5),
        row("b", "Biology", 4),
        row("c", "Chemistry", 3),
        row("d", "Drama", 2),
        row("e", "Economics", 1),
      ],
      2,
    );

    expect(summary.total).toBe(15);
    expect(summary.courses).toHaveLength(2);
    expect(summary.hiddenCourses).toBe(3);
  });

  it("supports a zero-course visible limit", () => {
    const summary = summarizeDueReviews([row("a", "Algebra", 5)], 0);

    expect(summary.total).toBe(5);
    expect(summary.courses).toEqual([]);
    expect(summary.hiddenCourses).toBe(1);
  });

  it("shows every course when the visible limit is not finite", () => {
    const summary = summarizeDueReviews(
      [row("a", "Algebra", 5), row("b", "Biology", 4)],
      Number.POSITIVE_INFINITY,
    );

    expect(summary.courses).toHaveLength(2);
    expect(summary.hiddenCourses).toBe(0);
  });

  it("adds duplicate course rows instead of showing them twice", () => {
    const summary = summarizeDueReviews([row("a", "Algebra", 2), row("a", "Algebra", 3)]);

    expect(summary.total).toBe(5);
    expect(summary.courses).toEqual([{ courseId: "a", courseName: "Algebra", count: 5 }]);
  });
});
