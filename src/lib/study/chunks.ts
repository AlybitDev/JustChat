/**
 * Split extracted material into page-aware chunks for retrieval.
 *
 * PDF extraction only gives us text, not layout metadata, so section labels
 * come from common heading patterns. Chunks never span pages: the page number
 * is part of every citation, and keeping it exact matters more than the small
 * amount of context a cross-page chunk would add.
 */

export const MATERIAL_CHUNK_TARGET_CHARS = 1_200;
export const MATERIAL_CHUNK_MAX_CHARS = 1_600;
export const MAX_MATERIAL_CHUNKS = 10_000;

const SECTION_MAX_CHARS = 200;
const BLOCK_SEPARATOR = "\n\n";
const HARD_SPLIT_MIN_RATIO = 0.5;

export class MaterialChunkingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MaterialChunkingError";
  }
}

export type MaterialPageText = {
  pageNumber: number;
  content: string;
};

export type MaterialChunk = {
  pageNumber: number;
  chunkIndex: number;
  section: string | null;
  content: string;
};

type SectionBlock = {
  text: string;
  section: string | null;
};

type ChunkDraft = {
  text: string;
  section: string | null;
};

function truncateAtCodePoint(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;

  let end = maxChars;
  const lastCodeUnit = value.charCodeAt(end - 1);
  if (lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff) end -= 1;

  return value.slice(0, end);
}

/**
 * Recognize a heading-like line. This is intentionally conservative: a false
 * negative only leaves `section` null, while a false positive would label
 * unrelated text and make citations misleading.
 */
export function detectSectionHeading(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 120) return null;

  const markdown = /^#{1,6}\s+(.+)$/.exec(trimmed);
  if (markdown) {
    const label = markdown[1]!.trim().replace(/\s+#+$/, "");
    return label ? truncateAtCodePoint(label, SECTION_MAX_CHARS) : null;
  }

  // Equations and formulas are not section titles.
  if (/[=<>+\\]/.test(trimmed)) return null;

  if (/^(?:chapter|section|unit|part|lesson|module)\s+(?:\d+|[ivxlcdm]+)\b/i.test(trimmed)) {
    return truncateAtCodePoint(trimmed.replace(/[:.]$/, ""), SECTION_MAX_CHARS);
  }

  if (/^\d+(?:\.\d+)*[.)]?\s+\p{Lu}/u.test(trimmed) && !/[.;,]$/.test(trimmed)) {
    return truncateAtCodePoint(trimmed, SECTION_MAX_CHARS);
  }

  const letters = trimmed.match(/\p{L}/gu)?.length ?? 0;
  if (
    trimmed.length <= 80 &&
    letters >= 3 &&
    /^[A-Z0-9][A-Z0-9\s&'’\-:()]+$/u.test(trimmed) &&
    !/[.!?]$/.test(trimmed)
  ) {
    return truncateAtCodePoint(trimmed, SECTION_MAX_CHARS);
  }

  return null;
}

/**
 * Turn one page into blocks at paragraph boundaries. A heading starts the next
 * block instead of becoming a block by itself, so a heading never loses its
 * body when the following paragraph has to be split. A heading updates the
 * section for following blocks until the next heading, including across pages.
 */
function splitPageIntoBlocks(
  content: string,
  initialSection: string | null,
): { blocks: SectionBlock[]; section: string | null } {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: SectionBlock[] = [];
  let section = initialSection;
  let pendingHeading: string | null = null;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    const text = paragraph.join("\n").trim();
    if (text) blocks.push({ text, section });
    paragraph = [];
  };

  const flushPendingHeading = () => {
    if (!pendingHeading) return;
    blocks.push({ text: pendingHeading, section: section ?? pendingHeading });
    pendingHeading = null;
  };

  for (const line of lines) {
    const heading = detectSectionHeading(line);
    if (heading) {
      flushParagraph();
      flushPendingHeading();
      section = heading;
      pendingHeading = line.trim();
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      continue;
    }

    if (pendingHeading) {
      paragraph.push(pendingHeading);
      pendingHeading = null;
    }
    paragraph.push(line);
  }

  flushParagraph();
  flushPendingHeading();
  return { blocks, section };
}

/**
 * Split an oversized block first at sentence boundaries, then at a whitespace
 * boundary, and only then hard at the character limit. The hard cut never
 * separates a UTF-16 surrogate pair.
 */
function splitOversizedBlock(text: string, maxChars: number): string[] {
  const pieces: string[] = [];
  let current = "";

  const pushCurrent = () => {
    if (current) pieces.push(current);
    current = "";
  };

  for (const sentence of text.split(/(?<=[.!?])\s+/u)) {
    if (!sentence) continue;

    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }

    pushCurrent();
    if (sentence.length <= maxChars) {
      current = sentence;
      continue;
    }

    let rest = sentence;
    while (rest.length > maxChars) {
      let cut = maxChars;
      const lastCodeUnit = rest.charCodeAt(cut - 1);
      if (lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff) cut -= 1;

      const lastSpace = rest.lastIndexOf(" ", cut);
      if (lastSpace >= Math.floor(maxChars * HARD_SPLIT_MIN_RATIO)) cut = lastSpace;

      pieces.push(rest.slice(0, cut).trimEnd());
      rest = rest.slice(cut).trimStart();
    }
    current = rest;
  }

  pushCurrent();
  return pieces;
}

/**
 * Chunk every page in order. `chunkIndex` is zero-based within its page and
 * resets for each page, so `(pageNumber, chunkIndex)` is stable for citations.
 */
export function chunkMaterialPages(pages: MaterialPageText[]): MaterialChunk[] {
  const chunks: MaterialChunk[] = [];
  let section: string | null = null;

  for (const page of pages) {
    const pageNumber = page.pageNumber;
    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      throw new MaterialChunkingError("Material pages must have a positive page number.");
    }

    const split = splitPageIntoBlocks(page.content, section);
    section = split.section;

    let draft: ChunkDraft | null = null;
    let pageChunkIndex = 0;

    const flush = () => {
      if (!draft) return;
      const text = draft.text.trim();
      if (text) {
        chunks.push({
          pageNumber,
          chunkIndex: pageChunkIndex,
          section: draft.section,
          content: text,
        });
        pageChunkIndex += 1;
      }
      draft = null;
    };

    for (const block of split.blocks) {
      const pieces =
        block.text.length > MATERIAL_CHUNK_MAX_CHARS
          ? splitOversizedBlock(block.text, MATERIAL_CHUNK_MAX_CHARS)
          : [block.text];

      for (const piece of pieces) {
        const candidate = draft ? `${draft.text}${BLOCK_SEPARATOR}${piece}` : piece;
        const needsNewChunk =
          draft !== null &&
          (draft.section !== block.section ||
            draft.text.length >= MATERIAL_CHUNK_TARGET_CHARS ||
            candidate.length > MATERIAL_CHUNK_MAX_CHARS);

        if (needsNewChunk) {
          flush();
        }

        if (draft) {
          draft.text = `${draft.text}${BLOCK_SEPARATOR}${piece}`;
        } else {
          draft = { text: piece, section: block.section };
        }
      }
    }

    flush();
  }

  if (chunks.length > MAX_MATERIAL_CHUNKS) {
    throw new MaterialChunkingError(
      "This material has too many sections to index. Split it and upload the parts separately.",
    );
  }

  return chunks;
}
