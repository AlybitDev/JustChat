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
