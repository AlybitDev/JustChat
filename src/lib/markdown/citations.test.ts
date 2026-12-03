import { describe, expect, it } from "vitest";

import type { MessageCitation } from "@/types/chat";

import {
  citationStatusByDisplay,
  formatCitationDisplay,
  linkMaterialCitations,
  resolveCitationChipStatus,
} from "./citations";

const citation = (overrides: Partial<MessageCitation> = {}): MessageCitation => ({
  label: "[notes.pdf, p. 3]",
  filename: "notes.pdf",
  pageNumber: 3,
  materialId: "00000000-0000-4000-8000-000000000001",
  status: "verified",
  ...overrides,
});

describe("formatCitationDisplay", () => {
  it("drops the brackets and separates the page", () => {
    expect(formatCitationDisplay("[notes.pdf, p. 3]")).toBe("notes.pdf · p. 3");
  });

  it("uses the final page separator when the filename contains one", () => {
    expect(formatCitationDisplay("[notes, p. 5.pdf, p. 3]")).toBe("notes, p. 5.pdf · p. 3");
  });
});

describe("resolveCitationChipStatus", () => {
  const statusByDisplay = citationStatusByDisplay([citation()]);

  it("returns the metadata status for a matching chip", () => {
    expect(
      resolveCitationChipStatus("#material-citation-verified", "notes.pdf · p. 3", statusByDisplay),
    ).toBe("verified");
  });

  it("rejects a model-authored citation fragment without metadata", () => {
    expect(
      resolveCitationChipStatus("#material-citation-verified", "missing.pdf · p. 99", new Map()),
    ).toBeNull();
  });

  it("uses metadata rather than the fragment when they disagree", () => {
    expect(
      resolveCitationChipStatus(
        "#material-citation-unverified",
        "notes.pdf · p. 3",
        statusByDisplay,
      ),
    ).toBe("verified");
  });

  it("ignores ordinary links", () => {
    expect(
      resolveCitationChipStatus("https://example.com", "notes.pdf · p. 3", statusByDisplay),
    ).toBeNull();
  });
});

