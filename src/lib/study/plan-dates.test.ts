import { describe, expect, it } from "vitest";

import {
  addDaysToDateKey,
  daysBetweenDateKeys,
  formatStudyPlanDate,
  isDateKey,
  studyPlanDateLimits,
  todayDateKey,
  validateExamDate,
  validatePlanItemDate,
} from "@/lib/study/plan-dates";

describe("study plan date keys", () => {
  it("accepts only real calendar dates", () => {
    expect(isDateKey("2026-12-05")).toBe(true);
    expect(isDateKey("2028-02-29")).toBe(true);
    expect(isDateKey("2026-02-29")).toBe(false);
    expect(isDateKey("2026-02-31")).toBe(false);
    expect(isDateKey("2026-13-01")).toBe(false);
    expect(isDateKey("2026-1-01")).toBe(false);
    expect(isDateKey("")).toBe(false);
  });

  it("adds days across month, year, and leap-day boundaries", () => {
    expect(addDaysToDateKey("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDaysToDateKey("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDaysToDateKey("2028-02-29", 1)).toBe("2028-03-01");
    expect(addDaysToDateKey("2026-01-01", -1)).toBe("2025-12-31");
  });

  it("counts whole days in both directions", () => {
    expect(daysBetweenDateKeys("2026-12-05", "2026-12-05")).toBe(0);
    expect(daysBetweenDateKeys("2026-12-05", "2026-12-20")).toBe(15);
    expect(daysBetweenDateKeys("2026-12-20", "2026-12-05")).toBe(-15);
  });

  it("uses UTC for the current day", () => {
    expect(todayDateKey(new Date("2026-12-05T23:59:59.000Z"))).toBe("2026-12-05");
    expect(todayDateKey(new Date("2026-12-06T00:00:00.000Z"))).toBe("2026-12-06");
  });

  it("formats a calendar date without changing the day", () => {
    expect(formatStudyPlanDate("2026-12-05")).toBe("Sat, Dec 5");
  });
});

describe("study plan date validation", () => {
  const now = new Date("2026-12-05T12:00:00.000Z");

  it("requires a future exam within the one-year horizon", () => {
    expect(validateExamDate("2026-12-05", now)).toBe("Choose an exam date in the future");
    expect(validateExamDate("2026-12-04", now)).toBe("Choose an exam date in the future");
    expect(validateExamDate("2026-12-06", now)).toBeNull();
    expect(validateExamDate("2027-12-05", now)).toBeNull();
    expect(validateExamDate("2027-12-06", now)).toBe("Choose an exam date within the next year");
  });

  it("keeps study items between today and the day before the exam", () => {
    const examDate = "2026-12-20";
    expect(validatePlanItemDate("2026-12-04", examDate, now)).toBe(
      "Choose today or a later study date",
    );
    expect(validatePlanItemDate("2026-12-05", examDate, now)).toBeNull();
    expect(validatePlanItemDate("2026-12-19", examDate, now)).toBeNull();
    expect(validatePlanItemDate("2026-12-20", examDate, now)).toBe(
      "Choose a study date before the exam",
    );
  });

  it("returns inclusive date limits for the setup form", () => {
    expect(studyPlanDateLimits(now)).toEqual({
      min: "2026-12-06",
      max: "2027-12-05",
    });
  });
});
