import { describe, expect, it } from "vitest";

import {
  chunkMaterialPages,
  chunkMaterialPagesForStorage,
  detectSectionHeading,
  MAX_MATERIAL_CHUNKS,
  MATERIAL_CHUNK_MAX_CHARS,
  MaterialChunkingError,
  MaterialChunkLimitError,
} from "./chunks";

function hasLoneSurrogate(value: string) {
  return /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value);
}

describe("detectSectionHeading", () => {
  it("recognizes common heading forms", () => {
    expect(detectSectionHeading("# Linear algebra")).toBe("Linear algebra");
    expect(detectSectionHeading("## Eigenvalues ##")).toBe("Eigenvalues");
    expect(detectSectionHeading("Chapter 3: Matrices")).toBe("Chapter 3: Matrices");
    expect(detectSectionHeading("3.1 Vector spaces")).toBe("3.1 Vector spaces");
    expect(detectSectionHeading("INTRODUCTION")).toBe("INTRODUCTION");
    expect(detectSectionHeading("Section 2")).toBe("Section 2");
  });

  it("rejects prose, equations, and overlong lines", () => {
    expect(detectSectionHeading("This is an ordinary sentence.")).toBeNull();
    expect(detectSectionHeading("x = 2")).toBeNull();
    expect(detectSectionHeading("1. x = 2")).toBeNull();
    expect(detectSectionHeading("a".repeat(121))).toBeNull();
    expect(detectSectionHeading("   ")).toBeNull();
  });
});

