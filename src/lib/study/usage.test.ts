import { describe, expect, it } from "vitest";

import { startOfUtcDay } from "./usage";

describe("startOfUtcDay", () => {
  it("returns midnight UTC for the same day", () => {
    const start = startOfUtcDay(new Date("2026-03-14T23:59:59.999Z"));
    expect(start.toISOString()).toBe("2026-03-14T00:00:00.000Z");
  });

  it("uses UTC rather than local time", () => {
    const start = startOfUtcDay(new Date("2026-01-01T00:15:00.000Z"));
    expect(start.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });
});
