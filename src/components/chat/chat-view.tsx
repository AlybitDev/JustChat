/* eslint-disable @next/next/no-img-element */
"use client";

import {
  AlertCircle,
  ArrowUp,
  Brain,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  RotateCcw,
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
import { EquationCheckCard } from "@/components/chat/equation-check-card";
import { Markdown } from "@/components/chat/markdown";
import { MathUnitCard } from "@/components/chat/math-unit-card";
import { PhysicsResultCard } from "@/components/chat/physics-result-card";
import { PlotCard } from "@/components/chat/plot-card";
import { StepExplanationCard } from "@/components/chat/step-explanation-card";
import { Logo } from "@/components/logo";
import { StudyModePicker } from "@/components/study/study-mode-picker";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  estimateChatMessageTokens,
  estimateTextTokens,
  getContextLimit,
  IMAGE_TOKEN_ESTIMATE,
} from "@/lib/ai/tokens";
import { stoppedChatPath } from "@/lib/chat/navigation";
import { getMathToolBudget } from "@/lib/math/tool-budget";
import { hasMaterialCitationLabel } from "@/lib/study/citations";
import { getMaterialToolResultBudget } from "@/lib/study/material-limits";
import { STUDY_MODE_META, type StudyMode } from "@/lib/study/modes";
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
  courseId?: string | null;
  courseName?: string | null;
  initialMessages: ChatMessage[];
  models: ModelOption[];
  defaultModelId: string | null;
  initialMode?: StudyMode;
  settings: AppSettingsValues;
};

type PendingAttachment = AttachmentMeta;

