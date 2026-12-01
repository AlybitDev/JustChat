import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { ApiError, handleRouteError } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { attachments } from "@/lib/db/schema";
import { deleteStoredImage, readStoredImage } from "@/lib/storage";
import { uuidParamSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseId(rawId: string) {
  const parsed = uuidParamSchema.safeParse(rawId);
  if (!parsed.success) throw new ApiError(404, "Attachment not found");
  return parsed.data;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);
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
        "Cache-Control": "no-store",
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
    const { id: rawId } = await context.params;
    const id = parseId(rawId);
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

    const deleted = await db
      .delete(attachments)
      .where(
        and(
          eq(attachments.id, attachment.id),
          eq(attachments.userId, user.id),
          isNull(attachments.messageId),
        ),
      )
      .returning({ id: attachments.id });

    if (deleted.length === 0) {
      throw new ApiError(400, "Attached images cannot be removed from a sent message");
    }

    await deleteStoredImage(attachment.storageKey);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
