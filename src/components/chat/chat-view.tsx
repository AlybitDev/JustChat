/* eslint-disable @next/next/no-img-element */
"use client";

import {
  AlertCircle,
  ArrowUp,
  Brain,
  Check,
  Code2,
  Copy,
  GraduationCap,
  ImagePlus,
  LineChart,
  Loader2,
  PenLine,
  RotateCcw,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { toast } from "sonner";

import { ContextMeter } from "@/components/chat/context-meter";
import { Markdown } from "@/components/chat/markdown";
import { ModelPicker } from "@/components/chat/model-picker";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  estimateChatMessageTokens,
  estimateTextTokens,
  getContextLimit,
  IMAGE_TOKEN_ESTIMATE,
} from "@/lib/ai/tokens";
import { conversationMessagesResponseSchema, pendingUploadsResponseSchema } from "@/lib/validators";
import { cn, formatTokens } from "@/lib/utils";
import type {
  AppSettingsValues,
  AttachmentMeta,
  ChatMessage,
  ChatPart,
  ModelOption,
  ThinkingMode,
} from "@/types/chat";

type ChatViewProps = {
  conversationId: string | null;
  initialMessages: ChatMessage[];
  models: ModelOption[];
  defaultModelId: string | null;
  settings: AppSettingsValues;
};

type PendingAttachment = AttachmentMeta;

const suggestions = [
  {
    label: "Code",
    prompt: "Help me design a clean TypeScript module for a feature I am building.",
    icon: Code2,
  },
  {
    label: "Strategize",
    prompt: "Help me think through a decision with clear trade-offs and a recommendation.",
    icon: LineChart,
  },
  {
    label: "Create",
    prompt: "Help me brainstorm a few distinctive names and directions for a new project.",
    icon: Sparkles,
  },
  {
    label: "Write",
    prompt: "Help me write a concise, warm message that gets to the point.",
    icon: PenLine,
  },
  {
    label: "Learn",
    prompt: "Explain this topic to me from first principles, with a simple example.",
    icon: GraduationCap,
  },
];

function decodeHeader(value: string | null) {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1">
      <span className="animate-blink bg-muted-foreground size-1.5 rounded-full [animation-delay:0ms]" />
      <span className="animate-blink bg-muted-foreground size-1.5 rounded-full [animation-delay:150ms]" />
      <span className="animate-blink bg-muted-foreground size-1.5 rounded-full [animation-delay:300ms]" />
    </span>
  );
}

