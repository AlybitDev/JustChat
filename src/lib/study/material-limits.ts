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

/** Maximum characters returned from one material page. */
export const MATERIAL_TOOL_MAX_PAGE_CHARS = 8_000;

/** Maximum number of page excerpts returned by one material search. */
export const MATERIAL_SEARCH_RESULT_LIMIT = 6;
