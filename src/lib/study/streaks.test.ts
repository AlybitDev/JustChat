import { describe, expect, it } from "vitest";

import {
  buildSevenDayActivity,
  calculateCurrentStreak,
  summarizeReviewActivity,
  utcDayKey,
} from "./streaks";

const now = new Date("2026-03-10T12:30:00.000Z");

describe("utcDayKey", () => {
  it("uses the UTC day, not the server-local day", () => {
    expect(utcDayKey(new Date("2026-03-10T00:00:00.000Z"))).toBe("2026-03-10");
    expect(utcDayKey(new Date("2026-03-10T23:59:59.999Z"))).toBe("2026-03-10");
    expect(utcDayKey(new Date("2026-03-11T00:00:00.000Z"))).toBe("2026-03-11");
  });
});

describe("calculateCurrentStreak", () => {
  it("returns zero when there is no activity", () => {
    expect(calculateCurrentStreak([], now)).toBe(0);
  });

  it("counts a streak ending today and counts a day once", () => {
    expect(
      calculateCurrentStreak(["2026-03-10", "2026-03-10", "2026-03-09", "2026-03-08"], now),
    ).toBe(3);
  });

  it("keeps the streak alive when the last review was yesterday", () => {
    expect(calculateCurrentStreak(["2026-03-09", "2026-03-08"], now)).toBe(2);
  });

  it("breaks the streak after a missed day", () => {
    expect(calculateCurrentStreak(["2026-03-10", "2026-03-08", "2026-03-07"], now)).toBe(1);
    expect(calculateCurrentStreak(["2026-03-08", "2026-03-07"], now)).toBe(0);
  });

  it("crosses month and year boundaries", () => {
    expect(
      calculateCurrentStreak(
        ["2025-12-31", "2026-01-01", "2026-01-02"],
        new Date("2026-01-02T08:00:00.000Z"),
      ),
    ).toBe(3);
  });
});

describe("buildSevenDayActivity", () => {
  it("fills missing days with zero oldest to newest", () => {
    const days = buildSevenDayActivity(
      new Map([
        ["2026-03-10", 4],
        ["2026-03-08", 2],
      ]),
      now,
    );

    expect(days.map((day) => day.date)).toEqual([
      "2026-03-04",
      "2026-03-05",
      "2026-03-06",
      "2026-03-07",
      "2026-03-08",
      "2026-03-09",
      "2026-03-10",
    ]);
    expect(days.map((day) => day.count)).toEqual([0, 0, 0, 0, 2, 0, 4]);
  });

  it("turns invalid counts into zero", () => {
    const days = buildSevenDayActivity(new Map([["2026-03-10", Number.NaN]]), now);
    expect(days.at(-1)?.count).toBe(0);
  });
});

describe("summarizeReviewActivity", () => {
  it("combines the seven-day window with the full streak", () => {
    const summary = summarizeReviewActivity(
      [
        { day: "2026-03-10", count: 3 },
        { day: "2026-03-09", count: 1 },
        { day: "2026-03-06", count: 2 },
        { day: "2026-03-01", count: 5 },
      ],
      now,
    );

    expect(summary.currentStreak).toBe(2);
    expect(summary.reviewsLast7Days).toBe(6);
    expect(summary.activeDays).toBe(3);
    expect(summary.days.at(-1)).toEqual({ date: "2026-03-10", count: 3 });
  });

  it("ignores invalid or non-positive counts", () => {
    const summary = summarizeReviewActivity(
      [
        { day: "2026-03-10", count: Number.NaN },
        { day: "2026-03-09", count: 0 },
      ],
      now,
    );

    expect(summary.currentStreak).toBe(0);
    expect(summary.reviewsLast7Days).toBe(0);
  });
});
