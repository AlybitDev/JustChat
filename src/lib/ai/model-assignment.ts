export function pickAssignedModelId(input: {
  availableModelIds: readonly string[];
  hasConversation: boolean;
  conversationModelId: string | null;
  defaultModelId: string | null;
}): string | null {
  const { availableModelIds, hasConversation, conversationModelId, defaultModelId } = input;

  if (hasConversation) {
    return conversationModelId && availableModelIds.includes(conversationModelId)
      ? conversationModelId
      : null;
  }

  return defaultModelId;
}
