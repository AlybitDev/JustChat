import { describe, expect, it } from "vitest";

import {
  estimatePartsTokens,
  estimateTextTokens,
  getContextLimit,
  selectContextMessages,
} from "./tokens";

describe("token estimates", () => {
  it("estimates text at roughly four characters per token", () => {
    expect(estimateTextTokens("")).toBe(0);
    expect(estimateTextTokens("a".repeat(400))).toBe(100);
  });

  it("counts image parts when requested", () => {
    expect(estimatePartsTokens([{ type: "text", text: "hello" }])).toBe(2);
    expect(estimatePartsTokens([{ type: "image" }])).toBe(1200);
    expect(estimatePartsTokens([{ type: "image" }], false)).toBe(0);
  });

  it("caps the context by the model window and output reserve", () => {
    expect(
      getContextLimit({
        maxContextTokens: 100_000,
        modelContextWindow: 20_000,
        maxOutputTokens: 4_000,
      }),
    ).toBe(15_744);

    expect(
      getContextLimit({
        maxContextTokens: 8_000,
        modelContextWindow: 200_000,
        maxOutputTokens: 8_000,
      }),
    ).toBe(7_744);
  });
});

describe("context selection", () => {
  const messages = [
    { id: "1", role: "user" as const, tokens: 100 },
    { id: "2", role: "assistant" as const, tokens: 100 },
    { id: "3", role: "user" as const, tokens: 100 },
    { id: "4", role: "assistant" as const, tokens: 100 },
    { id: "5", role: "user" as const, tokens: 100 },
  ];

  it("keeps everything under the limit", () => {
    const result = selectContextMessages(messages, 1000);
    expect(result.trimmed).toBe(false);
    expect(result.selected).toHaveLength(5);
  });

  it("drops oldest messages and leading assistant messages", () => {
    const result = selectContextMessages(messages, 350);
    expect(result.trimmed).toBe(true);
    expect(result.selected.map((message) => message.id)).toEqual(["3", "4", "5"]);
  });

  it("always includes the newest message when it is over the limit", () => {
    const result = selectContextMessages(messages, 50);
    expect(result.selected.map((message) => message.id)).toEqual(["5"]);
    expect(result.totalTokens).toBe(100);
  });
});
