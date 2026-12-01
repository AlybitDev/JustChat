import type { ProviderType, ThinkingEffort, ThinkingMode } from "@/types/chat";

type ProviderOptions = Record<string, Record<string, unknown>>;

const BUDGETS: Record<ThinkingEffort, number> = {
  minimal: 1024,
  low: 2048,
  medium: 4096,
  high: 8192,
  max: 16384,
};

function openAiEffort(effort: ThinkingEffort) {
  return effort;
}

function googleBudget(effort: ThinkingEffort) {
  return effort === "minimal" ? 0 : BUDGETS[effort];
}

export function buildReasoningProviderOptions(input: {
  providerType: ProviderType;
  thinkingMode: ThinkingMode;
  supportsDeepThinking: boolean;
  fastThinkingEffort: ThinkingEffort;
  deepThinkingEffort: ThinkingEffort;
  maxOutputTokens: number;
}): ProviderOptions | undefined {
  if (!input.supportsDeepThinking) return undefined;

  const mode = input.thinkingMode === "deep" && input.supportsDeepThinking ? "deep" : "fast";
  const effort = mode === "deep" ? input.deepThinkingEffort : input.fastThinkingEffort;

  switch (input.providerType) {
    case "openai":
      return { openai: { reasoningEffort: openAiEffort(effort) } };
    case "anthropic":
      if (mode === "fast") return undefined;
      return {
        anthropic: {
          thinking: {
            type: "enabled",
            budgetTokens: Math.max(1024, Math.min(BUDGETS[effort], input.maxOutputTokens - 1024)),
          },
        },
      };
    case "google":
      return {
        google: {
          thinkingConfig: {
            thinkingBudget: googleBudget(effort),
          },
        },
      };
    case "openrouter":
      return { openrouter: { reasoning: { effort: openAiEffort(effort) } } };
    case "openai-compatible":
      return { openaiCompatible: { reasoningEffort: openAiEffort(effort) } };
    default:
      return undefined;
  }
}

export function minimumOutputTokensForThinking(
  providerType: ProviderType,
  thinkingMode: ThinkingMode,
  supportsDeepThinking: boolean,
  deepThinkingEffort: ThinkingEffort,
  maxOutputTokens: number,
) {
  if (providerType !== "anthropic" || thinkingMode !== "deep" || !supportsDeepThinking) {
    return maxOutputTokens;
  }
  return Math.max(maxOutputTokens, BUDGETS[deepThinkingEffort] + 1024);
}
