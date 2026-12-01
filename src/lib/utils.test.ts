import { describe, expect, it } from "vitest";

import { formatTokens, truncate } from "./utils";

describe("formatting helpers", () => {
  it("formats token counts compactly", () => {
    expect(formatTokens(0)).toBe("0");
    expect(formatTokens(999)).toBe("999");
    expect(formatTokens(1200)).toBe("1.2k");
    expect(formatTokens(12_400)).toBe("12k");
    expect(formatTokens(1_200_000)).toBe("1.2m");
  });

  it("truncates on a word boundary", () => {
    expect(truncate("hello world", 20)).toBe("hello world");
    expect(truncate("hello world", 8)).toBe("hello…");
  });
});
