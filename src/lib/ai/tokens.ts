import type { ChatMessage } from "@/types/chat";

export const IMAGE_TOKEN_ESTIMATE = 1200;
export const CHARS_PER_TOKEN_ESTIMATE = 4;
const SYSTEM_TOKEN_RESERVE = 256;

export function estimateTextTokens(text: string) {
  return Math.ceil(text.length / CHARS_PER_TOKEN_ESTIMATE);
}

export function estimatePartsTokens(
  parts: Array<{ type: "text"; text: string } | { type: "image" }>,
  includeImages = true,
) {
  return parts.reduce((total, part) => {
    if (part.type === "text") return total + estimateTextTokens(part.text);
    return includeImages ? total + IMAGE_TOKEN_ESTIMATE : total;
  }, 0);
}

export function estimateChatMessageTokens(message: ChatMessage, includeImages = true) {
  return estimatePartsTokens(message.parts, includeImages);
}

export function getContextLimit(input: {
  maxContextTokens: number;
  modelContextWindow: number;
  maxOutputTokens: number;
}) {
  const modelLimit = Math.max(1024, input.modelContextWindow - input.maxOutputTokens);
  return Math.max(1024, Math.min(input.maxContextTokens, modelLimit) - SYSTEM_TOKEN_RESERVE);
}

/**
 * Reserve tool-result room without starving a small context window. A request
 * for 12k tokens in an 8k window reserves half the window, not all of it.
 */
export function getToolContextReserve(contextLimit: number, requestedTokens: number) {
  if (requestedTokens <= 0) return 0;
  return Math.min(requestedTokens, Math.floor(contextLimit / 2));
}

export type ContextCandidate = {
  id: string;
  role: "user" | "assistant";
  tokens: number;
};

export function selectContextMessages<T extends ContextCandidate>(
  messages: T[],
  maxTokens: number,
): { selected: T[]; trimmed: boolean; totalTokens: number } {
  const totalTokens = messages.reduce((total, message) => total + message.tokens, 0);
  if (totalTokens <= maxTokens) {
    return { selected: messages, trimmed: false, totalTokens };
  }

  const selected: T[] = [];
  let used = 0;

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    if (selected.length > 0 && used + message.tokens > maxTokens) break;
    selected.unshift(message);
    used += message.tokens;
    if (used >= maxTokens) break;
  }

  while (selected.length > 0 && selected[0]!.role !== "user") {
    selected.shift();
  }

  return {
    selected,
    trimmed: selected.length < messages.length,
    totalTokens: used,
  };
}
