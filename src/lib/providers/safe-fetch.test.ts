import { describe, expect, it } from "vitest";

import { formatLookupResult } from "./safe-fetch";

const addresses = [
  { address: "203.0.113.10", family: 4 },
  { address: "203.0.113.11", family: 4 },
];

describe("provider lookup formatting", () => {
  it("returns a single address when all mode is off", () => {
    expect(formatLookupResult(addresses, false)).toEqual({
      address: "203.0.113.10",
      family: 4,
    });
  });

  it("returns the full address list when all mode is on", () => {
    expect(formatLookupResult(addresses, true)).toEqual({ addresses });
  });
});