describe("linkMaterialCitations", () => {
  it("links a known citation with its verification status", () => {
    const result = linkMaterialCitations("See [notes.pdf, p. 3].", [citation()]);

    expect(result).toBe("See [notes.pdf · p. 3](#material-citation-verified).");
  });

  it("uses the unverified target for pages the model never retrieved", () => {
    const result = linkMaterialCitations("See [notes.pdf, p. 9].", [
      citation({
        label: "[notes.pdf, p. 9]",
        pageNumber: 9,
        materialId: null,
        status: "unverified",
      }),
    ]);

    expect(result).toBe("See [notes.pdf · p. 9](#material-citation-unverified).");
  });

  it("leaves unknown, differently cased, and plain bracketed text alone", () => {
    const result = linkMaterialCitations(
      "See [notes.pdf, p. 3], [NOTES.pdf, p. 3], and [the definition](https://example.com).",
      [citation()],
    );

    expect(result).toBe(
      "See [notes.pdf · p. 3](#material-citation-verified), [NOTES.pdf, p. 3], and [the definition](https://example.com).",
    );
  });

  it("does not wrap a citation the model already made into a link", () => {
    const result = linkMaterialCitations("[notes.pdf, p. 3](https://example.com)", [citation()]);

    expect(result).toBe("[notes.pdf, p. 3](https://example.com)");
  });

  it("escapes Markdown punctuation in citation link text", () => {
    const label = "[**notes**.pdf, p. 3]";
    const result = linkMaterialCitations(`See ${label}.`, [
      citation({ label, filename: "**notes**.pdf" }),
    ]);

    expect(result).toBe("See [\\*\\*notes\\*\\*.pdf · p. 3](#material-citation-verified).");
  });

  it("links every occurrence in one line and prefers the longest label", () => {
    const result = linkMaterialCitations(
      "[notes.pdf, p. 1] then [notes.pdf, p. 10] then [notes.pdf, p. 1]",
      [
        citation({ label: "[notes.pdf, p. 1]", pageNumber: 1 }),
        citation({ label: "[notes.pdf, p. 10]", pageNumber: 10 }),
      ],
    );

    expect(result).toBe(
      "[notes.pdf · p. 1](#material-citation-verified) then [notes.pdf · p. 10](#material-citation-verified) then [notes.pdf · p. 1](#material-citation-verified)",
    );
  });

  it("leaves fenced, indented, and inline code untouched", () => {
    const markdown = [
      "> [notes.pdf, p. 3]",
      "```md",
      "[notes.pdf, p. 3]",
      "```",
      "    [notes.pdf, p. 3]",
      "`[notes.pdf, p. 3]`",
    ].join("\n");

    const result = linkMaterialCitations(markdown, [citation()]);

    expect(result).toBe(
      [
        "> [notes.pdf · p. 3](#material-citation-verified)",
        "```md",
        "[notes.pdf, p. 3]",
        "```",
        "    [notes.pdf, p. 3]",
        "`[notes.pdf, p. 3]`",
      ].join("\n"),
    );
  });

  it("does not let list-looking code content close a fence", () => {
    const markdown = ["~~~text", "- ~~~", "[notes.pdf, p. 3]", "~~~"].join("\n");

    expect(linkMaterialCitations(markdown, [citation()])).toBe(markdown);
  });

  it("does not let four-space-indented fence content close a fence", () => {
    const markdown = ["~~~text", "    ~~~", "[notes.pdf, p. 3]", "~~~"].join("\n");

    expect(linkMaterialCitations(markdown, [citation()])).toBe(markdown);
  });

  it("rejects a tab in the indentation before a closing fence", () => {
    const markdown = ["~~~text", " \t~~~", "[notes.pdf, p. 3]", "~~~"].join("\n");

    expect(linkMaterialCitations(markdown, [citation()])).toBe(markdown);
  });

  it("does not let a blockquote line close a top-level fence", () => {
    const markdown = ["~~~text", "> ~~~", "[notes.pdf, p. 3]", "~~~"].join("\n");

    expect(linkMaterialCitations(markdown, [citation()])).toBe(markdown);
  });

  it("keeps code spans across indented paragraph continuations", () => {
    const markdown = ["`before", "    continuation", "[notes.pdf, p. 3]", "after`"].join("\n");

    expect(linkMaterialCitations(markdown, [citation()])).toBe(markdown);
  });

  it("keeps citation chips on a long line with several short code spans", () => {
    const prose = "a".repeat(720);
    const markdown = `${prose} \`a\` \`b\` \`c\` \`d\` ${prose} [notes.pdf, p. 3]`;

    expect(linkMaterialCitations(markdown, [citation()])).toContain(
      "[notes.pdf · p. 3](#material-citation-verified)",
    );
  });

  it("falls back to untouched text when backtick lookahead exhausts its budget", () => {
    const runs = Array.from({ length: 100 }, (_, index) => "`".repeat(index + 1)).join(" ");
    const markdown = `${runs} [notes.pdf, p. 3]`;

    expect(linkMaterialCitations(markdown, [citation()])).toBe(markdown);
  });

  it("treats an unmatched backtick as literal text", () => {
    const result = linkMaterialCitations("Use ` literally; see [notes.pdf, p. 3].", [citation()]);

    expect(result).toBe("Use ` literally; see [notes.pdf · p. 3](#material-citation-verified).");
  });

  it("leaves fenced code inside blockquotes and list items untouched", () => {
    const markdown = [
      "> ```md",
      "> [notes.pdf, p. 3]",
      "> ```",
      "- ```md",
      "  [notes.pdf, p. 3]",
      "  ```",
    ].join("\n");

    expect(linkMaterialCitations(markdown, [citation()])).toBe(markdown);
  });

  it("preserves inline code with embedded backticks", () => {
    const markdown = "``before ` [notes.pdf, p. 3] ` after``";

    expect(linkMaterialCitations(markdown, [citation()])).toBe(markdown);
  });

  it("preserves multiline inline code spans", () => {
    const markdown = ["``before", "[notes.pdf, p. 3]", "after``"].join("\n");

    expect(linkMaterialCitations(markdown, [citation()])).toBe(markdown);
  });
});