describe("chunkMaterialPages", () => {
  it("keeps a short page as one chunk", () => {
    expect(chunkMaterialPages([{ pageNumber: 1, content: "A short page." }])).toEqual([
      { pageNumber: 1, chunkIndex: 0, section: null, content: "A short page." },
    ]);
  });

  it("starts a new chunk at a heading and labels following text", () => {
    const chunks = chunkMaterialPages([
      {
        pageNumber: 4,
        content: "Intro paragraph.\n\n# Eigenvalues\n\nA vector stays on its line.",
      },
    ]);

    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toMatchObject({ pageNumber: 4, chunkIndex: 0, section: null });
    expect(chunks[0]!.content).toContain("Intro paragraph.");
    expect(chunks[1]).toMatchObject({
      pageNumber: 4,
      chunkIndex: 1,
      section: "Eigenvalues",
    });
    expect(chunks[1]!.content).toContain("# Eigenvalues");
    expect(chunks[1]!.content).toContain("A vector stays on its line.");
  });

  it("packs paragraphs up to the chunk limit", () => {
    const paragraphs = Array.from({ length: 30 }, (_, index) => `Paragraph ${index} `.repeat(8));
    const chunks = chunkMaterialPages([{ pageNumber: 2, content: paragraphs.join("\n\n") }]);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.pageNumber).toBe(2);
      expect(chunk.content.length).toBeLessThanOrEqual(MATERIAL_CHUNK_MAX_CHARS);
    }
    expect(chunks.map((chunk) => chunk.chunkIndex)).toEqual(chunks.map((_, index) => index));
    const combined = chunks.map((chunk) => chunk.content).join(" ");
    for (const paragraph of paragraphs) {
      expect(combined).toContain(paragraph.trim());
    }
  });

  it("keeps a heading attached to an oversized body", () => {
    const content = `# Long section\n\n${"a".repeat(MATERIAL_CHUNK_MAX_CHARS + 200)}`;
    const chunks = chunkMaterialPages([{ pageNumber: 1, content }]);

    expect(chunks).toHaveLength(2);
    expect(chunks[0]!.content.startsWith("# Long section")).toBe(true);
    expect(chunks[0]!.content.length).toBeGreaterThan("# Long section".length);
    expect(chunks.every((chunk) => chunk.content !== "# Long section")).toBe(true);
    expect(chunks.every((chunk) => chunk.section === "Long section")).toBe(true);
  });

  it("keeps a punctuated heading with a sentence that fits without it", () => {
    const content = `# Results!\n\n${"a".repeat(MATERIAL_CHUNK_MAX_CHARS - 9)}`;
    const chunks = chunkMaterialPages([{ pageNumber: 1, content }]);

    expect(chunks).toHaveLength(2);
    expect(chunks[0]!.content.startsWith("# Results!")).toBe(true);
    expect(chunks.every((chunk) => chunk.content !== "# Results!")).toBe(true);
    expect(chunks.every((chunk) => chunk.section === "Results!")).toBe(true);
  });

  it("keeps a punctuated heading attached to an oversized body", () => {
    const content = `# Results!\n\n${"a".repeat(MATERIAL_CHUNK_MAX_CHARS + 1)}`;
    const chunks = chunkMaterialPages([{ pageNumber: 1, content }]);

    expect(chunks).toHaveLength(2);
    expect(chunks[0]!.content.startsWith("# Results!")).toBe(true);
    expect(chunks.every((chunk) => chunk.content !== "# Results!")).toBe(true);
    expect(chunks.every((chunk) => chunk.section === "Results!")).toBe(true);
  });

  it("keeps a short following sentence intact instead of filling the previous piece", () => {
    const first = `${"a".repeat(MATERIAL_CHUNK_MAX_CHARS - 10)}.`;
    const chunks = chunkMaterialPages([{ pageNumber: 1, content: `${first} Short ending.` }]);

    expect(chunks).toHaveLength(2);
    expect(chunks[0]!.content).toBe(first);
    expect(chunks[1]!.content).toBe("Short ending.");
  });

  it("uses tabs and line breaks as split boundaries", () => {
    const chunks = chunkMaterialPages([
      {
        pageNumber: 1,
        content: `${"a".repeat(1_000)}\t${"b".repeat(1_000)}`,
      },
    ]);

    expect(chunks.map((chunk) => chunk.content)).toEqual(["a".repeat(1_000), "b".repeat(1_000)]);
  });

  it("splits an oversized paragraph without breaking a surrogate pair", () => {
    const content = `${"a".repeat(MATERIAL_CHUNK_MAX_CHARS - 1)}😀${"b".repeat(200)}`;
    const chunks = chunkMaterialPages([{ pageNumber: 1, content }]);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(MATERIAL_CHUNK_MAX_CHARS);
      expect(hasLoneSurrogate(chunk.content)).toBe(false);
    }
    expect(chunks.map((chunk) => chunk.content).join("")).toContain("😀");
  });

  it("carries the section across pages and resets chunk indexes", () => {
    const chunks = chunkMaterialPages([
      { pageNumber: 1, content: "CHAPTER 1\n\nFirst page text." },
      { pageNumber: 2, content: "Second page text." },
    ]);

    expect(chunks.every((chunk) => chunk.section === "CHAPTER 1")).toBe(true);
    expect(
      chunks.filter((chunk) => chunk.pageNumber === 1).map((chunk) => chunk.chunkIndex),
    ).toEqual([0]);
    expect(
      chunks.filter((chunk) => chunk.pageNumber === 2).map((chunk) => chunk.chunkIndex),
    ).toEqual([0]);
  });

  it("skips empty pages and empty content", () => {
    expect(
      chunkMaterialPages([
        { pageNumber: 1, content: "   \n\n " },
        { pageNumber: 2, content: "Only text." },
      ]),
    ).toEqual([{ pageNumber: 2, chunkIndex: 0, section: null, content: "Only text." }]);
    expect(chunkMaterialPages([])).toEqual([]);
  });

  it("stores a document over the chunk cap without rejecting it", () => {
    const content = Array.from(
      { length: MAX_MATERIAL_CHUNKS + 1 },
      (_, index) => `# Heading ${index}\n\nBody ${index}.`,
    ).join("\n\n");

    expect(() => chunkMaterialPages([{ pageNumber: 1, content }])).toThrow(MaterialChunkLimitError);
    expect(chunkMaterialPagesForStorage([{ pageNumber: 1, content }])).toEqual({
      chunks: [],
      skipped: true,
    });
    expect(chunkMaterialPagesForStorage([{ pageNumber: 1, content: "Short text." }])).toMatchObject(
      {
        skipped: false,
        chunks: [{ pageNumber: 1, chunkIndex: 0 }],
      },
    );
  });

  it("rejects a non-positive page number", () => {
    expect(() => chunkMaterialPages([{ pageNumber: 0, content: "Text" }])).toThrow(
      MaterialChunkingError,
    );
  });
});
