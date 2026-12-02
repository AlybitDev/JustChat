export function pickAssignedModelId(input: {
  availableModelIds: readonly string[];
  conversationModelId: string | null;
  defaultModelId: string | null;
}): string | null {
  const { availableModelIds, conversationModelId, defaultModelId } = input;

  if (conversationModelId && availableModelIds.includes(conversationModelId)) {
    return conversationModelId;
  }

  return defaultModelId;
}
