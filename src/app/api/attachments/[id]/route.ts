import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { ApiError, handleRouteError } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { attachments } from "@/lib/db/schema";
import { deleteStoredImage, readStoredImage } from "@/lib/storage";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const db = getDb();
    const [attachment] = await db
      .select()
      .from(attachments)
      .where(and(eq(attachments.id, id), eq(attachments.userId, user.id)))
      .limit(1);

    if (!attachment) throw new ApiError(404, "Attachment not found");

    const bytes = await readStoredImage(attachment.storageKey);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(attachment.filename)}`,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const db = getDb();
    const [attachment] = await db
      .select()
      .from(attachments)
      .where(and(eq(attachments.id, id), eq(attachments.userId, user.id)))
      .limit(1);

    if (!attachment) throw new ApiError(404, "Attachment not found");
    if (attachment.messageId) {
      throw new ApiError(400, "Attached images cannot be removed from a sent message");
    }

    await db.delete(attachments).where(eq(attachments.id, attachment.id));
    await deleteStoredImage(attachment.storageKey);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
