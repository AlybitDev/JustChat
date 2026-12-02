import { describe, expect, it } from "vitest";

import { pickAssignedModelId } from "./model-assignment";

describe("pickAssignedModelId", () => {
  it("keeps the conversation model when it is still available", () => {
    expect(
      pickAssignedModelId({
        availableModelIds: ["model-a", "model-b"],
        hasConversation: true,
        conversationModelId: "model-b",
        defaultModelId: "model-a",
      }),
    ).toBe("model-b");
  });

  it("returns null when the conversation model is unavailable", () => {
    expect(
      pickAssignedModelId({
        availableModelIds: ["model-a"],
        hasConversation: true,
        conversationModelId: "model-b",
        defaultModelId: "model-a",
      }),
    ).toBeNull();
  });

  it("returns null when the conversation model was deleted", () => {
    expect(
      pickAssignedModelId({
        availableModelIds: ["model-a"],
        hasConversation: true,
        conversationModelId: null,
        defaultModelId: "model-a",
      }),
    ).toBeNull();
  });

  it("falls back to the default for a new conversation", () => {
    expect(
      pickAssignedModelId({
        availableModelIds: ["model-a"],
        hasConversation: false,
        conversationModelId: null,
        defaultModelId: "model-a",
      }),
    ).toBe("model-a");
  });

  it("returns null when no model is available", () => {
    expect(
      pickAssignedModelId({
        availableModelIds: [],
        hasConversation: false,
        conversationModelId: null,
        defaultModelId: null,
      }),
    ).toBeNull();
  });
});
