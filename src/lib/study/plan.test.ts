import { describe, expect, it } from "vitest";

import {
  generateStudyPlan,
  summarizeStudyPlan,
  type StudyPlanMaterialInput,
} from "@/lib/study/plan";
import type { StudyPlanSession } from "@/types/study";

const NOW = new Date("2026-12-05T12:00:00.000Z");

function material(
  id: string,
  pageCount: number,
  createdAt = "2026-12-01T00:00:00.000Z",
  filename = `${id}.pdf`,
): StudyPlanMaterialInput {
  return { id, filename, pageCount, createdAt };
}

function session(
  overrides: Partial<StudyPlanSession> & Pick<StudyPlanSession, "id" | "date">,
): StudyPlanSession {
  return {
    kind: "custom",
    position: 0,
    title: "Task",
    materialId: null,
    materialFilename: null,
    pageStart: null,
    pageEnd: null,
    estimatedMinutes: 30,
    completedAt: null,
    ...overrides,
  };
}

describe("generateStudyPlan", () => {
  it("returns an expired plan when the exam is today or in the past", () => {
    const today = generateStudyPlan({
      now: NOW,
      examDate: "2026-12-05",
      minutesPerDay: 30,
      materials: [material("notes", 10)],
      customTasks: [],
    });
    expect(today.status).toBe("expired");
    expect(today.daysUntilExam).toBe(0);
    expect(today.sessions).toEqual([]);
    expect(today.unscheduledPages).toBe(10);

    const past = generateStudyPlan({
      now: NOW,
      examDate: "2026-12-04",
      minutesPerDay: 30,
      materials: [material("notes", 10)],
      customTasks: [],
    });
    expect(past.status).toBe("expired");
    expect(past.daysUntilExam).toBe(-1);
  });

  it("packs material pages into the day before the exam", () => {
    const plan = generateStudyPlan({
      now: NOW,
      examDate: "2026-12-07",
      minutesPerDay: 30,
      materials: [material("notes", 10)],
      customTasks: [],
    });

    expect(plan.status).toBe("active");
    expect(plan.daysUntilExam).toBe(2);
    expect(plan.sessions).toHaveLength(1);
    expect(plan.sessions[0]).toMatchObject({
      date: "2026-12-05",
      title: "notes.pdf · pp. 1–10",
      pageStart: 1,
      pageEnd: 10,
      estimatedMinutes: 20,
    });
    expect(plan.scheduledPages).toBe(10);
    expect(plan.unscheduledPages).toBe(0);
  });

  it("spreads a long material and reports unscheduled pages", () => {
    const plan = generateStudyPlan({
      now: NOW,
      examDate: "2026-12-10",
      minutesPerDay: 30,
      materials: [material("notes", 100)],
      customTasks: [],
    });

    expect(plan.sessions).toHaveLength(5);
    expect(plan.sessions.map((item) => [item.pageStart, item.pageEnd])).toEqual([
      [1, 15],
      [16, 30],
      [31, 45],
      [46, 60],
      [61, 75],
    ]);
    expect(plan.scheduledPages).toBe(75);
    expect(plan.unscheduledPages).toBe(25);
  });

  it("reserves a custom task's minutes on its date", () => {
    const plan = generateStudyPlan({
      now: NOW,
      examDate: "2026-12-07",
      minutesPerDay: 30,
      materials: [material("notes", 10)],
      customTasks: [{ date: "2026-12-05", estimatedMinutes: 30 }],
    });

    expect(plan.sessions).toHaveLength(1);
    expect(plan.sessions[0]?.date).toBe("2026-12-06");
    expect(plan.sessions[0]?.pageStart).toBe(1);
    expect(plan.sessions[0]?.pageEnd).toBe(10);
  });

  it("uses the remaining budget when a custom task is shorter than the day", () => {
    const plan = generateStudyPlan({
      now: NOW,
      examDate: "2026-12-07",
      minutesPerDay: 30,
      materials: [material("notes", 10)],
      customTasks: [{ date: "2026-12-05", estimatedMinutes: 15 }],
    });

    expect(plan.sessions.map((item) => [item.date, item.pageStart, item.pageEnd])).toEqual([
      ["2026-12-05", 1, 7],
      ["2026-12-06", 8, 10],
    ]);
  });

  it("packs multiple materials in creation order", () => {
    const plan = generateStudyPlan({
      now: NOW,
      examDate: "2026-12-07",
      minutesPerDay: 30,
      materials: [material("second", 5, "2026-12-02T00:00:00.000Z"), material("first", 5)],
      customTasks: [],
    });

    expect(plan.sessions.map((item) => item.materialFilename)).toEqual(["first.pdf", "second.pdf"]);
    expect(plan.sessions.every((item) => item.date === "2026-12-05")).toBe(true);
  });

  it("never schedules more pages than a material contains", () => {
    const plan = generateStudyPlan({
      now: NOW,
      examDate: "2026-12-07",
      minutesPerDay: 30,
      materials: [material("short", 3)],
      customTasks: [],
    });

    expect(plan.sessions).toHaveLength(1);
    expect(plan.sessions[0]).toMatchObject({
      title: "short.pdf · pp. 1–3",
      pageStart: 1,
      pageEnd: 3,
      estimatedMinutes: 6,
    });
    expect(plan.unscheduledPages).toBe(0);
  });

  it("supports a custom-only plan with no materials", () => {
    const plan = generateStudyPlan({
      now: NOW,
      examDate: "2026-12-07",
      minutesPerDay: 30,
      materials: [],
      customTasks: [{ date: "2026-12-05", estimatedMinutes: 30 }],
    });

    expect(plan.status).toBe("active");
    expect(plan.sessions).toEqual([]);
    expect(plan.totalMaterialPages).toBe(0);
    expect(plan.unscheduledPages).toBe(0);
  });

  it("does not reserve material on a day already filled by custom tasks", () => {
    const plan = generateStudyPlan({
      now: NOW,
      examDate: "2026-12-07",
      minutesPerDay: 20,
      materials: [material("notes", 10)],
      customTasks: [
        { date: "2026-12-05", estimatedMinutes: 10 },
        { date: "2026-12-05", estimatedMinutes: 10 },
      ],
    });

    expect(plan.sessions.every((item) => item.date !== "2026-12-05")).toBe(true);
    expect(plan.scheduledPages).toBe(10);
  });

  it("is deterministic for the same inputs", () => {
    const input = {
      now: NOW,
      examDate: "2026-12-09",
      minutesPerDay: 25,
      materials: [material("a", 12), material("b", 8)],
      customTasks: [{ date: "2026-12-06", estimatedMinutes: 10 }],
    };
    expect(generateStudyPlan(input)).toEqual(generateStudyPlan(input));
  });
});

