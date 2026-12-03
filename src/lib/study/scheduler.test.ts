import { describe, expect, it } from "vitest";

import { AGAIN_INTERVAL_DAYS, MAX_INTERVAL_DAYS, isCardDue, scheduleReview } from "./scheduler";

const now = new Date("2026-03-01T12:00:00.000Z");
const dayMs = 24 * 60 * 60 * 1000;

describe("scheduleReview", () => {
  it("gives a new card short and long intervals by rating", () => {
    expect(scheduleReview(null, "again", now)).toEqual({
      intervalDays: AGAIN_INTERVAL_DAYS,
      ease: 2.3,
      dueAt: new Date(now.getTime() + AGAIN_INTERVAL_DAYS * dayMs),
    });
    expect(scheduleReview(null, "hard", now)).toMatchObject({
      intervalDays: 1,
      ease: 2.35,
      dueAt: new Date(now.getTime() + dayMs),
    });
    expect(scheduleReview(null, "good", now)).toMatchObject({
      intervalDays: 1,
      ease: 2.5,
      dueAt: new Date(now.getTime() + dayMs),
    });
    expect(scheduleReview(null, "easy", now)).toMatchObject({
      intervalDays: 4,
      ease: 2.65,
      dueAt: new Date(now.getTime() + 4 * dayMs),
    });
  });

  it("grows a reviewed interval by rating", () => {
    const previous = { intervalDays: 10, ease: 2.5 };

    expect(scheduleReview(previous, "again", now)).toMatchObject({
      intervalDays: AGAIN_INTERVAL_DAYS,
      ease: 2.3,
    });
    expect(scheduleReview(previous, "hard", now)).toMatchObject({
      intervalDays: 12,
      ease: 2.35,
    });
    expect(scheduleReview(previous, "good", now)).toMatchObject({
      intervalDays: 25,
      ease: 2.5,
    });
    expect(scheduleReview(previous, "easy", now)).toMatchObject({
      intervalDays: 32.5,
      ease: 2.65,
    });
  });

  it("treats a learning interval as a new card on the next success", () => {
    const learning = scheduleReview(null, "again", now);

    expect(scheduleReview(learning, "good", now)).toMatchObject({
      intervalDays: 1,
      ease: 2.3,
    });
  });

  it("clamps ease to the supported range", () => {
    expect(scheduleReview({ intervalDays: 10, ease: 1.3 }, "again", now).ease).toBe(1.3);
    expect(scheduleReview({ intervalDays: 10, ease: 2.8 }, "easy", now).ease).toBe(2.8);
    expect(scheduleReview({ intervalDays: 10, ease: 1.3 }, "hard", now).ease).toBe(1.3);
  });

  it("caps long intervals", () => {
    expect(scheduleReview({ intervalDays: 200, ease: 2.8 }, "good", now).intervalDays).toBe(
      MAX_INTERVAL_DAYS,
    );
    expect(scheduleReview({ intervalDays: 200, ease: 2.8 }, "easy", now).intervalDays).toBe(
      MAX_INTERVAL_DAYS,
    );
  });

  it("uses the supplied clock rather than the current time", () => {
    const later = new Date("2026-04-01T00:00:00.000Z");
    expect(scheduleReview(null, "good", later).dueAt.toISOString()).toBe(
      "2026-04-02T00:00:00.000Z",
    );
  });
});

describe("isCardDue", () => {
  it("treats new cards as due", () => {
    expect(isCardDue(null, now)).toBe(true);
  });

  it("compares the due date with the current time", () => {
    expect(isCardDue(new Date(now.getTime() - 1), now)).toBe(true);
    expect(isCardDue(now, now)).toBe(true);
    expect(isCardDue(new Date(now.getTime() + 1), now)).toBe(false);
  });

  it("accepts ISO date strings", () => {
    expect(isCardDue("2026-02-28T12:00:00.000Z", now)).toBe(true);
    expect(isCardDue("2026-03-02T12:00:00.000Z", now)).toBe(false);
  });
});
