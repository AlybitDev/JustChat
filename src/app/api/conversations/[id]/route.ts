import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { ApiError, handleRouteError, parseJsonBody } from "@/lib/api";
import { requireUser } from "@/lib/auth/session";
import { getConversation, toChatMessages } from "@/lib/chat/service";
import { getDb } from "@/lib/db";
import { attachments, conversations, messages } from "@/lib/db/schema";
import { deleteStoredImage } from "@/lib/storage";
import { conversationTitleSchema, uuidParamSchema } from "@/lib/validators";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseConversationId(rawId: string) {
  const parsed = uuidParamSchema.safeParse(rawId);
  if (!parsed.success) throw new ApiError(404, "Conversation not found");
  return parsed.data;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseConversationId(rawId);
    const conversation = await getConversation(user.id, id);
    if (!conversation) throw new ApiError(404, "Conversation not found");

    const { messages } = await toChatMessages(conversation.id);
    return NextResponse.json({ messages });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseConversationId(rawId);
    const conversation = await getConversation(user.id, id);
    if (!conversation) throw new ApiError(404, "Conversation not found");

    const input = await parseJsonBody(request, conversationTitleSchema);
    const db = getDb();
    await db
      .update(conversations)
      .set({ title: input.title, updatedAt: new Date() })
      .where(eq(conversations.id, conversation.id));

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseConversationId(rawId);
    const conversation = await getConversation(user.id, id);
    if (!conversation) throw new ApiError(404, "Conversation not found");

    const db = getDb();
    const storedFiles = await db
      .select({ storageKey: attachments.storageKey })
      .from(attachments)
      .innerJoin(messages, eq(attachments.messageId, messages.id))
      .where(eq(messages.conversationId, conversation.id));

    await db
      .delete(conversations)
      .where(and(eq(conversations.id, conversation.id), eq(conversations.userId, user.id)));

    await Promise.all(storedFiles.map((file) => deleteStoredImage(file.storageKey)));

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
