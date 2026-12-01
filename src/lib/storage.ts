import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { ApiError } from "@/lib/api";
import { isImageMimeType } from "@/lib/utils";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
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

export async function storeImage(input: {
  userId: string;
  filename: string;
  mimeType: string;
  bytes: Buffer;
}): Promise<{ storageKey: string }> {
  if (!isImageMimeType(input.mimeType)) {
    throw new ApiError(400, "Only JPEG, PNG, WebP, and GIF images are supported");
  }
  if (input.bytes.byteLength === 0) {
    throw new ApiError(400, "The image is empty");
  }
  if (input.bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new ApiError(413, "Each image must be 10 MB or smaller");
  }

  const extension = EXTENSIONS[input.mimeType];
  if (!extension) throw new ApiError(400, "Unsupported image type");

  await ensureUploadDir();
  const directory = path.join(getUploadDir(), input.userId);
  await mkdir(directory, { recursive: true });

  const filename = `${randomUUID()}.${extension}`;
  const storageKey = path.posix.join(input.userId, filename);
  await writeFile(path.join(/* turbopackIgnore: true */ directory, filename), input.bytes);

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

export async function deleteStoredImage(storageKey: string) {
  try {
    await unlink(resolveStoragePath(storageKey));
  } catch {
    // Best-effort cleanup; a missing file is not an application error.
  }
}
