import { describe, expect, it } from "vitest";

import { isForeignKeyViolation, isUndefinedColumn } from "./errors";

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

describe("isUndefinedColumn", () => {
  it("matches the PostgreSQL undefined-column code", () => {
    expect(isUndefinedColumn({ code: "42703" })).toBe(true);
  });

  it("unwraps the driver error that Drizzle stores in cause", () => {
    const wrapped = new Error("query failed", { cause: { code: "42703" } });
    expect(isUndefinedColumn(wrapped)).toBe(true);
  });

  it("rejects unrelated and deeply nested errors", () => {
    expect(isUndefinedColumn(new Error("nope"))).toBe(false);
    expect(isUndefinedColumn({ code: "23503" })).toBe(false);
    expect(isUndefinedColumn(null)).toBe(false);

    let nested: unknown = { code: "42703" };
    for (let index = 0; index < 6; index += 1) nested = { cause: nested };
    expect(isUndefinedColumn(nested)).toBe(false);
  });
});
