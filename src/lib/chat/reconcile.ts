import type { ChatMessage } from "@/types/chat";

/**
 * Keep a locally received reply visible when the server snapshot does not yet
 * contain its assistant ID. This covers a stopped send that is still being
 * persisted and a failed persistence where no row will ever appear.
 */
export function mergeUnpersistedReply(
  syncedMessages: ChatMessage[],
  localReply: ChatMessage | null,
): ChatMessage[] {
  if (!localReply || syncedMessages.some((message) => message.id === localReply.id)) {
    return syncedMessages;
  }

  return [...syncedMessages, localReply];
}