const CONVERSATION_SYNC_TIMEOUT_MS = 8_000;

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
        {message.text ? <Markdown citations={message.citations}>{message.text}</Markdown> : null}
        {message.mathSteps.length > 0 ? (
          <div className="mt-3 space-y-3">
            {message.mathSteps.map((explanation, index) => (
              <StepExplanationCard explanation={explanation} key={`${message.id}-steps-${index}`} />
            ))}
          </div>
        ) : null}
        {message.mathChecks.length > 0 ? (
          <div className="mt-3 space-y-3">
            {message.mathChecks.map((check, index) => (
              <EquationCheckCard check={check} key={`${message.id}-check-${index}`} />
            ))}
          </div>
        ) : null}
        {message.mathUnits.length > 0 ? (
          <div className="mt-3 space-y-3">
            {message.mathUnits.map((result, index) => (
              <MathUnitCard key={`${message.id}-unit-${index}`} result={result} />
            ))}
          </div>
        ) : null}
        {message.subjectResults.length > 0 ? (
          <div className="mt-3 space-y-3">
            {message.subjectResults.map((result, index) => (
              <PhysicsResultCard key={`${message.id}-subject-${index}`} result={result} />
            ))}
          </div>
        ) : null}
        {message.plots.length > 0 ? (
          <div className="mt-3 space-y-3">
            {message.plots.map((plot, index) => (
              <PlotCard key={`${message.id}-plot-${index}`} plot={plot} />
            ))}
          </div>
        ) : null}
        {!message.text && isStreaming ? <TypingDots /> : null}
        {!message.text &&
        !isStreaming &&
        message.plots.length === 0 &&
        message.mathChecks.length === 0 &&
        message.mathUnits.length === 0 &&
        message.mathSteps.length === 0 &&
        message.subjectResults.length === 0 ? (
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

function Welcome({ courseName, mode }: { courseName: string | null; mode: StudyMode }) {
  const meta = STUDY_MODE_META[mode];

  return (
    <div className="animate-slide-up text-center">
      <Logo className="mx-auto mb-6" size={40} />
      <h1 className="font-serif text-4xl font-medium tracking-tight sm:text-5xl">
        {courseName ?? meta.emptyTitle}
      </h1>
      <p className="text-muted-foreground mx-auto mt-3 max-w-md text-sm leading-relaxed">
        {meta.label} mode · {meta.description}
      </p>
    </div>
  );
}

export function ChatView({
  conversationId: initialConversationId,
  courseId = null,
  courseName = null,
  initialMessages,
  models,
  defaultModelId,
  initialMode = "tutor",
  settings,
}: ChatViewProps) {
  const router = useRouter();
  const [conversationId, setConversationId] = useState(initialConversationId);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [mode, setMode] = useState<StudyMode>(initialMode);
  const [assignedModelId, setAssignedModelId] = useState<string | null>(defaultModelId);
  const fallbackModelId = conversationId ? "" : (models[0]?.id ?? "");
  const selectedModelId = assignedModelId ?? fallbackModelId;
  const [thinkingMode, setThinkingMode] = useState<ThinkingMode>("fast");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stoppedByUserRef = useRef(false);
  const attachmentsTouchedRef = useRef(false);
  const unsavedAssistantIdsRef = useRef<Set<string>>(new Set());
  const sendSequenceRef = useRef(0);
  const supersededReadbackRef = useRef(false);
  const readbackSequenceRef = useRef(0);
  const latestAppliedReadbackRef = useRef({
    sequence: 0,
    lastMessageAt: 0,
  });

  const selectedModel = models.find((model) => model.id === selectedModelId);
  const modelUnavailable =
    (Boolean(conversationId) && !assignedModelId) || (Boolean(selectedModelId) && !selectedModel);
  const baseContextLimit = selectedModel
    ? getContextLimit({
        maxContextTokens: settings.maxContextTokens,
        modelContextWindow: selectedModel.contextWindow,
        maxOutputTokens: selectedModel.maxOutputTokens,
      })
    : settings.maxContextTokens;
  const materialBudget =
    courseId && settings.materialToolsEnabled && selectedModel?.supportsTools
      ? getMaterialToolResultBudget(baseContextLimit)
      : null;
  const lastUserMessage = [...messages].reverse().find((message) => message.role === "user");
  const pendingTurnTokens = estimateTextTokens(input) + attachments.length * IMAGE_TOKEN_ESTIMATE;
  const latestTurnTokens =
    pendingTurnTokens > 0
      ? pendingTurnTokens
      : lastUserMessage
        ? estimateChatMessageTokens(lastUserMessage)
        : 0;
  const mathBudget = selectedModel?.supportsTools
    ? getMathToolBudget(baseContextLimit, (materialBudget?.reserveTokens ?? 0) + latestTurnTokens)
    : { enabled: false, reserveTokens: 0 };
  const mathReserveTokens = mathBudget.enabled ? mathBudget.reserveTokens : 0;
  const contextLimit = Math.max(
    1024,
    baseContextLimit - (materialBudget?.reserveTokens ?? 0) - mathReserveTokens,
  );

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

  async function onFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    if (!selectedModel?.supportsVision) {
      toast.error("This model cannot read images. Update justchat.toml to enable a vision model.");
      return;
    }
    if (settings.maxImagesPerMessage === 0) {
      toast.error("Image uploads are disabled in justchat.toml.");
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

  async function syncConversationMessages(
    id: string,
    expectedAssistantId?: string,
    sendSequence?: number,
  ) {
    const readbackSequence = ++readbackSequenceRef.current;
    if (expectedAssistantId) {
      // Mark the reply pending before the read. If the read fails or omits it,
      // keep it visible and let a later read reconcile or confirm it.
      unsavedAssistantIdsRef.current.add(expectedAssistantId);
    }

    try {
      const response = await fetch(`/api/conversations/${id}`, {
        signal: AbortSignal.timeout(CONVERSATION_SYNC_TIMEOUT_MS),
      });
      if (!response.ok) return;
      const parsed = conversationMessagesResponseSchema.safeParse(await response.json());
      if (!parsed.success) return;
      if (sendSequence !== undefined && sendSequenceRef.current !== sendSequence) {
        // A newer send started while this read was in flight. Its optimistic
        // messages take precedence; remember to retry if that send never starts
        // its own readback.
        supersededReadbackRef.current = true;
        if (abortRef.current === null) {
          // The newer send already finished without scheduling a readback.
          // Retry now so its persisted checks, plots, units, steps, and citations appear
          // without waiting for another send or a page reload.
          void syncConversationMessages(id, undefined, sendSequenceRef.current);
        }
        return;
      }
      const serverMessages = parsed.data.messages;
      const lastServerMessage = serverMessages.at(-1);
      const lastMessageAt = lastServerMessage ? Date.parse(lastServerMessage.createdAt) : 0;
      const applied = latestAppliedReadbackRef.current;

      if (lastMessageAt < applied.lastMessageAt) {
        // The server can process requests out of order, so a higher request
        // sequence can still return an older snapshot. Never replace a newer
        // applied view with it.
        return;
      }

      const isNewerSnapshot = applied.sequence === 0 || lastMessageAt > applied.lastMessageAt;
      if (!isNewerSnapshot && readbackSequence <= applied.sequence) {
        // Same snapshot and no newer request order; there is nothing to apply.
        return;
      }

      if (
        expectedAssistantId &&
        !serverMessages.some((message) => message.id === expectedAssistantId)
      ) {
        // Saving can fail after the streamed answer is visible. The reply was
        // marked pending before the read and stays visible.
        return;
      }

      const serverIds = new Set(serverMessages.map((message) => message.id));
      latestAppliedReadbackRef.current = {
        sequence: Math.max(applied.sequence, readbackSequence),
        lastMessageAt,
      };
      for (const id of unsavedAssistantIdsRef.current) {
        if (serverIds.has(id)) unsavedAssistantIdsRef.current.delete(id);
      }

      setMessages((current) => {
        const localOnly = current.filter(
          (message) => unsavedAssistantIdsRef.current.has(message.id) && !serverIds.has(message.id),
        );
        if (localOnly.length === 0) return serverMessages;

        // Keep locally visible replies at their turn positions. Saved messages
        // use the database clock while optimistic ones use the client clock, so
        // timestamp sorting could move an unsaved reply out of order.
        const merged = [...serverMessages];
        let anchorId: string | null = null;
        for (const message of current) {
          if (serverIds.has(message.id)) {
            anchorId = message.id;
            continue;
          }
          if (!unsavedAssistantIdsRef.current.has(message.id)) continue;

          const anchorIndex = anchorId
            ? merged.findIndex((candidate) => candidate.id === anchorId)
            : -1;
          merged.splice(anchorIndex === -1 ? 0 : anchorIndex + 1, 0, message);
          anchorId = message.id;
        }

        return merged;
      });
      supersededReadbackRef.current = false;
    } catch {
      // Keep the optimistic view if the sync request fails.
    }
  }

  async function send(options?: { regenerate?: boolean }) {
    const regenerate = options?.regenerate ?? false;
    if (isStreaming || !selectedModel) return;

    const content = input.trim();
    if (!regenerate && !content && attachments.length === 0) return;
    if (regenerate && messages.at(-1)?.role !== "assistant") return;
    if (!regenerate && attachments.length > 0 && !selectedModel.supportsVision) {
      toast.error("This model cannot read images. Update justchat.toml to enable a vision model.");
      return;
    }
    if (!regenerate && attachments.length > settings.maxImagesPerMessage) {
      toast.error(`This deployment allows at most ${settings.maxImagesPerMessage} images`);
      return;
    }

    const sendSequence = ++sendSequenceRef.current;
    const effectiveThinkingMode: ThinkingMode =
      thinkingMode === "deep" && selectedModel.supportsDeepThinking ? "deep" : "fast";
    const sentInput = input;
    const sentAttachments = attachments;
    const previousMessages = messages;
    const wasNewConversation = !conversationId;
    const optimisticUserId = crypto.randomUUID();
    const optimisticAssistantId = `pending-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    if (!regenerate) unsavedAssistantIdsRef.current.add(optimisticAssistantId);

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
      citations: [],
      plots: [],
      mathChecks: [],
      mathUnits: [],
      mathSteps: [],
      subjectResults: [],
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
      citations: [],
      plots: [],
      mathChecks: [],
      mathUnits: [],
      mathSteps: [],
      subjectResults: [],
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
    stoppedByUserRef.current = false;
    abortRef.current = controller;
    let responseStarted = false;
    let finalAssistantId = optimisticAssistantId;
    let finalConversationId = conversationId;
    let fullText = "";
    let responseMathToolsEnabled = false;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          courseId: conversationId ? undefined : courseId,
          mode: conversationId ? undefined : mode,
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
      const headerModelId = response.headers.get("X-Model-Id");
      const headerModelLabel = decodeHeader(response.headers.get("X-Model-Label"));
      responseMathToolsEnabled =
        response.headers.get("X-Math-Tools") === "true" ||
        response.headers.get("X-Plot-Tools") === "true";
      if (headerModelId) setAssignedModelId(headerModelId);
      if (serverConversationId) {
        finalConversationId = serverConversationId;
        setConversationId(serverConversationId);
      }
      if (serverAssistantId) {
        finalAssistantId = serverAssistantId;
        if (!regenerate) {
          unsavedAssistantIdsRef.current.delete(optimisticAssistantId);
          unsavedAssistantIdsRef.current.add(serverAssistantId);
        }
      }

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
        router.refresh();
      } else {
        router.refresh();
      }
    } catch (sendError) {
      if (controller.signal.aborted) {
        // Component cleanup also aborts the controller. Only treat the abort
        // as a user stop when the stop button requested it; otherwise the
        // user has already navigated away and must not be redirected back.
        if (!stoppedByUserRef.current) return;
        // A stopped reply may or may not have been saved. Keep it pending so a
        // later readback does not silently replace it with older history.
        if (!regenerate) {
          unsavedAssistantIdsRef.current.add(finalAssistantId);
          setMessages((current) =>
            current.map((message) =>
              message.id === finalAssistantId ? { ...message, status: "stopped" } : message,
            ),
          );
        } else {
          // The server keeps the prior answer when a regeneration stops.
          setMessages(previousMessages);
        }
        toast.message("Generation stopped");
        const stoppedPath = stoppedChatPath({
          regenerate,
          wasNewConversation,
          conversationId: finalConversationId,
          stoppedByUser: stoppedByUserRef.current,
        });
        if (stoppedPath) router.replace(stoppedPath);
        router.refresh();
      } else {
        const message =
          sendError instanceof Error ? sendError.message : "Could not send the message";
        setError(message);
        if (!responseStarted) {
          setMessages(previousMessages);
          setInput(sentInput);
          setAttachments(sentAttachments);
        } else if (regenerate) {
          // The server keeps the prior answer when a replacement fails.
          setMessages(previousMessages);
          router.refresh();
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

      if (!responseStarted && finalConversationId && supersededReadbackRef.current) {
        // The newer send failed before its own readback existed. Re-read with
        // the current sequence so the restored history gets saved plot and
        // citation metadata, while the merge still protects local-only replies.
        void syncConversationMessages(finalConversationId, undefined, sendSequenceRef.current);
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
      // The server saves the message before closing the stream. Reload it so
      // citation verification, plot, numeric-check, unit, and step metadata, and
      // the exact persisted text replace the optimistic copy. New conversations
      // reload from the route change, and a stopped ordinary response may not be
      // committed yet.
      if (
        responseStarted &&
        finalConversationId &&
        !wasNewConversation &&
        (regenerate ||
          supersededReadbackRef.current ||
          (!controller.signal.aborted &&
            (responseMathToolsEnabled ||
              (Boolean(courseId) && hasMaterialCitationLabel(fullText)))))
      ) {
        // Do not block the composer on this read. A newer send invalidates the
        // result through `sendSequence`; otherwise it reconciles checks, plots,
        // units, steps, citations, and the exact persisted text. A stopped send may
        // not have a saved assistant row, so reconcile without requiring its ID and
        // let the pending-message merge keep the local stopped reply visible.
        const expectSavedReply = !regenerate && !controller.signal.aborted;
        void syncConversationMessages(
          finalConversationId,
          expectSavedReply ? finalAssistantId : undefined,
          sendSequence,
        );
      }
    }
  }

  function stop() {
    stoppedByUserRef.current = true;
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
            <Welcome courseName={courseName} mode={mode} />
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
          {modelUnavailable ? (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              This conversation&apos;s model is no longer available. Start a new chat or update
              justchat.toml to re-enable it.
            </div>
          ) : models.length === 0 ? (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              No models are available. Check justchat.toml and restart the app.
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

            {!conversationId ? (
              <div className="px-2 pt-2">
                <StudyModePicker disabled={isStreaming} onChange={setMode} value={mode} />
              </div>
            ) : null}

            <textarea
              aria-label="Message JustChat"
              className="placeholder:text-muted-foreground/70 max-h-52 min-h-[52px] w-full resize-none bg-transparent px-3 pt-3 pb-1 text-[15px] leading-relaxed outline-none"
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={
                selectedModel
                  ? STUDY_MODE_META[mode].placeholder
                  : modelUnavailable
                    ? "This conversation's model is unavailable"
                    : "Add a model in justchat.toml to start chatting"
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
