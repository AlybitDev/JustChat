import {
  MAX_CITATION_LABEL_CHARS,
  MAX_CITATIONS_PER_MESSAGE,
  MAX_CITATION_PAGE_NUMBER,
  type MessageCitation,
} from "@/lib/study/citation-contract";

const MAX_CITATION_FILENAME_CHARS = 160;
const CITATION_PATTERN = /\[([^[\]\n]{1,200}?), p\. (\d{1,6})\]/g;
const CITATION_LABEL_HINT = /\[[^[\]\n]{1,200}?, p\. \d{1,6}\]/;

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

function truncateAtCodePoint(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;

  let end = maxChars;
  const lastCodeUnit = value.charCodeAt(end - 1);
  if (lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff) end -= 1;

  return value.slice(0, end);
}

/** Keep a filename safe for a one-line citation label and inline Markdown. */
export function sanitizeCitationFilename(filename: string): string {
  const cleaned = filename
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[^\p{L}\p{N} .,'()\-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  return truncateAtCodePoint(cleaned, MAX_CITATION_FILENAME_CHARS).trimEnd() || "material";
}

/** Build the exact label a material tool asks the model to reuse. */
export function formatMaterialCitation(filename: string, pageNumber: number): string {
  return `[${sanitizeCitationFilename(filename)}, p. ${pageNumber}]`;
}

function normalizeFilename(filename: string) {
  return sanitizeCitationFilename(filename)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Stable key for one citation label, shared by collection and history. */
export function materialCitationKey(filename: string, pageNumber: number) {
  return `${normalizeFilename(filename)}\u0000${pageNumber}`;
}

const citationKey = materialCitationKey;

/** Cheap check used before deciding whether a persisted readback is needed. */
export function hasMaterialCitationLabel(text: string): boolean {
  return CITATION_LABEL_HINT.test(text);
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
  previouslyAmbiguous: ReadonlySet<string> = new Set(),
): MessageCitation[] {
  const retrievedByKey = new Map<string, RetrievedMaterialCitation>();
  const ambiguousKeys = new Set<string>();

  for (const citation of retrieved) {
    const key = citationKey(citation.filename, citation.pageNumber);
    const existing = retrievedByKey.get(key);
    // Two different materials can normalize to the same label. Never bind the
    // citation to one of them when the answer cannot distinguish them.
    if (existing && existing.materialId !== citation.materialId) {
      ambiguousKeys.add(key);
    }
    retrievedByKey.set(key, citation);
  }

  const seen = new Set<string>();
  const citations: MessageCitation[] = [];

  for (const parsed of parseMaterialCitations(text)) {
    if (seen.has(parsed.label)) continue;
    seen.add(parsed.label);

    const key = citationKey(parsed.filename, parsed.pageNumber);
    const ambiguous = ambiguousKeys.has(key) || previouslyAmbiguous.has(key);
    const match = ambiguous ? undefined : retrievedByKey.get(key);
    citations.push({
      label: parsed.label,
      filename: parsed.filename,
      pageNumber: parsed.pageNumber,
      materialId: match?.materialId ?? null,
      status: match ? "verified" : "unverified",
      ...(ambiguous ? { ambiguous: true } : {}),
    });

    if (citations.length >= MAX_CITATIONS_PER_MESSAGE) break;
  }

  return citations;
}