function MessageItem({
  message,
  isLastAssistant,
  isStreaming,
  onRegenerate,
}: {
  message: ChatMessage;
  isLastAssistant: boolean;
  isStreaming: boolean;
  onRegenerate: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopied(true);
      toast.success("Message copied");
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy the message");
    }
  }

  if (message.role === "user") {
    return (
      <div className="animate-fade-in flex justify-end">
        <div className="bg-user-bubble max-w-[88%] rounded-2xl rounded-br-md px-4 py-3 sm:max-w-[80%]">
          {message.attachments.length > 0 ? (
            <div
              className={cn(
                "mb-3 grid gap-2",
                message.attachments.length === 1 ? "grid-cols-1" : "grid-cols-2",
              )}
            >
              {message.attachments.map((attachment) => (
                <a
                  className="overflow-hidden rounded-xl border border-black/5 dark:border-white/5"
                  href={`/api/attachments/${attachment.id}`}
                  key={attachment.id}
                  rel="noreferrer"
                  target="_blank"
                >
                  <img
                    alt={attachment.filename}
                    className="max-h-72 w-full object-cover"
                    src={`/api/attachments/${attachment.id}`}
                  />
                </a>
              ))}
            </div>
          ) : null}
          {message.text ? (
            <p className="text-[0.9375rem] leading-relaxed whitespace-pre-wrap">{message.text}</p>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="group animate-fade-in flex gap-3 sm:gap-4">
      <div className="border-border bg-card mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border">
        <Logo size={16} />
      </div>
      <div className="min-w-0 flex-1">
        {message.text ? <Markdown>{message.text}</Markdown> : null}
        {!message.text && isStreaming ? <TypingDots /> : null}
        {!message.text && !isStreaming ? (
          <p className="text-muted-foreground text-sm">No response was saved.</p>
        ) : null}
        {isStreaming && message.text ? (
          <span className="animate-blink bg-accent ml-0.5 inline-block h-4 w-0.5 align-middle" />
        ) : null}

        {message.status === "stopped" ? (
          <p className="text-muted-foreground mt-2 text-xs">Stopped by you</p>
        ) : null}
        {message.status === "error" ? (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-red-500">
            <AlertCircle className="size-3.5" />
            Response interrupted
          </p>
        ) : null}

        <div className="text-muted-foreground mt-2 flex min-h-7 items-center gap-1 text-[11px] opacity-100 transition focus-within:opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
          <Button
            aria-label="Copy message"
            className="size-7"
            onClick={copy}
            size="icon"
            variant="ghost"
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          </Button>
          {isLastAssistant && !isStreaming ? (
            <Button
              aria-label="Regenerate response"
              className="size-7"
              onClick={onRegenerate}
              size="icon"
              variant="ghost"
            >
              <RotateCcw className="size-3.5" />
            </Button>
          ) : null}
          <span className="ml-1 truncate">
            {message.modelLabel ?? "Model"}
            {message.thinkingMode === "deep" ? " · deep thinking" : ""}
            {message.outputTokens ? ` · ${formatTokens(message.outputTokens)} tokens` : ""}
          </span>
        </div>
      </div>
    </div>
  );
}

function Welcome({ onSuggestion }: { onSuggestion: (prompt: string) => void }) {
  return (
    <div className="animate-slide-up text-center">
      <Logo className="mx-auto mb-6" size={40} />
      <h1 className="font-serif text-4xl font-medium tracking-tight sm:text-5xl">
        Where should we begin?
      </h1>
      <p className="text-muted-foreground mx-auto mt-4 max-w-md text-sm leading-relaxed">
        Ask anything, or start with an idea. Your admin has configured the models and limits.
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {suggestions.map((suggestion) => (
          <button
            className="border-border bg-card/70 text-muted-foreground hover:border-accent/30 hover:bg-card hover:text-foreground flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors"
            key={suggestion.label}
            onClick={() => onSuggestion(suggestion.prompt)}
            type="button"
          >
            <suggestion.icon className="text-accent size-3.5" />
            {suggestion.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ChatView({
  conversationId: initialConversationId,
  initialMessages,
  models,
  defaultModelId,
  settings,
}: ChatViewProps) {
  const router = useRouter();
  const [conversationId, setConversationId] = useState(initialConversationId);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [selectedModelId, setSelectedModelId] = useState(defaultModelId ?? models[0]?.id ?? "");
  const [thinkingMode, setThinkingMode] = useState<ThinkingMode>("fast");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const attachmentsTouchedRef = useRef(false);

  const selectedModel = models.find((model) => model.id === selectedModelId) ?? models[0];
  const contextLimit = selectedModel
    ? getContextLimit({
        maxContextTokens: settings.maxContextTokens,
        modelContextWindow: selectedModel.contextWindow,
        maxOutputTokens: selectedModel.maxOutputTokens,
      })
    : settings.maxContextTokens;

  const estimatedContext =
    messages.reduce((total, message) => total + estimateChatMessageTokens(message), 0) +
    estimateTextTokens(input) +
    attachments.length * IMAGE_TOKEN_ESTIMATE;

  const remainingImages = Math.max(0, settings.maxImagesPerMessage - attachments.length);
  const canAttach =
    Boolean(selectedModel?.supportsVision) && remainingImages > 0 && !isStreaming && !isUploading;
  const canSend =
    Boolean(selectedModel) &&
    !isStreaming &&
    !isSyncing &&
    !isUploading &&
    (input.trim().length > 0 || attachments.length > 0);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "0px";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
  }, [input]);

  useEffect(() => {
    if (isNearBottom) {
      bottomRef.current?.scrollIntoView({
        behavior: isStreaming ? "auto" : "smooth",
        block: "end",
      });
    }
  }, [isNearBottom, isStreaming, messages]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const touchedAtStart = attachmentsTouchedRef.current;

    fetch("/api/uploads")
      .then(async (response) => {
        if (!response.ok) return null;
        const parsed = pendingUploadsResponseSchema.safeParse(await response.json());
        return parsed.success ? parsed.data : null;
      })
      .then((data) => {
        if (cancelled || !data || attachmentsTouchedRef.current !== touchedAtStart) return;
        setAttachments((current) => {
          const existing = new Set(current.map((attachment) => attachment.id));
          return [
            ...current,
            ...data.attachments.filter((attachment) => !existing.has(attachment.id)),
          ];
        });
      })
      .catch(() => {
        // Pending uploads are a convenience; ignore a failed restore.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function onScroll() {
    const element = scrollRef.current;
    if (!element) return;
    setIsNearBottom(element.scrollHeight - element.scrollTop - element.clientHeight < 140);
  }

  function focusComposer() {
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function useSuggestion(prompt: string) {
    setInput(prompt);
    focusComposer();
  }

  async function onFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    if (!selectedModel?.supportsVision) {
      toast.error("This model cannot read images. Choose a vision model first.");
      return;
    }
    if (settings.maxImagesPerMessage === 0) {
      toast.error("Image uploads are disabled by the admin.");
      return;
    }

    if (files.length > remainingImages) {
      toast.message(`Only ${remainingImages} more image${remainingImages === 1 ? "" : "s"} fit.`);
    }
    const selected = files.slice(0, remainingImages);
    if (selected.length === 0) return;
    attachmentsTouchedRef.current = true;

    setIsUploading(true);
    try {
      const formData = new FormData();
      for (const file of selected) formData.append("files", file);
      const response = await fetch("/api/uploads", { method: "POST", body: formData });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not upload the images");
      }
      const data = (await response.json()) as { attachments: PendingAttachment[] };
      setAttachments((current) => [...current, ...data.attachments]);
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : "Could not upload images");
    } finally {
      setIsUploading(false);
    }
  }

  function removeAttachment(id: string) {
    attachmentsTouchedRef.current = true;
    setAttachments((current) => current.filter((attachment) => attachment.id !== id));
    void fetch(`/api/attachments/${id}`, { method: "DELETE" }).catch(() => {
      // The preview is already gone; cleanup is best-effort.
    });
  }

  async function syncConversationMessages(id: string) {
    try {
      const response = await fetch(`/api/conversations/${id}`);
      if (!response.ok) return;
      const parsed = conversationMessagesResponseSchema.safeParse(await response.json());
      if (!parsed.success) return;
      setMessages(parsed.data.messages);
    } catch {
      // Keep the optimistic view if the sync request fails.
    }
  }

  async function send(options?: { regenerate?: boolean }) {
    const regenerate = options?.regenerate ?? false;
    if (isStreaming || isSyncing || !selectedModel) return;

    const content = input.trim();
    if (!regenerate && !content && attachments.length === 0) return;
    if (regenerate && messages.at(-1)?.role !== "assistant") return;
    if (!regenerate && attachments.length > 0 && !selectedModel.supportsVision) {
      toast.error("This model cannot read images. Choose a vision model first.");
      return;
    }
    if (!regenerate && attachments.length > settings.maxImagesPerMessage) {
      toast.error(`This deployment allows at most ${settings.maxImagesPerMessage} images`);
      return;
    }

    const effectiveThinkingMode: ThinkingMode =
      thinkingMode === "deep" && selectedModel.supportsDeepThinking ? "deep" : "fast";
    const sentInput = input;
    const sentAttachments = attachments;
    const previousMessages = messages;
    const wasNewConversation = !conversationId;
    const optimisticUserId = crypto.randomUUID();
    const optimisticAssistantId = `pending-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    const optimisticParts: ChatPart[] = [];
    if (content) optimisticParts.push({ type: "text", text: content });
    for (const attachment of sentAttachments) {
      optimisticParts.push({
        type: "image",
        attachmentId: attachment.id,
        mimeType: attachment.mimeType,
        filename: attachment.filename,
      });
    }

    const userMessage: ChatMessage = {
      id: optimisticUserId,
      role: "user",
      parts: optimisticParts,
      text: content,
      modelLabel: selectedModel.displayName,
      thinkingMode: effectiveThinkingMode,
      status: "complete",
      inputTokens: null,
      outputTokens: null,
      createdAt: now,
      attachments: sentAttachments,
    };

    const assistantMessage: ChatMessage = {
      id: optimisticAssistantId,
      role: "assistant",
      parts: [],
      text: "",
      modelLabel: selectedModel.displayName,
      thinkingMode: effectiveThinkingMode,
      status: "streaming",
      inputTokens: null,
      outputTokens: null,
      createdAt: now,
      attachments: [],
    };

    const baseMessages = regenerate ? messages.slice(0, -1) : messages;
    setMessages([...baseMessages, ...(regenerate ? [] : [userMessage]), assistantMessage]);
    attachmentsTouchedRef.current = true;
    setInput("");
    setAttachments([]);
    setError(null);
    setIsStreaming(true);
    setIsNearBottom(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let responseStarted = false;
    let finalAssistantId = optimisticAssistantId;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          modelId: selectedModel.id,
          content: regenerate ? "" : content,
          attachmentIds: regenerate ? [] : sentAttachments.map((attachment) => attachment.id),
          thinkingMode: effectiveThinkingMode,
          regenerate,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "Could not send the message");
      }

      responseStarted = true;
      const serverConversationId = response.headers.get("X-Conversation-Id");
      const serverUserMessageId = response.headers.get("X-User-Message-Id");
      const serverAssistantId = response.headers.get("X-Assistant-Message-Id");
      const headerModelLabel = decodeHeader(response.headers.get("X-Model-Label"));
      if (serverConversationId) setConversationId(serverConversationId);
      if (serverAssistantId) finalAssistantId = serverAssistantId;

      if (response.headers.get("X-Context-Trimmed") === "true") {
        toast.message("Older messages were trimmed to fit the context limit.");
      }

      setMessages((current) =>
        current.map((message) => {
          if (message.id === optimisticAssistantId) {
            return {
              ...message,
              id: serverAssistantId || optimisticAssistantId,
              modelLabel: headerModelLabel || message.modelLabel,
            };
          }
          if (!regenerate && message.id === optimisticUserId) {
            return { ...message, id: serverUserMessageId || optimisticUserId };
          }
          return message;
        }),
      );

      const reader = response.body?.getReader();
      if (!reader) throw new Error("The response stream was empty");

      const decoder = new TextDecoder();
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullText += decoder.decode(value, { stream: true });
        setMessages((current) =>
          current.map((message) =>
            message.id === finalAssistantId
              ? {
                  ...message,
                  text: fullText,
                  parts: fullText ? [{ type: "text", text: fullText }] : [],
                }
              : message,
          ),
        );
      }

      fullText += decoder.decode();
      setMessages((current) =>
        current.map((message) =>
          message.id === finalAssistantId
            ? {
                ...message,
                text: fullText,
                parts: fullText ? [{ type: "text", text: fullText }] : message.parts,
                status: fullText.trim() ? "complete" : "error",
              }
            : message,
        ),
      );

      if (wasNewConversation && serverConversationId) {
        router.replace(`/c/${serverConversationId}`);
      } else {
        router.refresh();
      }
    } catch (sendError) {
      if (controller.signal.aborted) {
        setMessages((current) =>
          current.map((message) =>
            message.id === finalAssistantId ? { ...message, status: "stopped" } : message,
          ),
        );
        toast.message("Generation stopped");
        router.refresh();
      } else {
        const message =
          sendError instanceof Error ? sendError.message : "Could not send the message";
        setError(message);
        if (!responseStarted) {
          setMessages(previousMessages);
          setInput(sentInput);
          setAttachments(sentAttachments);
        } else {
          setMessages((current) =>
            current.map((item) => {
              if (item.id !== finalAssistantId) return item;
              const nextText = item.text ? `${item.text}\n\n${message}` : message;
              return {
                ...item,
                status: "error",
                text: nextText,
                parts: [{ type: "text", text: nextText }],
              };
            }),
          );
          router.refresh();
        }
        toast.error(message);
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
      if (regenerate && conversationId) {
        setIsSyncing(true);
        await syncConversationMessages(conversationId);
        setIsSyncing(false);
      }
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) void send();
    }
  }

  const lastAssistantIndex = messages.at(-1)?.role === "assistant" ? messages.length - 1 : -1;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 scrollbar-thin overflow-y-auto" onScroll={onScroll} ref={scrollRef}>
        <div
          className={cn(
            "mx-auto w-full max-w-3xl px-4 sm:px-6",
            messages.length === 0
              ? "flex min-h-full flex-col justify-center py-14 sm:py-20"
              : "space-y-8 py-8 sm:py-10",
          )}
        >
          {messages.length === 0 ? (
            <Welcome onSuggestion={useSuggestion} />
          ) : (
            messages.map((message, index) => (
              <MessageItem
                isLastAssistant={index === lastAssistantIndex}
                isStreaming={isStreaming && message.id === messages.at(-1)?.id}
                key={message.id}
                message={message}
                onRegenerate={() => void send({ regenerate: true })}
              />
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="bg-background shrink-0 px-4 pt-2 pb-4 sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          {models.length === 0 ? (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              No models are available. Ask an admin to add a provider and enable a model.
            </div>
          ) : null}

          {error ? (
            <div className="mb-2 flex items-start justify-between gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
              <span>{error}</span>
              <button
                aria-label="Dismiss error"
                className="shrink-0 opacity-70 hover:opacity-100"
                onClick={() => setError(null)}
                type="button"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : null}

          <form
            className="border-border bg-card focus-within:border-accent/40 rounded-[1.65rem] border p-2 shadow-xl shadow-black/5 transition-colors"
            onSubmit={onSubmit}
          >
            {attachments.length > 0 ? (
              <div className="flex flex-wrap gap-2 px-2 pt-2">
                {attachments.map((attachment) => (
                  <div className="relative" key={attachment.id}>
                    <img
                      alt={attachment.filename}
                      className="border-border size-16 rounded-xl border object-cover"
                      src={`/api/attachments/${attachment.id}`}
                    />
                    <button
                      aria-label={`Remove ${attachment.filename}`}
                      className="border-border bg-background text-foreground hover:bg-muted absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full border shadow-sm"
                      onClick={() => removeAttachment(attachment.id)}
                      type="button"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <textarea
              aria-label="Message JustChat"
              className="placeholder:text-muted-foreground/70 max-h-52 min-h-[52px] w-full resize-none bg-transparent px-3 pt-3 pb-1 text-[15px] leading-relaxed outline-none"
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={
                selectedModel
                  ? "How can I help you today?"
                  : "Add a model in the admin panel to start chatting"
              }
              ref={textareaRef}
              rows={1}
              value={input}
            />

            <div className="flex flex-wrap items-center gap-1 px-1 pb-1">
              <input
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                multiple
                onChange={onFiles}
                ref={fileInputRef}
                type="file"
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    aria-label="Attach images"
                    className="size-8"
                    disabled={!canAttach}
                    onClick={() => fileInputRef.current?.click()}
                    size="icon"
                    type="button"
                    variant="ghost"
                  >
                    {isUploading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ImagePlus className="size-4" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  {selectedModel?.supportsVision
                    ? `Attach images (${attachments.length}/${settings.maxImagesPerMessage})`
                    : "This model cannot read images"}
                </TooltipContent>
              </Tooltip>

              <ModelPicker
                disabled={isStreaming}
                models={models}
                onChange={setSelectedModelId}
                value={selectedModel?.id ?? ""}
              />

              {selectedModel?.supportsDeepThinking ? (
                <Button
                  className={cn(
                    "h-8 gap-1.5 rounded-full px-2.5 text-xs",
                    thinkingMode === "deep"
                      ? "bg-accent-soft text-accent hover:bg-accent-soft/80"
                      : "text-muted-foreground",
                  )}
                  disabled={isStreaming}
                  onClick={() =>
                    setThinkingMode((current) => (current === "deep" ? "fast" : "deep"))
                  }
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  <Brain className="size-3.5" />
                  <span className="hidden sm:inline">Deep thinking</span>
                </Button>
              ) : null}

              <div className="ml-auto flex items-center gap-2">
                <ContextMeter
                  className="hidden sm:flex"
                  estimated={estimatedContext}
                  limit={contextLimit}
                />
                {isStreaming ? (
                  <Button
                    aria-label="Stop generating"
                    className="bg-foreground text-background hover:bg-foreground/90 size-9 rounded-full"
                    onClick={stop}
                    size="icon"
                    type="button"
                  >
                    <Square className="size-3.5 fill-current" />
                  </Button>
                ) : (
                  <Button
                    aria-label="Send message"
                    className="size-9 rounded-full"
                    disabled={!canSend}
                    size="icon"
                    type="submit"
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                )}
              </div>
            </div>
          </form>

          <div className="text-muted-foreground mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]">
            <span>
              {estimatedContext > contextLimit
                ? "Context is over the limit. Older messages will be trimmed."
                : `${attachments.length}/${settings.maxImagesPerMessage} images`}
            </span>
            <span className="text-center sm:text-right">
              JustChat can make mistakes. Check important information.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
