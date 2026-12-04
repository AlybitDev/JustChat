import { describe, expect, it } from "vitest";

import { hasStorableUnicode } from "./storable-text";

describe("hasStorableUnicode", () => {
  it("accepts ordinary text and valid surrogate pairs", () => {
    expect(hasStorableUnicode("Factor the quadratic")).toBe(true);
    expect(hasStorableUnicode("Grüße, 数学, 😀")).toBe(true);
  });

  it("rejects the null character PostgreSQL cannot store", () => {
    expect(hasStorableUnicode("bad\u0000text")).toBe(false);
  });

  it("rejects lone UTF-16 surrogates", () => {
    expect(hasStorableUnicode("bad\uD800text")).toBe(false);
    expect(hasStorableUnicode("bad\uDC00text")).toBe(false);
  });
});
