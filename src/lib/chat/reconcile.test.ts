import { describe, expect, it } from "vitest";

import { mergeUnpersistedReply } from "./reconcile";
import type { ChatMessage } from "@/types/chat";

function message(id: string, status: ChatMessage["status"] = "complete"): ChatMessage {
  return {
    id,
    role: "assistant",
    parts: [{ type: "text", text: "partial reply" }],
    text: "partial reply",
    modelLabel: "Test model",
    thinkingMode: "fast",
    status,
    inputTokens: null,
    outputTokens: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    attachments: [],
  };
}

describe("mergeUnpersistedReply", () => {
  it("keeps the synced messages when there is no local reply", () => {
    const synced = [message("persisted")];
    expect(mergeUnpersistedReply(synced, null)).toBe(synced);
  });

  it("does not duplicate a reply that the server already persisted", () => {
    const synced = [message("reply-1")];
    expect(mergeUnpersistedReply(synced, message("reply-1", "stopped"))).toBe(synced);
  });

  it("appends a local reply that the snapshot does not contain", () => {
    const synced = [message("persisted")];
    const result = mergeUnpersistedReply(synced, message("reply-1", "error"));

    expect(result).toHaveLength(2);
    expect(result.at(-1)).toMatchObject({ id: "reply-1", status: "error" });
  });
});
