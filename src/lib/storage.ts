import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { ApiError } from "@/lib/api";
import { MAX_MATERIAL_BYTES, type MaterialMimeType } from "@/lib/study/material-limits";
import { isImageMimeType } from "@/lib/utils";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const DEFAULT_MAX_USER_STORAGE_MB = 1024;

export function getUserStorageLimitBytes() {
  const megabytes = Number(process.env.MAX_USER_STORAGE_MB ?? DEFAULT_MAX_USER_STORAGE_MB);
  const safeMegabytes =
    Number.isFinite(megabytes) && megabytes > 0 ? megabytes : DEFAULT_MAX_USER_STORAGE_MB;
  return safeMegabytes * 1024 * 1024;
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MATERIAL_EXTENSIONS: Record<MaterialMimeType, string> = {
  "application/pdf": "pdf",
  "text/plain": "txt",
};

export function getUploadDir() {
  return path.resolve(
    /* turbopackIgnore: true */
    process.env.UPLOAD_DIR || path.join(process.cwd(), "data", "uploads"),
  );
}

async function ensureUploadDir() {
  await mkdir(getUploadDir(), { recursive: true });
}

export function detectImageMimeType(bytes: Buffer): string | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    bytes.length >= 6 &&
    bytes.subarray(0, 3).toString("ascii") === "GIF" &&
    ["87a", "89a"].includes(bytes.subarray(3, 6).toString("ascii"))
  ) {
    return "image/gif";
  }

  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export async function storeImage(input: {
  userId: string;
  filename: string;
  mimeType: string;
  bytes: Buffer;
}): Promise<{ storageKey: string; mimeType: string }> {
  if (!isImageMimeType(input.mimeType)) {
    throw new ApiError(400, "Only JPEG, PNG, WebP, and GIF images are supported");
  }

  const detectedMimeType = detectImageMimeType(input.bytes);
  if (!detectedMimeType) {
    throw new ApiError(400, "The uploaded file is not a supported image");
  }
  if (detectedMimeType !== input.mimeType) {
    throw new ApiError(400, "The uploaded image content does not match its declared type");
  }
  if (input.bytes.byteLength === 0) {
    throw new ApiError(400, "The image is empty");
  }
  if (input.bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new ApiError(413, "Each image must be 10 MB or smaller");
  }

  const extension = EXTENSIONS[detectedMimeType];
  if (!extension) throw new ApiError(400, "Unsupported image type");

  await ensureUploadDir();
  const directory = path.join(getUploadDir(), input.userId);
  await mkdir(directory, { recursive: true });

  const filename = `${randomUUID()}.${extension}`;
  const storageKey = path.posix.join(input.userId, filename);
  await writeFile(path.join(/* turbopackIgnore: true */ directory, filename), input.bytes);

  return { storageKey, mimeType: detectedMimeType };
}

export async function storeMaterial(input: {
  userId: string;
  mimeType: MaterialMimeType;
  bytes: Buffer;
}): Promise<{ storageKey: string }> {
  const extension = MATERIAL_EXTENSIONS[input.mimeType];
  if (!extension) throw new ApiError(400, "Only PDF and plain-text materials are supported");
  if (input.bytes.byteLength === 0) throw new ApiError(400, "The file is empty");
  if (input.bytes.byteLength > MAX_MATERIAL_BYTES) {
    throw new ApiError(413, "The material is too large");
  }

  const directory = path.join(getUploadDir(), input.userId, "materials");
  await mkdir(directory, { recursive: true });

  const filename = `${randomUUID()}.${extension}`;
  const storageKey = path.posix.join(input.userId, "materials", filename);
  const fullPath = path.join(/* turbopackIgnore: true */ directory, filename);

  try {
    await writeFile(fullPath, input.bytes);
  } catch (error) {
    await unlink(fullPath).catch(() => {
      // The write may have failed before creating the file.
    });
    throw error;
  }

  return { storageKey };
}

function resolveStoragePath(storageKey: string) {
  const root = getUploadDir();
  const resolved = path.resolve(/* turbopackIgnore: true */ root, storageKey);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new ApiError(400, "Invalid storage path");
  }
  return resolved;
}

export async function readStoredImage(storageKey: string): Promise<Buffer> {
  return readFile(resolveStoragePath(storageKey));
}

async function deleteStoredFile(storageKey: string) {
  try {
    await unlink(resolveStoragePath(storageKey));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      console.error("[storage] failed to delete an uploaded file", code ?? "unknown error");
    }
  }
}

export async function deleteStoredImage(storageKey: string) {
  await deleteStoredFile(storageKey);
}

export async function deleteStoredMaterial(storageKey: string) {
  await deleteStoredFile(storageKey);
}
