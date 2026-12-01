import { and, count, eq, isNull, sum } from "drizzle-orm";
import { NextResponse } from "next/server";

import { ApiError, handleRouteError } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { attachments, users } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import {
  deleteStoredImage,
  getUserStorageLimitBytes,
  MAX_IMAGE_BYTES,
  storeImage,
} from "@/lib/storage";

export const runtime = "nodejs";

async function readFormDataWithLimit(request: Request, maxBytes: number) {
  const contentType = request.headers.get("content-type");
  if (!contentType?.includes("multipart/form-data")) {
    throw new ApiError(400, "Upload must be multipart/form-data");
  }

  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "The upload body is missing");

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new ApiError(413, "The upload is too large");
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "Could not read the upload");
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return await new Response(body, { headers: { "content-type": contentType } }).formData();
  } catch {
    throw new ApiError(400, "Could not parse the upload");
  }
}

export async function GET() {
  try {
    const user = await requireUser();
    const db = getDb();
    const rows = await db
      .select()
      .from(attachments)
      .where(and(eq(attachments.userId, user.id), isNull(attachments.messageId)))
      .orderBy(attachments.createdAt);

    return NextResponse.json({
      attachments: rows.map((row) => ({
        id: row.id,
        filename: row.filename,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
      })),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const settings = await getSettings();

    if (settings.maxImagesPerMessage === 0) {
      throw new ApiError(403, "Image uploads are disabled on this deployment");
    }

    const maxBytes = settings.maxImagesPerMessage * MAX_IMAGE_BYTES + 1024 * 1024;
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw new ApiError(413, "The upload is too large");
    }

    const formData = await readFormDataWithLimit(request, maxBytes);
    const files = formData.getAll("files").filter((value): value is File => value instanceof File);

    if (files.length === 0) throw new ApiError(400, "Choose at least one image");
    if (files.length > settings.maxImagesPerMessage) {
      throw new ApiError(
        400,
        `You can upload at most ${settings.maxImagesPerMessage} images at a time`,
      );
    }

    const incomingBytes = files.reduce((total, file) => total + file.size, 0);
    const stored: Array<{
      storageKey: string;
      filename: string;
      mimeType: string;
      sizeBytes: number;
    }> = [];

    const db = getDb();
    let rows: Array<typeof attachments.$inferSelect>;

    try {
      rows = await db.transaction(async (tx) => {
        // Serialize quota checks, file writes, and row inserts for one user.
        const [lockedUser] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, user.id))
          .limit(1)
          .for("update");
        if (!lockedUser) throw new ApiError(401, "You must be signed in");

        const [pending] = await tx
          .select({ value: count() })
          .from(attachments)
          .where(and(eq(attachments.userId, user.id), isNull(attachments.messageId)));

        if ((pending?.value ?? 0) + files.length > settings.maxImagesPerMessage) {
          throw new ApiError(
            400,
            "You already have the maximum number of images waiting to be sent. Send or remove them first.",
          );
        }

        const [usedStorage] = await tx
          .select({ value: sum(attachments.sizeBytes) })
          .from(attachments)
          .where(eq(attachments.userId, user.id));

        if (Number(usedStorage?.value ?? 0) + incomingBytes > getUserStorageLimitBytes()) {
          throw new ApiError(413, "This account has reached its image storage limit");
        }

        for (const file of files) {
          const bytes = Buffer.from(await file.arrayBuffer());
          const { storageKey, mimeType } = await storeImage({
            userId: user.id,
            filename: file.name,
            mimeType: file.type,
            bytes,
          });
          stored.push({
            storageKey,
            filename: (file.name || "image").slice(0, 255),
            mimeType,
            sizeBytes: bytes.byteLength,
          });
        }

        return tx
          .insert(attachments)
          .values(
            stored.map((item) => ({
              userId: user.id,
              filename: item.filename,
              mimeType: item.mimeType,
              sizeBytes: item.sizeBytes,
              storageKey: item.storageKey,
            })),
          )
          .returning();
      });
    } catch (error) {
      await Promise.all(stored.map((item) => deleteStoredImage(item.storageKey)));
      throw error;
    }

    return NextResponse.json({
      attachments: rows.map((row) => ({
        id: row.id,
        filename: row.filename,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
      })),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
