import type { AttachmentMeta, ChatMessage } from "@/types/chat";

export type UnpersistedReply = {
  reply: ChatMessage;
  /** Insert the reply after this persisted message when possible. */
  afterMessageId: string | null;
};

/**
 * Keep locally received replies visible when the server snapshot does not yet
 * contain their assistant IDs. Replies are inserted after the user message they
 * answered, or appended when that anchor is unavailable.
 */
/** Check whether the latest persisted user message matches a send attempt. */
export function sentMessageIsPersisted(
  messages: ChatMessage[],
  content: string,
  attachments: AttachmentMeta[],
  preSendUserMessageIds: ReadonlySet<string>,
): boolean {
  const lastUser = [...messages].reverse().find((message) => message.role === "user");
  if (!lastUser || preSendUserMessageIds.has(lastUser.id) || lastUser.text !== content) {
    return false;
  }

  const persistedIds = new Set(lastUser.attachments.map((attachment) => attachment.id));
  return (
    attachments.length === lastUser.attachments.length &&
    attachments.every((attachment) => persistedIds.has(attachment.id))
  );
}

export function mergeUnpersistedReplies(
  syncedMessages: ChatMessage[],
  unresolvedReplies: UnpersistedReply[],
): ChatMessage[] {
  const syncedIds = new Set(syncedMessages.map((message) => message.id));
  const pending = unresolvedReplies
    .filter((entry) => !syncedIds.has(entry.reply.id))
    .sort((first, second) => first.reply.createdAt.localeCompare(second.reply.createdAt));

  if (pending.length === 0) return syncedMessages;

  const result = [...syncedMessages];
  const pendingIds = new Set(pending.map((entry) => entry.reply.id));

  for (const entry of pending) {
    const anchorIndex = entry.afterMessageId
      ? result.findIndex((message) => message.id === entry.afterMessageId)
      : -1;

    if (anchorIndex === -1) {
      result.push(entry.reply);
      continue;
    }

    let insertAt = anchorIndex + 1;
    while (insertAt < result.length && pendingIds.has(result[insertAt]!.id)) {
      insertAt += 1;
    }
    result.splice(insertAt, 0, entry.reply);
  }

  return result;
}
