import { describe, expect, it, vi } from "vitest";

import { handleRouteError } from "./api";

describe("handleRouteError", () => {
  it("returns an actionable 503 when the schema is behind", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = handleRouteError(
        Object.assign(new Error("column math_steps does not exist"), { code: "42703" }),
      );

      expect(response.status).toBe(503);
      await expect(response.json()).resolves.toEqual({
        error: "The database schema is out of date. Run pnpm db:migrate and restart the app.",
      });
      expect(consoleError).toHaveBeenCalledWith("[api] database schema is out of date");
    } finally {
      consoleError.mockRestore();
    }
  });

  it("unwraps a Drizzle cause when reporting a stale schema", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = handleRouteError(new Error("query failed", { cause: { code: "42703" } }));

      expect(response.status).toBe(503);
    } finally {
      consoleError.mockRestore();
    }
  });

  it("keeps the generic 500 for unrelated failures", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = handleRouteError(new Error("boom"));

      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({ error: "Something went wrong" });
    } finally {
      consoleError.mockRestore();
    }
  });
});
