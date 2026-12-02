import { describe, expect, it } from "vitest";

import { mergeUnpersistedReplies, sentMessageIsPersisted } from "./reconcile";
import type { ChatMessage } from "@/types/chat";

function message(
  id: string,
  role: ChatMessage["role"] = "assistant",
  status: ChatMessage["status"] = "complete",
  createdAt = "2026-01-01T00:00:00.000Z",
): ChatMessage {
  return {
    id,
    role,
    parts: [{ type: "text", text: "partial reply" }],
    text: "partial reply",
    modelLabel: "Test model",
    thinkingMode: "fast",
    status,
    inputTokens: null,
    outputTokens: null,
    createdAt,
    attachments: [],
  };
}

describe("sentMessageIsPersisted", () => {
  it("matches the latest user message by text", () => {
    const messages = [message("user-1", "user"), message("assistant-1"), message("user-2", "user")];
    messages[2] = { ...messages[2]!, text: "hello" };

    expect(sentMessageIsPersisted(messages, "hello", [], new Set(["user-1"]))).toBe(true);
    expect(sentMessageIsPersisted(messages, "goodbye", [], new Set(["user-1"]))).toBe(false);
  });

  it("rejects an identical prompt that already existed before the send", () => {
    const old = message("user-1", "user");
    old.text = "continue";

    expect(sentMessageIsPersisted([old], "continue", [], new Set(["user-1"]))).toBe(false);
  });

  it("matches attachments by ID", () => {
    const attachment = {
      id: "attachment-1",
      filename: "diagram.png",
      mimeType: "image/png",
      sizeBytes: 10,
    };
    const user = message("user-1", "user");
    user.text = "";
    user.attachments = [attachment];

    expect(sentMessageIsPersisted([user], "", [attachment], new Set())).toBe(true);
    expect(
      sentMessageIsPersisted([user], "", [{ ...attachment, id: "attachment-2" }], new Set()),
    ).toBe(false);
    expect(sentMessageIsPersisted([user], "", [], new Set())).toBe(false);
  });
});

describe("mergeUnpersistedReplies", () => {
  it("keeps the synced messages when there are no unresolved replies", () => {
    const synced = [message("persisted")];
    expect(mergeUnpersistedReplies(synced, [])).toBe(synced);
  });

  it("does not duplicate a reply that the server already persisted", () => {
    const synced = [message("reply-1")];
    const result = mergeUnpersistedReplies(synced, [
      { reply: message("reply-1", "assistant", "stopped"), afterMessageId: null },
    ]);

    expect(result).toBe(synced);
  });

  it("inserts a reply after the user message it answered", () => {
    const synced = [
      message("user-1", "user", "complete"),
      message("reply-b", "assistant", "complete", "2026-01-01T00:02:00.000Z"),
    ];
    const result = mergeUnpersistedReplies(synced, [
      {
        reply: message("reply-a", "assistant", "error", "2026-01-01T00:01:00.000Z"),
        afterMessageId: "user-1",
      },
    ]);

    expect(result.map((item) => item.id)).toEqual(["user-1", "reply-a", "reply-b"]);
  });

  it("keeps multiple unresolved replies in chronological order", () => {
    const synced = [message("user-1", "user")];
    const result = mergeUnpersistedReplies(synced, [
      {
        reply: message("reply-a", "assistant", "error", "2026-01-01T00:01:00.000Z"),
        afterMessageId: "user-1",
      },
      {
        reply: message("reply-b", "assistant", "error", "2026-01-01T00:02:00.000Z"),
        afterMessageId: "user-1",
      },
    ]);

    expect(result.map((item) => item.id)).toEqual(["user-1", "reply-a", "reply-b"]);
  });

  it("appends a reply when its anchor is missing", () => {
    const synced = [message("persisted")];
    const result = mergeUnpersistedReplies(synced, [
      { reply: message("reply-a", "assistant", "error"), afterMessageId: "missing" },
    ]);

    expect(result.map((item) => item.id)).toEqual(["persisted", "reply-a"]);
  });
});
