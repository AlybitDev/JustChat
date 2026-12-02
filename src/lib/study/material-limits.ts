import { CHARS_PER_TOKEN_ESTIMATE, getToolContextReserve } from "@/lib/ai/tokens";

export const MATERIAL_MIME_TYPES = ["application/pdf", "text/plain"] as const;

export type MaterialMimeType = (typeof MATERIAL_MIME_TYPES)[number];

export function isMaterialMimeType(value: string): value is MaterialMimeType {
  return (MATERIAL_MIME_TYPES as readonly string[]).includes(value);
}

/** Maximum accepted file size for one uploaded material. */
export const MAX_MATERIAL_BYTES = 25 * 1024 * 1024;

/** Maximum pages extracted from one PDF or form-feed-separated text file. */
export const MAX_MATERIAL_PAGES = 300;

/** Maximum total extracted characters stored for one material. */
export const MAX_MATERIAL_TEXT_CHARS = 5_000_000;

/** Maximum number of materials attached to one course. */
export const MAX_MATERIALS_PER_COURSE = 100;

/** A PDF with less than this much non-whitespace text is treated as scanned. */
export const MIN_MATERIAL_TEXT_CHARS = 20;

/**
 * Maximum number of model steps in one course-material tool loop. The tool-call
 * budget is the real bound; this leaves a final step for the answer after it.
 */
export const MATERIAL_TOOL_MAX_STEPS = 8;

/** Maximum material tool calls in one model response. */
export const MATERIAL_TOOL_MAX_CALLS = 6;

/** Context budget reserved for material tool results during a course chat. */
export const MATERIAL_TOOL_CONTEXT_RESERVE_TOKENS = 12_000;

/** Minimum result characters that justify enabling material tools. */
export const MATERIAL_TOOL_MIN_RESULT_CHARS = 1_024;

/** Maximum characters returned from one material page. */
export const MATERIAL_TOOL_MAX_PAGE_CHARS = 8_000;

/** Maximum number of page excerpts returned by one material search. */
export const MATERIAL_SEARCH_RESULT_LIMIT = 6;

const MATERIAL_TOOL_HISTORY_FLOOR_TOKENS = 1_024;
const MATERIAL_TOOL_PROMPT_OVERHEAD_TOKENS = 512;

/**
 * Split the base context budget between retained history, the system/tool
 * prompts, and material results. Return null when the window is too small for
 * a useful result allowance.
 */
export function getMaterialToolResultBudget(baseContextLimit: number): {
  reserveTokens: number;
  resultTokens: number;
  maxResultChars: number;
} | null {
  const maxReserve = Math.max(0, baseContextLimit - MATERIAL_TOOL_HISTORY_FLOOR_TOKENS);
  const reserveTokens = Math.min(
    getToolContextReserve(baseContextLimit, MATERIAL_TOOL_CONTEXT_RESERVE_TOKENS),
    maxReserve,
  );
  const maxResultChars = Math.max(
    0,
    (reserveTokens - MATERIAL_TOOL_PROMPT_OVERHEAD_TOKENS) * CHARS_PER_TOKEN_ESTIMATE,
  );

  if (maxResultChars < MATERIAL_TOOL_MIN_RESULT_CHARS) return null;
  return {
    reserveTokens,
    resultTokens: Math.floor(maxResultChars / CHARS_PER_TOKEN_ESTIMATE),
    maxResultChars,
  };
}
