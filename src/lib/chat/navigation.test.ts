import { describe, expect, it } from "vitest";

import { stoppedChatPath } from "./navigation";

describe("stoppedChatPath", () => {
  it("opens the saved conversation when a new chat is stopped", () => {
    expect(
      stoppedChatPath({
        regenerate: false,
        wasNewConversation: true,
        conversationId: "0c6ae38f-ecf7-4ba0-be60-8f5726562d12",
      }),
    ).toBe("/c/0c6ae38f-ecf7-4ba0-be60-8f5726562d12");
  });

  it("keeps an existing conversation on its current route", () => {
    expect(
      stoppedChatPath({
        regenerate: false,
        wasNewConversation: false,
        conversationId: "0c6ae38f-ecf7-4ba0-be60-8f5726562d12",
      }),
    ).toBeNull();
  });

  it("does not navigate while regenerating", () => {
    expect(
      stoppedChatPath({
        regenerate: true,
        wasNewConversation: true,
        conversationId: "0c6ae38f-ecf7-4ba0-be60-8f5726562d12",
      }),
    ).toBeNull();
  });

  it("does not navigate when the response headers did not arrive", () => {
    expect(
      stoppedChatPath({
        regenerate: false,
        wasNewConversation: true,
        conversationId: null,
      }),
    ).toBeNull();
  });
});
