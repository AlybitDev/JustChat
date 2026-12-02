import type { ModelMessage } from "ai";
import { describe, expect, it } from "vitest";

import {
  estimateModelMessagesTokens,
  estimatePartsTokens,
  estimateTextTokens,
  getContextLimit,
  getToolContextReserve,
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

  it("caps a tool reserve at half of a small context window", () => {
    expect(getToolContextReserve(30_000, 12_000)).toBe(12_000);
    expect(getToolContextReserve(8_000, 12_000)).toBe(4_000);
    expect(getToolContextReserve(1_000, 12_000)).toBe(500);
    expect(getToolContextReserve(8_000, 0)).toBe(0);
  });

  it("estimates tool calls and results in model messages", () => {
    const messages: ModelMessage[] = [
      { role: "user", content: "hello" },
      {
        role: "assistant",
        content: [
          {
            type: "tool-call",
            toolCallId: "call-1",
            toolName: "read_material_page",
            input: { query: "a".repeat(400) },
          },
        ],
      },
      {
        role: "tool",
        content: [
          {
            type: "tool-result",
            toolCallId: "call-1",
            toolName: "read_material_page",
            output: { type: "text", value: "b".repeat(400) },
          },
        ],
      },
    ];

    expect(estimateModelMessagesTokens(messages)).toBeGreaterThan(200);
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
