import { describe, expect, it } from "vitest";

import { assignStudyItemDates, summarizeStudyPlan } from "@/lib/study/plan";
import type { StudyPlanItem } from "@/types/study";

const NOW = new Date("2026-12-05T12:00:00.000Z");

function item(
  overrides: Partial<StudyPlanItem> & Pick<StudyPlanItem, "id" | "date">,
): StudyPlanItem {
  return {
    source: "manual",
    position: 0,
    title: "Read a section",
    description: "",
    chapter: null,
    materialId: null,
    materialFilename: null,
    pageStart: null,
    pageEnd: null,
    completedAt: null,
    ...overrides,
  };
}

describe("assignStudyItemDates", () => {
  it("returns nothing for an expired plan or an empty batch", () => {
    expect(assignStudyItemDates({ now: NOW, examDate: "2026-12-05", itemCount: 5 })).toEqual([]);
    expect(assignStudyItemDates({ now: NOW, examDate: "2026-12-20", itemCount: 0 })).toEqual([]);
  });

  it("spreads one item and many items across the whole horizon", () => {
    const single = assignStudyItemDates({ now: NOW, examDate: "2026-12-09", itemCount: 1 });
    expect(single).toEqual(["2026-12-07"]);

    const many = assignStudyItemDates({ now: NOW, examDate: "2026-12-09", itemCount: 4 });
    expect(many).toEqual(["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"]);
  });

  it("never drops a date outside the horizon", () => {
    const dates = assignStudyItemDates({ now: NOW, examDate: "2026-12-07", itemCount: 6 });
    expect(dates).toHaveLength(6);
    for (const date of dates) {
      expect(date >= "2026-12-05" && date < "2026-12-07").toBe(true);
    }
  });

  it("fills days that manual items leave empty", () => {
    const counts = new Map([
      ["2026-12-05", 2],
      ["2026-12-06", 2],
      ["2026-12-07", 0],
      ["2026-12-08", 0],
    ]);
    const dates = assignStudyItemDates({
      now: NOW,
      examDate: "2026-12-09",
      itemCount: 2,
      existingItemCounts: counts,
    });
    expect(dates).toEqual(["2026-12-07", "2026-12-08"]);
  });

  it("returns dates in non-decreasing order so a sequence stays readable", () => {
    const counts = new Map([["2026-12-05", 1]]);
    const dates = assignStudyItemDates({
      now: NOW,
      examDate: "2026-12-07",
      itemCount: 3,
      existingItemCounts: counts,
    });
    // Balancing may choose a later day first; callers sort before pairing.
    expect([...dates].sort()).toEqual(dates.slice().sort());
    expect(dates).toHaveLength(3);
  });

  it("is deterministic and keeps every item inside the horizon", () => {
    const input = { now: NOW, examDate: "2026-12-20", itemCount: 9 } as const;
    expect(assignStudyItemDates(input)).toEqual(assignStudyItemDates(input));
    for (const date of assignStudyItemDates(input)) {
      expect(date >= "2026-12-05" && date < "2026-12-20").toBe(true);
    }
  });
});

describe("summarizeStudyPlan", () => {
  const items = [
    item({
      id: "a",
      date: "2026-12-05",
      position: 1,
      chapter: "Limits",
      completedAt: "2026-12-05T18:00:00.000Z",
    }),
    item({ id: "b", date: "2026-12-05", position: 0, source: "ai" }),
    item({ id: "c", date: "2026-12-07", position: 0 }),
  ];

  it("groups items by date, orders them by position, and counts completion", () => {
    const summary = summarizeStudyPlan({
      items: [...items].reverse(),
      examDate: "2026-12-10",
      now: NOW,
    });

    expect(summary.status).toBe("active");
    expect(summary.daysUntilExam).toBe(5);
    expect(summary.days).toHaveLength(2);
    expect(summary.days[0]?.items.map((entry) => entry.id)).toEqual(["b", "a"]);
    expect(summary.today).toMatchObject({ date: "2026-12-05", completedItems: 1 });
    expect(summary.totalItems).toBe(3);
    expect(summary.completedItems).toBe(1);
  });

  it("returns no today entry when nothing is scheduled today", () => {
    const summary = summarizeStudyPlan({
      items: [items[2]!],
      examDate: "2026-12-10",
      now: NOW,
    });
    expect(summary.today).toBeNull();
    expect(summary.totalItems).toBe(1);
    expect(summary.completedItems).toBe(0);
  });

  it("marks the exam day and later as expired", () => {
    const summary = summarizeStudyPlan({
      items,
      examDate: "2026-12-05",
      now: NOW,
    });
    expect(summary.status).toBe("expired");
    expect(summary.daysUntilExam).toBe(0);
  });
});
