import "server-only";

import { getDocumentProxy } from "unpdf";

import {
  MAX_MATERIAL_BYTES,
  MAX_MATERIAL_PAGES,
  MAX_MATERIAL_TEXT_CHARS,
  MIN_MATERIAL_TEXT_CHARS,
  type MaterialMimeType,
} from "@/lib/study/material-limits";

const PDF_HEADER = "%PDF-";
const PDF_HEADER_WINDOW = 1024;
const EXTRACTION_TIMEOUT_MS = 60_000;
const PDF_MAX_IMAGE_BYTES = 16 * 1024 * 1024;

export class MaterialExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MaterialExtractionError";
  }
}

export type ExtractedMaterial = {
  mimeType: MaterialMimeType;
  pageCount: number;
  pages: string[];
};

function toBuffer(bytes: Uint8Array): Buffer {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export function normalizePageText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function splitTextPages(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, "\n");
  const pages = normalized.split("\f").map(normalizePageText);

  while (pages.length > 1 && pages[pages.length - 1] === "") {
    pages.pop();
  }
  return pages;
}

export function countReadableChars(text: string): number {
  return text.replace(/\s/g, "").length;
}

export function hasUsableText(pages: string[]): boolean {
  return pages.some((page) => countReadableChars(page) >= MIN_MATERIAL_TEXT_CHARS);
}

function decodeUtf8Text(bytes: Uint8Array): string | null {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }

  if (!text.trim()) return null;

  let controlCharacters = 0;
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (code === 0) return null;
    const allowed = code === 0x09 || code === 0x0a || code === 0x0c || code === 0x0d;
    if (code < 0x20 && !allowed) controlCharacters += 1;
  }

  // Binary files often decode as UTF-8 but contain control bytes. A small
  // allowance keeps unusual text files readable without accepting executables.
  if (controlCharacters / text.length > 0.01) return null;
  return text;
}

export function detectMaterialMimeType(bytes: Uint8Array): MaterialMimeType | null {
  if (bytes.byteLength === 0) return null;

  if (findPdfHeader(bytes) !== null) return "application/pdf";

  if (decodeUtf8Text(bytes)) return "text/plain";
  return null;
}

function findPdfHeader(bytes: Uint8Array): number | null {
  const window = toBuffer(bytes).subarray(0, Math.min(bytes.byteLength, PDF_HEADER_WINDOW));
  const index = window.indexOf(PDF_HEADER);
  if (index < 0) return null;

  const version = window
    .subarray(index + PDF_HEADER.length, index + PDF_HEADER.length + 8)
    .toString("latin1");
  if (!/^\d+\.\d+/.test(version)) return null;

  // A plain-text document may mention "%PDF-1.7". Real PDFs with a prefix
  // contain binary bytes, not valid UTF-8 text, before the header.
  if (index > 0 && decodeUtf8Text(bytes.subarray(0, index)) !== null) {
    return null;
  }

  return index;
}

export function friendlyPdfError(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "PasswordException") {
    return "This PDF is password-protected. Remove the password and upload it again.";
  }
  if (name === "InvalidPDFException") {
    return "This file is not a valid PDF.";
  }
  return "This PDF could not be read. It may be damaged or use an unsupported format.";
}

export function sanitizeMaterialFilename(name: string, mimeType: MaterialMimeType): string {
  const fallback = mimeType === "application/pdf" ? "material.pdf" : "material.txt";
  const base = name
    .split(/[\\/]/)
    .pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();

  if (!base || base === "." || base === "..") return fallback;
  return base.slice(0, 255);
}

export function validateMaterialPages(pages: string[], mimeType: MaterialMimeType) {
  if (pages.length === 0) {
    throw new MaterialExtractionError("The file has no pages.");
  }
  if (pages.length > MAX_MATERIAL_PAGES) {
    throw new MaterialExtractionError(
      `Materials can have at most ${MAX_MATERIAL_PAGES} pages. Split the file and upload the parts separately.`,
    );
  }

  const totalCharacters = pages.reduce((total, page) => total + page.length, 0);
  if (totalCharacters > MAX_MATERIAL_TEXT_CHARS) {
    throw new MaterialExtractionError(
      "The extracted text is too large. Split the file and upload the parts separately.",
    );
  }

  if (!hasUsableText(pages)) {
    throw new MaterialExtractionError(
      mimeType === "application/pdf"
        ? "This PDF has no extractable text. Scanned or image-only PDFs are not supported yet."
        : "This text file is empty or has no readable text.",
    );
  }
}

