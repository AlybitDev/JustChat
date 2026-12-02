import "server-only";

import type { ModelMessage, UserContent } from "ai";

import { ApiError } from "@/lib/api";
import type { MessageWithAttachments } from "@/lib/chat/service";
import type { Model } from "@/lib/db/schema";
import { readStoredImage } from "@/lib/storage";
import { estimatePartsTokens, getContextLimit, selectContextMessages } from "./tokens";

type Candidate = {
  id: string;
  role: "user" | "assistant";
  tokens: number;
  row: MessageWithAttachments;
};

export async function buildChatContext(input: {
  rows: MessageWithAttachments[];
  latestUserMessageId: string;
  maxContextTokens: number;
  model: Model;
  reserveTokens?: number;
}): Promise<{
  messages: ModelMessage[];
  estimatedTokens: number;
  contextLimit: number;
  trimmed: boolean;
}> {
  const contextLimit = Math.max(
    1024,
    getContextLimit({
      maxContextTokens: input.maxContextTokens,
      modelContextWindow: input.model.contextWindow,
      maxOutputTokens: input.model.maxOutputTokens,
    }) - (input.reserveTokens ?? 0),
  );

  const candidates: Candidate[] = input.rows
    .filter(
      ({ message }) =>
        message.role === "user" ||
        (message.role === "assistant" &&
          message.status !== "error" &&
          message.status !== "streaming"),
    )
    .map((row) => {
      const includeImages = row.message.id === input.latestUserMessageId;
      return {
        id: row.message.id,
        role: row.message.role as "user" | "assistant",
        tokens: estimatePartsTokens(row.message.parts, includeImages),
        row,
      };
    })
    .filter((candidate) => candidate.tokens > 0 || candidate.row.message.text.length > 0);

  if (candidates.length === 0) {
    throw new ApiError(400, "There is no message to send");
  }

  const latest = candidates.find((candidate) => candidate.id === input.latestUserMessageId);
  if (!latest) {
    throw new ApiError(400, "The latest message could not be found");
  }
  if (latest.tokens > contextLimit) {
    throw new ApiError(
      400,
      "This message is larger than the configured context limit. Shorten it or raise the limit in justchat.toml.",
    );
  }

  const selected = selectContextMessages(candidates, contextLimit);
  const messages: ModelMessage[] = [];

  for (const candidate of selected.selected) {
    const { message, attachments: messageAttachments } = candidate.row;
    if (message.role === "assistant") {
      if (message.text.trim()) {
        messages.push({ role: "assistant", content: message.text });
      }
      continue;
    }

    const text = message.parts
      .filter((part): part is { type: "text"; text: string } => part.type === "text")
      .map((part) => part.text)
      .join("\n")
      .trim();

    if (message.id !== input.latestUserMessageId) {
      messages.push({
        role: "user",
        content: text || "[Earlier image attachment omitted from context]",
      });
      continue;
    }

    const imageAttachments = messageAttachments.filter((attachment) =>
      attachment.mimeType.startsWith("image/"),
    );

    if (imageAttachments.length === 0) {
      messages.push({ role: "user", content: text || "[Empty message]" });
      continue;
    }

    const content: UserContent = [];
    if (text) content.push({ type: "text", text });

    for (const attachment of imageAttachments) {
      try {
        const bytes = await readStoredImage(attachment.storageKey);
        content.push({
          type: "image",
          image: new Uint8Array(bytes),
          mediaType: attachment.mimeType,
        });
      } catch {
        content.push({ type: "text", text: "[An attached image could not be loaded]" });
      }
    }

    messages.push({ role: "user", content });
  }

  if (messages.length === 0) {
    throw new ApiError(400, "There is no message to send");
  }

  return {
    messages,
    estimatedTokens: selected.totalTokens,
    contextLimit,
    trimmed: selected.trimmed,
  };
}
