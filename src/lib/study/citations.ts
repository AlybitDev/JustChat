import type { MessageCitation } from "@/types/chat";

export const MAX_CITATION_LABEL_CHARS = 300;
export const MAX_CITATIONS_PER_MESSAGE = 64;
const MAX_CITATION_FILENAME_CHARS = 160;
const MAX_CITATION_PAGE_NUMBER = 100_000;

const CITATION_PATTERN = /\[([^[\]\n]{1,200}?), p\. (\d{1,6})\]/g;

export type RetrievedMaterialCitation = {
  materialId: string;
  filename: string;
  pageNumber: number;
  label: string;
};

export type ParsedMaterialCitation = {
  /** The exact text found in the answer, including brackets. */
  label: string;
  filename: string;
  pageNumber: number;
  index: number;
};

/** Keep a filename safe for a one-line citation label and inline Markdown. */
export function sanitizeCitationFilename(filename: string): string {
  const cleaned = filename
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[^\p{L}\p{N} .,'()\-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_CITATION_FILENAME_CHARS);

  return cleaned || "material";
}

/** Build the exact label a material tool asks the model to reuse. */
export function formatMaterialCitation(filename: string, pageNumber: number): string {
  return `[${sanitizeCitationFilename(filename)}, p. ${pageNumber}]`;
}

function normalizeFilename(filename: string) {
  return filename.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

function citationKey(filename: string, pageNumber: number) {
  return `${normalizeFilename(filename)}\u0000${pageNumber}`;
}

/**
 * Find citation-like labels in model text. This deliberately accepts anything
 * shaped like `[name, p. 3]`; the caller decides whether a page was actually
 * retrieved. Brackets and newlines are excluded so ordinary Markdown links do
 * not swallow neighbouring text.
 */
export function parseMaterialCitations(text: string): ParsedMaterialCitation[] {
  const citations: ParsedMaterialCitation[] = [];

  for (const match of text.matchAll(CITATION_PATTERN)) {
    const label = match[0];
    const pageNumber = Number(match[2]);
    if (
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      pageNumber > MAX_CITATION_PAGE_NUMBER ||
      label.length > MAX_CITATION_LABEL_CHARS
    ) {
      continue;
    }

    citations.push({
      label,
      filename: sanitizeCitationFilename(match[1] ?? ""),
      pageNumber,
      index: match.index ?? 0,
    });
  }

  return citations;
}

/**
 * Turn citations in one answer into persisted metadata. A citation is verified
 * only when its filename and page match a page the material tools actually
 * returned to the model. This verifies the source, not the claim: the answer is
 * still model text.
 */
export function collectMaterialCitations(
  text: string,
  retrieved: RetrievedMaterialCitation[],
): MessageCitation[] {
  const retrievedByKey = new Map(
    retrieved.map((citation) => [citationKey(citation.filename, citation.pageNumber), citation]),
  );
  const seen = new Set<string>();
  const citations: MessageCitation[] = [];

  for (const parsed of parseMaterialCitations(text)) {
    if (seen.has(parsed.label)) continue;
    seen.add(parsed.label);

    const match = retrievedByKey.get(citationKey(parsed.filename, parsed.pageNumber));
    citations.push({
      label: parsed.label,
      filename: parsed.filename,
      pageNumber: parsed.pageNumber,
      materialId: match?.materialId ?? null,
      status: match ? "verified" : "unverified",
    });

    if (citations.length >= MAX_CITATIONS_PER_MESSAGE) break;
  }

  return citations;
}