async function extractPdfPages(bytes: Uint8Array): Promise<string[]> {
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>;
  try {
    // unpdf rejects Node's Buffer subclass and requires a plain Uint8Array.
    pdf = await getDocumentProxy(new Uint8Array(bytes), {
      maxImageSize: PDF_MAX_IMAGE_BYTES,
    });
  } catch (error) {
    throw new MaterialExtractionError(friendlyPdfError(error));
  }

  try {
    if (pdf.numPages === 0) {
      throw new MaterialExtractionError("This PDF has no pages.");
    }
    if (pdf.numPages > MAX_MATERIAL_PAGES) {
      throw new MaterialExtractionError(
        `Materials can have at most ${MAX_MATERIAL_PAGES} pages. Split the file and upload the parts separately.`,
      );
    }

    const deadline = Date.now() + EXTRACTION_TIMEOUT_MS;
    const pages: string[] = [];
    let totalCharacters = 0;

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      if (Date.now() > deadline) {
        throw new MaterialExtractionError("This PDF took too long to read. Try a smaller file.");
      }

      const page = await pdf.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        let pageText = "";
        let pageCharacters = 0;

        for (const item of content.items) {
          if (!("str" in item) || typeof item.str !== "string") continue;

          if (totalCharacters + pageCharacters + item.str.length > MAX_MATERIAL_TEXT_CHARS) {
            throw new MaterialExtractionError(
              "The extracted text is too large. Split the file and upload the parts separately.",
            );
          }

          pageText += item.str;
          pageCharacters += item.str.length;
          pageText += item.hasEOL ? "\n" : "";
        }

        const normalized = normalizePageText(pageText);
        totalCharacters += normalized.length;
        if (totalCharacters > MAX_MATERIAL_TEXT_CHARS) {
          throw new MaterialExtractionError(
            "The extracted text is too large. Split the file and upload the parts separately.",
          );
        }
        pages.push(normalized);
      } finally {
        await page.cleanup();
      }
    }

    return pages;
  } catch (error) {
    if (error instanceof MaterialExtractionError) throw error;
    throw new MaterialExtractionError(friendlyPdfError(error));
  } finally {
    // unpdf's declaration omits `loadingTask`, but its implementation exposes
    // it and uses it to destroy documents. Without this, PDF resources leak.
    const loadingTask = (pdf as typeof pdf & { loadingTask?: { destroy: () => Promise<void> } })
      .loadingTask;
    try {
      await loadingTask?.destroy();
    } catch {
      // Cleanup failures must not mask the extraction result.
    }
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new MaterialExtractionError(message)), timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export async function extractMaterial(input: { bytes: Uint8Array }): Promise<ExtractedMaterial> {
  if (input.bytes.byteLength === 0) {
    throw new MaterialExtractionError("The file is empty.");
  }
  if (input.bytes.byteLength > MAX_MATERIAL_BYTES) {
    throw new MaterialExtractionError(
      `Materials must be ${MAX_MATERIAL_BYTES / (1024 * 1024)} MB or smaller.`,
    );
  }

  const mimeType = detectMaterialMimeType(input.bytes);
  if (!mimeType) {
    throw new MaterialExtractionError("Only PDF and UTF-8 plain-text files are supported.");
  }

  let pages: string[];
  if (mimeType === "application/pdf") {
    pages = await withTimeout(
      extractPdfPages(input.bytes),
      EXTRACTION_TIMEOUT_MS,
      "This PDF took too long to read. Try a smaller file.",
    );
  } else {
    pages = splitTextPages(decodeUtf8Text(input.bytes) ?? "");
  }

  validateMaterialPages(pages, mimeType);

  return {
    mimeType,
    pageCount: pages.length,
    pages,
  };
}
