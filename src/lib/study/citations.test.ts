import { describe, expect, it } from "vitest";

import {
  collectMaterialCitations,
  formatMaterialCitation,
  hasMaterialCitationLabel,
  materialCitationKey,
  parseMaterialCitations,
  sanitizeCitationFilename,
  type RetrievedMaterialCitation,
} from "./citations";

const retrieved = (
  overrides: Partial<RetrievedMaterialCitation> = {},
): RetrievedMaterialCitation => ({
  materialId: "00000000-0000-4000-8000-000000000001",
  filename: "notes.pdf",
  pageNumber: 1,
  label: formatMaterialCitation("notes.pdf", 1),
  ...overrides,
});

describe("material citation labels", () => {
  it("formats a page label the model can reuse", () => {
    expect(formatMaterialCitation("notes.pdf", 3)).toBe("[notes.pdf, p. 3]");
  });

  it("removes markdown and control characters from the filename", () => {
    expect(formatMaterialCitation("a]b*c.md\ntext", 2)).toBe("[a b c.md text, p. 2]");
    expect(sanitizeCitationFilename("   ")).toBe("material");
  });

  it("truncates without splitting a Unicode surrogate pair", () => {
    const filename = `${"a".repeat(159)}\u{10400}.pdf`;

    expect(sanitizeCitationFilename(filename)).toBe("a".repeat(159));
  });
});

describe("parseMaterialCitations", () => {
  it("finds only citation-shaped labels", () => {
    const citations = parseMaterialCitations(
      "See [notes.pdf, p. 3], then [the definition](https://example.com) and [p. 4].",
    );

    expect(citations).toHaveLength(1);
    expect(citations[0]).toMatchObject({
      label: "[notes.pdf, p. 3]",
      filename: "notes.pdf",
      pageNumber: 3,
    });
  });

  it("provides a cheap hint for whether a readback is useful", () => {
    expect(hasMaterialCitationLabel("See [notes.pdf, p. 3].")).toBe(true);
    expect(hasMaterialCitationLabel("No citation here.")).toBe(false);
  });

  it("rejects zero, oversized, and non-numeric page labels", () => {
    expect(parseMaterialCitations("[notes.pdf, p. 0]")).toHaveLength(0);
    expect(parseMaterialCitations("[notes.pdf, p. 100001]")).toHaveLength(0);
    expect(parseMaterialCitations("[notes.pdf, p. many]")).toHaveLength(0);
  });
});

describe("collectMaterialCitations", () => {
  it("marks a page verified when a tool returned it", () => {
    const citations = collectMaterialCitations("As shown in [notes.pdf, p. 2].", [
      retrieved({ pageNumber: 2, label: "[notes.pdf, p. 2]" }),
    ]);

    expect(citations).toEqual([
      {
        label: "[notes.pdf, p. 2]",
        filename: "notes.pdf",
        pageNumber: 2,
        materialId: "00000000-0000-4000-8000-000000000001",
        status: "verified",
      },
    ]);
  });

  it("marks a page unverified when it was never retrieved", () => {
    const citations = collectMaterialCitations("As shown in [notes.pdf, p. 9].", [
      retrieved({ pageNumber: 2, label: "[notes.pdf, p. 2]" }),
    ]);

    expect(citations).toEqual([
      {
        label: "[notes.pdf, p. 9]",
        filename: "notes.pdf",
        pageNumber: 9,
        materialId: null,
        status: "unverified",
      },
    ]);
  });

  it("matches a retrieved page regardless of filename casing and spacing", () => {
    const citations = collectMaterialCitations("See [  NOTES.pdf, p. 1].", [retrieved()]);

    expect(citations[0]).toMatchObject({
      label: "[  NOTES.pdf, p. 1]",
      filename: "NOTES.pdf",
      pageNumber: 1,
      status: "verified",
    });
  });

  it("matches the sanitized label the material tool returned", () => {
    const label = formatMaterialCitation("week_1.txt", 1);
    const citations = collectMaterialCitations(`See ${label}.`, [
      {
        materialId: "00000000-0000-4000-8000-000000000001",
        filename: "week_1.txt",
        pageNumber: 1,
        label,
      },
    ]);

    expect(label).toBe("[week 1.txt, p. 1]");
    expect(citations[0]).toMatchObject({
      label,
      filename: "week 1.txt",
      status: "verified",
    });
  });

  it("leaves a citation unverified when two materials share a label", () => {
    const label = "[notes.pdf, p. 1]";
    const citations = collectMaterialCitations(`See ${label}.`, [
      {
        materialId: "00000000-0000-4000-8000-000000000001",
        filename: "notes.pdf",
        pageNumber: 1,
        label,
      },
      {
        materialId: "00000000-0000-4000-8000-000000000002",
        filename: "Notes.pdf",
        pageNumber: 1,
        label,
      },
    ]);

    expect(citations[0]).toMatchObject({
      status: "unverified",
      materialId: null,
      ambiguous: true,
    });
  });

  it("keeps a previously ambiguous label unverified on a later turn", () => {
    const label = "[notes.pdf, p. 1]";
    const citations = collectMaterialCitations(
      `See ${label}.`,
      [
        {
          materialId: "00000000-0000-4000-8000-000000000001",
          filename: "notes.pdf",
          pageNumber: 1,
          label,
        },
      ],
      new Set([materialCitationKey("notes.pdf", 1)]),
    );

    expect(citations[0]).toMatchObject({
      status: "unverified",
      materialId: null,
      ambiguous: true,
    });
  });

  it("deduplicates repeated labels and keeps their first order", () => {
    const citations = collectMaterialCitations(
      "First [notes.pdf, p. 2], then [slides.txt, p. 1], again [notes.pdf, p. 2].",
      [retrieved({ pageNumber: 2, label: "[notes.pdf, p. 2]" })],
    );

    expect(citations.map((citation) => citation.label)).toEqual([
      "[notes.pdf, p. 2]",
      "[slides.txt, p. 1]",
    ]);
    expect(citations[0]?.status).toBe("verified");
    expect(citations[1]?.status).toBe("unverified");
  });

  it("bounds the number of stored citations", () => {
    const text = Array.from({ length: 80 }, (_, index) => `[notes.pdf, p. ${index + 1}]`).join(" ");

    expect(collectMaterialCitations(text, []).length).toBe(64);
  });
});