describe("summarizeStudyPlan", () => {
  const minutesPerDay = 30;
  const sessions = [
    session({
      id: "a",
      date: "2026-12-05",
      position: 0,
      kind: "material",
      title: "notes.pdf · pp. 1–5",
      materialId: "material-a",
      materialFilename: "notes.pdf",
      pageStart: 1,
      pageEnd: 5,
      estimatedMinutes: 20,
    }),
    session({
      id: "b",
      date: "2026-12-05",
      position: 1,
      title: "Practice",
      estimatedMinutes: 20,
      completedAt: "2026-12-05T18:00:00.000Z",
    }),
    session({
      id: "c",
      date: "2026-12-06",
      position: 0,
      title: "Revise",
      estimatedMinutes: 10,
    }),
  ];

  it("groups sessions, totals time, and flags over-budget days", () => {
    const summary = summarizeStudyPlan({
      sessions,
      examDate: "2026-12-07",
      minutesPerDay,
      now: NOW,
    });

    expect(summary.status).toBe("active");
    expect(summary.daysUntilExam).toBe(2);
    expect(summary.days).toHaveLength(2);
    expect(summary.today).toMatchObject({
      date: "2026-12-05",
      totalMinutes: 40,
      completedSessions: 1,
      completedMinutes: 20,
      overCapacityMinutes: 10,
    });
    expect(summary.totalSessions).toBe(3);
    expect(summary.completedSessions).toBe(1);
    expect(summary.totalMinutes).toBe(50);
    expect(summary.completedMinutes).toBe(20);
    expect(summary.overCapacityMinutes).toBe(10);
  });

  it("orders sessions inside a day by position", () => {
    const summary = summarizeStudyPlan({
      sessions: [...sessions].reverse(),
      examDate: "2026-12-07",
      minutesPerDay,
      now: NOW,
    });

    expect(summary.days[0]?.sessions.map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("marks an exam that has arrived as expired", () => {
    const summary = summarizeStudyPlan({
      sessions,
      examDate: "2026-12-05",
      minutesPerDay,
      now: NOW,
    });

    expect(summary.status).toBe("expired");
    expect(summary.daysUntilExam).toBe(0);
  });
});
