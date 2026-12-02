import { describe, expect, it } from "vitest";

import { pickAssignedModelId } from "./model-assignment";

describe("pickAssignedModelId", () => {
  it("keeps the conversation model when it is still available", () => {
    expect(
      pickAssignedModelId({
        availableModelIds: ["model-a", "model-b"],
        conversationModelId: "model-b",
        defaultModelId: "model-a",
      }),
    ).toBe("model-b");
  });

  it("falls back to the default when the conversation model is unavailable", () => {
    expect(
      pickAssignedModelId({
        availableModelIds: ["model-a"],
        conversationModelId: "model-b",
        defaultModelId: "model-a",
      }),
    ).toBe("model-a");
  });

  it("falls back to the default for a new conversation", () => {
    expect(
      pickAssignedModelId({
        availableModelIds: ["model-a"],
        conversationModelId: null,
        defaultModelId: "model-a",
      }),
    ).toBe("model-a");
  });

  it("returns null when no model is available", () => {
    expect(
      pickAssignedModelId({
        availableModelIds: [],
        conversationModelId: null,
        defaultModelId: null,
      }),
    ).toBeNull();
  });
});
