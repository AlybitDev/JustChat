/**
 * Route to open after the user stops a stream.
 *
 * The server creates a new conversation before it starts streaming, so once
 * the response headers arrive the chat is already saved. Open that saved chat
 * instead of leaving the optimistic exchange on `/new`. Regenerations,
 * existing conversations, and aborts caused by component unmount stay on the
 * current route.
 */
export function stoppedChatPath(input: {
  regenerate: boolean;
  wasNewConversation: boolean;
  conversationId: string | null;
  stoppedByUser: boolean;
}): string | null {
  if (
    !input.stoppedByUser ||
    input.regenerate ||
    !input.wasNewConversation ||
    !input.conversationId
  ) {
    return null;
  }

  return `/c/${input.conversationId}`;
}
