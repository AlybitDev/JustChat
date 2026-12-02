import { describe, expect, it } from "vitest";

import { isForeignKeyViolation } from "./errors";

describe("isForeignKeyViolation", () => {
  it("matches the PostgreSQL foreign-key code", () => {
    expect(isForeignKeyViolation({ code: "23503" })).toBe(true);
  });

  it("matches a specific constraint name", () => {
    expect(
      isForeignKeyViolation(
        { code: "23503", constraint_name: "conversations_course_id_courses_id_fk" },
        "conversations_course_id_courses_id_fk",
      ),
    ).toBe(true);
    expect(
      isForeignKeyViolation(
        { code: "23503", constraint_name: "another_constraint" },
        "conversations_course_id_courses_id_fk",
      ),
    ).toBe(false);
  });

  it("unwraps the driver error that Drizzle stores in cause", () => {
    const wrapped = new Error("query failed", {
      cause: {
        code: "23503",
        constraint_name: "conversations_course_id_courses_id_fk",
      },
    });
    expect(isForeignKeyViolation(wrapped, "conversations_course_id_courses_id_fk")).toBe(true);
  });

  it("rejects unrelated errors", () => {
    expect(isForeignKeyViolation(new Error("nope"))).toBe(false);
    expect(isForeignKeyViolation({ code: "23505" })).toBe(false);
    expect(isForeignKeyViolation(null)).toBe(false);
  });
});
