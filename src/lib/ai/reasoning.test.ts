import { describe, expect, it } from "vitest";

import { buildReasoningProviderOptions, minimumOutputTokensForThinking } from "./reasoning";

describe("reasoning provider options", () => {
  it("passes OpenAI effort through", () => {
    expect(
      buildReasoningProviderOptions({
        providerType: "openai",
        thinkingMode: "fast",
        supportsDeepThinking: true,
        fastThinkingEffort: "low",
        deepThinkingEffort: "max",
        maxOutputTokens: 8192,
      }),
    ).toEqual({ openai: { reasoningEffort: "low" } });
  });

  it("uses the deep effort for Anthropic thinking", () => {
    const options = buildReasoningProviderOptions({
      providerType: "anthropic",
      thinkingMode: "deep",
      supportsDeepThinking: true,
      fastThinkingEffort: "low",
      deepThinkingEffort: "high",
      maxOutputTokens: 12_000,
    });
    expect(options).toEqual({
      anthropic: { thinking: { type: "enabled", budgetTokens: 8192 } },
    });
  });

  it("skips reasoning options for models without thinking support", () => {
    const options = buildReasoningProviderOptions({
      providerType: "openai",
      thinkingMode: "deep",
      supportsDeepThinking: false,
      fastThinkingEffort: "minimal",
      deepThinkingEffort: "max",
      maxOutputTokens: 8192,
    });
    expect(options).toBeUndefined();
  });

  it("disables Google thinking at minimal effort", () => {
    const options = buildReasoningProviderOptions({
      providerType: "google",
      thinkingMode: "fast",
      supportsDeepThinking: true,
      fastThinkingEffort: "minimal",
      deepThinkingEffort: "high",
      maxOutputTokens: 8192,
    });
    expect(options).toEqual({ google: { thinkingConfig: { thinkingBudget: 0 } } });
  });

  it("reserves enough output tokens for the Anthropic thinking budget", () => {
    expect(minimumOutputTokensForThinking("anthropic", "deep", true, "max", 8192)).toBe(17_408);
    expect(minimumOutputTokensForThinking("openai", "deep", true, "max", 8192)).toBe(8192);
  });
});
