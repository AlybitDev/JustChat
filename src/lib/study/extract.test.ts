import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  detectMaterialMimeType,
  extractMaterial,
  friendlyPdfError,
  hasUsableText,
  normalizePageText,
  sanitizeMaterialFilename,
  splitTextPages,
  validateMaterialPages,
} from "./extract";
import { MAX_MATERIAL_PAGES, MAX_MATERIAL_TEXT_CHARS } from "./material-limits";

const fixture = readFileSync(
  fileURLToPath(new URL("./fixtures/material-sample.pdf", import.meta.url)),
);

describe("material type detection", () => {
  it("detects PDFs and UTF-8 text from their content", () => {
    expect(detectMaterialMimeType(Buffer.from("%PDF-1.7\nbody"))).toBe("application/pdf");
    expect(detectMaterialMimeType(Buffer.from("Chapter 1\nLinear algebra"))).toBe("text/plain");
  });

  it("does not treat a text file that mentions the PDF marker as a PDF", () => {
    expect(
      detectMaterialMimeType(
        Buffer.from("These notes explain the %PDF-1.7 marker used in PDF headers."),
      ),
    ).toBe("text/plain");
    expect(detectMaterialMimeType(Buffer.from("The %PDF- marker has no version."))).toBe(
      "text/plain",
    );
  });

  it("accepts a PDF with a small binary prefix", () => {
    expect(detectMaterialMimeType(Buffer.concat([Buffer.from([0x00, 0x01, 0x02]), fixture]))).toBe(
      "application/pdf",
    );
  });

  it("rejects empty and binary files", () => {
    expect(detectMaterialMimeType(Buffer.alloc(0))).toBeNull();
    expect(detectMaterialMimeType(Buffer.from([0x00, 0x01, 0x02, 0x03]))).toBeNull();
    expect(detectMaterialMimeType(Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]))).toBeNull();
  });
});

describe("page normalization", () => {
  it("normalizes line endings, trailing spaces, and blank lines", () => {
    expect(normalizePageText("  first  \r\n\r\n\r\n\r\nsecond\t \rthird  ")).toBe(
      "first\n\nsecond\nthird",
    );
  });

  it("splits text on form feeds and drops trailing empty pages", () => {
    expect(splitTextPages("alpha\fbeta\f")).toEqual(["alpha", "beta"]);
    expect(splitTextPages("alpha\f\fbeta")).toEqual(["alpha", "", "beta"]);
  });

  it("requires a page with at least 20 readable characters", () => {
    expect(hasUsableText(["Page 1", "Page 2"])).toBe(false);
    expect(hasUsableText(["Page 1", "A full sentence of readable text."])).toBe(true);
  });
});

describe("material page limits", () => {
  it("rejects too many pages", () => {
    const pages = Array.from({ length: MAX_MATERIAL_PAGES + 1 }, () => "Readable page text.");
    expect(() => validateMaterialPages(pages, "application/pdf")).toThrow(
      `at most ${MAX_MATERIAL_PAGES} pages`,
    );
  });

  it("rejects too much extracted text", () => {
    const pages = Array.from({ length: MAX_MATERIAL_PAGES }, () => "x".repeat(20_000));
    expect(() => validateMaterialPages(pages, "text/plain")).toThrow(
      "The extracted text is too large.",
    );
    expect(pages.join("").length).toBeGreaterThan(MAX_MATERIAL_TEXT_CHARS);
  });

  it("explains why a scanned PDF is rejected", () => {
    expect(() => validateMaterialPages(["1", "2", "3"], "application/pdf")).toThrow(
      "Scanned or image-only PDFs are not supported yet",
    );
  });
});

describe("material filenames", () => {
  it("strips paths and control characters", () => {
    expect(sanitizeMaterialFilename("../../notes.pdf", "application/pdf")).toBe("notes.pdf");
    expect(sanitizeMaterialFilename("chap\u0000ter.txt", "text/plain")).toBe("chapter.txt");
  });

  it("falls back to a safe name", () => {
    expect(sanitizeMaterialFilename("", "application/pdf")).toBe("material.pdf");
    expect(sanitizeMaterialFilename("   ", "text/plain")).toBe("material.txt");
    expect(sanitizeMaterialFilename("..", "application/pdf")).toBe("material.pdf");
  });
});

describe("PDF error messages", () => {
  it("maps password and invalid PDF errors to safe messages", () => {
    const passwordError = Object.assign(new Error("no password"), { name: "PasswordException" });
    const invalidError = Object.assign(new Error("bad xref"), { name: "InvalidPDFException" });
    expect(friendlyPdfError(passwordError)).toContain("password-protected");
    expect(friendlyPdfError(invalidError)).toContain("not a valid PDF");
    expect(friendlyPdfError(new Error("boom"))).toContain("could not be read");
  });
});

describe("extractMaterial", () => {
  it("extracts page-aware text from a real PDF", async () => {
    const result = await extractMaterial({ bytes: fixture });

    expect(result.mimeType).toBe("application/pdf");
    expect(result.pageCount).toBe(2);
    expect(result.pages[0]).toContain("JustChat materials fixture");
    expect(result.pages[0]).toContain("Linear algebra");
    expect(result.pages[1]).toContain("eigenvalues and eigenvectors");
    expect(result.pages[1]).not.toContain("JustChat materials fixture");
  });

  it("splits plain text into form-feed pages", async () => {
    const result = await extractMaterial({
      bytes: Buffer.from("First page has enough content.\fSecond page has enough content too."),
    });

    expect(result.mimeType).toBe("text/plain");
    expect(result.pageCount).toBe(2);
    expect(result.pages).toEqual([
      "First page has enough content.",
      "Second page has enough content too.",
    ]);
  });

  it("rejects empty files and unsupported content", async () => {
    await expect(extractMaterial({ bytes: Buffer.alloc(0) })).rejects.toThrow("empty");
    await expect(extractMaterial({ bytes: Buffer.from([0x00, 0x01]) })).rejects.toThrow(
      "Only PDF and UTF-8 plain-text files",
    );
  });
});
