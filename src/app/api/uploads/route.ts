import { NextResponse } from "next/server";

import { ApiError, handleRouteError } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { attachments } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { deleteStoredImage, storeImage } from "@/lib/storage";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const settings = await getSettings();

    if (settings.maxImagesPerMessage === 0) {
      throw new ApiError(403, "Image uploads are disabled on this deployment");
    }

    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (
      Number.isFinite(contentLength) &&
      contentLength > settings.maxImagesPerMessage * 10 * 1024 * 1024 + 1024 * 1024
    ) {
      throw new ApiError(413, "The upload is too large");
    }

    const formData = await request.formData();
    const files = formData.getAll("files").filter((value): value is File => value instanceof File);

    if (files.length === 0) throw new ApiError(400, "Choose at least one image");
    if (files.length > settings.maxImagesPerMessage) {
      throw new ApiError(
        400,
        `You can upload at most ${settings.maxImagesPerMessage} images at a time`,
      );
    }

    const stored: Array<{
      storageKey: string;
      filename: string;
      mimeType: string;
      sizeBytes: number;
    }> = [];

    try {
      for (const file of files) {
        const bytes = Buffer.from(await file.arrayBuffer());
        const { storageKey } = await storeImage({
          userId: user.id,
          filename: file.name,
          mimeType: file.type,
          bytes,
        });
        stored.push({
          storageKey,
          filename: (file.name || "image").slice(0, 255),
          mimeType: file.type,
          sizeBytes: bytes.byteLength,
        });
      }
    } catch (error) {
      await Promise.all(stored.map((item) => deleteStoredImage(item.storageKey)));
      throw error;
    }

    const db = getDb();
    let rows: Array<typeof attachments.$inferSelect>;
    try {
      rows = await db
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
